// 화면 그리기: 땅 → 깊이 정렬한 소품·인물 → 밤 조명 합성 → (조명 위) 빛 효과·입자 → 적 눈 → 예고 → 화면 좌표 UI.
// 예고(빨강 채움·보라 점선·흰 깜빡임)는 어둠과 입자보다 위에, 적의 눈은 입자 위에 그려 항상 읽힌다.
// v0.12 금빛 귀환·진화·선물 연출은 golden.js, 판 중 사건(장날·손주들)은 festival.js가 맡고 여기서 레이어 순서대로 부른다.
// v0.13: 밤마다 맵이 다르다(state.world·state.lighthouse). 안개 나루의 강·다리·안개는 ferry.js, 안개 해오라기는 heronArt.js.
//   나루 땅은 처음 필요할 때(또는 타이틀·결과 화면의 유휴 프레임에 나눠) 굽고, 판 시작 때 적·주민 스프라이트를 예산 안에서 미리 굽는다.
// v0.18 캐릭터별 무기(피오 반딧불·회전 등불, 다올 얼음·번개, 도담 주인공·포탑·지뢰·토템)는 rosterFx.js가 그린다.
// v0.21 성장과 10분 한 판: 새 적·거미줄(nightBeasts.js), 전설 무기(legendFx.js), 봉인 상자·부엉이 둥지(sealFx.js), 막 하늘·숨 고르기(actSky.js).
//   모두 상태가 없으면 아무것도 그리지 않는다(옛 판·실험 판은 그대로). 새 그림 비용은 stats().timing.v21로 따로 잰다.
import { BOSS, PLAYER, EVOLVE, NIGHTS, EVENTS } from '../core/config.js';
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { createCamera, resizeCamera, updateCamera, applyCameraTransform, addTrauma, addFlash, worldToScreen, snapCamera, isOnScreen, zoomCamera } from './camera.js';
import { createParticles, glowSprite } from './particles.js';
import { createLighting } from './lighting.js';
import { createSprites, ENEMY_EYES } from './sprites.js';
import { buildWorld } from './world.js';
import { createAmbience } from './ambience.js';
import { createDawnScene } from './dawn.js';
import { createGoldenFx, starSprite, noteSprite } from './golden.js';
import { createThreadFx } from './threadFx.js';
import { createGrazeFx } from './grazeFx.js';
import { createPracticeFx } from './practiceFx.js';
import { createFestivalFx } from './festival.js';
import { ferryWorldSteps, createFerryFx, FERRY_GEOM } from './ferry.js';
import { createHeronArt, mistSwirlSprite } from './heronArt.js';
import { createRosterFx } from './rosterFx.js';
import { createBestiaryFx } from './bestiaryFx.js';
import { createArsenalFx } from './arsenalFx.js';
import { createPickupsFx } from './pickupsFx.js';
import { createNightBeasts } from './nightBeasts.js';
import { createLegendFx } from './legendFx.js';
import { createSealFx } from './sealFx.js';
import { createActSky } from './actSky.js';
import { createSignatureFx, sgInfused } from './signatureFx.js';
import { createEmberFx } from './emberFx.js';
import { createFormFx } from './formFx.js';
import { createToolFx } from './toolFx.js';
import { kiCanvas } from './kitIcon.js';
import { taColor } from './toolArt.js';
import { nextFuse } from '../core/fuse.js';
import { KIT_CAUSE_WEAPON, KIT_ELEMENT_BY_ID } from '../core/kit.js';
import { createStepFx } from './stepFx.js';
import { BA_R, BA_TOP, baLeapPose, baPoseFor, drawBossBody, drawBossGlow, bossArtScale, bossArtWarm } from './bossArt.js';
import { createBossStage } from './bossStage.js';
import { GROWTH_COPY } from '../core/growthCopy.js';

const NAMED_LABEL = { bori: '보리', dodam: '도담', rang: '랑', nuri: '누리', neoul: '너울', moru: '모루' };
const TITLE_WORLD = NIGHTS.orchard.world; // 타이틀(마을)은 언제나 과수원
// 밤별 적 팔레트(같은 실루엣). 과수원은 비워 둬 v0.12 그림·캐시 키 그대로다.
const NIGHT_SKINS = { orchard: { moth: undefined, biter: undefined, lump: undefined }, ferry: { moth: 'mist', biter: 'reed', lump: 'mud' } };
const PREWARM_MS = 2.5; // 판 시작 뒤 프레임마다 미리 굽기에 쓰는 시간
const TELEGRAPH_FLASH = 0.3; // 발동 0.3초 전부터 흰 깜빡임(예고 문법 3)
const EYE_LOOK = {
  moth: { color: '#ff7fb0', r: 2.6 },
  biter: { color: '#ff3fe0', r: 3, slant: true },
  lump: { color: '#ffae3a', r: 3.2 },
  boss: { color: '#ff5a1f', r: 5.4, slant: true },
  mothMist: { color: '#7fe3e0', r: 2.6 }, // 물안개 나방(나루)
  // v0.20 깊은 밤: 원래 색을 붉은 달빛(#ff2a2a) 쪽으로 60% 섞은 눈(bestiaryFx bxDeepColor와 같은 규칙)
  mothDeep: { color: '#ff4c60', r: 2.6 },
  mothMistDeep: { color: '#cc7473', r: 2.6 },
  biterDeep: { color: '#ff3273', r: 3, slant: true },
  lumpDeep: { color: '#ff5f30', r: 3.2 },
  bossDeep: { color: '#ff3d26', r: 5.4, slant: true },
};
const DEEP_EYE = { moth: 'mothDeep', mothMist: 'mothMistDeep', biter: 'biterDeep', lump: 'lumpDeep', boss: 'bossDeep' };

// 발광 눈 한 쌍을 미리 구운 스프라이트(적 1마리당 drawImage 1번).
const eyeCache = new Map();
function eyePairSprite(kind, spread) {
  const key = `${kind}:${spread}`;
  let entry = eyeCache.get(key);
  if (entry) return entry;
  const look = EYE_LOOK[kind];
  const px = 5; // 월드 1단위당 픽셀
  const r = look.r;
  const w = spread * 2 + r * 4;
  const h = r * 4;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const ctx = canvas.getContext('2d');
  ctx.scale(px, px);
  for (const side of [-1, 1]) {
    const cx = w / 2 + side * spread;
    const cy = h / 2;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2);
    g.addColorStop(0, look.color);
    g.addColorStop(0.4, `${look.color}99`);
    g.addColorStop(1, `${look.color}00`);
    ctx.fillStyle = g;
    ctx.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);
    ctx.fillStyle = '#fff4fa';
    ctx.beginPath();
    if (look.slant) ctx.ellipse(cx, cy, r * 0.62, r * 0.32, side * -0.35, 0, TAU);
    else ctx.ellipse(cx, cy, r * 0.42, r * 0.5, 0, 0, TAU);
    ctx.fill();
  }
  entry = { canvas, w, h };
  eyeCache.set(key, entry);
  return entry;
}

// 잠든 적의 감은 눈: 눈 자리에 짧은 빛줄 두 개(발광 눈 2개 원칙은 지키되 "잠듦"이 읽히게).
const sleepEyeCache = new Map();
function sleepEyeSprite(kind, spread) {
  const key = `${kind}:${spread}`;
  let entry = sleepEyeCache.get(key);
  if (entry) return entry;
  const look = EYE_LOOK[kind];
  const px = 5;
  const r = look.r;
  const w = spread * 2 + r * 4;
  const h = r * 4;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const c = canvas.getContext('2d');
  c.scale(px, px);
  for (const side of [-1, 1]) {
    const cx = w / 2 + side * spread;
    const cy = h / 2;
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r * 1.6);
    g.addColorStop(0, `${look.color}88`);
    g.addColorStop(1, `${look.color}00`);
    c.fillStyle = g;
    c.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);
    c.strokeStyle = '#fff4fa';
    c.lineWidth = r * 0.32;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(cx, cy - r * 0.35, r * 0.55, 0.25 * Math.PI, 0.75 * Math.PI);
    c.stroke();
  }
  entry = { canvas, w, h };
  sleepEyeCache.set(key, entry);
  return entry;
}
const ENEMY_CONTACT_PAD = 14; // 나방 접촉 직전 예고 거리 여유(월드 단위)
const NEW_BEAST_KINDS = { spider: true, spiderling: true, wisp: true, boar: true, queenSpider: true }; // v0.21 nightBeasts가 그리는 종류

// 기절 표시 "z" 글자를 한 번만 그려 둔다(자장가로 수십 마리가 동시에 잠들어도 가볍게).
let zzzCanvas = null;
function zzzSprite() {
  if (zzzCanvas) return zzzCanvas;
  zzzCanvas = document.createElement('canvas');
  zzzCanvas.width = 48;
  zzzCanvas.height = 48;
  const ctx = zzzCanvas.getContext('2d');
  ctx.font = '800 30px Afterlight, "Noto Sans KR", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(14,10,24,0.9)';
  ctx.strokeText('z', 24, 26);
  ctx.fillStyle = '#c9e8ff';
  ctx.fillText('z', 24, 26);
  return zzzCanvas;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const camera = createCamera();
  const particles = createParticles(1600);
  const lighting = createLighting();
  const sprites = createSprites();
  // 밤(장면)마다 땅·소품·공기·장소 연출이 다르다. 과수원은 바로, 나루는 처음 필요할 때(또는 유휴 프레임에 나눠) 굽는다.
  const orchardWorld = buildWorld();
  const scenes = { orchard: { id: 'orchard', world: orchardWorld, ambience: createAmbience(orchardWorld), fx: null } };
  let scene = scenes.orchard;
  let ferryBuild = null;
  let skins = NIGHT_SKINS.orchard;
  let garlandFor = null;
  const dawnScene = createDawnScene();
  const golden = createGoldenFx({ ctx, camera, particles, sprites });
  const festival = createFestivalFx({ ctx, camera, particles });
  const heron = createHeronArt({ ctx, camera, particles, sprites, insideX: (x, y) => insideX(x, y) });
  // v0.14 실험: A 빛실 올가미(thread) · B 스침 불꽃(graze). state.thread / state.heat가 없으면(experiment: null) 아무것도 그리지 않는다.
  const thread = createThreadFx({ ctx, camera, particles });
  const graze = createGrazeFx({ ctx, camera, particles });
  const practiceFx = createPracticeFx({ ctx, camera, particles }); // v0.15 연습 무리(따라 할 모양·칭찬 글자)
  const roster = createRosterFx({ ctx, camera, particles, sprites }); // v0.18 캐릭터별 무기·도담 설치물
  // v0.19 1탄 완성판: 새 적·중간 보스·등대 불빛(bestiary), 새 무기·진화(arsenal), 필드 물건(pickupFx). 깊이 정렬 type 14·15·16.
  // v0.21 봉인 상자: 부엉이가 채 가는 상자는 bestiary의 매단 주민 자리에 sealFx가 그린다(carried)
  // v0.27 보스 연출(등장 · 처치 · 전투 카메라 · 되찾은 불씨)
  const stage = createBossStage({ ctx, camera, particles });
  const seals = createSealFx({ ctx, camera, particles, sprites });
  const bestiary = createBestiaryFx({ ctx, camera, particles, sprites, stage, carried: (v, x, y, swing) => seals.drawCarried(v, x, y, swing) });
  const arsenal = createArsenalFx({ ctx, camera, particles, sprites });
  const pickupFx = createPickupsFx({ ctx, camera, particles, sprites });
  const beasts = createNightBeasts({ ctx, camera, particles, sprites, stage }); // v0.21 새 적(2막~)·거미줄 판·왕거미
  const legend = createLegendFx({ ctx, camera, particles, sprites }); // v0.21 전설 무기(깊이 정렬 type 17: 불꽃 요새)
  const actSky = createActSky(); // v0.21 막 하늘(어둠 색·달·동쪽 붉은 기운)과 숨 고르기 파문
  // v0.22 시그니처: 빛 머금기 · 보스 어둠 껍데기 · 우리 · 작은 포획자 · 성난 보스 · 예고 원 "보스 들어옴" · 진화 번쩍임
  const sig = createSignatureFx({ ctx, camera, particles, sprites });
  const emberFx = createEmberFx({ ctx, camera, particles }); // v0.27 불씨 능력
  const formFx = createFormFx({ ctx, camera, particles }); // v0.27 둘째 진화 12종
  const toolFx = createToolFx({ ctx, camera, particles }); // v0.28 새 무기 · 속성 · 진화 순간
  const stepFx = createStepFx({ ctx, camera, particles });
  // v0.22 움직임 줄이기: 기기 설정(prefers-reduced-motion) 또는 게임 설정 "화면 흔들림" 끔(main.js가 흔들림을 0으로 지우는 것을 보고 안다).
  // 절정 카메라 기울이기 폭을 줄이는 데 쓴다(options.reduceMotion을 넘겨 주면 그것도 따른다)
  let prefersReduced = false;
  try {
    const mq = globalThis.matchMedia ? globalThis.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (mq) {
      prefersReduced = mq.matches;
      if (mq.addEventListener) mq.addEventListener('change', e => { prefersReduced = e.matches; });
    }
  } catch {
    prefersReduced = false;
  }
  let shakeOff = false;
  const leanAt = { x: 0, y: 0 };
  const pushBestiary = (y, ref, a = 0, b = 0) => pushDraw(y, 14, ref, a, b);
  const pushArsenal = (y, ref, a = 0, b = 0) => pushDraw(y, 15, ref, a, b);
  const pushPickup = (y, ref, a = 0, b = 0) => pushDraw(y, 16, ref, a, b);
  const pushLegend = (y, ref, a = 0, b = 0) => pushDraw(y, 17, ref, a, b);

  // 유휴 프레임 미리 굽기: 밤 첫 프레임에 한꺼번에 구워지던 피오와 나루 소품을 타이틀·결과 화면에서 미리 굽는다.
  function queueIdleWarm(builtWorld) {
    const seen = new Set();
    for (const prop of builtWorld.props) {
      const frames = prop.kind === 'reeds' ? 8 : 1;
      const key = `${prop.kind}|${prop.variant}|${prop.lit || 0}`;
      if (seen.has(key)) continue;
      seen.add(key);
      for (let f = 0; f < frames; f++) sprites.prewarm(prop.kind, f, { variant: prop.variant, lit: prop.lit });
    }
    for (let variant = 0; variant < 4; variant++) sprites.prewarm('pboat', 0, { variant });
  }
  let pioWarm = false;
  // v0.22 주인공 외형이 바뀌면(빛탄 단계·진화·별똥별·은하수 등) 새 모습 프레임을 미리 굽기 대기열에 넣는다(바뀌는 순간 한꺼번에 굽지 않게)
  function warmHeroLook(state, look) {
    warmedLook = look;
    const builder = state.experiment === 'builder';
    const variant = state.experiment === 'weaver' ? 2 : 0;
    for (let f = 0; f < 8; f++) {
      for (const moving of [false, true]) {
        for (const flip of [false, true]) {
          if (builder) for (const v of [0, 1]) sprites.prewarm('dodam', f, { moving, flip, variant: v, look });
          else sprites.prewarm('pio', f, { moving, flip, variant, look });
        }
      }
    }
  }

  function queuePioWarm() {
    if (pioWarm) return;
    pioWarm = true;
    for (let f = 0; f < 8; f++) for (const moving of [false, true]) for (const flip of [false, true]) sprites.prewarm('pio', f, { moving, flip });
  }

  function finishFerry(builtWorld) {
    ferryBuild = null;
    queueIdleWarm(builtWorld);
    scenes.ferry = {
      id: 'ferry',
      world: builtWorld,
      ambience: createAmbience(builtWorld, { mote: '#cfe6ee', ash: ['#e8f4f8', '#9fb8c2'] }),
      fx: createFerryFx({ ctx, camera, particles, sprites, world: builtWorld }),
    };
  }
  // 계측: 나루 땅 굽기 단계별 시간(ms). 유휴 프레임에 나눠 구웠는지, 판 시작에 몰아 구웠는지(sync) 함께 남긴다.
  const buildLog = { steps: [], sync: 0 };
  // 밤 장면 고르기: 나루 땅이 아직이면 남은 단계를 지금 끝낸다.
  function sceneFor(id) {
    if (id !== 'ferry') return scenes.orchard;
    if (!scenes.ferry) {
      const t0 = performance.now();
      if (!ferryBuild) ferryBuild = ferryWorldSteps();
      for (;;) {
        const step = ferryBuild.next();
        if (step.done) { finishFerry(step.value); break; }
      }
      buildLog.sync = Math.round((performance.now() - t0) * 10) / 10;
    }
    return scenes.ferry;
  }
  // 유휴 프레임(타이틀·결과 화면): 나루 땅을 한 단계씩 굽는다(판 시작 순간의 긴 프레임을 없앤다).
  function idleBuild() {
    if (scenes.ferry) return;
    if (!ferryBuild) ferryBuild = ferryWorldSteps();
    const t0 = performance.now();
    const step = ferryBuild.next();
    if (step.done) finishFerry(step.value);
    buildLog.steps.push(Math.round((performance.now() - t0) * 10) / 10);
  }
  // 바쁜 정도(0~1): 물결·장날·적 밀집 때 1로 다가가며 비필수 입자·탄 잔상을 옅게 해 적이 묻히지 않게 한다.
  let busy = 0;
  // 한 프레임에 폭발로 쓰러진 적 수. 큰 폭발(수십 마리)에서 처치 섬광·빛이 겹쳐 하얗게 날지 않게 앞의 몇 마리만 온전히 그린다.
  let burstKillsThisFrame = 0;
  let bossShot = false; // 카메라가 보스를 비추는 중(등장 · 처치). 멈춘 채 화면을 가리는 내 무기 그림을 쉬게 한다
  let killHeat = 0; // 방금 쓰러진 수(빨리 식는다). v0.28 진화한 무기 여럿이 1초에 수십 마리를 잡으면 처치 입자를 줄인다
  let pixelRatio = 1;
  let towerX = TITLE_WORLD.lighthouse.x;
  let towerY = TITLE_WORLD.lighthouse.y;
  let cssWidth = 1;
  let cssHeight = 1;
  let clock = 0;
  let mode = 'title';
  const bursts = []; // 등대 폭발 충격파
  const flashes = []; // 짧은 빛(처치·피격)
  const snaps = []; // 끊어지는 실
  const hugs = []; // 되찾기 포옹
  const pillars = []; // 레벨업 빛기둥
  const roars = []; // 보스 포효 파동
  let hurtVignette = 0;
  let bossTint = 0;
  let lastBank = null;
  let ashTurn = 0; // 보스 격파 뒤 어둠이 재로 흩어지는 정도(0→1)
  let ashTimer = 0;
  let fallenAt = -1;
  let villageLitNow = 0;
  let lastStateT = 0; // 이번 프레임 판 시각(엉킴처럼 판 시각과 견주는 그림용)
  let mothFade = 1; // v0.21 숨 고르기 동안 나방 투명도(actSky.mothAlpha)
  // 구간별 렌더 시간(ms, 지수 평균). 성능 점검용으로 stats()에 노출한다.
  const timing = {};
  const timingRaw = {}; // 마지막 프레임의 구간별 원시값(측정 스크립트가 프레임마다 읽는다)
  let mark = 0;
  let v21Ms = 0; // v0.21 새 그림(새 적·전설·봉인·막 하늘)에 쓴 시간을 이번 프레임 동안 더한다(예산 +1ms 확인용)
  let v22Ms = 0; // v0.22 시그니처 그림(머금기·껍데기·우리·외형)에 쓴 시간(3막 렌더 8ms 예산 확인용)
  let lastV22 = 0; // 마지막 프레임의 v22Ms(stats().v22)
  // v0.22 주인공 외형 열쇠(signatureFx.lookKey)와 미리 구운 열쇠(바뀌면 새 모습 프레임을 미리 굽는다)
  let heroLook = '';
  let warmedLook = '';
  function lap(name) {
    const now = performance.now();
    timing[name] = (timing[name] || 0) * 0.95 + (now - mark) * 0.05;
    timingRaw[name] = now - mark;
    mark = now;
  }
  // 깊이 정렬용 그리기 목록(매 프레임 객체를 새로 만들지 않고 재사용)
  const drawPool = [];
  let drawCount = 0;

  function resize(width, height, dpr) {
    cssWidth = width;
    cssHeight = height;
    pixelRatio = Math.min(2, dpr || 1);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    resizeCamera(camera, width, height);
    lighting.resize(canvas.width, canvas.height);
    sprites.setScale(camera.zoom * pixelRatio);
    bossArtScale(camera.zoom * pixelRatio);
  }

  const cineBase = { on: false, x: 0, y: 0 }; // v0.27 연출이 옮기기 전 카메라 자리
  const bossSeen = { kingBurr: null, queenSpider: null, beetle: null }; // 처치 연출이 읽을 마지막 보스(적 목록에서 이미 지워졌을 수 있다)
  function resetEffects() {
    particles.clear();
    bursts.length = 0;
    flashes.length = 0;
    snaps.length = 0;
    hugs.length = 0;
    pillars.length = 0;
    roars.length = 0;
    ashTurn = 0;
    ashTimer = 0;
    fallenAt = -1;
    lastBank = null;
    busy = 0;
    killHeat = 0;
    bossShot = false;
    dawnScene.reset();
    golden.reset();
    festival.reset();
    heron.reset();
    thread.reset();
    graze.reset();
    practiceFx.reset();
    roster.reset();
    bestiary.reset();
    arsenal.reset();
    pickupFx.reset();
    beasts.reset();
    legend.reset();
    seals.reset();
    actSky.reset();
    sig.reset();
    emberFx.reset();
    formFx.reset();
    toolFx.reset();
    stepFx.reset();
    stage.reset();
    cineBase.on = false;
    for (const kind of Object.keys(bossSeen)) bossSeen[kind] = null;
    if (scenes.ferry) scenes.ferry.fx.reset();
    garlandFor = null;
  }

  function setMode(next, state, options = {}) {
    mode = next;
    if (next === 'night' && state) {
      scene = sceneFor(state.night && state.night.id);
      skins = NIGHT_SKINS[scene.id] || NIGHT_SKINS.orchard;
    } else if (next === 'title') {
      scene = scenes.orchard;
      skins = NIGHT_SKINS.orchard;
    }
    resetEffects();
    if (next === 'night' && state) {
      snapCamera(camera, state.player.x, state.player.y - 60, state.world);
      if (scene.fx) scene.fx.setWindows(options.nightWindows ?? 0);
      queuePrewarm(state);
      sprites.resetCounters();
    }
    if (next === 'title') snapCamera(camera, TITLE_WORLD.lighthouse.x, TITLE_WORLD.lighthouse.y - 40, TITLE_WORLD);
  }

  // 판 시작 미리 굽기(v0.12 오너 기기의 한 번뿐인 약 100ms 튐 대응): 이 밤의 적 팔레트 전부(프레임·자세·좌우·피격 흰빛),
  // 줄·길 잃은 주민, 흡수 환호, 사건(장날 춤·손주), 금빛 별·음표. 프레임마다 PREWARM_MS만큼만 굽는다.
  function queuePrewarm(state) {
    sprites.clearQueue();
    for (let f = 0; f < 8; f++) {
      for (const white of [false, true]) {
        sprites.prewarm('moth', f, { skin: skins.moth, white });
        for (const variant of [0, 1, 2]) for (const flip of [false, true]) sprites.prewarm('biter', f, { variant, flip, white, skin: skins.biter });
        for (const variant of [0, 1]) for (const flip of [false, true]) sprites.prewarm('lump', f, { variant, flip, white, skin: skins.lump });
      }
    }
    // v0.21 대장간이 닫힌 판은 2:30에 대장장이 모루가 나온다: 처음 나타나는 순간 그림을 굽느라 멈칫하지 않게 미리 굽는다
    const moruDue = Boolean(state.meta && !state.meta.forge);
    const named = ['bori', state.options && state.options.slot80, 'nuri', moruDue && 'moru'].filter(Boolean);
    const people = [0, 1, 2, 3, 4].map(variant => ({ variant, named: null })).concat(named.map(id => ({ variant: id === 'nuri' ? 2 : 0, named: id })));
    for (let f = 0; f < 8; f++) {
      for (const who of people) {
        for (const flip of [false, true]) {
          sprites.prewarm('villager', f, { ...who, moving: true, lit: true, flip });
          sprites.prewarm('villager', f, { ...who, moving: false, lit: true, flip });
          sprites.prewarm('villager', f, { ...who, moving: false, pose: 'crouch', lit: false, flip });
        }
        sprites.prewarm('villager', f, { ...who, moving: true, lit: true, pose: 'cheer' });
      }
    }
    const event = state.options && state.options.event;
    if (event === 'market') {
      for (let f = 0; f < 8; f++) {
        for (const flip of [false, true]) {
          for (let variant = 0; variant < 5; variant++) sprites.prewarm('villager', f, { variant, moving: false, lit: true, pose: 'cheer', flip });
          sprites.prewarm('villager', f, { variant: 0, named: 'rang', moving: false, lit: true, pose: 'walk', flip });
        }
      }
      for (let variant = 0; variant < 6; variant++) sprites.prewarm('marketPole', 0, { variant });
    }
    if (event === 'grandkids') {
      for (let f = 0; f < 8; f++) {
        for (let variant = 0; variant < 4; variant++) {
          for (const flip of [false, true]) {
            sprites.prewarm('kid', f, { variant, moving: false, pose: 'crouch', lit: false, flip });
            sprites.prewarm('kid', f, { variant, moving: true, lit: true, flip });
            sprites.prewarm('kid', f, { variant, moving: false, lit: true, flip });
            sprites.prewarm('kid', f, { variant, moving: true, pose: 'walk', lit: true, flip });
          }
        }
      }
    }
    sprites.prewarm(() => {
      for (let i = 0; i < 6; i++) for (const tint of ['gold', 'silver', 'warm']) starSprite(tint, i);
      for (const color of ['#e6dcff', '#ffe6a0', '#ffc8e0']) { noteSprite(0, color); noteSprite(1, color); }
      for (const color of ['#ffd45a', '#ffe08a', '#fff0c0', '#ffd27a', '#ffb340', '#ffcf7a', '#ffc94a', '#9ff0dc', '#ffe6a0', '#fff4d0', '#e8ff9a']) glowSprite(color);
    });
    if (scene.id === 'ferry') sprites.prewarm(() => { mistSwirlSprite(); glowSprite('#ffb36a', 32); glowSprite('#cfe4ea'); glowSprite('#bfe6f4'); });
    roster.prewarm(state); // v0.18 캐릭터(도담 몸·설치물, 다올 얼음, 피오 등불)
    bestiary.prewarm(state);
    arsenal.prewarm(state);
    pickupFx.prewarm(state);
    beasts.prewarm(state);
    legend.prewarm(state);
    seals.prewarm(state);
    sig.prewarm(state);
    // v0.27 보스 그림(큰 장이라 한 조각씩): 1막 · 2막 · 3막 순서
    if (state.night && state.night.acts) for (const kind of ['kingBurr', 'queenSpider', 'beetle']) for (const bake of bossArtWarm(kind)) sprites.prewarm(bake);
  }

  // v0.27 보스 사건을 연출(bossStage)로. 처치 자리의 몸은 마지막으로 본 보스 객체의 자세를 그대로 쓴다

  function stageEvent(event, state) {
    const got = state.embers ? state.embers.got : 0;
    if (event.type === 'midbossKilled') {
      const kind = event.kind === 'queenSpider' ? 'queenSpider' : 'kingBurr';
      const ref = bossSeen[kind] || { x: event.x, y: event.y, radius: BA_R[kind] };
      ref.x = event.x ?? ref.x;
      ref.y = event.y ?? ref.y;
      stage.death(kind, ref, got);
      return true;
    }
    if (event.type === 'bossDefeated' && state.boss && state.boss.type === 'beetle') {
      stage.death('beetle', state.boss, got);
      ashTimer = 6;
      return true;
    }
    if (event.type === 'bossLeap' || event.type === 'bossLeapUp' || event.type === 'bossSlam') {
      stage.leap(event);
      return true;
    }
    // 등장 연출이 이미 울려 퍼졌으면 같은 연출을 또 하지 않는다
    if (event.type === 'bossRoar' && state.boss && stage.hasLanded(state.boss)) return true;
    // 등장 연출이 도는(또는 기다리는) 보스: 땅울림 · 먼지는 연출이 맡는다
    if ((event.type === 'bossArrive' && state.boss && stage.cue(state.boss)) || (event.type === 'midbossSpawn' && state.director.midboss && stage.cue(state.director.midboss))) return true;
    return false;
  }
  function bossSeenUpdate(state) {
    const mb = state.director ? state.director.midboss : null;
    if (mb && !mb.dead && mb.kind in bossSeen) bossSeen[mb.kind] = mb;
    if (state.boss && state.boss.type === 'beetle') bossSeen.beetle = state.boss;
  }

  // ── 사건 → 연출 ──
  function handleEvent(event, state) {
    const p = particles;
    if (state && stageEvent(event, state)) return; // v0.27 보스 처치 · 등장
    if (stepFx.handle(event)) return; // v0.27 단계 규칙(돌풍 · 별똥별)
    if (state && (emberFx.handle(event, state) || formFx.handle(event, state) || toolFx.handle(event, state))) return; // v0.27 불씨 능력 · 둘째 진화(그 모듈만 쓰는 사건)
    if (state && sig.handle(event, state)) return; // v0.22 머금기·껍데기·우리·성난 보스(evolved는 기록만 하고 golden이 이어 받는다)
    if (state && (golden.handle(event, state) || festival.handle(event, state))) return;
    // 나루: 해오라기(보스 사건·내리꽂기·안개 숨)와 장소 사건(배다리 풀림·서성임)
    if (state && (heron.handle(event, state) || (scene.fx && scene.fx.handle(event, state)))) return;
    // v0.14 실험 사건. 새 동작 금빛(goldMove)은 기존 금빛 귀환 연출(빛기둥·섬광)을 피오 자리에 재사용한다.
    if (event.type === 'goldMove') {
      if (state) golden.handle({ type: 'goldReturn', x: state.player.x, y: state.player.y + 76, tier: 'gold', soft: true }, state);
      return;
    }
    if (state && (practiceFx.handle(event, state) || thread.handle(event, state) || graze.handle(event, state) || roster.handle(event, state)
      || actSky.handle(event, state) || seals.handle(event, state) || beasts.handle(event, state) || legend.handle(event, state)
      || bestiary.handle(event, state) || arsenal.handle(event, state) || pickupFx.handle(event, state))) return;
    // v0.16 탄막 폭주: 새로 켜지면 "탄막 ×2!", 이어 붙으면 "+3초"(피오 머리 위, 실험 색)
    if (event.type === 'overdrive') {
      const tint = state && state.experiment === 'graze' ? '#ffc070' : '#8ff5e4';
      if (event.fresh) {
        p.spawn({ kind: 'text', text: '탄막 ×2', x: insideX(event.x, event.y - 62), y: event.y - 62, vy: -26, size: 24, life: 1.3, color: tint, additive: false });
        p.burst(event.x, event.y - 20, 16, { kind: 'spark', color: tint, speed: 220, life: 0.45, size: 2.4 });
      } else {
        p.spawn({ kind: 'text', text: `+${event.add}초`, x: insideX(event.x + 26, event.y - 54), y: event.y - 54, vy: -30, size: 16, life: 0.9, color: tint, additive: false });
      }
      return;
    }
    switch (event.type) {
      case 'shot':
        p.spawn({ kind: 'glow', x: event.x + 8, y: event.y - 20, size: 9, life: 0.08, color: '#ffe8a8' });
        break;
      case 'shotHit':
        p.burst(event.x, event.y, 3, { kind: 'spark', color: event.from === 'cannon' ? '#ffb45a' : '#fff0c0', speed: 140, life: 0.18, size: 2.2 });
        break;
      case 'enemyKilled':
        killBurst(event);
        break;
      case 'villagerJoined': {
        // 합류: 꺼져 있던 등불에 불이 붙는다(점화 섬광 + 고리 + 불티)
        p.spawn({ kind: 'glow', x: event.x + 8, y: event.y - 16, size: 26, life: 0.35, color: '#fff0c0' });
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 14, size: 6, endSize: 36, life: 0.45, color: '#ffe08a', width: 3 });
        p.burst(event.x + 8, event.y - 16, 10, { kind: 'spark', color: '#ffd27a', speed: 110, life: 0.4, size: 2, gravity: -60 });
        flashes.push({ x: event.x, y: event.y - 6, r: 70, life: 0.3, max: 0.3 });
        break;
      }
      case 'villagerRecovered':
        hugs.push({ x: event.x, y: event.y, t: 0 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 14, size: 40, endSize: 8, life: 0.4, color: '#ffd0a0', width: 3 });
        for (let i = 0; i < 5; i++) p.spawn({ kind: 'text', text: '♥', x: event.x + (i - 2) * 7, y: event.y - 30, vy: -36 - i * 4, size: 10 + (i % 2) * 3, life: 0.9, color: '#ff9ab0', delay: 0.15 + i * 0.05, additive: false });
        flashes.push({ x: event.x, y: event.y - 6, r: 90, life: 0.4, max: 0.4 });
        break;
      case 'villagerDropped': {
        // 끊어지는 실: 앞사람(또는 피오)과 떨어진 주민 사이
        const anchor = state.line.length ? state.line[state.line.length - 1] : state.player;
        snaps.push({ ax: anchor.x, ay: anchor.y - 10, bx: event.x, by: event.y - 10, t: 0 });
        p.burst((anchor.x + event.x) / 2, (anchor.y + event.y) / 2 - 10, 10, { kind: 'spark', color: '#ffc6a0', speed: 120, life: 0.35, size: 1.8 });
        addTrauma(camera, 0.2);
        break;
      }
      case 'bankStart':
        lastBank = { at: clock, count: event.count };
        break;
      case 'absorb': {
        const lh = state.lighthouse;
        p.spawn({ kind: 'glow', x: lh.x, y: lh.y - 116, size: 26 + event.index * 2.5, life: 0.28, color: '#fff0c0' });
        p.spawn({ kind: 'ring', x: lh.x, y: lh.y - 116, size: 10, endSize: 46 + event.index * 3, life: 0.35, color: event.named ? '#ffb0d0' : '#ffe08a', width: 2.5 });
        p.burst(lh.x, lh.y - 116, 6, { kind: 'spark', color: '#fff0c0', speed: 160, life: 0.3, size: 1.8 });
        break;
      }
      case 'burst':
        homecomingBurst(event, state);
        break;
      case 'flare': {
        // v0.26 등대 불길: 끌기 반경에서 불 쪽으로 좁혀 드는 고리(빛이 부른다). 등롱은 작게.
        if (!event.count) break;
        const lamp = event.source === 'lantern';
        const fy = event.ty ?? event.y;
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: event.r, endSize: lamp ? 16 : 60, life: lamp ? 0.5 : 0.75, color: '#ffc060', width: lamp ? 3 : 5 });
        p.spawn({ kind: 'glow', x: event.x, y: fy, size: lamp ? 40 : 90, life: lamp ? 0.5 : 0.9, color: '#ffb050' });
        break;
      }
      // 빛 숫자는 맡기기 배너(UI)가 보여 준다. 캔버스에는 따로 띄우지 않는다.
      case 'hurtPulse':
        // 맞은 순간 등불이 번쩍이며 주변 적을 밀어낸다(연속 피격 방지의 시각 신호)
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 14, size: 12, endSize: event.r, life: 0.32, color: '#fff2c4', width: 5 });
        p.spawn({ kind: 'glow', x: event.x, y: event.y - 14, size: 50, life: 0.2, color: '#ffe8a8' });
        break;
      case 'hazardFizzle':
        // 예고 중에 재덩이를 쓰러뜨리면 내려찍기가 연기처럼 흩어진다
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 30, endSize: 8, life: 0.3, color: '#c9b8b0', width: 3 });
        p.burst(event.x, event.y, 10, { kind: 'smoke', color: 'rgba(70,60,62,0.45)', speed: 60, life: 0.6, size: 8, endSize: 16, additive: false, gravity: -30 });
        break;
      case 'levelUp': {
        const pl = state.player;
        pillars.push({ t: 0 });
        p.spawn({ kind: 'ring', x: pl.x, y: pl.y - 4, size: 10, endSize: 80, life: 0.6, color: '#9ff0dc', width: 4 });
        p.burst(pl.x, pl.y - 20, 18, { kind: 'glow', color: '#bff8e8', speed: 90, life: 0.9, size: 5, gravity: -120, drag: 1.5 });
        break;
      }
      case 'playerHit':
        hurtVignette = 1;
        addTrauma(camera, 0.42);
        p.burst(event.x, event.y - 16, 14, { kind: 'spark', color: '#ff6a7a', speed: 200, life: 0.35, size: 2.4 });
        break;
      case 'heal':
        p.burst(event.x, event.y - 24, 6, { kind: 'text', text: '♥', color: '#ff8aa0', speed: 50, life: 0.8, size: 10, gravity: -60, additive: false });
        break;
      case 'actChange':
        // v0.21 막이 바뀌는 순간: 새 막 하늘빛으로 화면이 한 번 옅게 물든다(2막 달빛 · 3막 새벽빛). 하늘은 actSky가 2.5초 동안 섞는다.
        if (event.act === 2 || event.act === 3) addFlash(camera, 0.16, event.act === 3 ? '#ffb48a' : '#a8c0ff');
        break;
      case 'revive':
        // v0.21 일어서기: 꺼지던 등불이 다시 타오르며 둘레를 밀어내는 금빛 고리 두 겹 + 하트 둘이 떠오른다
        addFlash(camera, 0.45, '#fff4d0');
        addTrauma(camera, 0.4);
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 14, size: 14, endSize: 170, life: 0.6, color: '#ffe08a', width: 8 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 14, size: 10, endSize: 120, life: 0.5, color: '#fff4d0', width: 4, delay: 0.08 });
        p.burst(event.x, event.y - 20, 34, { kind: 'spark', color: '#ffd27a', speed: 340, life: 0.6, size: 2.6 });
        p.burst(event.x, event.y - 20, 12, { kind: 'glow', color: '#fff0c0', speed: 120, life: 0.9, size: 5, gravity: -90, drag: 1.5 });
        for (let i = 0; i < 2; i++) p.spawn({ kind: 'text', text: '♥', x: event.x + (i ? 9 : -9), y: event.y - 40, vy: -44, size: 15, life: 1.1, color: '#ff8aa0', delay: 0.1 + i * 0.12, additive: false });
        flashes.push({ x: event.x, y: event.y - 6, r: 170, life: 0.6, max: 0.6 });
        pillars.push({ t: 0 });
        // 캔버스 글자는 작가 확정본(GROWTH_COPY.reviveFlash)만 쓴다
        if (typeof GROWTH_COPY.reviveFlash === 'string' && GROWTH_COPY.reviveFlash) p.spawn({ kind: 'text', text: GROWTH_COPY.reviveFlash, x: insideX(event.x, event.y - 72), y: event.y - 72, vy: -26, size: 24, life: 1.3, color: '#ffe08a', additive: false });
        break;
      case 'hazardImpact':
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: event.r * 0.4, endSize: event.r * 1.15, life: 0.4, color: event.kind === 'ash' ? '#ff8a4a' : '#ff6a5a', width: 5 });
        p.burst(event.x, event.y, 14, { kind: 'smoke', color: 'rgba(40,30,30,0.5)', speed: 120, life: 0.6, size: 10, endSize: 18, additive: false });
        p.burst(event.x, event.y - 4, 10, { kind: 'shard', color: '#5a5054', speed: 180, life: 0.6, size: 3, gravity: 380, spin: 8, additive: false });
        addTrauma(camera, 0.3);
        break;
      case 'biterDash':
        p.burst(event.x, event.y - 6, 6, { kind: 'smoke', color: 'rgba(40,10,50,0.5)', speed: 50, life: 0.4, size: 6, endSize: 12, additive: false });
        break;
      case 'bossArrive':
        addTrauma(camera, 0.8);
        p.burst(event.x, event.y, 30, { kind: 'smoke', color: 'rgba(50,36,40,0.55)', speed: 200, life: 0.9, size: 12, endSize: 26, additive: false });
        break;
      case 'bossRoar':
        addTrauma(camera, 0.7);
        addFlash(camera, 0.18, '#ff8a5a');
        for (let i = 0; i < 3; i++) roars.push({ x: event.x, y: event.y - 50, t: -i * 0.14, max: 0.9 });
        p.burst(event.x, event.y - 50, 26, { kind: 'shard', color: '#4a4044', speed: 260, life: 0.9, size: 2.6, gravity: 120, spin: 10, additive: false });
        break;
      case 'bossPhase2':
        addTrauma(camera, 0.8);
        addFlash(camera, 0.35, '#ff5a2a');
        for (let i = 0; i < 4; i++) roars.push({ x: event.x, y: event.y - 50, t: -i * 0.12, max: 1, red: true });
        p.burst(event.x, event.y - 50, 50, { kind: 'spark', color: '#ff7a3a', speed: 360, life: 0.7, size: 2.8 });
        break;
      case 'bossCharge':
        p.burst(event.x, event.y, 12, { kind: 'smoke', color: 'rgba(60,46,44,0.5)', speed: 120, life: 0.6, size: 10, endSize: 22, additive: false });
        break;
      case 'bossStun':
        // 위쪽은 HUD·팁 자리라서 기절 문구는 보스 발밑에 띄운다.
        p.spawn({ kind: 'text', text: '기절', x: insideX(event.x, event.y + 46), y: event.y + 46, size: 22, life: 1.6, color: '#ffe08a', additive: false });
        addTrauma(camera, 0.9);
        addFlash(camera, 0.35, '#ffe0a0');
        p.burst(event.stoneX, event.stoneY - 20, 26, { kind: 'shard', color: '#9a9c94', speed: 280, life: 0.8, size: 3.5, gravity: 420, spin: 9, additive: false });
        p.burst(event.x, event.y - 50, 34, { kind: 'spark', color: '#ffd27a', speed: 340, life: 0.5, size: 2.6 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 40, size: 20, endSize: 140, life: 0.5, color: '#ffd27a', width: 6 });
        break;
      case 'bossHit':
        p.burst(event.x, event.y - 40, 4, { kind: 'spark', color: '#ffd8a0', speed: 160, life: 0.25, size: 2 });
        break;
      case 'bossDefeated':
        addTrauma(camera, 1);
        addFlash(camera, 0.95, '#fff4d0');
        bursts.push({ x: event.x, y: event.y + 20, radius: 760, t: 0, dur: 1.4, tier: 3, echo: false, count: 12, boss: true });
        p.burst(event.x, event.y - 50, 110, { kind: 'spark', color: '#ffd27a', speed: 560, life: 1, size: 3.2 });
        if (!(state && state.boss && state.boss.type === 'heron')) {
          // 해오라기는 깃털·안개로 흩어진다(heronArt). 잿빛 조각·연기는 장수풍뎅이만.
          p.burst(event.x, event.y - 50, 90, { kind: 'shard', color: '#6a6266', speed: 380, life: 1.6, size: 3.4, gravity: 70, spin: 7, drag: 1.6, additive: false });
          p.burst(event.x, event.y - 40, 26, { kind: 'smoke', color: 'rgba(70,60,62,0.5)', speed: 160, life: 1.4, size: 18, endSize: 40, additive: false, gravity: -20 });
        }
        ashTimer = 6;
        break;
      case 'nuriFreed':
        p.burst(event.x, event.y - 50, 16, { kind: 'shard', color: '#7a4a30', speed: 200, life: 0.8, size: 3, gravity: 380, spin: 10, additive: false });
        p.burst(event.x, event.y - 30, 24, { kind: 'glow', color: '#ffb0c8', speed: 130, life: 1, size: 7, gravity: -50 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 30, size: 10, endSize: 70, life: 0.6, color: '#ffc0d8', width: 3 });
        break;
      case 'dawn':
        p.clearTexts?.();
        // v0.27 되찾은 불씨 셋이 먼저 등대로 돌아가고, 다 들어가면 하늘이 밝아진다(아래 update의 새벽 시작)
        stage.goHome(event.x, event.y - 116);
        if (!stage.homing()) startDawn(state);
        break;
      case 'dawnTeaser':
        // 새벽 끝 예고: 과수원은 강 건너 안개 나루 실루엣, 나루는 먼 언덕(새벽 언덕) 위 불빛 하나.
        dawnScene.teaser(clock, (event.night || scene.id) === 'ferry' ? 'hill' : 'ferry');
        break;
      case 'fallen':
        fallenAt = clock;
        addTrauma(camera, 0.5);
        break;
      default:
        break;
    }
  }

  function startDawn(state) {
    addFlash(camera, 0.7, '#ffe8c0');
    dawnScene.start(clock, state);
    if (scene.fx) scene.fx.startDawn(state);
  }

  // 처치 연출: 종류마다 다르게(나방=재 가루와 불티, 꼬리물이=자홍 그림자 연기, 재덩이=돌 파편과 큰 불씨)
  function killBurst(event) {
    const p = particles;
    const x = event.x;
    const y = event.y;
    // 물결·장날처럼 바쁠 때는 처치 입자를 줄여 살아 있는 적이 묻히지 않게 한다.
    killHeat += 1;
    const q = busy > 0.5 || killHeat > 5 ? 0.55 : 1;
    const n = count => Math.max(1, Math.round(count * q));
    if (event.cause === 'dissolve') {
      p.burst(x, y - 12, 5, { kind: 'shard', color: '#7a7076', speed: 50, life: 1.1, size: 2, gravity: 30, spin: 5, drag: 1.5, additive: false });
      p.burst(x, y - 12, 3, { kind: 'dot', color: '#ffb45a', speed: 40, life: 0.8, size: 1.4, gravity: -40 });
      return;
    }
    // 실험 동작(올가미·떼기·불씨 고리)으로 한꺼번에 쓰러지는 적은 등대 폭발처럼 앞의 10마리만 온전히 그린다.
    const experimentKill = thread.killCauses.has(event.cause) || graze.killCauses.has(event.cause) || roster.killCauses.has(event.cause)
      || bestiary.killCauses.has(event.cause) || arsenal.killCauses.has(event.cause) || legend.killCauses.has(event.cause) || formFx.killCauses.has(event.cause) || (state && state.draft && (KIT_CAUSE_WEAPON[event.cause] || KIT_ELEMENT_BY_ID[event.cause] || String(event.cause).startsWith('el:')));
    const flareKill = event.cause === 'flare' || event.cause === 'lantern';
    if (((event.cause === 'burst' || flareKill || experimentKill) && ++burstKillsThisFrame > 10) || (killHeat > 10 && event.kind === 'moth')) {
      // 폭발 자체가 큰 연출이므로 11번째부터는 재 조각과 불티 몇 개만(섬광·빛 없음).
      p.burst(x, y - 16, 3, { kind: 'shard', color: '#8a8086', speed: 90, life: 0.8, size: 2.2, gravity: 60, spin: 9, drag: 2.2, additive: false });
      p.burst(x, y - 16, 2, { kind: 'spark', color: '#ffb45a', speed: 150, life: 0.3, size: 2 });
      return;
    }
    if (experimentKill && burstKillsThisFrame <= 24) { thread.onKill(event); graze.onKill(event); roster.onKill(event); bestiary.onKill(event); arsenal.onKill(event); }
    if (event.kind === 'moth') {
      // 물안개 나방(나루)은 재 대신 물빛 가루로 흩어진다(과수원은 v0.12 그대로).
      const mist = skins.moth === 'mist';
      p.burst(x, y - 18, n(7), { kind: 'shard', color: mist ? '#9fb6be' : '#8a8086', speed: 110, life: 0.9, size: 2.2, gravity: 60, spin: 9, drag: 2.2, additive: false });
      p.burst(x, y - 18, n(7), { kind: 'spark', color: mist ? '#bff4f0' : '#ffb45a', speed: 170, life: 0.35, size: 2.2 });
      p.burst(x, y - 18, n(3), { kind: 'dot', color: mist ? '#e0fbf8' : '#ffd090', speed: 40, life: 0.9, size: 1.5, gravity: -50 });
      p.spawn({ kind: 'glow', x, y: y - 18, size: 22, life: 0.2, color: mist ? '#9fe8e6' : '#ffcf7a' });
      if (flashes.length < 12) flashes.push({ x, y, r: q < 1 ? 32 : 44, life: 0.14, max: 0.14 });
    } else if (event.kind === 'biter') {
      p.burst(x, y - 10, n(8), { kind: 'smoke', color: 'rgba(50,14,60,0.55)', speed: 70, life: 0.7, size: 7, endSize: 15, additive: false, gravity: -30 });
      p.burst(x, y - 10, n(12), { kind: 'spark', color: '#ff7ae8', speed: 220, life: 0.35, size: 2.2 });
      p.burst(x, y - 10, n(5), { kind: 'shard', color: '#2a1238', speed: 160, life: 0.6, size: 2.6, gravity: 300, spin: 10, additive: false });
      p.spawn({ kind: 'glow', x, y: y - 10, size: 30, life: 0.22, color: '#ff9ae8' });
      flashes.push({ x, y, r: 60, life: 0.16, max: 0.16 });
    } else {
      p.burst(x, y - 22, 14, { kind: 'shard', color: '#4a4246', speed: 240, life: 0.9, size: 4, gravity: 420, spin: 8, additive: false });
      p.burst(x, y - 22, 18, { kind: 'spark', color: '#ff9a3c', speed: 260, life: 0.5, size: 2.8 });
      p.burst(x, y - 20, 6, { kind: 'smoke', color: 'rgba(40,32,34,0.55)', speed: 60, life: 0.9, size: 14, endSize: 26, additive: false, gravity: -20 });
      p.spawn({ kind: 'glow', x, y: y - 20, size: 50, life: 0.26, color: '#ffb45a' });
      flashes.push({ x, y, r: 100, life: 0.2, max: 0.2 });
      addTrauma(camera, 0.16);
    }
  }

  // 귀환 폭발: 맡긴 인원에 따라 3단계(1~3 / 4~7 / 8+)
  // 떠오르는 숫자가 화면 가장자리에서 잘리지 않게 x를 화면 안쪽으로 당긴다(월드 좌표로 되돌려 준다).
  function insideX(x, y, margin = 60) {
    const s = worldToScreen(camera, x, y);
    const clamped = Math.min(cssWidth - margin, Math.max(margin, s.x));
    return x + (clamped - s.x) / camera.zoom;
  }

  function homecomingBurst(event, state) {
    const p = particles;
    const gold = Boolean(event.gold) && !event.echo;
    const tier = event.echo ? 0 : event.count >= 8 ? 3 : event.count >= 4 ? 2 : 1;
    bursts.push({ x: event.x, y: event.y, radius: event.radius, t: 0, dur: gold ? 1.3 : tier === 3 ? 1.2 : 0.9, tier: gold ? 3 : tier, echo: event.echo, count: event.count, seed: Math.random() * TAU, gold });
    const lampY = event.y - 116;
    if (gold) {
      // 금빛 귀환: 섬광·흔들림·빛기둥은 golden.js(goldReturn)가 먼저 띄웠다. 여기서는 금빛 충격파 입자와 내려앉는 금 꽃잎.
      p.burst(event.x, event.y - 30, 64, { kind: 'spark', color: '#ffd45a', speed: 780, life: 0.85, size: 3.4 });
      p.burst(event.x, event.y - 30, 8, { kind: 'glow', color: '#ffb340', speed: 420, life: 1.1, size: 10 });
      p.burst(event.x, event.y - 60, 24, { kind: 'glow', color: '#ffd27a', speed: 320, life: 2, size: 4.5, drag: 2.4, gravity: 20 });
    } else if (tier === 0) {
      addTrauma(camera, 0.3);
      addFlash(camera, 0.18, '#c8fff0');
      p.burst(event.x, event.y - 30, 20, { kind: 'spark', color: '#9ff0dc', speed: 360, life: 0.5, size: 2.4 });
    } else if (tier === 1) {
      addTrauma(camera, 0.45);
      addFlash(camera, 0.35, '#fff4d0');
      p.burst(event.x, event.y - 30, 34, { kind: 'spark', color: '#ffe08a', speed: 420, life: 0.55, size: 2.8 });
      p.burst(event.x, lampY, 10, { kind: 'glow', color: '#fff0c0', speed: 160, life: 0.6, size: 7 });
    } else if (tier === 2) {
      addTrauma(camera, 0.7);
      addFlash(camera, 0.55, '#fff4d0');
      p.burst(event.x, event.y - 30, 70, { kind: 'spark', color: '#ffe08a', speed: 560, life: 0.65, size: 3 });
      p.burst(event.x, event.y - 30, 24, { kind: 'glow', color: '#9ff0dc', speed: 300, life: 0.9, size: 9 });
      p.burst(event.x, lampY, 16, { kind: 'glow', color: '#fff0c0', speed: 220, life: 0.8, size: 8, gravity: -40 });
    } else {
      addTrauma(camera, 1);
      addFlash(camera, 0.85, '#fffbe8');
      p.burst(event.x, event.y - 30, 120, { kind: 'spark', color: '#ffe08a', speed: 720, life: 0.8, size: 3.2 });
      p.burst(event.x, event.y - 30, 36, { kind: 'glow', color: '#9ff0dc', speed: 380, life: 1.1, size: 11 });
      // 빛 꽃잎이 천천히 내려앉는다
      p.burst(event.x, event.y - 60, 40, { kind: 'glow', color: '#ffe6a0', speed: 300, life: 1.8, size: 4, drag: 2.4, gravity: 20 });
    }
    // v0.26: 불길로 끌려 탈 나방(pulled)까지 더한 수. 끌기는 1.6초 안에 거의 다 탄다
    const total = (event.kills || 0) + (event.pulled || 0);
    if (total >= 3) p.spawn({ kind: 'text', text: `×${total}`, x: insideX(event.x, event.y - 166), y: event.y - 166, size: 24 + Math.min(22, total / 3) + tier * 2 + (gold ? 4 : 0), life: gold ? 1.8 : 1.5, color: gold ? '#ffd45a' : '#fff2c4', additive: false });
  }

  // ── 그리기 목록 ──
  function pushDraw(y, type, ref, a = 0, b = 0) {
    let item = drawPool[drawCount];
    if (!item) {
      item = { y: 0, type: 0, ref: null, a: 0, b: 0 };
      drawPool[drawCount] = item;
    }
    item.y = y;
    item.type = type;
    item.ref = ref;
    item.a = a;
    item.b = b;
    drawCount++;
  }

  function collectDrawables(state, villageLit, options) {
    drawCount = 0;
    const viewPad = 120;
    const fx = scene.fx;
    for (const prop of scene.world.props) {
      if (!isOnScreen(camera, prop.x, prop.y - 30, viewPad)) continue;
      pushDraw(prop.y, 1, prop, prop.kind === 'house' ? clamp(villageLit - prop.variant * 4, 0, 4) : prop.kind === 'fhouse' && fx ? fx.houseLit(prop, state) : 0);
    }
    pushDraw(towerY + 2, 2, null);
    if (mode === 'title') {
      for (const villager of options.villagers || []) if (!villager.unknown) pushDraw(villager.y, 9, villager);
      return;
    }
    if (!state) return;
    for (const stone of state.stones) pushDraw(stone.y, 3, stone);
    for (const villager of state.lost) {
      if (!isOnScreen(camera, villager.x, villager.y, 60)) continue;
      pushDraw(villager.y, 4, villager);
    }
    for (const villager of state.line) pushDraw(villager.y, 5, villager);
    const lighthouse = state.lighthouse;
    if (lighthouse.absorbing.length && lastBank) {
      for (const villager of lighthouse.absorbing) {
        const pos = absorbPosition(villager, lighthouse);
        pushDraw(pos.y + 200, 6, villager, pos.k);
      }
    }
    pushDraw(state.player.y, 7, state.player);
    for (const enemy of state.enemies) {
      // v0.21 막 보스는 몸·다리가 커서(v0.27 다리 끝 ±155, 배 위로 200) 가장자리에서 툭 나타나지 않게 넉넉히 본다
      if (!isOnScreen(camera, enemy.x, enemy.y, enemy.midboss ? 260 : 50)) continue;
      pushDraw(enemy.y, 8, enemy);
    }
    const boss = state.boss;
    // 해오라기는 땅에 있을 때(젖어 기절·부리 박힘·쓰러져 퇴장 시작)만 깊이 정렬, 날 때는 인물 위에 따로 그린다.
    if (boss && (boss.state !== 'dead' || boss.type === 'heron')) pushDraw(boss.y, 10, boss);
    festival.collect(pushDraw, state);
    roster.collect(pushDraw, state); // v0.18 도담 포탑·토템(type 13)
    bestiary.collect(pushBestiary, state); // v0.19 type 14
    arsenal.collect(pushArsenal, state); // v0.19 type 15
    pickupFx.collect(pushPickup, state); // v0.19 type 16
    legend.collect(pushLegend, state); // v0.21 type 17(불꽃 요새)
    if (state.result === 'dawn' || state.phase === 'dawn') dawnScene.collect(pushDraw, clock);
  }

  // 흡수: 맡긴 순서대로 한 명씩 아치를 그리며 등불실로 날아든다(도착 시각 = 흡수 사건 시각).
  const absorbPos = { x: 0, y: 0, k: 0 };
  const dropAt = { x: 0, y: 0 }; // v0.22 쏟아지는 사람의 그릴 자리 차이(signatureFx.dropOffset)

  function absorbPosition(villager, lighthouse) {
    const index = villager.absorbIndex || 0;
    const arrive = 0.05 + 0.12 * index;
    const fly = clamp(arrive, 0.14, 0.42);
    const k = easeOutCubic(clamp((clock - lastBank.at - (arrive - fly)) / fly, 0, 1));
    const tx = lighthouse.x;
    const ty = lighthouse.y - 104;
    absorbPos.x = villager.absorbFromX + (tx - villager.absorbFromX) * k;
    absorbPos.y = villager.absorbFromY + (ty - villager.absorbFromY) * k - Math.sin(k * Math.PI) * 40;
    absorbPos.k = k;
    return absorbPos;
  }

  function drawItem(item, state) {
    const ref = item.ref;
    switch (item.type) {
      case 1:
        if (ref.kind === 'house' || ref.kind === 'fhouse') sprites.draw(ctx, ref.kind, ref.x, ref.y, { variant: ref.variant, lit: item.a });
        // 갈대는 바람에 살랑인다(포기마다 위상이 다르다).
        else if (ref.kind === 'reeds') sprites.draw(ctx, 'reeds', ref.x, ref.y, { variant: ref.variant, time: clock * 0.35 + ref.x * 0.013 });
        else sprites.draw(ctx, ref.kind, ref.x, ref.y, { variant: ref.variant, lit: ref.lit });
        break;
      case 2: {
        const night = state && mode === 'night';
        sprites.draw(ctx, 'tower', towerX + (night ? bestiary.towerShake() : 0), towerY + 2);
        if (night) {
          golden.drawTowerExtras(state);
          bestiary.drawTowerExtras(state); // v0.19 갉힌 자국·위험할 때 어두워지는 등실
        }
        break;
      }
      case 3:
        sprites.draw(ctx, 'stone', ref.x + (ref.crack ? Math.sin(clock * 60) * 2 : 0), ref.y, { variant: ref.broken ? 2 : ref.hits ? 1 : 0 });
        break;
      case 4: {
        // v0.21 부엉이 둥지(채 간 것을 내려놓은 자리)와 땅에 떨어진 봉인 상자
        if (ref.nest) {
          seals.drawNest(ref, state);
          break;
        }
        if (ref.seal) {
          seals.drawGround(ref, state);
          break;
        }
        if (ref.kid) {
          // 손주: 0.75배 아이 스프라이트. 길을 잃으면 웅크려 깜빡이고, 172초 뒤에는 등대로 걸어간다.
          const walking = ref.status === 'homing' || ref.status === 'hiding';
          sprites.draw(ctx, 'kid', ref.x, ref.y, {
            time: clock * (walking ? 1.8 : 1.1) + ref.id * 0.37, moving: walking, variant: ref.variant, pose: walking ? 'walk' : 'crouch',
            lit: ref.status === 'homing', flip: walking ? ref.facing < 0 : (ref.id % 2) === 1, scale: 0.75,
          });
          break;
        }
        if (ref.dancing) {
          // 장날 춤: 박자에 맞춰 통통 뛰고 방향을 바꾼다. 랑은 제자리에서 북을 친다.
          const beat = clock * 2.2 + ref.id * 0.5;
          const hop = Math.abs(Math.sin(beat * Math.PI)) * 5;
          const drummer = ref.named === 'rang';
          sprites.draw(ctx, 'villager', ref.x, ref.y - hop, {
            time: clock * 1.4 + ref.id * 0.37, moving: false, variant: ref.variant, named: ref.named,
            pose: drummer ? 'walk' : 'cheer', lit: true, flip: drummer ? ref.facing < 0 : Math.floor(beat) % 2 === 1,
          });
          break;
        }
        const crouched = ref.status !== 'hiding';
        if (ref.captive && sig.dropOffset(ref, dropAt)) {
          // v0.22 우리에서 쏟아지는 중: 포물선 위에서 팔을 들고 날아 내려앉는다
          sprites.draw(ctx, 'villager', ref.x + dropAt.x, ref.y + dropAt.y, { time: clock + ref.id * 0.37, moving: false, variant: ref.variant, named: ref.named, pose: 'cheer', lit: false, flip: ref.facing < 0 });
          break;
        }
        sprites.draw(ctx, 'villager', ref.x, ref.y, {
          time: clock * (crouched ? 1 : 1.6) + ref.id * 0.37, moving: !crouched, variant: ref.variant, named: ref.named,
          pose: crouched ? 'crouch' : 'walk', lit: false, flip: crouched ? (ref.id % 2) === 1 : ref.facing < 0,
        });
        break;
      }
      case 5:
        if (ref.seal) {
          seals.drawLine(ref, state); // v0.21 줄에 선 봉인 상자
          break;
        }
        sprites.draw(ctx, ref.kid ? 'kid' : 'villager', ref.x, ref.y, {
          time: clock + ref.id * 0.37, moving: ref.moving || state.player.moving, variant: ref.variant, named: ref.named, lit: true, flip: ref.facing < 0, scale: ref.kid ? 0.75 : 1,
        });
        break;
      case 6: {
        const pos = absorbPosition(ref, state.lighthouse);
        if (ref.seal) {
          seals.drawAbsorb(ref, pos.x, pos.y, pos.k); // v0.21 맡긴 봉인 상자가 등대로 빨려 든다
          break;
        }
        if (Math.random() < 0.8) particles.spawn({ kind: 'glow', x: pos.x, y: pos.y - 12, size: 7, life: 0.35, color: ref.named || ref.captive ? '#ffc0d8' : ref.kid ? '#ffc8a0' : '#ffe6a0' });
        if (ref.kid) sprites.draw(ctx, 'kid', pos.x, pos.y, { time: clock, moving: true, variant: ref.variant, lit: true, scale: (1 - pos.k * 0.55) * 0.75 });
        else sprites.draw(ctx, 'villager', pos.x, pos.y, { time: clock, moving: true, variant: ref.variant, named: ref.named, lit: true, scale: 1 - pos.k * 0.55, pose: 'cheer' });
        break;
      }
      case 7: {
        const player = ref;
        const down = state.phase === 'fallen' || state.result === 'fallen';
        const blink = !down && player.inv > 0 && Math.floor(clock * 18) % 2 === 0;
        if (state.experiment === 'builder') {
          // v0.18 도담(설치 캐릭터): 피오 대신 대장장이 도담을 그린다(같은 자리·방향·무적 깜빡임)
          roster.drawHero(player, state, blink ? 0.45 : 1, down, heroLook, sig.heroGlow());
          break;
        }
        // variant 1 = 잔칫상 목도리(보리의 금빛 선물)를 두른 피오
        const weaverLook = state.experiment === 'weaver' ? 2 : 0; // v0.17 다올: 보라 망토
        if (!down && weaverLook) drawBarrier(player);
        // v0.19 피오·다올 몸짓: 걷는 쪽으로 기울고 딛을 때 눌리며, 서 있으면 숨을 쉰다(rosterFx.drawRunner, 그림은 같은 'pio')
        // v0.22 외형 열쇠(무기마다 큰 모습: 등불 지팡이·별 모자·별빛 망토·달무리 머리띠)와 진화 번쩍임(0.5초 흰빛)
        roster.drawRunner(player, state, blink ? 0.45 : 1, down, (player.guard && !down ? 1 : 0) + weaverLook, clock, heroLook, sig.heroGlow());
        if (!down) drawOverdriveRing(state, player);
        break;
      }
      case 8:
        drawEnemy(ref);
        break;
      case 9:
        sprites.draw(ctx, 'villager', ref.x, ref.y, { time: clock + ref.x * 0.01, named: ref.named, variant: 1, lit: true, flip: ref.flip, pose: 'idle' });
        break;
      case 10:
        if (ref.type === 'heron') heron.draw(state, false);
        else drawBoss(ref);
        break;
      case 11:
        dawnScene.drawItem(ctx, sprites, ref, clock);
        break;
      case 12:
        festival.drawItem(sprites, item);
        break;
      case 13:
        roster.drawItem(item, state);
        break;
      case 14:
        bestiary.drawItem(item, state);
        break;
      case 15:
        arsenal.drawItem(item, state);
        break;
      case 16:
        pickupFx.drawItem(item, state);
        break;
      case 17:
        legend.drawItem(item, state);
        break;
      default:
        break;
    }
  }

  // v0.17 다올의 빛 결계: 발밑 둘레 34(밀어내는 거리)에 옅은 보라 고리. 숨 쉬듯 밝아졌다 어두워진다.
  function drawBarrier(player) {
    const pulse = 0.55 + 0.25 * Math.sin(clock * 3.2);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(190,150,255,${0.32 * pulse})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(player.x, player.y - 4, 34, 24, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(225,205,255,${0.5 * pulse})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // v0.16 탄막 폭주 시계: 피오 발밑 둘레에 남은 시간 고리(실험 색, 맥박). 끝나기 1초 전부터 깜빡인다.
  function drawOverdriveRing(state, player) {
    const until = state.overdriveUntil || 0;
    if (!state.experiment || state.t >= until) return;
    const left = until - state.t;
    const frac = Math.max(0, Math.min(1, left / (state.overdriveSpan || 1)));
    const tint = state.experiment === 'graze' ? '255,176,80' : '120,245,224';
    const pulse = 0.75 + 0.25 * Math.sin(clock * 12);
    const fade = left < 1 && Math.floor(clock * 10) % 2 === 0 ? 0.4 : 1;
    const cx = player.x;
    const cy = player.y - 16;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(${tint},${0.18 * pulse * fade})`;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, cy, 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(${tint},${0.9 * fade})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 40, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.stroke();
    ctx.restore();
  }

  function enemyPose(enemy) {
    if (enemy.kind === 'biter') return enemy.state === 'telegraph' ? 1 : enemy.state === 'dash' ? 2 : 0;
    if (enemy.kind === 'lump') return enemy.state === 'telegraph' ? 1 : 0;
    return 0;
  }

  // 적이 바라보는 쪽(±1). 나루 배다리 앞에서 서성일 때(stallT) 땅 적은 고개를 좌우로 번갈아 돌린다.
  function enemyDir(enemy) {
    let dir = enemy.kind !== 'moth' && enemy.facing < 0 ? -1 : 1;
    if (enemy.stallT > 0 && enemy.kind !== 'moth' && Math.floor(enemy.stallT * 5) % 2 === 1) dir = -dir;
    return dir;
  }
  // 서성이는 나방은 제자리에서 파닥이며 오르내린다.
  function enemyBob(enemy) {
    return enemy.stallT > 0 && enemy.kind === 'moth' ? Math.sin(clock * 16 + enemy.id) * 2.2 : 0;
  }

  // v0.19 맞음 반응(정지 프레임 대신 손맛): 새로 맞은 순간(enemy.flash가 올라간 프레임)부터 0.16초 동안 납작 눌렸다 돌아오고,
  // 처음 0.05초는 온통 흰빛이었다가 빠르게 걷힌다. 계속 타는 적(flash가 그대로 머무는)은 흰빛이 은은히 맥박친다(흰 덩어리가 되지 않게).
  // 적마다 지난 flash와 맞은 시각을 렌더 쪽 WeakMap에만 둔다(상태는 건드리지 않는다).
  const enemyHits = new WeakMap();
  function drawEnemy(enemy) {
    // v0.21 새 적(밤거미·새끼 거미·도깨비불·멧돼지·왕거미)은 nightBeasts가 그린다. 왕거미도 enemy.midboss라 bestiary보다 먼저 본다.
    if (NEW_BEAST_KINDS[enemy.kind]) {
      const t0 = performance.now();
      beasts.drawEnemy(enemy, lastStateT);
      v21Ms += performance.now() - t0;
      if (enemy.shell || enemy.cages) drawShellAndCages(enemy); // v0.22 왕거미 껍데기·고치
      return;
    }
    // v0.19 새 적(빛갉이·밤송이·사과·애벌레·부엉이)은 bestiaryFx가 그린다
    if (bestiary.drawEnemy(enemy, lastStateT)) {
      if (enemy.shell || enemy.cages) drawShellAndCages(enemy); // v0.22 왕밤송이·작은 포획자(우두머리 나방) 껍데기·우리
      return;
    }
    const pose = enemyPose(enemy);
    // v0.18 다올 얼음 장판: 언 적은 떨림·날갯짓을 멈춘다(얼음 껍질은 rosterFx가 조명 위에 덧그린다)
    const frozen = enemy.frozenUntil > lastStateT;
    let shake = enemy.state === 'telegraph' && !frozen ? Math.sin(clock * 70) * 1.6 : 0;
    if (enemy.stallT > 0 && enemy.kind !== 'moth' && !frozen) shake += Math.sin(clock * 22 + enemy.id) * 1.2;
    if (enemy.practice) {
      // v0.15 연습 무리(조는 나방): 느린 날갯짓, 살짝 흐린 몸, 천천히 오르내림. 위협이 아니라 목표로 읽히게.
      const doze = Math.sin(clock * 1.7 + enemy.id * 0.9) * 2.2;
      sprites.draw(ctx, enemy.kind, enemy.x, enemy.y + doze, { time: clock * 0.22 + enemy.id * 0.31, flip: (enemy.id % 2) === 1, variant: 0, frameRate: 14, skin: skins[enemy.kind], alpha: 0.78 });
      return;
    }
    // v0.15 빛실에 엉킨 나방은 잘게 떤다(빛 가닥은 threadFx).
    if (enemy.tangledUntil > lastStateT && !frozen) shake += Math.sin(clock * 55 + enemy.id) * 1.2;
    // v0.17 다올 빛실 화상: 타는 적 위로 작은 불티가 오른다(프레임마다 확률로, 많아도 몇 개)
    if (enemy.burnUntil > lastStateT && Math.random() < 0.35) particles.spawn({ kind: 'spark', x: enemy.x + (Math.random() - 0.5) * enemy.radius, y: enemy.y - enemy.radius * 0.6, vy: -60 - Math.random() * 40, vx: (Math.random() - 0.5) * 30, size: 2.2, life: 0.35, color: Math.random() < 0.5 ? '#ffb35c' : '#c9a2ff' });
    const flip = enemyDir(enemy) < 0;
    const bob = enemyBob(enemy);
    const rate = enemy.kind === 'biter' ? (pose === 2 ? 20 : 13) : enemy.kind === 'moth' ? 14 : 6;
    const time = frozen ? enemy.id * 0.13 : clock + enemy.id * 0.13;
    const skin = skins[enemy.kind];
    // v0.21 막 사이 숨 고르기: 물러나는 나방(enemy.retreatUntil)이 흐려진다(위협이 아니게 읽힌다)
    const fade = enemy.kind === 'moth' && enemy.retreatUntil > lastStateT ? mothFade : 1;
    let hit = enemyHits.get(enemy);
    if (enemy.flash > 0 && !hit) {
      hit = { f: 0, at: -9 };
      enemyHits.set(enemy, hit);
    }
    if (hit) {
      if (enemy.flash > hit.f + 0.004) hit.at = clock;
      hit.f = enemy.flash;
    }
    const age = hit ? clock - hit.at : 9;
    const white = age < 0.05 ? 1 : age < 0.13 ? 1 - (age - 0.05) / 0.08 : enemy.flash > 0 ? 0.3 + 0.16 * Math.sin(clock * 24 + enemy.id) : 0;
    const squash = age < 0.16 && !frozen ? (1 - age / 0.16) * (1 - age / 0.16) : 0;
    if (squash > 0.01) {
      // 발밑을 축으로 옆으로 퍼지고 아래로 눌린다(재덩이처럼 무거운 적은 덜)
      const k = enemy.kind === 'lump' ? 0.55 : 1;
      ctx.save();
      ctx.translate(enemy.x + shake, enemy.y + bob);
      ctx.scale(1 + 0.2 * squash * k, 1 - 0.17 * squash * k);
      sprites.draw(ctx, enemy.kind, 0, 0, { time, flip, variant: pose, frameRate: rate, skin, alpha: fade });
      if (white > 0.01) sprites.draw(ctx, enemy.kind, 0, 0, { time, flip, variant: pose, frameRate: rate, white: true, alpha: white * fade, skin });
      ctx.restore();
    } else {
      sprites.draw(ctx, enemy.kind, enemy.x + shake, enemy.y + bob, { time, flip, variant: pose, frameRate: rate, skin, alpha: fade });
      if (white > 0.01) sprites.draw(ctx, enemy.kind, enemy.x + shake, enemy.y + bob, { time, flip, variant: pose, frameRate: rate, white: true, alpha: white * fade, skin });
    }
    bestiary.drawEnemyOver(enemy, lastStateT); // v0.19 우두머리 테·체력 막대 등
  }

  // v0.22 절정 카메라: 껍데기 보스가 "보스 들어옴"이거나 막 깨졌으면 목표를 보스 쪽으로 옮긴다(signatureFx.leanCamera, 배율 그대로)
  const camGoal = { x: 0, y: 0 };
  // v0.24 담을 막 보스(살아 있고 피오 둘레 화면 1.5배 안). 장수풍뎅이는 state.boss 길이 맡는다
  function actBossNear(state) {
    const ref = state.actBoss && state.director ? state.director.actBossRef : null;
    if (!ref || ref.dead || ref.type === 'beetle' || !Number.isFinite(ref.x) || !Number.isFinite(ref.y)) return null;
    const pl = state.player;
    return Math.abs(ref.x - pl.x) <= camera.viewW * 0.75 && Math.abs(ref.y - pl.y) <= camera.viewH * 0.75 ? ref : null;
  }

  function leaned(tx, ty, state, options) {
    const reduce = prefersReduced || shakeOff || Boolean(options && options.reduceMotion);
    if (sig.leanCamera(tx, ty, state, camera, reduce, leanAt)) {
      camGoal.x = leanAt.x;
      camGoal.y = leanAt.y;
    } else {
      camGoal.x = tx;
      camGoal.y = ty;
    }
    return camGoal;
  }

  // v0.22 보스·포획자 몸 바로 뒤: 어둠 껍데기와 등의 우리(signatureFx)
  function drawShellAndCages(e) {
    const t0 = performance.now();
    sig.drawBossOver(e);
    v22Ms += performance.now() - t0;
  }

  // 장수풍뎅이(v0.27 새 그림 bossArt.js): 몸은 여기서(조명 아래), 불씨·눈·불의 날개는 drawEyes에서(조명 위)
  function drawBoss(boss) {
    const cue = stage.cue(boss);
    const p = baPoseFor(boss);
    const s = (boss.radius || BA_R.beetle) / BA_R.beetle;
    p.x = boss.x;
    p.y = boss.y;
    p.s = s;
    p.time = clock;
    p.phase2 = Boolean(boss.phase2);
    p.mode = 'walk';
    p.k = 0;
    p.open = 0;
    p.lean = 0;
    p.crouch = 0;
    p.sx = 1;
    p.sy = 1;
    p.alt = 0;
    p.eyes = 1;
    p.heat = 0.85 + 0.15 * Math.sin(clock * 5);
    p.white = boss.flash > 0 ? Math.min(0.14, boss.flash * 1.6) : 0;
    if (cue) {
      p.y += cue.dy;
      p.open = cue.open;
      p.heat = cue.heat;
      p.eyes = cue.eyes;
      p.mode = cue.mode;
      p.lean = cue.lean;
      p.sx = cue.sx;
      p.sy = cue.sy;
    } else if (baLeapPose(boss, p, lastStateT)) {
      p.time = clock * 1.8;
    } else if (boss.state === 'telegraph') {
      const k = clamp(1 - boss.timer / (boss.telegraphMax || 1), 0, 1);
      p.mode = 'aim';
      p.k = k;
      p.crouch = 8 * k;
      p.heat = 1 + 0.6 * k;
      p.open = 0.22 * k;
      p.x += Math.sin(clock * 50) * 3.4 * k;
      p.lean = (boss.dirX || 0) * 0.14 * k;
    } else if (boss.state === 'charge') {
      // 돌진: 뿔을 앞세우고 불의 날개를 편다
      p.mode = 'charge';
      p.k = 1;
      p.open = 0.8;
      p.heat = 1.5;
      p.lean = (boss.dirX || 0) * 0.24;
      p.time = clock * 2.2;
      if (Math.random() < 0.8) particles.spawn({ kind: 'smoke', x: boss.x - boss.dirX * 50 + (Math.random() - 0.5) * 60, y: boss.y + 4, vx: -boss.dirX * 40, vy: -20, size: 13, endSize: 30, life: 0.6, color: 'rgba(70,52,48,0.5)', additive: false });
      if (Math.random() < 0.8) particles.spawn({ kind: 'spark', x: boss.x + (Math.random() - 0.5) * 130, y: boss.y - 60 - Math.random() * 60, vx: -boss.dirX * 180, vy: -boss.dirY * 180, size: 2.6, life: 0.4, color: '#ffb04a' });
    } else if (boss.state === 'stun') {
      // 기절: 주저앉아 등껍질이 벌어지고 속의 불씨가 드러난다
      p.mode = 'still';
      p.open = 0.62 + 0.06 * Math.sin(clock * 9);
      p.crouch = 13;
      p.eyes = 0.35;
      p.lean = Math.sin(clock * 6) * 0.03;
      p.heat = 1.1 + 0.3 * Math.sin(clock * 10);
    } else if (boss.state === 'recover') {
      p.mode = 'still';
      p.crouch = 6;
    }
    if (boss.stagger > 0) p.x += Math.sin(clock * 80) * 4;
    drawBossBody(ctx, 'beetle', p);
    drawNuriCage(boss, p);
    if (boss.shell || boss.cages) drawShellAndCages(boss); // v0.22 우리 셋
  }

  // 누리가 갇힌 우리: 큰 뿔 끝에 사슬로 매달려 흔들린다
  function drawNuriCage(boss, p) {
    if (p.alt > 700) return;
    const swing = Math.sin(clock * 2.3) * 3 + (boss.state === 'stun' ? Math.sin(clock * 20) * 1.6 : 0) - (boss.state === 'charge' ? (boss.dirX || 0) * 14 : 0);
    const cos = Math.cos(p.lean);
    const sin = Math.sin(p.lean);
    const hx = 41 * p.s * p.sx;
    const hy = (-178 + p.crouch) * p.s * p.sy;
    const ax = p.x + hx * cos - hy * sin;
    const ay = p.y + hx * sin + hy * cos - p.alt;
    const cx = ax + swing + 5;
    const cy = ay + 70;
    ctx.strokeStyle = '#120a08';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(cx, cy - 34);
    ctx.stroke();
    ctx.strokeStyle = '#c79a5a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    sprites.draw(ctx, 'cageBack', cx, cy);
    sprites.draw(ctx, 'villager', cx, cy - 3, { time: clock, named: 'nuri', pose: 'crouch', scale: 0.78 });
    sprites.draw(ctx, 'cageFront', cx, cy);
  }

  // 피오 빛탄 단계별 모습(v0.19): 1 = 크림빛 탄, 2 = 금빛 탄 + 두 겹 꼬리, 3 = 흰 금 심 + 주황 테 + 긴 꼬리.
  // v0.21 4단계(7갈래) = 3단계 결 + 조금 더 긴 꼬리, 5단계(굵은 빛탄, 코어 반지름 7) = 붉은 금 굵은 테 + 큰 빛 + 큰 흰 심.
  // 별가루 부채(빛탄 진화) = 도는 네 갈래 금별 머리 + 긴 금빛 꼬리 + 꼬리 위 작은 별(꿰뚫고 별가루를 흩뿌린다).
  // 피오 탄 꼬리는 한 경로로 모아 두 번만 긋는다(탄마다 stroke하지 않게). 주민·포탄은 그대로(바쁠 때 옅게).
  // v0.22 빛을 머금은 동안(sgInfused): 같은 그림을 짙은 금빛 색으로 바꿔 그린다(바깥 금 꼬리 + 흰 금 심 + 큰 금빛). 낱알마다 빛을 더하지 않는다.
  function drawShots(state) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const starry = state.cards.evolved.split;
    const level = Math.min(5, Math.max(1, state.cards.owned.split || 1));
    const gold = sgInfused(state);
    // 바쁠 때 주민·포탄 잔상을 옅게(피오 탄은 그대로)
    const dim = 1 - busy * 0.4;
    const starFrame = Math.floor(clock * 14) % 6;
    const trail = starry ? 32 : level >= 5 ? 32 : level >= 4 ? 29 : level >= 3 ? 26 : level >= 2 ? 20 : 16;
    let pioShots = 0;
    ctx.beginPath();
    for (const shot of state.shots) {
      if (shot.from !== 'pio') continue;
      const speed = Math.hypot(shot.vx, shot.vy) || 1;
      ctx.moveTo(shot.x, shot.y);
      ctx.lineTo(shot.x - (shot.vx / speed) * trail, shot.y - (shot.vy / speed) * trail);
      pioShots++;
    }
    if (pioShots) {
      if (starry || level >= 2 || gold) {
        // v0.23 PM(오너 테스트 #4: 금빛 줄기가 별똥별처럼 화면을 덮어 적이 안 보였다): 바깥 줄기 진하기 0.45~0.62 → 0.32~0.42, 굵기 5~9(+머금기 2) → 4~6(+1)
        ctx.globalAlpha = gold ? 0.42 : level >= 3 || starry ? 0.38 : 0.32;
        ctx.strokeStyle = gold ? '#ffc400' : starry ? '#ffc83f' : level >= 5 ? '#ff7a2a' : level >= 3 ? '#ff9a3a' : '#ffb84a';
        ctx.lineWidth = (starry ? 4.5 : level >= 5 ? 6 : level >= 3 ? 4.5 : 4) + (gold ? 1 : 0);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = gold ? '#fffbe0' : starry ? '#fff8d8' : level >= 3 ? '#fffbe8' : level >= 2 ? '#fff2c8' : '#ffe7a0';
      ctx.lineWidth = level >= 5 && !starry ? 3.4 : level >= 2 || starry ? 2.2 : 3;
      ctx.stroke();
      const glow = glowSprite(gold ? '#ffcc22' : starry ? '#ffd23f' : level >= 5 ? '#ffb43a' : level >= 3 ? '#ffc850' : level >= 2 ? '#ffd870' : '#ffe7a0');
      // v0.23 PM: 탄 빛무리 반지름 ×0.75, 머금는 동안 ×1.18 → ×1.05(색만 금빛으로, 크기는 거의 그대로)
      const size = (starry ? 13 : level >= 5 ? 18 : level >= 4 ? 14.5 : level >= 3 ? 14 : level >= 2 ? 12.5 : 11) * 0.75 * (gold ? 1.05 : 1);
      const core = level >= 3 || starry || gold ? glowSprite('#fffbe8') : null;
      const coreR = level >= 5 && !starry ? 6.5 : 4.5;
      for (const shot of state.shots) {
        if (shot.from !== 'pio') continue;
        ctx.drawImage(glow, shot.x - size, shot.y - size, size * 2, size * 2);
        if (core) ctx.drawImage(core, shot.x - coreR, shot.y - coreR, coreR * 2, coreR * 2);
        if (!starry) continue;
        // 별가루 부채(진화): 머리 별. v0.23 PM(오너 테스트 #4 "별똥별 이펙트 때문에 몹도 안 보임"): 별이 달린 금빛 줄기 수십 개가
        // 별똥별처럼 화면을 덮었다 → 머리 별 22px → 15px, 꼬리 중간의 둘째 별은 뺐다
        const f = (starFrame + (shot.hitId ? 3 : 0)) % 6;
        ctx.drawImage(starSprite('gold', f), shot.x - 7.5, shot.y - 7.5, 15, 15);
      }
    }
    for (const shot of state.shots) {
      // 피오 탄은 위에서, 반딧불·포탑·불새 탄은 rosterFx, 눈보라 얼음 조각은 arsenalFx가 따로 그린다
      if (shot.from === 'pio' || shot.from === 'firefly' || shot.from === 'turret' || shot.from === 'phoenix' || shot.from === 'iceShard') continue;
      const speed = Math.hypot(shot.vx, shot.vy) || 1;
      if (shot.from === 'star') {
        // 별가루: v0.23 PM 별 14px → 10px, 진하기 1 → 0.8, 꼬리 줄은 뺐다
        ctx.globalAlpha = 0.8;
        ctx.drawImage(starSprite('gold', starFrame), shot.x - 5, shot.y - 5, 10, 10);
        continue;
      }
      const color = shot.from === 'cannon' ? '#ffb45a' : '#ffd890';
      const size = shot.from === 'cannon' ? 16 : 8;
      ctx.globalAlpha = dim;
      ctx.drawImage(glowSprite(color), shot.x - size, shot.y - size, size * 2, size * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = dim * 0.8;
      ctx.beginPath();
      ctx.moveTo(shot.x, shot.y);
      ctx.lineTo(shot.x - (shot.vx / speed) * 16, shot.y - (shot.vy / speed) * 16);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawLineThread(state) {
    if (!state.line.length) return;
    // 피오와 주민을 잇는 금빛 실(행렬이 하나로 읽히게)
    ctx.strokeStyle = 'rgba(255,214,140,0.5)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 6]);
    ctx.lineDashOffset = -clock * 30;
    ctx.beginPath();
    ctx.moveTo(state.player.x, state.player.y - 10);
    for (const villager of state.line) ctx.lineTo(villager.x, villager.y - 10);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawLighthouseRing(state) {
    const lh = state.lighthouse;
    const ready = lh.charge >= 1;
    const pulse = 0.5 + Math.sin(clock * 4) * 0.5;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -clock * 20;
    ctx.strokeStyle = ready ? `rgba(255,214,122,${0.55 + pulse * 0.3})` : 'rgba(120,200,190,0.4)';
    ctx.beginPath();
    ctx.arc(lh.x, lh.y, lh.radius, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!ready) {
      ctx.strokeStyle = 'rgba(159,240,220,0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(lh.x, lh.y, lh.radius, -Math.PI / 2, -Math.PI / 2 + TAU * lh.charge);
      ctx.stroke();
    } else if (state.line.length) {
      ctx.fillStyle = `rgba(255,214,122,${0.05 + pulse * 0.06})`;
      ctx.beginPath();
      ctx.arc(lh.x, lh.y, lh.radius, 0, TAU);
      ctx.fill();
    }
    bestiary.drawBeacon(state); // v0.19 새벽 등대 불빛 고리(체력)·갉힌 자리
  }

  function addLights(state) {
    // v0.27 보스 등장 동안은 둘레 불빛을 죽여 어둠 속에 보스만 남긴다(보스 빛은 아래 stage.addLights가 원래 세기로)
    lighting.dim(stage.introOn() ? 1 - 0.78 * stage.view().dark : 1);
    const player = state.player;
    const fallenK = fallenAt >= 0 ? clamp((clock - fallenAt) / 1.6, 0, 1) : 0;
    const flicker = fallenK > 0 ? 0.6 + Math.sin(clock * 31) * 0.2 + Math.sin(clock * 13) * 0.2 : 1;
    // 열기(실험 B)가 오르면 등불 색이 호박색 → 주황빛 붉은색 → 흰 금빛으로 바뀐다(열기가 없으면 기본 등불 그대로).
    const lamp = graze.pioLight();
    lighting.add(player.x, player.y - 16, (150 + state.line.length * 10) * (1 + lamp.grow) * (1 - fallenK * 0.55), flicker * lamp.k, lamp.warm, 0.32 * flicker * lamp.a);
    // 줄 주민은 구멍만 낸다(따뜻한 번짐은 피오 빛이 덮는다: 전체 해상도 가산 그리기를 줄여 성능 확보)
    for (const villager of state.line) lighting.add(villager.x, villager.y - 12, 64, 0.9);
    for (const villager of state.lost) {
      const pulse = 0.75 + Math.sin(clock * 3 + villager.id) * 0.25;
      lighting.add(villager.x, villager.y - 12, villager.status === 'dropped' ? 66 : 56, 0.75 * pulse, '#ffd890', 0.22 * pulse);
    }
    const lh = state.lighthouse;
    const beacon = (0.55 + 0.45 * bestiary.beamLevel(state)) * stepFx.beaconK(state); // v0.19 불빛이 위험하면 등대 빛도 깜빡이며 줄어든다
    // 금빛 귀환 중에는 등대 섬광 빛을 금빛으로 낮춰 칠한다(금 기둥이 주인공, 화면이 하얗게 날지 않게).
    if (golden.goldActive()) lighting.add(lh.x, lh.y - 60, 250 + lh.flash * 140, 1 - fallenK * 0.4, '#ffc94a', 0.18 + lh.flash * 0.12);
    else lighting.add(lh.x, lh.y - 60, (250 + (lh.charge >= 1 ? 30 : 0)) * (0.8 + 0.2 * beacon) + lh.flash * 200, (1 - fallenK * 0.4) * beacon, '#9ff0dc', (0.22 + lh.flash * 0.4) * beacon);
    lighting.add(lh.x, lh.y - 116, 90 * beacon, beacon, '#fff0c0', 0.4 * beacon);
    for (const shot of state.shots) if (shot.from === 'cannon') lighting.add(shot.x, shot.y, 50, 0.5);
    for (const burst of bursts) {
      const k = burst.t / burst.dur;
      // 금빛 귀환은 흰빛 대신 금빛으로 밝힌다(겹쳐도 하얗게 날지 않게).
      if (burst.gold) lighting.add(burst.x, burst.y, burst.radius * (0.4 + k), 1 - k, '#ffc94a', 0.22 * (1 - k));
      else lighting.add(burst.x, burst.y, burst.radius * (0.4 + k), 1 - k, '#fff4d0', 0.35 * (1 - k));
    }
    for (const flash of flashes) lighting.add(flash.x, flash.y - 8, flash.r, flash.life / flash.max, '#ffcf7a', 0.25 * (flash.life / flash.max));
    golden.addLights(lighting, state);
    thread.addLights(lighting, state);
    graze.addLights(lighting, state);
    practiceFx.addLights(lighting, state);
    roster.addLights(lighting, state);
    bestiary.addLights(lighting, state);
    arsenal.addLights(lighting, state);
    pickupFx.addLights(lighting, state);
    const t21 = performance.now();
    beasts.addLights(lighting, state);
    legend.addLights(lighting, state);
    seals.addLights(lighting, state);
    emberFx.addLights(lighting, state); // v0.27 불씨 능력
    formFx.addLights(lighting, state); // v0.27 둘째 진화
    toolFx.addLights(lighting, state); // v0.28
    stepFx.addLights(lighting, state);
    sig.addLights(lighting, state); // v0.22 껍데기 깨짐·우리 열림·머금기 빛
    v21Ms += performance.now() - t21;
    festival.addLights(lighting, state);
    for (const stone of state.stones) if (!stone.broken) lighting.add(stone.x, stone.y - 36, 76, 0.85, '#ffcf7a', 0.28);
    const boss = state.boss;
    if (boss && boss.type === 'heron') heron.addLights(lighting, state);
    else if (boss && boss.state !== 'dead' && !stage.cue(boss)) lighting.add(boss.x, boss.y - 76, boss.state === 'stun' ? 250 : 206, 0.78, boss.phase2 ? '#ff5a2a' : '#ff7a3a', boss.state === 'stun' ? 0.24 : 0.12);
    lighting.dim(1);
    stage.addLights(lighting, state); // v0.27 등장·처치·되찾은 불씨 빛
    // 재덩이 불씨 빛(진흙 덩이도 갈라진 틈의 불씨는 같다)
    for (const enemy of state.enemies) if (enemy.kind === 'lump') lighting.add(enemy.x, enemy.y - 24, 56, 0.45, '#ff8a3d', 0.16);
    const fx = scene.fx;
    if (fx) {
      fx.addLights(lighting, state);
      // 건넛마을 창(저장된 수 + 새벽에 켜지는 몫)
      for (const house of scene.world.houses) {
        const lit = fx.houseLit(house, state);
        if (lit > 0 && isOnScreen(camera, house.x, house.y, 80)) lighting.add(house.x, house.y - 36, 40 + lit * 16, 0.8, '#ffcf7a', 0.2);
      }
    } else {
      // 마을 집 창문 불빛(누적 구조 수만큼 켜진다)
      for (const house of scene.world.houses) {
        const lit = clamp(villageLitNow - house.variant * 4, 0, 4);
        if (lit > 0 && isOnScreen(camera, house.x, house.y, 80)) lighting.add(house.x, house.y - 26, 40 + lit * 16, 0.8, '#ffcf7a', 0.2);
      }
    }
    scene.ambience.addLights(lighting, camera, clock);
  }

  // ── 조명 위 레이어 ──
  // 적 눈 + 몸의 불씨 빛. 눈은 2개가 항상 보인다(화면 원칙 5).
  function drawEyes(state) {
    ctx.globalCompositeOperation = 'lighter';
    const ember = glowSprite('#ff9a4a', 32);
    // 물안개 나방은 배의 불씨 대신 차가운 물빛으로 빛난다(눈은 그대로 두 개가 발광).
    const mist = skins.moth === 'mist';
    const mothGlow = mist ? glowSprite('#9fe8e6', 32) : ember;
    const mothEye = mist ? 'mothMist' : 'moth';
    const biterGlow = glowSprite('#d050e0', 32);
    const hot = glowSprite('#fff0f6', 32);
    const flameGlow = glowSprite('#ffa040', 32);
    const deepEyes = bestiary.deepNight(state); // v0.20 깊은 밤: 눈이 붉은 쪽으로 기운다
    const pl = state.player;
    // 나방이 피오에게 닿기 직전(이 거리 안)이면 눈이 하얗게 달아오른다(예고 P1).
    const contact = ENEMY_CONTACT_PAD + PLAYER.hurtRadius;
    const warnOn = pl.inv <= 0 && state.phase === 'playing';
    for (const enemy of state.enemies) {
      if (!isOnScreen(camera, enemy.x, enemy.y, 30)) continue;
      // v0.19 새 적(빛갉이·밤송이·사과·애벌레·부엉이·왕밤송이)과 우두머리(1.6배)는 bestiaryFx가 눈까지 그린다
      if (!ENEMY_EYES[enemy.kind] || enemy.elite) continue;
      const pose = enemyPose(enemy);
      const list = ENEMY_EYES[enemy.kind];
      const spec = list[Math.min(pose, list.length - 1)];
      const dir = enemyDir(enemy);
      let ey = enemy.y + spec.y + enemyBob(enemy);
      if (enemy.practice) {
        // 조는 연습 나방: drawEnemy와 같은 느린 오르내림, 배의 불씨는 옅게, 눈은 감는다(아래).
        ey += Math.sin(clock * 1.7 + enemy.id * 0.9) * 2.2;
        ctx.globalAlpha = 0.28;
        ctx.drawImage(mothGlow, enemy.x - 7, ey + 4, 14, 14);
        ctx.globalAlpha = 1;
      } else if (enemy.kind === 'moth') {
        const f = Math.floor(((enemy.frozenUntil > state.t ? 0 : clock) + enemy.id * 0.13) * 14) % 8;
        ey += Math.sin((f / 8) * TAU) * 1.47;
        const fadeM = enemy.retreatUntil > state.t ? mothFade : 1;
        if (enemy.flare) {
          // v0.26 등대 불길: 불로 날아드는 나방은 몸에 불이 붙고 뒤로 불꼬리가 늘어진다(flare.js)
          const fx = enemy.flare.x - enemy.x;
          const fy = enemy.flare.y - enemy.y;
          const fd = Math.hypot(fx, fy) || 1;
          const ux = fx / fd;
          const uy = fy / fd;
          for (let k = 5; k >= 1; k--) {
            const back = k * 8;
            const size = 27 - k * 3.5;
            ctx.globalAlpha = 0.66 - k * 0.1;
            ctx.drawImage(flameGlow, enemy.x - ux * back - size / 2, ey + 8 - uy * back - size / 2, size, size);
          }
          ctx.globalAlpha = 1;
          ctx.drawImage(flameGlow, enemy.x - 14, ey - 6, 28, 28);
        }
        ctx.globalAlpha = 0.45 * fadeM;
        ctx.drawImage(mothGlow, enemy.x - 7, ey + 4, 14, 14);
        ctx.globalAlpha = fadeM;
      } else if (enemy.kind === 'biter') {
        // 꼬리물이: 어둠 속에서도 길쭉한 몸이 자홍 테두리로 희미하게 읽힌다(나방의 둥근 불씨와 구별).
        ctx.globalAlpha = pose === 1 ? 0.5 : 0.28;
        ctx.drawImage(biterGlow, enemy.x - 22 + 2 * dir, enemy.y - 22, 44, 18);
        ctx.globalAlpha = 1;
      } else if (enemy.kind === 'lump') {
        ctx.globalAlpha = enemy.state === 'telegraph' ? 0.7 : 0.35;
        ctx.drawImage(ember, enemy.x - 20, enemy.y - 46, 40, 40);
        ctx.globalAlpha = 1;
      }
      const eyeKind0 = enemy.kind === 'moth' ? mothEye : enemy.kind;
      const eyeKind = deepEyes ? DEEP_EYE[eyeKind0] || eyeKind0 : eyeKind0;
      if (enemy.sleep > 0 || enemy.practice) {
        // 합창 자장가로 잠든 적·조는 연습 나방: 눈을 감은 채(가는 빛줄 두 개) 희미하게 빛난다.
        const eye = sleepEyeSprite(eyeKind, spec.spread);
        ctx.drawImage(eye.canvas, enemy.x + spec.x * dir - eye.w / 2, ey - eye.h / 2, eye.w, eye.h);
        continue;
      }
      const eye = eyePairSprite(eyeKind, spec.spread);
      if (warnOn && enemy.kind === 'moth') {
        const dx = enemy.x - pl.x;
        const dy = enemy.y - pl.y;
        const reach = enemy.radius + contact;
        if (dx * dx + dy * dy < reach * reach && !(enemy.stun > 0)) {
          const fadeH = enemy.retreatUntil > state.t ? mothFade : 1;
          ctx.globalAlpha = (0.75 + 0.25 * Math.sin(clock * 40)) * fadeH;
          ctx.drawImage(hot, enemy.x - 10, ey - 10, 20, 20);
          ctx.globalAlpha = fadeH;
          ctx.drawImage(eye.canvas, enemy.x + spec.x * dir - eye.w * 0.65, ey - eye.h * 0.65, eye.w * 1.3, eye.h * 1.3);
          ctx.globalAlpha = 1;
          continue;
        }
      }
      ctx.drawImage(eye.canvas, enemy.x + spec.x * dir - eye.w / 2, ey - eye.h / 2, eye.w, eye.h);
      if (enemy.kind === 'moth') ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = 1;
    const boss = state.boss;
    if (boss && boss.type === 'heron') heron.drawEyes(state);
    else if (boss && boss.state !== 'dead') {
      ctx.globalCompositeOperation = 'source-over';
      drawBossGlow(ctx, 'beetle', baPoseFor(boss)); // 불씨·눈·불의 날개(조명 위)
      if (boss.state === 'stun') {
        // 기절: 머리 위를 도는 별
        ctx.fillStyle = '#ffe9a0';
        for (let i = 0; i < 4; i++) {
          const a = clock * 4 + (i * TAU) / 4;
          drawStar(boss.x + Math.cos(a) * 44, boss.y - 96 + Math.sin(a) * 12, 6);
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawStar(x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.45 : r;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawStunMarks(state) {
    const z = zzzSprite();
    for (const enemy of state.enemies) {
      if (enemy.practice) {
        // 조는 연습 나방: "z"가 천천히 떠올라 사라진다(나방마다 위상이 달라 한꺼번에 깜빡이지 않는다).
        if (!isOnScreen(camera, enemy.x, enemy.y, 30)) continue;
        const k = (clock * 0.55 + enemy.id * 0.37) % 1;
        const s = 8 + 5 * k;
        ctx.globalAlpha = 0.9 * Math.sin(k * Math.PI);
        ctx.drawImage(z, enemy.x + 8 + k * 7, enemy.y - 40 - k * 16, s, s);
        ctx.globalAlpha = 1;
        continue;
      }
      if (!(enemy.stun > 0) || !isOnScreen(camera, enemy.x, enemy.y, 30)) continue;
      // 합창으로 잠든 적은 음표, 그물에 묶인 적은 은실이 대신 보여 준다.
      // v0.18 언 적은 얼음 껍질이 대신 보여 준다.
      if (enemy.sleep > 0 || enemy.netted > state.t || enemy.frozenUntil > state.t) continue;
      const bob = Math.sin(clock * 3 + enemy.id) * 3;
      ctx.drawImage(z, enemy.x + 8 + bob, enemy.y - enemy.radius * 2.6 - 10, 10, 10);
    }
  }

  // 예고 문법: 빨간 채움 = 피하기, 보라 점선 = 꼬리 노림, 흰 깜빡임 = 0.3초 뒤 발동
  function drawTelegraphs(state) {
    const blinkOn = Math.floor(clock * 16) % 2 === 0;
    for (const hazard of state.hazards) {
      if (hazard.resolved) continue;
      const k = clamp(hazard.t / hazard.dur, 0, 1);
      const final = hazard.dur - hazard.t < TELEGRAPH_FLASH;
      ctx.fillStyle = 'rgba(255,60,60,0.14)';
      ctx.beginPath();
      ctx.arc(hazard.x, hazard.y, hazard.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = final && blinkOn ? 'rgba(255,255,255,0.65)' : 'rgba(255,70,60,0.45)';
      ctx.beginPath();
      ctx.arc(hazard.x, hazard.y, hazard.r * (0.15 + k * 0.85), 0, TAU);
      ctx.fill();
      if (hazard.kind === 'mist') {
        // 안개 숨: 예고 문법(빨간 채움·테두리)은 그대로 두고, 차오르는 원 위에 안개 소용돌이를 얹어 "안개"로 읽히게 한다.
        const rr = hazard.r * (0.25 + k * 0.85);
        ctx.save();
        ctx.translate(hazard.x, hazard.y);
        ctx.rotate(clock * 1.6 + hazard.x * 0.01);
        ctx.globalAlpha = 0.35 + k * 0.45;
        ctx.drawImage(mistSwirlSprite(), -rr, -rr, rr * 2, rr * 2);
        ctx.restore();
      }
      ctx.strokeStyle = final && blinkOn ? '#ffffff' : '#ff5a4a';
      ctx.lineWidth = final && blinkOn ? 5 : 3;
      ctx.beginPath();
      ctx.arc(hazard.x, hazard.y, hazard.r, 0, TAU);
      ctx.stroke();
    }
    for (const enemy of state.enemies) {
      if (enemy.kind !== 'biter' || enemy.state !== 'telegraph') continue;
      const k = clamp(1 - enemy.timer / 0.9, 0, 1);
      const final = enemy.timer < TELEGRAPH_FLASH;
      const white = final && blinkOn;
      // 어두운 밑줄을 먼저 깔아 금빛 기둥·폭발 고리·장날 빛 위에서도 보라 점선이 묻히지 않게 한다.
      ctx.beginPath();
      ctx.moveTo(enemy.x, enemy.y - 10);
      ctx.lineTo(enemy.aimX, enemy.aimY - 8);
      ctx.setLineDash([8, 7]);
      ctx.lineDashOffset = -clock * 60;
      ctx.strokeStyle = 'rgba(24,6,36,0.6)';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = white ? '#ffffff' : `rgba(200,110,255,${0.55 + k * 0.45})`;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(enemy.aimX, enemy.aimY - 8, 9 + k * 7, 0, TAU);
      ctx.fillStyle = white ? 'rgba(255,255,255,0.7)' : `rgba(200,110,255,${0.3 + k * 0.4})`;
      ctx.fill();
      ctx.strokeStyle = white ? '#ffffff' : 'rgba(24,6,36,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    const boss = state.boss;
    if (boss && boss.type === 'heron') heron.drawTelegraph(state, blinkOn);
    else if (boss && boss.state === 'telegraph') {
      const k = clamp(1 - boss.timer / boss.telegraphMax, 0, 1);
      const final = boss.timer < TELEGRAPH_FLASH;
      const length = boss.chargeLength;
      const half = BOSS.chargeWidth / 2;
      ctx.save();
      ctx.translate(boss.x, boss.y - 20);
      ctx.rotate(Math.atan2(boss.dirY, boss.dirX));
      ctx.fillStyle = 'rgba(255,60,60,0.07)';
      ctx.fillRect(0, -half, length, half * 2);
      ctx.fillStyle = final && blinkOn ? 'rgba(255,255,255,0.32)' : 'rgba(255,70,60,0.24)';
      ctx.fillRect(0, -half, length * k, half * 2);
      ctx.strokeStyle = final && blinkOn ? '#ffffff' : '#ff5a4a';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, -half, length, half * 2);
      // 진행 방향 화살촉
      ctx.fillStyle = final && blinkOn ? '#ffffff' : 'rgba(255,120,100,0.8)';
      for (let i = 1; i <= 3; i++) {
        const ax = length * (i / 4);
        ctx.beginPath();
        ctx.moveTo(ax + 12, 0); ctx.lineTo(ax - 4, -12); ctx.lineTo(ax - 4, 12);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 피오가 예고 장판 안에 있거나 보스·나무 뒤에 가려지면, 맨 위에 반투명 실루엣을 한 번 더 그려 항상 위치가 보이게 한다.
  function drawPlayerGhost(state) {
    const pl = state.player;
    let hidden = false;
    // 큰 귀환 폭발 직후(0.9초) 피오가 폭발 반경 안이면 섬광에 묻히지 않게 위에 한 번 더 그린다.
    for (const burst of bursts) {
      if (burst.tier < 2 || burst.t > 0.9) continue;
      const dx = pl.x - burst.x;
      const dy = pl.y - burst.y;
      if (dx * dx + dy * dy < burst.radius * burst.radius) { hidden = true; break; }
    }
    for (const hazard of state.hazards) {
      if (!hazard.resolved && Math.abs(pl.x - hazard.x) < hazard.r + 10 && Math.abs(pl.y - hazard.y) < hazard.r + 10) { hidden = true; break; }
    }
    const boss = state.boss;
    const heronBoss = Boolean(boss && boss.type === 'heron');
    if (!hidden && heronBoss && heron.hidesPlayer(state)) hidden = true;
    if (!hidden && beasts.hidesPlayer(state)) hidden = true; // v0.21 심지 고리·돌진 띠·실 당기기 띠·왕거미 몸
    if (!hidden && !heronBoss && boss && boss.state !== 'dead' && Math.abs(pl.x - boss.x) < 90 && pl.y < boss.y + 10 && boss.y - pl.y < 120) hidden = true;
    if (!hidden && !heronBoss && boss && boss.state === 'telegraph') {
      // 돌진 예고 띠 안쪽인지(띠 좌표계로 변환)
      const dx = pl.x - boss.x;
      const dy = pl.y - (boss.y - 20);
      const along = dx * boss.dirX + dy * boss.dirY;
      const side = Math.abs(-dx * boss.dirY + dy * boss.dirX);
      if (along > 0 && along < boss.chargeLength && side < BOSS.chargeWidth / 2 + 10) hidden = true;
    }
    if (!hidden) {
      for (let i = 0; i < drawCount; i++) {
        const item = drawPool[i];
        if (item.type !== 1 || item.ref.kind !== 'tree' && item.ref.kind !== 'house' && item.ref.kind !== 'fhouse' && item.ref.kind !== 'nest') continue;
        const ref = item.ref;
        if (ref.y > pl.y && ref.y - pl.y < 40 && Math.abs(ref.x - pl.x) < 30) { hidden = true; break; }
      }
    }
    if (!hidden) return;
    const down = state.phase === 'fallen' || state.result === 'fallen';
    if (state.experiment === 'builder') {
      roster.drawHero(pl, state, 0.6, down, heroLook, 0);
      return;
    }
    // 다올(weaver)은 보라 망토 팔레트(variant +2)를 그대로 쓴다.
    sprites.draw(ctx, 'pio', pl.x, pl.y, { time: clock, moving: pl.moving && !down, flip: pl.facing < 0, alpha: 0.6, pose: down ? 'down' : null, variant: (pl.guard && !down ? 1 : 0) + (state.experiment === 'weaver' ? 2 : 0), look: down ? '' : heroLook });
  }

  // 떨어진 주민: 되찾기 원형 타이머(남은 시간이 줄어들수록 붉어지고, 30% 아래면 흰 깜빡임)
  function drawDropTimers(state) {
    for (const villager of state.lost) {
      if (villager.status !== 'dropped' || villager.seal || villager.nest) continue;
      const x = villager.x;
      const y = villager.y - 14;
      const pulse = 1 + Math.sin(clock * 8) * 0.06;
      if (villager.netUntil !== undefined) {
        // 은실 그물: 스스로 돌아올 때까지 은빛 고리가 차오른다(줄어드는 금빛 타이머와 반대 방향 = "돌아오는 중").
        const back = clamp(1 - (villager.netUntil - state.t) / EVOLVE.net.rejoinAfter, 0, 1);
        ctx.fillStyle = 'rgba(20,22,36,0.45)';
        ctx.beginPath();
        ctx.arc(x, y, 22 * pulse, 0, TAU);
        ctx.arc(x, y, 15 * pulse, 0, TAU, true);
        ctx.fill();
        ctx.strokeStyle = '#e4ecf8';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(x, y, 18.5 * pulse, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.02, back));
        ctx.stroke();
        continue;
      }
      const k = clamp(villager.timer / (villager.timerMax || 4), 0, 1);
      ctx.fillStyle = 'rgba(20,12,24,0.45)';
      ctx.beginPath();
      ctx.arc(x, y, 22 * pulse, 0, TAU);
      ctx.arc(x, y, 15 * pulse, 0, TAU, true);
      ctx.fill();
      ctx.strokeStyle = k < 0.3 && Math.floor(clock * 8) % 2 ? '#ffffff' : k < 0.5 ? '#ff9a5a' : '#ffd27a';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x, y, 18.5 * pulse, -Math.PI / 2, -Math.PI / 2 + TAU * k);
      ctx.stroke();
    }
  }

  function drawSnapsAndHugs(dt) {
    ctx.lineCap = 'round';
    for (let i = snaps.length - 1; i >= 0; i--) {
      const s = snaps[i];
      s.t += dt;
      const k = s.t / 0.5;
      if (k >= 1) { snaps.splice(i, 1); continue; }
      // 가운데서 끊어진 실이 양쪽으로 말려 들어간다.
      const mx = (s.ax + s.bx) / 2;
      const my = (s.ay + s.by) / 2;
      const retract = easeOutCubic(k);
      ctx.strokeStyle = `rgba(255,214,150,${1 - k})`;
      ctx.lineWidth = 2.4;
      for (const [ex, ey] of [[s.ax, s.ay], [s.bx, s.by]]) {
        const tx = lerp(mx, ex, retract);
        const ty = lerp(my, ey, retract);
        const nx = -(ey - my);
        const ny = ex - mx;
        const nl = Math.hypot(nx, ny) || 1;
        const wob = Math.sin(k * 30) * 6 * (1 - k);
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.quadraticCurveTo((ex + tx) / 2 + (nx / nl) * wob, (ey + ty) / 2 + (ny / nl) * wob, tx, ty);
        ctx.stroke();
      }
      if (k < 0.3) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 1 - k / 0.3;
        ctx.drawImage(glowSprite('#ffd0a0'), mx - 14, my - 14, 28, 28);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    for (let i = hugs.length - 1; i >= 0; i--) {
      const h = hugs[i];
      h.t += dt;
      const k = h.t / 0.55;
      if (k >= 1) { hugs.splice(i, 1); continue; }
      // 포옹: 양팔 같은 두 호가 감싸며 닫히고, 따뜻한 빛이 번진다.
      const close = easeOutCubic(Math.min(1, k * 1.8));
      const r = 26 - close * 10;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.6 * (1 - k);
      ctx.drawImage(glowSprite('#ffc890'), h.x - 40, h.y - 54, 80, 80);
      ctx.globalAlpha = 1 - k * 0.8;
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#ffd8a8';
      ctx.lineWidth = 3;
      const span = 0.4 + close * 0.9;
      ctx.beginPath();
      ctx.arc(h.x, h.y - 14, r, Math.PI - span, Math.PI + span);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(h.x, h.y - 14, r, -span, span);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function drawPillars(dt, state) {
    if (!state) return;
    for (let i = pillars.length - 1; i >= 0; i--) {
      const pl = pillars[i];
      pl.t += dt;
      const k = pl.t / 0.8;
      if (k >= 1) { pillars.splice(i, 1); continue; }
      // 레벨업: 피오 위로 청록 빛기둥이 솟았다가 가늘어진다.
      const w = 22 * (1 - k * 0.7);
      const x = state.player.x;
      const y = state.player.y;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - k) * 0.7;
      ctx.fillStyle = '#9ff0dc';
      ctx.beginPath();
      ctx.moveTo(x - w, y);
      ctx.lineTo(x - w * 0.3, y - 260 * easeOutCubic(Math.min(1, k * 2.5)));
      ctx.lineTo(x + w * 0.3, y - 260 * easeOutCubic(Math.min(1, k * 2.5)));
      ctx.lineTo(x + w, y);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1 - k;
      ctx.drawImage(glowSprite('#c8fff0'), x - 30, y - 50, 60, 60);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  function drawBursts(dt) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = bursts.length - 1; i >= 0; i--) {
      const burst = bursts[i];
      burst.t += dt;
      const k = burst.t / burst.dur;
      if (k >= 1) { bursts.splice(i, 1); continue; }
      const cx = burst.x;
      const cy = burst.y - 20;
      const r = burst.radius * easeOutCubic(Math.min(1, k * 1.4));
      const fade = 1 - k;
      // 2단계 이상: 등불실에서 뻗는 빛살(금빛 귀환은 더 많고 금색)
      if (burst.tier >= 2) {
        const rays = burst.gold ? 18 : burst.tier === 3 ? 14 : 8;
        const len = burst.radius * (burst.tier === 3 ? 1.3 : 0.9) * easeOutCubic(Math.min(1, k * 2));
        const lx = burst.x;
        const ly = burst.boss ? burst.y - 60 : burst.y - 116;
        // 금빛 빛살은 더 빨리 사그라든다(fade²): 섬광 뒤 금 기둥이 주인공이 되게.
        ctx.globalAlpha = burst.gold ? fade * fade * 0.3 : fade * (burst.tier === 3 ? 0.4 : 0.28);
        ctx.fillStyle = burst.gold ? '#ffc94a' : '#fff2c4';
        for (let j = 0; j < rays; j++) {
          const a = burst.seed + (j / rays) * TAU + k * 0.4;
          // 금빛 귀환 빛살은 가늘게(넓은 흰 쐐기보다 반짝이는 금실로 읽히게)
          const wa = burst.gold ? 0.03 + (j % 2) * 0.02 : 0.05 + (j % 2) * 0.03;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx + Math.cos(a - wa) * len, ly + Math.sin(a - wa) * len);
          ctx.lineTo(lx + Math.cos(a + wa) * len, ly + Math.sin(a + wa) * len);
          ctx.closePath();
          ctx.fill();
        }
      }
      // 3단계: 하늘로 솟는 빛기둥(금빛 귀환은 golden.js의 금 기둥이 대신한다)
      if (burst.tier === 3 && !burst.boss && !burst.gold) {
        const w = 40 * fade + 6;
        ctx.globalAlpha = fade * 0.55;
        ctx.fillStyle = '#fff8e0';
        ctx.fillRect(burst.x - w / 2, burst.y - 2000, w, 2000 - 100);
      }
      const rings = burst.tier === 0 ? 1 : burst.tier;
      // 금빛 귀환 고리는 보통 합성(source-over)으로 그려 밝은 곳에서도 하얗게 날지 않고 금색이 유지된다.
      if (burst.gold) ctx.globalCompositeOperation = 'source-over';
      for (let j = 0; j < rings; j++) {
        const rr = r * (1 - j * 0.16);
        ctx.globalAlpha = fade * (1 - j * 0.2) * (burst.gold ? 0.75 : 1);
        ctx.strokeStyle = burst.gold ? (j === 1 ? '#ffb340' : j === 2 ? '#ffe9a8' : '#ffd23f') : burst.tier === 0 ? '#9ff0dc' : j === 1 ? '#9ff0dc' : '#fff2c4';
        // 금빛 고리는 보통 합성이라 적을 가릴 수 있어 가늘게(밝기 대신 색으로 읽힌다)
        ctx.lineWidth = (burst.tier === 0 ? 6 : burst.gold ? 15 : 10 + burst.tier * 4) * fade + 2;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1, rr), 0, TAU);
        ctx.stroke();
      }
      if (burst.gold) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fade * (burst.gold ? 0.16 * fade : burst.tier === 0 ? 0.12 : 0.2 + burst.tier * 0.05);
      ctx.drawImage(glowSprite(burst.gold ? '#ffc94a' : '#fff4d0', 128), cx - r, cy - r, r * 2, r * 2);
    }
    for (let i = roars.length - 1; i >= 0; i--) {
      const roar = roars[i];
      roar.t += dt;
      if (roar.t < 0) continue;
      const k = roar.t / roar.max;
      if (k >= 1) { roars.splice(i, 1); continue; }
      ctx.globalAlpha = (1 - k) * 0.8;
      ctx.strokeStyle = roar.red ? '#ff4a2a' : '#ff8a4a';
      ctx.lineWidth = 8 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(roar.x, roar.y, 30 + easeOutCubic(k) * 280, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawBeam(state) {
    const lh = state ? state.lighthouse : TITLE_WORLD.lighthouse;
    const angle = clock * 0.8;
    const level = state ? bestiary.beamLevel(state) : 1; // v0.19 등대 불빛(체력)
    if (level <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = level;
    ctx.translate(lh.x, lh.y - 116);
    ctx.globalCompositeOperation = 'lighter';
    // 빛줄기 모양은 고정 그라디언트로 한 번 만들고 회전만 한다.
    ctx.fillStyle = beamGradient();
    for (const offset of [0, Math.PI]) {
      ctx.save();
      ctx.scale(1, 0.6);
      ctx.rotate(angle + offset);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(-0.13) * 400, Math.sin(-0.13) * 400);
      ctx.lineTo(Math.cos(0.13) * 400, Math.sin(0.13) * 400);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  let beamFill = null;
  function beamGradient() {
    if (!beamFill) {
      beamFill = ctx.createLinearGradient(0, 0, 400, 0);
      beamFill.addColorStop(0, 'rgba(255,240,200,0.3)');
      beamFill.addColorStop(1, 'rgba(255,240,200,0)');
    }
    return beamFill;
  }

  // 화면 좌표 레이어(말풍선, 화면 밖 화살표, 조이스틱, 피격 비네트)
  function drawScreenLayer(state, options) {
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    const w = cssWidth;
    const h = cssHeight;
    if (state && !stage.quiet()) { // v0.27 보스 연출 동안 말풍선 · 화살표는 쉰다
      const under = (options.hudInset || 0) + 6; // 위쪽 HUD(보스 체력 막대 · 할 일 줄) 아래 끝: 말풍선 몸통은 이 아래로만 뜬다
      for (const bubble of state.bubbles) {
        // 자리가 정해진 말풍선(예: 금빛 귀환 때 등대 위)은 그 자리에 띄운다.
        // 새벽 장면의 말풍선(예: 누리 "저 강 건너도 불이 꺼졌대")은 등대 앞 모임에 선 그 주민 위에 띄운다.
        const caged = bubble.named === 'nuri' && state.boss && state.boss.state !== 'dead';
        const basket = caged && state.boss.type === 'heron' ? heron.basket() : null;
        const owner = bubble.x != null
          ? { x: bubble.x, y: bubble.y + 50 }
          : caged
            ? (basket ? { x: basket.x, y: basket.y + 14 } : { x: state.boss.x, y: state.boss.y - 120 })
            : (state.line.find(villager => villager.named === bubble.named) || state.lost.find(villager => villager.named === bubble.named)
              || (dawnScene.active() ? dawnScene.figure(bubble.named) : null));
        if (!owner) continue;
        const s = worldToScreen(camera, owner.x, owner.y - 50);
        if (s.x < 10 || s.x > w - 10 || s.y < 40 || s.y > h - 10) continue;
        ctx.font = '700 13px Afterlight, "Noto Sans KR", sans-serif';
        const label = `${bubble.text}`;
        const tw = ctx.measureText(label).width + 18;
        // 화면 가장자리에서 잘리지 않게 말풍선 몸통만 안쪽으로 당긴다(꼬리는 주인 위치 그대로).
        const bx = clamp(s.x, tw / 2 + 6, w - tw / 2 - 6);
        const by = Math.max(s.y - 26, under); // 보스 이름과 체력 막대에 겹쳐 둘 다 못 읽던 것(HUD는 캔버스 위에 있다)
        ctx.beginPath();
        ctx.roundRect(bx - tw / 2, by, tw, 24, 12);
        if (by <= s.y - 26) { ctx.moveTo(s.x - 5, s.y - 3); ctx.lineTo(s.x, s.y + 4); ctx.lineTo(s.x + 5, s.y - 3); }
        // 밝은 금빛 효과 위에서도 말풍선이 떠 보이도록 어두운 테를 두른다.
        ctx.strokeStyle = 'rgba(40,26,22,0.55)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,250,236,0.96)';
        ctx.fill();
        ctx.fillStyle = '#3a2c2a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, bx, by + 12);
      }
      if (state.phase === 'playing' || state.phase === 'cards' || state.phase === 'chest') {
        golden.drawScreen(state, w, h);
        drawIndicators(state, w, h);
        bestiary.drawScreen(state, w, h);
        beasts.drawScreen(state, w, h); // v0.21 왕거미(위협)
        seals.drawScreen(state, w, h); // v0.21 봉인 상자·부엉이 둥지(상자 표시보다 먼저)
        pickupFx.drawScreen(state, w, h);
        arsenal.drawScreen(state, w, h);
      }
    }
    const stick = options.stick;
    if (stick && stick.active) {
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = 'rgba(255,240,210,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(stick.ox, stick.oy, stick.radius, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,214,122,0.55)';
      ctx.beginPath();
      ctx.arc(stick.kx, stick.ky, 20, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (state && state.tutorial.step === 'move' && !(stick && stick.active)) {
      const t = (clock % 1.6) / 1.6;
      const cx = w / 2 + Math.sin(t * TAU) * 46;
      const cy = h * 0.72;
      ctx.globalAlpha = 0.85 * Math.sin(t * Math.PI) + 0.15;
      ctx.strokeStyle = 'rgba(255,240,210,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w / 2, cy, 58, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = '#fff6e0';
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (hurtVignette > 0) {
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
      g.addColorStop(0, 'rgba(255,40,60,0)');
      g.addColorStop(1, `rgba(255,40,60,${0.45 * hurtVignette})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    if (state && state.phase === 'playing' && (bossTint > 0.01 || state.wave.warningAt !== null || state.t < state.wave.activeUntil)) {
      const wave = state.wave.warningAt !== null ? 0.5 + Math.sin(clock * 9) * 0.5 : state.t < state.wave.activeUntil ? 0.6 : 0;
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(${wave ? '60,10,70' : '120,20,10'},${Math.max(bossTint * 0.35, wave * 0.4)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    if (camera.flash > 0) {
      ctx.globalAlpha = camera.flash * 0.55;
      ctx.fillStyle = camera.flashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }

  function drawIndicators(state, w, h) {
    const margin = 28;
    const top = 70;
    const lh = state.lighthouse;
    // 등대 화살표는 화면 밖이면 항상 보인다. 첫 맡기기 전(줄이 있을 때) 맥동하고,
    // v0.12: 등대가 충전됐고 맡기기 인원이 금빛 문턱(n) 이상이면 금빛으로 맥동한다(v0.11의 5명 기준 대체).
    const firstBankPending = state.stats.banks === 0 && state.line.length > 0;
    const goldReady = golden.lighthouseGoldReady(state);
    // v0.19 빛갉이가 등대를 갉는 중이면 등대 화살표가 붉게 빨리 맥동한다(위협이 금빛 준비보다 먼저)
    const gnawed = bestiary.gnawCount() > 0;
    // v0.28 진화할 준비가 되면 등대 화살표가 속성 색으로 뛰고 진화할 무기 그림이 붙는다
    const fuse = nextFuse(state);
    const items = [{ x: lh.x, y: lh.y - 40, color: gnawed ? '#ff6a4a' : fuse ? taColor(fuse.el) : goldReady || firstBankPending ? '#ffd27a' : '#7fe8d0', pulse: gnawed || Boolean(fuse) || goldReady || firstBankPending, gold: goldReady && !gnawed && !fuse, danger: gnawed, fuse }];
    const seen = new Set();
    for (const villager of state.lost) {
      if (villager.status === 'hiding' || villager.status === 'homing') continue;
      // 손주와 장날 춤꾼은 사건 표시(festival)가, v0.21 봉인 상자는 sealFx 배지가, 부엉이 둥지는 UI 화살표(남은 초)가 따로 가리킨다.
      if (villager.kid || villager.dancing || seals.marked(villager)) continue;
      const key = villager.named || villager.cluster || villager.id;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ x: villager.x, y: villager.y - 10, color: villager.status === 'dropped' ? '#ffffff' : '#ffc860', named: villager.named, dot: true });
    }
    const boss = state.boss;
    if (boss && boss.state !== 'dead') items.push({ x: boss.x, y: boss.y - (boss.type === 'heron' ? heron.altitude() + 20 : 40), color: '#ff5a4a' });
    // v0.21 §5.1 봉인 도둑 부엉이: 화면 밖에서 오는 쪽을 주황으로 맥동해 가리킨다(떠나는 도둑은 빼고)
    for (const enemy of state.enemies) {
      if (enemy.thief && !enemy.dead && enemy.state !== 'leave') items.push({ x: enemy.x, y: enemy.y - 30, color: '#ff9a3c', pulse: true });
    }
    for (const item of items) {
      const s = worldToScreen(camera, item.x, item.y);
      if (s.x > margin && s.x < w - margin && s.y > top && s.y < h - margin) continue;
      const cx = w / 2;
      const cy = (h + top) / 2;
      const dx = s.x - cx;
      const dy = s.y - cy;
      const scale = Math.min((w / 2 - margin) / Math.abs(dx || 1e-6), ((h - top) / 2 - margin) / Math.abs(dy || 1e-6));
      const x = cx + dx * scale;
      // 위쪽 가운데는 DOM 팁 줄이 덮으므로 표시를 그 아래로 내린다(v0.12: 사건 예고 팁이 자주 뜬다).
      const y = Math.abs(x - cx) < 150 ? Math.max(cy + dy * scale, 148) : cy + dy * scale;
      const pulse = item.pulse ? 1 + Math.sin(clock * (item.danger ? 14 : 8)) * (item.danger ? 0.24 : 0.18) : 1;
      ctx.save();
      ctx.translate(x, y);
      if (item.danger) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.5 + 0.4 * Math.sin(clock * 14);
        ctx.drawImage(glowSprite('#ff6a4a', 32), -24, -24, 48, 48);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
      if (item.gold) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.45 + 0.35 * Math.sin(clock * 8);
        ctx.drawImage(glowSprite('#ffc94a', 32), -24, -24, 48, 48);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
      if (item.dot) {
        ctx.fillStyle = item.color;
        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.arc(0, 0, item.named ? 9 : 6, 0, TAU);
        ctx.fill();
        if (item.named) {
          ctx.fillStyle = '#2a2030';
          ctx.font = '800 10px Afterlight, "Noto Sans KR", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(NAMED_LABEL[item.named]?.[0] || '', 0, 0.5);
        }
      } else {
        ctx.rotate(Math.atan2(dy, dx));
        ctx.scale(pulse, pulse);
        ctx.fillStyle = item.color;
        ctx.strokeStyle = 'rgba(14,10,24,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(14, 0); ctx.lineTo(-6, -11); ctx.lineTo(-2, 0); ctx.lineTo(-6, 11);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
      }
      ctx.restore();
      if (item.fuse && !item.danger) {
        const d = Math.hypot(dx, dy) || 1;
        const s = 40 * (1 + 0.08 * Math.sin(clock * 8));
        ctx.drawImage(kiCanvas(item.fuse.weapon, item.fuse.el), x - (dx / d) * 30 - s / 2, y - (dy / d) * 30 - s / 2, s, s);
      }
    }
    festival.drawIndicators(state, w, h, top);
  }

  // 쓰러짐: 등불이 깜빡이며 꺼지고, 색이 빠지고, 어둠이 피오 쪽으로 조여 온다.
  function drawFallenOverlay() {
    const k = clamp((clock - fallenAt) / 1.6, 0, 1);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'saturation';
    ctx.globalAlpha = k * 0.85;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (Math.random() < 0.5) {
      const vx = camera.x + (Math.random() - 0.5) * camera.viewW;
      const vy = camera.y - camera.viewH / 2 + Math.random() * camera.viewH * 0.4;
      particles.spawn({ kind: 'shard', x: vx, y: vy, vx: 10, vy: 30, gravity: 10, drag: 0.5, size: 1.8, life: 2.4, color: '#7a7478', spin: 3, additive: false });
    }
  }

  // ── 메인 그리기 ──
  function render(state, dt, options = {}) {
    mark = performance.now();
    let t21 = 0; // v0.21 새 그림 구간 시작 시각(v21Ms에 더한다)
    clock += dt;
    sprites.beginFrame();
    burstKillsThisFrame = 0;
    villageLitNow = options.villageLit ?? 0;
    lastStateT = state ? state.t : 0;
    v21Ms = 0;
    v22Ms = 0;
    if (camera.kick > 0) {
      shakeOff = camera.trauma <= 0.0001;
      camera.kick = 0;
    }
    hurtVignette = Math.max(0, hurtVignette - dt * 2.2);
    const boss = state?.boss;
    bossTint += ((boss && boss.state !== 'dead' && state.phase === 'playing' ? 1 : 0) - bossTint) * Math.min(1, dt * 2);
    for (let i = flashes.length - 1; i >= 0; i--) {
      flashes[i].life -= dt;
      if (flashes[i].life <= 0) flashes.splice(i, 1);
    }
    particles.update(dt);
    killHeat *= Math.exp(-dt * 6);
    const night = mode === 'night' && state;
    // v0.27 보스 연출 시간표와 카메라 배율(보스전은 조금 물러나고, 등장 · 처치는 당긴다)
    if (night) bossSeenUpdate(state);
    stage.calm(prefersReduced || shakeOff || Boolean(options.reduceMotion));
    stage.update(dt, night ? state : null, Boolean(night && state.phase !== 'ended' && ((state.boss && state.boss.type === 'beetle' && state.boss.state !== 'dead') || actBossNear(state))));
    const cine = stage.view();
    bossShot = cine.on && cine.follow > 0.25;
    zoomCamera(camera, night ? cine.fight * cine.zoom : 1);
    // 연출이 옮긴 카메라 자리는 다음 프레임의 따라가기에 섞이지 않게 되돌려 놓고 시작한다
    if (cineBase.on) {
      camera.x = cineBase.x;
      camera.y = cineBase.y;
      cineBase.on = false;
    }
    const towerAt = night ? state.lighthouse : TITLE_WORLD.lighthouse;
    towerX = towerAt.x;
    towerY = towerAt.y;
    if (night && fallenAt < 0 && (state.phase === 'fallen' || state.result === 'fallen')) fallenAt = clock;
    if (night && !dawnScene.active() && !stage.homing() && (state.phase === 'dawn' || state.result === 'dawn')) startDawn(state);
    const dawnK = night ? dawnScene.progress(clock) : 0;
    if (night && boss && boss.state === 'dead') ashTurn = Math.min(1, ashTurn + dt * 0.5);
    if (ashTimer > 0) ashTimer -= dt;
    if (night) {
      // 바쁜 구간: 물결 예고·진행, 장날 진행, 적 밀집(120마리 이상)
      const event = state.event;
      const crowded = state.phase === 'playing' && (state.wave.warningAt !== null || state.t < state.wave.activeUntil
        || (event && event.id === 'market' && event.stage === 'active') || state.enemies.length > 120);
      busy += ((crowded ? 1 : 0) - busy) * Math.min(1, dt * 3);
      golden.update(dt, state, busy);
      thread.update(dt, state, busy);
      graze.update(dt, state, busy);
      practiceFx.update(dt, state, busy);
      roster.update(dt, state, busy);
      bestiary.update(dt, state, busy);
      arsenal.update(dt, state, busy);
      pickupFx.update(dt, state, busy);
      t21 = performance.now();
      beasts.update(dt, state, busy);
      legend.update(dt, state, busy);
      seals.update(dt, state, busy);
      mothFade = actSky.mothAlpha(state);
      v21Ms += performance.now() - t21;
      t21 = performance.now();
      sig.update(dt, state, busy);
      emberFx.update(dt, state);
      formFx.update(dt, state);
      toolFx.update(dt, state);
      stepFx.update(dt, state);
      heroLook = sig.lookKey(state);
      if (heroLook !== warmedLook) warmHeroLook(state, heroLook);
      v22Ms += performance.now() - t21;
      festival.update(dt, state);
      heron.update(dt, state);
      if (scene.fx) {
        scene.fx.setWindows(options.nightWindows ?? 0);
        scene.fx.update(dt, state);
      }
      // 장날 등불 줄은 예고(130초) 때 미리 굽는다(140초 시작 프레임이 튀지 않게).
      if (event && event.id === 'market' && event.stage === 'announce' && garlandFor !== event) {
        garlandFor = event;
        sprites.prewarm(() => festival.prebake(event, EVENTS.market.ringR));
      }
    }

    if (night) {
      const bounds = state.world;
      if (dawnK > 0) {
        // 새벽: 카메라가 등대 앞 모임 쪽으로 천천히 옮겨 간다. 나루는 배다리(해오라기의 등불)와 건넛마을도 함께 담는다.
        const lh = state.lighthouse;
        const focusX = scene.fx ? (lh.x + FERRY_GEOM.pontoonX) / 2 + 10 : lh.x;
        const focusY = scene.fx ? FERRY_GEOM.bottom + 20 : lh.y + 30;
        const m = clamp(dawnK * 1.5, 0, 1);
        updateCamera(camera, { x: lerp(state.player.x, focusX, m), y: lerp(state.player.y, focusY, m) }, bounds, dt, 0, -20);
      } else {
        const boss = state.boss && state.boss.state !== 'dead' ? state.boss : null;
        // v0.24 막 보스(왕밤송이 · 왕거미)도 가까이 있으면 담는다: 전에는 피오만 따라가 막 보스가 위쪽 HUD(보스 막대 · 할 일 줄) 밑에 반쯤 가려졌다
        const act = boss ? null : actBossNear(state);
        if (boss || act) {
          const pl = state.player;
          const focus = boss || act;
          // 상단 HUD 높이: main.js가 잰 실제 아래 끝(하트 · 막대 · 가방 · 보스 막대 · 할 일 줄) + 여유. 못 쟀으면 옛 짐작(세 줄 165)
          const hudWorld = ((options.hudInset > 0 ? options.hudInset + 10 : 165)) / camera.zoom;
          // 해오라기는 날아 있으므로 몸(땅 위 고도)과 그림 맨 위를 기준으로 담는다.
          const flying = Boolean(boss) && boss.type === 'heron';
          const bodyY = act ? act.y - 50 : flying ? boss.y - heron.altitude() - 20 : boss.y - 80;
          const headY = act ? act.y - (BA_TOP[act.kind] || 90) * ((act.radius || 54) / (BA_R[act.kind] || 54)) - 6 : flying ? heron.top() : boss.y - BA_TOP.beetle * ((boss.radius || 66) / BA_R.beetle) - 6;
          let tx = lerp(pl.x, focus.x, act ? 0.25 : 0.35);
          // v0.27 큰 몸이 옆으로 잘리지 않게: 보스 몸(반폭 90쯤)이 화면 안에 들도록 당긴다(피오 여유 60이 먼저, 아래 줄)
          if (!flying) tx = clamp(tx, focus.x - camera.viewW / 2 + 90, focus.x + camera.viewW / 2 - 90);
          let ty = lerp(pl.y, bodyY, act ? 0.25 : 0.35);
          // 보스 머리가 HUD 아래로 오도록 카메라 중심 상한, 피오가 화면 아래 90 안에 남도록 하한
          const maxY = headY + camera.viewH / 2 - hudWorld;
          const minY = pl.y - camera.viewH / 2 + 90;
          if (ty > maxY) ty = Math.max(maxY, minY);
          tx = clamp(tx, pl.x - camera.viewW / 2 + 60, pl.x + camera.viewW / 2 - 60);
          if (flying && boss.state === 'telegraph') {
            // 내리꽂기 예고 중에는 끝점 원(물/땅)이 화면 안에 들어오는 것이 먼저다(HUD 아래 ~ 화면 아래 여백 사이).
            const R = 60;
            ty = clamp(ty, boss.y2 + R - camera.viewH / 2, boss.y2 - R - hudWorld + camera.viewH / 2);
            tx = clamp(tx, boss.x2 + R - camera.viewW / 2, boss.x2 - R + camera.viewW / 2);
          }
          updateCamera(camera, leaned(tx, ty, state, options), bounds, dt, 0, 0);
        } else {
          const focus = golden.cameraFocus();
          if (focus.w > 0) {
            // 금빛 귀환: 등대(빛기둥 뿌리) 쪽으로 카메라를 잠시 당긴다. 피오는 화면 안(가장자리 여유)에 남긴다.
            const pl = state.player;
            let tx = lerp(pl.x + pl.vx * 0.28, focus.x, focus.w);
            let ty = lerp(pl.y + pl.vy * 0.28 - 40, focus.y, focus.w);
            tx = clamp(tx, pl.x - camera.viewW / 2 + 70, pl.x + camera.viewW / 2 - 70);
            ty = clamp(ty, pl.y - camera.viewH / 2 + 100, pl.y + camera.viewH / 2 - 120);
            updateCamera(camera, leaned(tx, ty, state, options), bounds, dt, 0, 0);
          } else {
            // v0.19 앞보기 0.28 → 0.22(덜 출렁이게). v0.22 절정 기울이기가 없으면 옛 목표 그대로(피오 + 앞보기)
            const pl = state.player;
            updateCamera(camera, leaned(pl.x + pl.vx * 0.22, pl.y + pl.vy * 0.22 - 40, state, options), bounds, dt, 0, 0);
          }
        }
      }
    } else {
      updateCamera(camera, { x: TITLE_WORLD.lighthouse.x + Math.sin(clock * 0.15) * 30, y: TITLE_WORLD.lighthouse.y - 60 }, TITLE_WORLD, dt);
    }
    if (night && cine.follow > 0.001) {
      cineBase.on = true;
      cineBase.x = camera.x;
      cineBase.y = camera.y;
      camera.x = lerp(camera.x, cine.x, cine.follow);
      camera.y = lerp(camera.y, cine.y, cine.follow);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#0b1620';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    applyCameraTransform(ctx, camera, pixelRatio);
    lap('pre');
    scene.world.drawGround(ctx, camera);
    lap('ground');
    if (night && scene.fx) {
      // 나루: 흐르는 물결·안개 띠·다리(모두 인물 아래). 적과 예고는 그 위에 그려 안개가 판을 가리지 않는다.
      scene.fx.drawUnder(state);
      heron.drawShadow(state);
      lap('water');
    }
    particles.draw(ctx, 'under');
    if (night) {
      thread.drawUnder(state); graze.drawUnder(state); roster.drawUnder(state); emberFx.drawUnder(state); formFx.drawUnder(state); toolFx.drawUnder(state); pickupFx.drawUnder(state); bestiary.drawUnder(state); arsenal.drawUnder(state);
      t21 = performance.now();
      legend.drawUnder(state); // v0.21 달무리 바닥 빛
      beasts.drawUnder(state); // v0.21 거미줄 판(인물보다 먼저: 밟고 서 있는 것으로 보이게)
      v21Ms += performance.now() - t21;
      lap('expUnder');
    }
    collectDrawables(night ? state : null, options.villageLit ?? 0, options);
    // 깊이 정렬(삽입 정렬: 이전 프레임과 순서가 거의 같아 빠르다)
    for (let i = 1; i < drawCount; i++) {
      const item = drawPool[i];
      let j = i - 1;
      while (j >= 0 && drawPool[j].y > item.y) {
        drawPool[j + 1] = drawPool[j];
        j--;
      }
      drawPool[j + 1] = item;
    }
    lap('collect');
    for (let i = 0; i < drawCount; i++) drawItem(drawPool[i], state);
    if (night) stage.drawBody(); // v0.27 처치 중인 보스 몸
    if (night && state.boss && state.boss.type === 'heron') heron.draw(state, true); // 나는 해오라기는 인물·소품 위
    if (night && scene.fx && dawnK > 0) heron.drawDawn(scene.fx.dawnTime(), scene.fx.pontoonLamp(), () => scene.fx.lanternDropped());
    lap('sprites');

    // 밤 조명(나루는 어둠 색이 조금 더 물빛이다)
    let darkness = mode === 'title' ? 0.62 : 0.8;
    let tint = night && scene.fx ? '#061420' : '#050a18';
    if (night) {
      addLights(state);
      // v0.21 막 하늘: 1막은 그대로, 2막은 짙은 남색, 3막은 붉은 기운이 도는 보랏빛(막이 바뀌면 2.5초 동안 섞는다)
      const sky = actSky.shade(state, Boolean(scene.fx));
      stepFx.tint(state, sky); // v0.27 단계마다 밤 색이 다르다(꺼져 가는 밤은 등대 불빛만큼 어두워진다)
      darkness = lerp(0.8 + sky.dark, 0.62, ashTurn);
      let tr = sky.r;
      let tg = sky.g;
      let tb = sky.b;
      // v0.20 깊은 밤: 어둠이 조금 더 짙고 남보랏빛(붉은 달 기운·불티는 bestiaryFx가 조명 위에)
      if (bestiary.deepNight(state)) {
        darkness = Math.min(0.9, darkness + 0.035);
        // 1막은 v0.20 그대로(남보라), 2·3막은 막 색이 바뀐 만큼 그 위에 얹는다
        if (scene.fx) { tr = 11; tg = 11; tb = 44; } else { tr = 16 + (tr - 5) * 0.6; tg = 8 + (tg - 10) * 0.6; tb = 38 + (tb - 24) * 0.6; }
      }
      if (dawnK > 0) {
        // 새벽: 어둠 막 자체가 남색 → 복숭앗빛으로 바뀌며 옅어진다(추가 전체 화면 합성 없이 따뜻해진다).
        // v0.21: 지금 막의 어둠 색(3막이면 붉은 보랏빛)에서 이어서 바뀐다.
        darkness = lerp(darkness, 0.2, dawnK);
        tr = lerp(tr, 210, dawnK);
        tg = lerp(tg, 120, dawnK);
        tb = lerp(tb, 80, dawnK);
      }
      tint = `rgb(${Math.round(tr)},${Math.round(tg)},${Math.round(tb)})`;
      if (fallenAt >= 0) darkness = Math.min(0.95, darkness + clamp((clock - fallenAt) / 1.6, 0, 1) * 0.2);
      if (cine.dark > 0) darkness = lerp(darkness, 0.965, cine.dark); // v0.27 보스 등장 · 처치: 둘레가 까맣게 가라앉는다
    } else {
      const lh = TITLE_WORLD.lighthouse;
      lighting.add(lh.x, lh.y - 60, 300, 1, '#9ff0dc', 0.2);
      lighting.add(lh.x, lh.y - 116, 110, 1, '#fff0c0', 0.4);
      for (const house of scenes.orchard.world.houses) lighting.add(house.x, house.y - 26, 50 + Math.min(4, clamp((options.villageLit ?? 0) - house.variant * 4, 0, 4)) * 22, 0.9, '#ffcf7a', 0.25);
      for (const villager of options.villagers || []) if (!villager.unknown) lighting.add(villager.x, villager.y - 12, 60, 0.9, '#ffcf7a', 0.2);
      scenes.orchard.ambience.addLights(lighting, camera, clock);
    }
    lighting.render(ctx, camera, pixelRatio, darkness, tint);
    if (night) {
      // v0.21 막 하늘(서쪽 달·동쪽 붉은 기운): 어둠 막 바로 위, 등대 빛줄기·적 눈·예고보다 아래
      t21 = performance.now();
      actSky.drawSky(ctx, state, pixelRatio, cssWidth, cssHeight, dawnK, busy);
      v21Ms += performance.now() - t21;
    }
    lap('lighting');

    // 조명 위 레이어
    applyCameraTransform(ctx, camera, pixelRatio);
    if (dawnK < 0.6) drawBeam(night ? state : null);
    // 바쁠 때 배경 반딧불·떠오르는 불티를 줄인다(적이 묻히지 않게).
    scene.ambience.drawOver(ctx, camera, clock, dt, particles, (1 - dawnK) * (1 - busy * 0.6));
    if (night && scene.fx) scene.fx.drawOverDark(state, (1 - dawnK) * (1 - busy * 0.5));
    lap('beam');
    if (night) {
      if (dawnK <= 0 && fallenAt < 0) drawLighthouseRing(state);
      festival.drawOver(state, busy);
      lap('fest');
      golden.drawWorldOver(state, busy);
      lap('goldWorld');
      thread.drawWorld(state, busy);
      graze.drawWorld(state, busy);
      practiceFx.drawWorld(state);
      roster.drawWorld(state);
      bestiary.drawWorld(state, busy);
      arsenal.drawWorld(state, busy);
      pickupFx.drawWorld(state, busy);
      t21 = performance.now();
      actSky.drawBreak(ctx, state, camera); // v0.21 숨 고르기: 등대 종소리 파문
      beasts.drawWorld(state); // 거미줄 반짝임·발 묶임 실·도깨비불 몸
      legend.drawWorld(state); // 은하수·달무리·불꽃 요새 불꽃
      seals.drawWorld(state); // 봉인 상자 빛기둥·반짝임
      v21Ms += performance.now() - t21;
      t21 = performance.now();
      stepFx.drawWorld(state); // v0.27 단계 규칙: 바람결 · 떨어지는 별
      if (!bossShot) {
        emberFx.drawWorld(state); // v0.27 불씨 능력(불길 · 거미줄 · 밤송이 · 불나방 …)
        formFx.drawWorld(state); // v0.27 둘째 진화(불구덩이 · 번개 그물 · 포탄 · 던지는 등불 …)
        toolFx.drawWorld(state); // v0.28 새 무기 · 속성
      }
      sig.drawWorld(state); // v0.22 껍데기 테·금, 성난 보스, 머금기 고리·줄 등불, 붙잡혔던 사람, 예고 원 "보스 들어옴"
      v22Ms += performance.now() - t21;
      lap('expWorld');
      drawLineThread(state);
      drawShots(state);
      roster.drawShots(state);
      arsenal.drawShots(state);
      t21 = performance.now();
      legend.drawShots(state); // v0.21 불꽃 탄
      beasts.drawShots(state); // v0.21 거미줄 덩이
      v21Ms += performance.now() - t21;
      bestiary.drawShots(state); // 적 탄(가시)은 우리 탄 위
      if (ashTimer > 0) scene.ambience.ashFall(particles, camera, ashTimer);
    }
    lap('shots');
    drawBursts(dt);
    drawPillars(dt, night ? state : null);
    if (night) {
      golden.drawFxOver(state);
      thread.drawFx(state);
      graze.drawFx(state);
      roster.drawFx(state);
      if (!bossShot) {
        emberFx.drawFx(state);
        formFx.drawFx(state);
        toolFx.drawFx(state);
      }
      bestiary.drawFx(state);
      arsenal.drawFx(state);
      pickupFx.drawFx(state);
      t21 = performance.now();
      legend.drawFx(state); // v0.21 달무리 내리침·불꽃 탄 터짐
      v21Ms += performance.now() - t21;
      lap('expFx');
    }
    lap('bursts');
    particles.draw(ctx, 'over');
    if (night) {
      golden.drawOverParticles(state);
      stage.drawOrbit(state, false);
      stage.drawOrbit(state, true);
    }
    lap('particles');
    if (night) {
      drawEyes(state);
      lap('eyes');
      drawStunMarks(state);
      golden.drawSleep(state);
      drawDropTimers(state);
      drawSnapsAndHugs(dt);
      drawTelegraphs(state);
      t21 = performance.now();
      beasts.drawTele(state); // v0.21 새 적 예고(피오 반투명 실루엣보다 먼저)
      v21Ms += performance.now() - t21;
      drawGuideMarks(state);
      drawPlayerGhost(state);
      lap('eyesTele');
      // v0.15 엄지 동작 안내(맨 위 월드 레이어): 연습 글자·칭찬 글자, "×N" 배지, 열기 게이지, 엄지 떼기 그림
      thread.drawTop(state);
      graze.drawTop(state);
      practiceFx.drawTop(state);
      bestiary.drawTop(state);
      arsenal.drawTop(state);
      pickupFx.drawTop(state);
      t21 = performance.now();
      beasts.drawTop(state); // v0.21 새 적 눈·큰 멧돼지 왕관
      toolFx.drawTop(state, kiCanvas); // v0.28 진화하는 순간
      stage.drawOver(state); // v0.27 등장 빛줄기·처치·떠오른 불씨
      seals.drawTop(state); // v0.21 둥지 남은 시간 고리
      v21Ms += performance.now() - t21;
      lap('expTop');
    } else lap('eyesTele');
    if (dawnK > 0) dawnScene.drawSky(ctx, cssWidth, cssHeight, pixelRatio, clock, particles, camera);
    if (night && fallenAt >= 0) drawFallenOverlay();
    drawScreenLayer(night ? state : null, options);
    lap('screen');
    // 미리 굽기: 밤에는 대기열을 조금씩, 타이틀·결과 화면에서는 나루 땅을 한 단계씩.
    if (night && state.phase !== 'ended') sprites.pump(PREWARM_MS);
    else if (mode === 'title' || (night && state.phase === 'ended')) {
      if (clock > 1.2) queuePioWarm();
      sprites.pump(PREWARM_MS);
      // 페이지가 막 뜬 첫 1.2초는 글꼴·DOM 준비와 겹치므로 비워 둔다(타이틀 첫 장면이 끊기지 않게).
      if (clock > 1.2) idleBuild();
    }
    lap('prewarm');
    timing.v21 = (timing.v21 || 0) * 0.95 + v21Ms * 0.05;
    timingRaw.v21 = v21Ms;
    // v0.22 몫은 구간 원시값(raw)에 넣지 않는다: perf.mjs가 raw를 모두 더해 프레임 작업으로 보므로 겹쳐 세지 않게 따로 둔다(stats().v22)
    timing.v22 = (timing.v22 || 0) * 0.95 + v22Ms * 0.05;
    lastV22 = v22Ms;
  }

  // 안내 표시: 첫 판 "등대로" 단계에서 등대에 빛기둥, 보스 첫 돌진 때 경로 위 돌등에 금빛 테두리.
  function drawGuideMarks(state) {
    const lh = state.lighthouse;
    if (state.tutorial.flags?.beam) {
      const pulse = 0.7 + Math.sin(clock * 5) * 0.3;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const top = camera.y - camera.viewH / 2 - 40;
      const gradient = ctx.createLinearGradient(0, top, 0, lh.y - 100);
      gradient.addColorStop(0, 'rgba(159,240,220,0)');
      gradient.addColorStop(1, `rgba(200,255,236,${0.32 * pulse})`);
      ctx.fillStyle = gradient;
      ctx.fillRect(lh.x - 26, top, 52, lh.y - 100 - top);
      ctx.globalAlpha = 0.5 * pulse;
      ctx.strokeStyle = '#bff8e8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(lh.x, lh.y, lh.radius + Math.sin(clock * 4) * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const boss = state.boss;
    if (boss && boss.hintStone >= 0 && state.t < boss.hintUntil) {
      const stone = state.stones[boss.hintStone];
      if (stone && !stone.broken) {
        const pulse = 0.6 + Math.sin(clock * 9) * 0.4;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = '#ffe08a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(stone.x, stone.y - 22, 26, 34, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.drawImage(glowSprite('#ffd27a'), stone.x - 40, stone.y - 62, 80, 80);
        ctx.restore();
      }
    }
  }

  return {
    camera,
    particles,
    stage, // v0.27 보스 연출(main.js가 등장을 부르고, 판을 멈출지 묻고, 소리 신호를 읽는다)
    resize,
    setMode,
    handleEvent,
    render,
    get world() { return scene.world; },
    night: () => scene.id,
    stats: () => ({ particles: particles.count(), sprites: sprites.size(), pending: sprites.pending(), builds: sprites.counters(), lights: lighting.count(), ferryBuilt: Boolean(scenes.ferry), ferryBuild: buildLog, busy: Math.round(busy * 100) / 100, cam: { x: camera.x, y: camera.y, zoom: camera.zoom, w: camera.viewW, h: camera.viewH, ox: camera.offsetX, oy: camera.offsetY }, timing: Object.fromEntries(Object.entries(timing).map(([k, v]) => [k, Math.round(v * 100) / 100])), raw: { ...timingRaw }, v22: lastV22 }),
  };
}
