// 화면 그리기: 땅 → 깊이 정렬한 소품·인물 → 밤 조명 합성 → (조명 위) 빛 효과·입자 → 적 눈 → 예고 → 화면 좌표 UI.
// 예고(빨강 채움·보라 점선·흰 깜빡임)는 어둠과 입자보다 위에, 적의 눈은 입자 위에 그려 항상 읽힌다.
// v0.12 금빛 귀환·진화·선물 연출은 golden.js, 판 중 사건(장날·손주들)은 festival.js가 맡고 여기서 레이어 순서대로 부른다.
// v0.13: 마을마다 맵이 다르다(state.world·state.lighthouse). 판 시작 때 적·주민 스프라이트를 예산 안에서 미리 굽는다.
// v0.18 캐릭터별 무기(피오 반딧불·회전 등불, 다올 얼음·번개, 도담 주인공·포탑·지뢰·토템)는 rosterFx.js가 그린다.
// v0.21 성장과 10분 한 판: 새 적·거미줄(nightBeasts.js), 전설 무기(legendFx.js), 봉인 상자·부엉이 둥지(sealFx.js), 막 하늘·숨 고르기(actSky.js).
//   모두 상태가 없으면 아무것도 그리지 않는다(옛 판·실험 판은 그대로). 새 그림 비용은 stats().timing.v21로 따로 잰다.
import { BOSS, PLAYER, EVOLVE, NIGHTS, EVENTS, STAGE_STEPS } from '../core/config.js';
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { createCamera, resizeCamera, updateCamera, applyCameraTransform, addTrauma, addFlash, worldToScreen, snapCamera, isOnScreen, zoomCamera } from './camera.js';
import { createParticles, glowSprite } from './particles.js';
import { createLighting } from './lighting.js';
import { createSprites, SP_MOB_ART } from './sprites.js';
import { HERO_WALK } from './heroLook.js';
import { GAIT_STRIDE, gaitSpeed, gaitTurn } from './gait.js';
import { MB_EYES, MB_STEPS, MB_TINTS, mbEyeAt, mbEyeSprite, mobArtOf } from './mobArt.js';
import { mobPose, mobTime } from './mobGait.js';
import { buildWorld } from './world.js';
import { buildVoyageWorld } from './voyageWorld.js';
import { createVoyageFx } from './voyageFx.js';
import { yardScale } from './voyageBake.js';
import { VOYAGE } from '../core/voyageTable.js';
import { seaZoom } from '../core/voyageHelm.js';
import { BD_BOSS, bdBubble, bdBubbleWidth, bdDraw, bdHand, bdStick } from './markerArt.js';
import { VX_BOOM_FIT, VX_FOE, VX_FORGED, VX_KILL, vxBand, vxBoom, vxBoomFrames, vxColumn, vxDrawBolt, vxHitBeat, vxHitState, vxStruck, vxWarmup } from './vfxArt.js';
import { createAmbience } from './ambience.js';
import { createDawnScene } from './dawn.js';
import { createGoldenFx, starSprite, noteSprite } from './golden.js';
import { createThreadFx } from './threadFx.js';
import { createGrazeFx } from './grazeFx.js';
import { createPracticeFx } from './practiceFx.js';
import { createFestivalFx } from './festival.js';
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
import { createEvoFx } from './evoFx.js';
import { createKillFx } from './killFx.js';
import { createStrikeFx } from './strikeFx.js';
import { createHitNumbers } from './hitNumbers.js';
import { gdCurve } from './groundArt.js';
import { kiCanvas, kiWarmList } from './kitIcon.js';
import { prDrawTower } from './propArt.js';
import { PL_HUB, PL_SAIL, plSails } from './placeArt.js';
import { taColor } from './toolArt.js';
import { arPut } from './armoryArt.js';
import { forgeLook, forgeStar } from '../core/items.js';
import { nextFuse } from '../core/fuse.js';
import { raidOn } from '../core/raid.js';
import { stepInfo } from '../core/difficulty.js';
import { windNow } from '../core/stepRules.js';
import { KIT_CAUSE_WEAPON, KIT_ELEMENT_BY_ID, fusedEl } from '../core/kit.js';
import { createStepFx } from './stepFx.js';
import { createMoveFx } from './moveFx.js';
import { createAimFx } from './aimFx.js';
import { createBossPane } from './bossPane.js';
import { createGuideFx } from './guideFx.js';
import { stepLook } from './stepLook.js';
import { BA_R, baLeapPose, baPoseFor, baWalk, baWalkCue, drawBossBody, drawBossGlow, bossArtScale, bossArtWarm } from './bossArt.js';
import { createBossStage } from './bossStage.js';
import { GROWTH_COPY } from '../core/growthCopy.js';

const TITLE_WORLD = NIGHTS.orchard.world; // 타이틀(마을)은 언제나 과수원
const CAMERA_LIFT = 40; // 화면 가운데 = 발에서 이만큼 위(위쪽 HUD 몫을 뺀 싸움터의 가운데에 몸이 선다)
// v0.40 보스전에는 위쪽에 보스 체력 막대가 한 줄 더 붙어, 위에 선 보스가 그 뒤로 숨었다. 막대 아래로 남는 싸움터의 가운데에 주인공이 서게 그만큼 더 내린다.
// 보스 쪽으로 당기는 것이 아니다: 보스가 어디로 가든 주인공 자리는 그대로다(오너 테스트 #9 "화면중심은 캐릭터가 되어야")
const CAMERA_BOSS_LIFT = 44;
const GHOST_ALPHA = 0.84; // 등대 · 나무 · 보스 뒤에 있거나 예고 안에 선 주인공. 0.6은 진화 무기가 여럿일 때 묻혔다
// 주인공이 뒤에 서면 가려지는 사물의 [가로 반폭, 높이]
const HIDE_BOX = { tree: [30, 40], house: [30, 40], nest: [30, 40], elder: [70, 120], windmill: [26, 100], pavilion: [48, 70], stall: [36, 34], hay: [20, 26] };
const GROUND_MS = 9; // 시작 화면에서 프레임마다 마을 땅을 칠하는 시간(v0.31 넓은 마을)
const PREWARM_MS = 2.5; // 판 시작 뒤 프레임마다 미리 굽기에 쓰는 시간
const TELEGRAPH_FLASH = 0.3; // 발동 0.3초 전부터 짙은 빨강으로 깜빡인다(예고 문법 3)
const ENEMY_CONTACT_PAD = 14; // 나방 접촉 직전 예고 거리 여유(월드 단위)
const WILD_PROPS = { tree: true, rock: true, bush: true, stump: true, hay: true, stonewall: true, elder: true, fence: true, mushroom: true }; // v0.32 단계마다 색이 바뀌는 사물(집 · 등대 · 가로등은 제 색 그대로)
const SWAY_PROPS = { tree: true, bush: true, elder: true, hay: true };
const NEW_BEAST_KINDS = { spider: true, spiderling: true, wisp: true, boar: true, queenSpider: true, hopper: true, starbug: true, bat: true, spiderEgg: true }; // v0.21 nightBeasts가 그리는 종류(v0.32 단계 몹 넷)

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
  // 마을마다 땅 · 소품 · 공기 · 장소 연출(fx)이 다르다
  const orchardWorld = buildWorld();
  const scenes = { orchard: { id: 'orchard', world: orchardWorld, ambience: createAmbience(orchardWorld), fx: null }, shore: null };
  // 갯마을은 처음 고를 때 만든다. 칠한 땅은 한 마을치만 들고 있는다(한 장이 30MB라 폰에서 둘을 함께 들면 무겁다)
  function sceneOf(night) {
    if (night === 'shore' && !scenes.shore) {
      const fx = createVoyageFx({ ctx, camera, particles, sprites, stage });
      const world = buildVoyageWorld(fx.warm); // v0.38 갯마을은 거북이 등대를 업고 바다를 건너는 밤이다
      scenes.shore = { id: 'shore', world, ambience: createAmbience(world, { mote: '#bfe4f2', fly: '#8ff0ff' }), fx };
    }
    return scenes[night] || scenes.orchard;
  }
  function worldOf(night) {
    const at = sceneOf(night);
    for (const other of Object.values(scenes)) if (other && other !== at && other !== scene) other.world.drop();
    return at.world;
  }
  let scene = scenes.orchard;
  let garlandFor = null;
  const dawnScene = createDawnScene(y => dawnRoad(y));
  const golden = createGoldenFx({ ctx, camera, particles, sprites });
  const festival = createFestivalFx({ ctx, camera, particles });
  // v0.14 실험: A 빛실 올가미(thread) · B 스침 불꽃(graze). state.thread / state.heat가 없으면(experiment: null) 아무것도 그리지 않는다.
  const strikes = createStrikeFx({ ctx, camera, particles }); // v0.31 한 방의 무게(섬광 · 빛살 · 충격 고리 · 땅 자국)
  const thread = createThreadFx({ ctx, camera, particles, strikes });
  const graze = createGrazeFx({ ctx, camera, particles });
  const practiceFx = createPracticeFx({ ctx, camera, particles }); // v0.15 연습 무리(따라 할 모양·칭찬 글자)
  const roster = createRosterFx({ ctx, camera, particles, sprites, strikes }); // v0.18 캐릭터별 무기·도담 설치물
  // v0.19 1탄 완성판: 새 적·중간 보스·등대 불빛(bestiary), 새 무기·진화(arsenal), 필드 물건(pickupFx). 깊이 정렬 type 14·15·16.
  // v0.21 봉인 상자: 부엉이가 채 가는 상자는 bestiary의 매단 주민 자리에 sealFx가 그린다(carried)
  // v0.27 보스 연출(등장 · 처치 · 전투 카메라 · 되찾은 불씨)
  const stage = createBossStage({ ctx, camera, particles });
  const seals = createSealFx({ ctx, camera, particles, sprites });
  const bestiary = createBestiaryFx({ ctx, camera, particles, sprites, stage, carried: (v, x, y, swing) => seals.drawCarried(v, x, y, swing) });
  const arsenal = createArsenalFx({ ctx, camera, particles, sprites, strikes });
  const pickupFx = createPickupsFx({ ctx, camera, particles, sprites });
  const beasts = createNightBeasts({ ctx, camera, particles, sprites, stage }); // v0.21 새 적(2막~)·거미줄 판·왕거미
  const legend = createLegendFx({ ctx, camera, particles, sprites }); // v0.21 전설 무기(깊이 정렬 type 17: 불꽃 요새)
  const actSky = createActSky(); // v0.21 막 하늘(어둠 색·달·동쪽 붉은 기운)과 숨 고르기 파문
  // v0.22 시그니처: 빛 머금기 · 보스 어둠 껍데기 · 우리 · 작은 포획자 · 성난 보스 · 예고 원 "보스 들어옴" · 진화 번쩍임
  const sig = createSignatureFx({ ctx, camera, particles, sprites });
  const emberFx = createEmberFx({ ctx, camera, particles, strikes }); // v0.27 불씨 능력
  const formFx = createFormFx({ ctx, camera, particles, strikes }); // v0.27 둘째 진화 12종
  const numbers = createHitNumbers({ ctx, camera }); // v0.31 피해 숫자
  const toolFx = createToolFx({ ctx, camera, particles, strikes }); // v0.28 새 무기 · 속성
  const evoFx = createEvoFx({ ctx, camera, particles, strikes }); // v0.30 진화한 무기 · 진화하는 순간
  const kills = createKillFx({ ctx, particles, camera }); // v0.30 쓰러지는 몸이 튕겨 나간다
  const stepFx = createStepFx({ ctx, camera, particles });
  const moveFx = createMoveFx({ ctx, camera, particles }); // v0.33 보스 특기(단계마다 다르다)
  const aimFx = createAimFx({ ctx, camera }); // v0.40 금빛 과녁과 하늘빛 점
  const bossPane = createBossPane({ ctx, camera }); // v0.40 내 이펙트가 덮어도 보스가 비쳐 보인다
  const guideFx = createGuideFx({ ctx, camera }); // v0.40 처음 겪는 공격의 안내(갈 곳 · 때릴 곳)
  let seaBoss = null; // v0.35 바다의 보스 셋(voyageBossFx.js). 항해하는 밤에만 있다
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
  const pushBestiary = (y, ref, a = 0, b = 0) => pushDraw(y, 14, ref, a, b);
  const pushArsenal = (y, ref, a = 0, b = 0) => pushDraw(y, 15, ref, a, b);
  const pushPickup = (y, ref, a = 0, b = 0) => pushDraw(y, 16, ref, a, b);
  const pushLegend = (y, ref, a = 0, b = 0) => pushDraw(y, 17, ref, a, b);
  const pushTool = (y, ref, a = 0, b = 0) => pushDraw(y, 18, ref, a, b);
  const pushEvo = (y, ref, a = 0) => pushDraw(y, 19, ref, a);
  const pushScene = (y, ref) => pushDraw(y, 20, ref);
  const pushSeaBoss = (y, ref) => pushDraw(y, 21, ref);

  // 주인공 그림(걷는 열두 장 · 서 있는 여덟 장)은 줄 맨 앞에 세워 굽는다. 그 스무 장이 되면 done을 부르고, 도담은 망치질 자세를 이어 굽는다
  function warmHero(char, look = '', done = null) {
    const jobs = [];
    for (const variant of char === 'dodam' ? [0, 1] : [char === 'daol' ? 2 : 0]) {
      for (const moving of [true, false]) for (let f = 0; f < (moving ? HERO_WALK : 8); f++) jobs.push([char === 'dodam' ? 'dodam' : 'pio', f, { moving, variant, look }, null]);
      if (done && jobs.length === HERO_WALK + 8) jobs.push(done);
    }
    sprites.prewarmFirst(jobs);
  }
  const heroOf = state => (state.experiment === 'builder' ? 'dodam' : state.experiment === 'weaver' ? 'daol' : 'pio');
  const dressed = look => look.replace(/^[^EW]*/, '');
  // v0.22 주인공 외형이 바뀌면(빛탄 단계·진화·별똥별·은하수 등) 새 모습을 다 구운 다음에 갈아입는다(바뀌는 순간 한꺼번에 굽지 않게)
  function warmHeroLook(state, look) {
    warmedLook = look;
    warmHero(heroOf(state), look, () => {
      if (warmedLook !== look) return;
      if (dressed(look) !== dressed(heroLook)) sig.glowHero(); // 진화한 빛깔이 들거나 장비를 걸치는 순간
      heroLook = look;
      sprites.dropLooks(look);
    });
  }
  // 시작 화면에서 고른 캐릭터(main.js가 알려 준다)
  let titleHero = 'pio';
  let titleHeroWarm = '';
  let titleStep = 'calm'; // 시작 화면에서 고른 단계와 마을(main.js titleStep)
  let titleNight = 'orchard';
  let titleStepWarm = '';
  let stepNow = 'calm'; // 이 판의 단계(땅 · 나무 · 밤 색: stepLook.js)

  // 계측: 땅을 판 시작에 몰아 칠한 시간(ms)
  const buildLog = { sync: 0 };
  // 밤 장면 고르기: 시작 화면을 바로 지나왔으면 남은 땅을 여기서 다 칠한다
  function sceneFor(id, step = 'calm') {
    const at = sceneOf(id);
    const t0 = performance.now();
    for (const other of Object.values(scenes)) if (other && other !== at) other.world.drop();
    at.world.dress(step);
    at.world.ready();
    buildLog.sync = Math.round((performance.now() - t0) * 10) / 10;
    return at;
  }
  // 시작 화면에서 쉬는 동안: 판 그림은 그리지 않고, 첫 판에 쓸 것을 조금씩 미리 굽는다(주인공 · 카드에 뜨는 무기 그림 · 주민 · 몹과 보스 · 이펙트).
  let titleWarm = false;
  function idle(dt) {
    clock += dt;
    sprites.beginFrame();
    if (clock > 1.2) { // 페이지가 막 뜬 첫 1.2초는 글꼴 · DOM 준비와 겹치므로 비워 둔다
      if (titleHeroWarm !== titleHero) {
        titleHeroWarm = titleHero;
        warmHero(titleHero);
      }
      if (!titleWarm) {
        titleWarm = true;
        for (const bake of kiWarmList()) sprites.prewarm(bake);
        for (let f = 0; f < MB_STEPS.moth; f++) for (const white of [false, true]) sprites.prewarm('moth', f, { white });
        for (let f = 0; f < 8; f++) for (let variant = 0; variant < 5; variant++) {
          sprites.prewarm('villager', f, { variant, moving: false, pose: 'crouch', lit: false });
          sprites.prewarm('villager', f, { variant, moving: true, lit: true });
        }
        // v0.30 붓질이 들어간 몹은 한 장에 1~3ms, 모두 1초쯤 걸린다. 첫 판 앞머리 7초가 그만큼 무거워서 시작 화면이 열려 있는 동안 다 굽는다
        warmMobs();
        bestiary.prewarm(null);
        beasts.prewarm(null);
      }
      const picked = `${titleNight} ${titleStep}`;
      if (titleStepWarm !== picked) { // 고른 마을과 단계에만 나오는 몹 · 보스(v0.33 보스의 몸 빛깔도 단계마다 다르다)
        titleStepWarm = picked;
        const night = NIGHTS[titleNight] || NIGHTS.orchard;
        if (night.voyage) warmFish();
        else beasts.prewarmStep(titleStep);
        warmBosses(night.acts || [], (STAGE_STEPS.find(step => step.id === titleStep) || STAGE_STEPS[0]).n);
      }
    }
    if (sprites.pump(PREWARM_MS) === 0 && clock > 1.2 && !vxWarmup()) kills.warmup();
    if (clock > 0.3) worldOf(titleNight).ready(performance.now() + GROUND_MS);
  }
  // 바쁜 정도(0~1): 물결·장날·적 밀집 때 1로 다가가며 비필수 입자·탄 잔상을 옅게 해 적이 묻히지 않게 한다.
  let busy = 0;
  // 한 프레임에 폭발로 쓰러진 적 수. 큰 폭발(수십 마리)에서 처치 섬광·빛이 겹쳐 하얗게 날지 않게 앞의 몇 마리만 온전히 그린다.
  let burstKillsThisFrame = 0;
  let bossStarAt = -9;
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
  let infusedAt = -9; // 빛을 머금은 시각: 그 고리와 레벨업 고리가 한자리에서 겹치지 않게 한다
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
    yardScale(camera.baseZoom * VOYAGE.zoom * pixelRatio * 1.06);
  }

  let dawnSharp = false; // 깬 순간의 배율로 구워 두었나
  const cineBase = { on: false, x: 0, y: 0 }; // v0.27 연출이 옮기기 전 카메라 자리
  const bossSeen = {}; // 처치 연출이 읽을 마지막 보스(종류별. 적 목록에서 이미 지워졌을 수 있다)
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
    kills.reset();
    strikes.reset();
    numbers.reset();
    toolFx.reset();
    evoFx.reset();
    stepFx.reset();
    moveFx.reset();
    aimFx.reset();
    guideFx.reset();
    stage.reset();
    cineBase.on = false;
    for (const kind of Object.keys(bossSeen)) bossSeen[kind] = null;
    if (scene.fx) scene.fx.reset();
    garlandFor = null;
  }

  // v0.36 시험장: 아래를 덮은 판의 위 끝(CSS px). 남은 자리의 가운데에 주인공이 오게 카메라를 내린다
  let liftTop = 0;
  let bossLean = 0; // 보스전에 들어선 만큼(bossStage view().lean)
  const viewLift = () => CAMERA_LIFT + CAMERA_BOSS_LIFT * (liftTop ? 0 : bossLean) - (liftTop ? (cssHeight / 2 - (62 + liftTop) / 2) / camera.zoom : 0);
  function setMode(next, state) {
    mode = next;
    if (next === 'night' && state) {
      stepNow = stepInfo(state).id;
      scene = sceneFor(state.night && state.night.id, stepNow);
    } else if (next === 'title') {
      scene = scenes.orchard;
    }
    const sea = Boolean(next === 'night' && state && state.voyage);
    seaBoss = sea ? scene.fx.bosses : null;
    stage.onWater(sea ? scene.fx.geyser : null);
    resetEffects();
    strikes.onWater(sea);
    if (next === 'night' && state) {
      if (state.voyage) {
        snapCamera(camera, state.voyage.cam.x, state.voyage.cam.y);
        sailZoom = VOYAGE.zoom;
        scene.world.launch();
      } else snapCamera(camera, state.player.x, state.player.y - viewLift());
      queuePrewarm(state);
      sprites.resetCounters();
    }
    if (next === 'title') snapCamera(camera, TITLE_WORLD.lighthouse.x, TITLE_WORLD.lighthouse.y - 40);
  }

  // v0.37 다음 막의 떼 빛깔(막 사이 쉬는 동안 굽는다)
  const warmTint = act => { const look = MB_TINTS[act - 1]; if (look) for (const white of [false, true]) for (let f = 0; f < MB_STEPS.moth; f++) sprites.prewarm('moth', f, { white, look }); };
  // 흔한 몹 셋: 프레임 · 좌우 · 피격 흰빛
  function warmMobs() {
    for (const white of [false, true]) {
      for (let f = 0; f < MB_STEPS.moth; f++) sprites.prewarm('moth', f, { white });
      for (const variant of [0, 1, 2]) for (const flip of [false, true]) for (let f = 0; f < MB_STEPS.biter; f++) sprites.prewarm('biter', f, { variant, flip, white });
      for (const variant of [0, 1]) for (const flip of [false, true]) for (let f = 0; f < MB_STEPS.lump; f++) sprites.prewarm('lump', f, { variant, flip, white });
    }
  }
  // 바다에서 떼로 나오는 것은 날치뿐이다. 나머지 적과 거북 · 배는 voyageBake.js가 따로 굽는다
  function warmFish() {
    for (const white of [false, true]) for (let f = 0; f < MB_STEPS.fish; f++) sprites.prewarm('fish', f, { variant: 0, white });
  }
  // 바다의 사람은 함지박을 타고 있다: 걷지 않고, 그림자가 없고, 좌우가 섞여 있다
  function warmCrew() {
    for (const pose of ['cheer', 'idle']) {
      for (const [kind, looks] of [['villager', 5], ['kid', 4]]) {
        for (let variant = 0; variant < looks; variant++) for (const flip of [false, true]) for (let f = 0; f < 8; f++) sprites.prewarm(kind, f, { variant, flip, pose, moving: false, lit: true, air: true });
      }
    }
  }
  // v0.27 보스 그림(큰 장이라 한 조각씩): 1막 · 2막 · 3막 순서
  function warmBosses(acts, step = 1) {
    for (const { boss } of acts) for (const bake of bossArtWarm(boss, step)) sprites.prewarm(bake);
  }

  // 땅의 몹 · 줄과 길 잃은 주민 · 흡수 환호 · 사건(장날 춤 · 손주)
  function warmLand(state) {
    warmMobs();
    // v0.21 대장간이 닫힌 판은 2:30에 대장장이 모루가 나온다: 처음 나타나는 순간 그림을 굽느라 멈칫하지 않게 미리 굽는다
    const moruDue = Boolean(state.meta && !state.meta.forge);
    const named = ['bori', state.options && state.options.slot80, 'nuri', moruDue && 'moru'].filter(Boolean);
    const people = [0, 1, 2, 3, 4].map(variant => ({ variant, named: null })).concat(named.map(id => ({ variant: id === 'nuri' ? 2 : 0, named: id })));
    for (let f = 0; f < 8; f++) {
      for (const who of people) {
        sprites.prewarm('villager', f, { ...who, moving: true, lit: true });
        sprites.prewarm('villager', f, { ...who, moving: false, lit: true });
        sprites.prewarm('villager', f, { ...who, moving: false, pose: 'crouch', lit: false });
        sprites.prewarm('villager', f, { ...who, moving: true, lit: true, pose: 'cheer', air: true }); // 등대로 뛰어들 때(그림자는 땅에 따로)
      }
    }
    const event = state.options && state.options.event;
    if (event === 'market') {
      for (let f = 0; f < 8; f++) {
        for (let variant = 0; variant < 5; variant++) sprites.prewarm('villager', f, { variant, moving: false, lit: true, pose: 'cheer' });
        sprites.prewarm('villager', f, { variant: 0, named: 'rang', moving: false, lit: true, pose: 'walk' });
      }
      for (let variant = 0; variant < 6; variant++) sprites.prewarm('marketPole', 0, { variant });
    }
    if (event === 'grandkids') {
      for (let f = 0; f < 8; f++) {
        for (let variant = 0; variant < 4; variant++) {
          sprites.prewarm('kid', f, { variant, moving: false, pose: 'crouch', lit: false });
          sprites.prewarm('kid', f, { variant, moving: true, lit: true });
          sprites.prewarm('kid', f, { variant, moving: false, lit: true });
          sprites.prewarm('kid', f, { variant, moving: true, lit: true, pose: 'cheer', air: true });
        }
      }
    }
  }
  // 판 시작 미리 굽기(v0.12 오너 기기의 한 번뿐인 약 100ms 튐 대응): 이 밤에 나오는 것 전부와 금빛 별 · 음표. 프레임마다 PREWARM_MS만큼만 굽는다.
  function queuePrewarm(state) {
    sprites.clearQueue();
    if (state.voyage) {
      warmFish();
      warmCrew();
    } else warmLand(state);
    sprites.prewarm(() => {
      for (let i = 0; i < 6; i++) for (const tint of ['gold', 'silver', 'warm']) starSprite(tint, i);
      for (const color of ['#e6dcff', '#ffe6a0', '#ffc8e0']) { noteSprite(0, color); noteSprite(1, color); }
      for (const color of ['#ffd45a', '#ffe08a', '#fff0c0', '#ffd27a', '#ffb340', '#ffcf7a', '#ffc94a', '#9ff0dc', '#ffe6a0', '#fff4d0', '#e8ff9a']) glowSprite(color);
    });
    roster.prewarm(state); // v0.18 캐릭터(도담 몸·설치물, 다올 얼음, 피오 등불)
    bestiary.prewarm(state);
    arsenal.prewarm(state);
    pickupFx.prewarm(state);
    beasts.prewarm(state);
    legend.prewarm(state);
    seals.prewarm(state);
    sig.prewarm(state);
    if (state.night && state.night.acts) {
      const { n } = stepInfo(state);
      warmBosses(state.night.acts, n);
      if (n > 1) sprites.prewarm(() => moveFx.warm(n));
    }
    const char = heroOf(state);
    for (let f = 0; f < 2; f++) { // 쓰러진 자세(지는 순간 끊기지 않게)
      if (char === 'dodam') sprites.prewarm('dodam', f, { moving: false, pose: 'crouch', variant: 0 });
      else sprites.prewarm('pio', f, { moving: false, pose: 'down', variant: char === 'daol' ? 2 : 0 });
    }
    heroLook = '';
    warmedLook = '';
    warmHero(char);
  }

  // v0.27 보스 사건을 연출(bossStage)로. 처치 자리의 몸은 마지막으로 본 보스 객체의 자세를 그대로 쓴다

  function stageEvent(event, state) {
    const got = state.embers ? state.embers.got : 0;
    if (event.type === 'midbossKilled' && state.voyage) {
      stage.death(event.kind, bossSeen[event.kind] || event, 0, true);
      return true;
    }
    if (event.type === 'midbossKilled') {
      const kind = BA_R[event.kind] ? event.kind : 'kingBurr';
      const ref = bossSeen[kind] || { x: event.x, y: event.y, radius: BA_R[kind] };
      ref.x = event.x ?? ref.x;
      ref.y = event.y ?? ref.y;
      stage.death(kind, ref, got);
      return true;
    }
    if (event.type === 'bossDefeated' && state.boss && BA_R[state.boss.type]) {
      stage.death(state.boss.type, state.boss, got);
      ashTimer = 6;
      return true;
    }
    if (!event.under && (event.type === 'bossLeap' || event.type === 'bossLeapUp' || event.type === 'bossSlam')) {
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
    if (mb && !mb.dead) bossSeen[mb.kind] = mb;
    if (state.boss) bossSeen[state.boss.type] = state.boss;
  }

  // ── 사건 → 연출 ──
  function handleEvent(event, state) {
    const p = particles;
    numbers.handle(event, state);
    if (state) roster.act(event, state); // v0.39 주인공의 몸짓(뒤의 모듈이 사건을 삼키기 전에 본다)
    if (state && stageEvent(event, state)) return; // v0.27 보스 처치 · 등장
    if (stepFx.handle(event)) return; // v0.27 단계 규칙(돌풍 · 별똥별)
    if (state && seaBoss && seaBoss.handle(event, state)) return; // v0.35 바다의 보스
    if (moveFx.handle(event)) return; // v0.33 보스 특기
    if (state && (emberFx.handle(event, state) || formFx.handle(event, state) || evoFx.handle(event, state) || toolFx.handle(event, state))) return; // v0.27 불씨 능력 · 둘째 진화(그 모듈만 쓰는 사건)
    if (event.type === 'infuse') {
      infusedAt = clock;
      for (const pl of pillars) pl.band = false;
    }
    if (state && sig.handle(event, state)) return; // v0.22 머금기·껍데기·우리·성난 보스(evolved는 기록만 하고 golden이 이어 받는다)
    if (state && (golden.handle(event, state) || festival.handle(event, state))) return;
    if (state && scene.fx && scene.fx.handle(event, state)) return; // 그 마을에만 있는 사건
    // v0.14 실험 사건. 새 동작 금빛(goldMove)은 기존 금빛 귀환 연출(빛기둥·섬광)을 피오 자리에 재사용한다.
    if (event.type === 'goldMove') {
      if (state) golden.handle({ type: 'goldReturn', x: state.player.x, y: state.player.y + 76, tier: 'gold', soft: true }, state);
      return;
    }
    if (state) kills.feel(event, state.player);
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
        break;
      case 'shotHit':
        p.hit(event.x, event.y, event.from === 'cannon' ? 15 : 12, event.from === 'cannon' ? '#ffb45a' : 'light');
        break;
      case 'enemyKilled':
        killBurst(event, state);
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
        // 한 명 들어갈 때마다 등실이 톡 켜진다. 전에는 큰 흰빛을 겹쳐 탑 머리가 통째로 하얘졌다
        p.spawn({ kind: 'glow', x: lh.x, y: lh.y - 116, size: 17 + event.index, life: 0.26, color: '#ffc45a', alpha: 0.6 });
        p.spawn({ kind: 'image', image: starSprite(event.named ? 'warm' : 'gold', event.index % 6), x: lh.x, y: lh.y - 116, size: 15 + Math.min(8, event.index), endSize: 5, life: 0.3, additive: false });
        p.spawn({ kind: 'ring', x: lh.x, y: lh.y - 116, size: 10, endSize: 40 + event.index * 3, life: 0.35, color: event.named ? '#a6f2da' : '#ffe08a', width: 2.5 });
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
        // 한꺼번에 몇 레벨이 올라도 기둥은 하나(겹치면 고리가 과녁이 되고 피오가 하얗게 묻혔다)
        if (!pillars.some(item => item.t < 0.5)) pillars.push({ t: 0, band: clock - infusedAt > 0.7 });
        p.burst(pl.x, pl.y - 16, 8, { kind: 'glow', color: '#7ff0d8', jitter: 46, speed: 60, life: 0.9, size: 5, gravity: -120, drag: 1.5 });
        break;
      }
      case 'playerHit':
        hurtVignette = 1;
        addTrauma(camera, 0.42);
        p.burst(event.x, event.y - 16, 14, { kind: 'spark', color: '#ff6a7a', speed: 200, life: 0.35, size: 2.4 });
        break;
      case 'heal':
        p.burst(event.x, event.y - 24, 5, { kind: 'text', text: '♥', speed: 50, life: 0.8, size: 11, gravity: -60, additive: false });
        break;
      case 'actChange':
        warmTint(event.act);
        // v0.21 막이 바뀌는 순간: 새 막 하늘빛으로 화면이 한 번 옅게 물든다(2막 달빛 · 3막 새벽빛). 하늘은 actSky가 2.5초 동안 섞는다.
        if (event.act === 2 || event.act === 3) addFlash(camera, 0.16, event.act === 3 ? '#ffb48a' : '#a8c0ff');
        break;
      case 'revive':
        // v0.21 일어서기: 꺼지던 등불이 다시 타오르며 둘레를 밀어내는 금빛 고리 + 하트 둘이 떠오른다
        addFlash(camera, 0.45, '#fff4d0');
        addTrauma(camera, 0.4);
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 14, size: 14, endSize: 170, life: 0.6, color: '#ffe08a', width: 8 });
        p.burst(event.x, event.y - 20, 34, { kind: 'spark', color: '#ffd27a', speed: 340, life: 0.6, size: 2.6 });
        p.burst(event.x, event.y - 20, 12, { kind: 'glow', color: '#fff0c0', speed: 120, life: 0.9, size: 5, gravity: -90, drag: 1.5 });
        for (let i = 0; i < 2; i++) p.spawn({ kind: 'text', text: '♥', x: event.x + (i ? 11 : -11), y: event.y - 40, vy: -44, size: 16, life: 1.1, delay: 0.1 + i * 0.12, additive: false });
        flashes.push({ x: event.x, y: event.y - 6, r: 170, life: 0.6, max: 0.6 });
        pillars.push({ t: 0 });
        // 캔버스 글자는 작가 확정본(GROWTH_COPY.reviveFlash)만 쓴다
        if (typeof GROWTH_COPY.reviveFlash === 'string' && GROWTH_COPY.reviveFlash) p.spawn({ kind: 'text', text: GROWTH_COPY.reviveFlash, x: insideX(event.x, event.y - 72), y: event.y - 72, vy: -26, size: 24, life: 1.3, color: '#ffe08a', additive: false });
        break;
      case 'hazardImpact':
        if (event.kind === 'starRow') {
          // 별이 줄지어 떨어진다: 하나하나는 가볍게(스물하나가 이어져 화면이 흔들리기만 했다)
          p.spawn({ kind: 'anim', frames: vxBoomFrames('foe'), x: event.x, y: event.y, size: event.r * VX_BOOM_FIT * 0.86, life: 0.34 });
          p.burst(event.x, event.y - 4, 5, { kind: 'spark', color: '#fff2c8', speed: 260, life: 0.36, size: 2.6 });
          addTrauma(camera, 0.09);
          break;
        }
        p.spawn({ kind: 'anim', frames: vxBoomFrames('foe'), x: event.x, y: event.y, size: event.r * VX_BOOM_FIT, life: 0.42 });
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
        roars.push({ x: event.x, y: event.y - 50, t: 0, max: 0.9 });
        p.burst(event.x, event.y - 50, 26, { kind: 'shard', color: '#4a4044', speed: 260, life: 0.9, size: 2.6, gravity: 120, spin: 10, additive: false });
        break;
      case 'bossPhase2':
        addTrauma(camera, 0.8);
        addFlash(camera, 0.35, '#ff5a2a');
        roars.push({ x: event.x, y: event.y - 50, t: 0, max: 1, red: true });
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
      case 'stoneSmash': // v0.33 불길 돌진이 석등을 치고 지나간다
        addTrauma(camera, 0.5);
        p.burst(event.x, event.y - 24, 22, { kind: 'shard', color: '#9a9c94', speed: 300, life: 0.8, size: 3.5, gravity: 420, spin: 9, additive: false });
        p.burst(event.x, event.y - 30, 14, { kind: 'spark', color: '#ffb45a', speed: 280, life: 0.4, size: 2.4 });
        break;
      case 'bossHit': {
        // 큰 몸은 맞은 자리마다 별이 뜬다(같은 자리에 겹치지 않게 흩고, 초당 열 번까지)
        if (clock - bossStarAt < 0.1) break;
        bossStarAt = clock;
        const bx = event.x + (Math.random() - 0.5) * 84;
        const by = event.y - 26 - Math.random() * 56;
        p.hit(bx, by, event.stunned ? 30 : 23, 'light');
        p.burst(bx, by, 3, { kind: 'spark', color: '#fff1c4', speed: 230, life: 0.24, size: 2.4 });
        break;
      }
      case 'bossDefeated':
        addTrauma(camera, 1);
        addFlash(camera, 0.95, '#fff4d0');
        bursts.push({ x: event.x, y: event.y + 20, radius: 760, t: 0, dur: 1.4, tier: 3, echo: false, count: 12, boss: true });
        dawnScene.prepare(cssWidth, cssHeight, pixelRatio, state && state.night, bake => sprites.prewarm(bake));
        p.burst(event.x, event.y - 50, 110, { kind: 'spark', color: '#ffd27a', speed: 560, life: 1, size: 3.2 });
        {
          p.burst(event.x, event.y - 50, 90, { kind: 'shard', color: '#6a6266', speed: 380, life: 1.6, size: 3.4, gravity: 70, spin: 7, drag: 1.6, additive: false });
          p.burst(event.x, event.y - 40, 26, { kind: 'smoke', color: 'rgba(70,60,62,0.5)', speed: 160, life: 1.4, size: 18, endSize: 40, additive: false, gravity: -20 });
        }
        ashTimer = 6;
        break;
      case 'nuriFreed':
        p.burst(event.x, event.y - 50, 16, { kind: 'shard', color: '#7a4a30', speed: 200, life: 0.8, size: 3, gravity: 380, spin: 10, additive: false });
        p.burst(event.x, event.y - 30, 24, { kind: 'glow', color: '#ffe3ae', speed: 130, life: 1, size: 7, gravity: -50 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 30, size: 10, endSize: 70, life: 0.6, color: '#fff0cc', width: 3 });
        break;
      case 'dawn':
        p.clearTexts?.();
        // v0.27 되찾은 불씨 셋이 먼저 등대로 돌아가고, 다 들어가면 하늘이 밝아진다(아래 update의 새벽 시작)
        stage.goHome(event.x, event.y - 116);
        if (!stage.homing()) startDawn(state);
        break;
      case 'dawnTeaser':
        dawnScene.teaser(clock);
        break;
      case 'fallen':
        fallenAt = clock;
        addTrauma(camera, 0.5);
        break;
      default:
        break;
    }
  }

  // 새벽 화면(카메라가 등대에 멎은 뒤)에서 북쪽 길이 화면 높이 y와 만나는 x: 해돋이 띠의 둑길이 여기서 이어진다
  const DAWN_CROWD = new Set([2, 4, 5, 7, 11]);
  function dawnRoad(y) {
    const path = scene.world.paths && scene.world.paths[0];
    if (!path) return null;
    const worldY = towerY - 54 + (y - cssHeight / 2) / camera.baseZoom;
    let best = path.from;
    for (let t = 0; t <= 1; t += 0.02) {
      const at = gdCurve(path, t);
      if (Math.abs(at.y - worldY) < Math.abs(best.y - worldY)) best = at;
    }
    return { x: cssWidth / 2 + (best.x - towerX) * camera.baseZoom, half: 25 * camera.baseZoom };
  }

  function startDawn(state) {
    addFlash(camera, 0.7, '#ffe8c0');
    dawnScene.start(clock, state);
  }

  // 처치 연출: 종류마다 다르게(나방=재 가루와 불티, 꼬리물이=자홍 그림자 연기, 재덩이=돌 파편과 큰 불씨)
  // 이번 프레임에 또렷하게 맞은 적마다 별 하나: 어떤 무기로 때렸든 맞은 티가 같게 난다
  function sparkStruck() {
    for (const e of vxStruck) {
      const hit = vxHitState(e, clock);
      const look = VX_KILL[mobArtOf(e)];
      const s = e.elite ? 1.6 : 1;
      const wide = (e.radius || 14) * (look ? 0.4 : 0.7);
      const mid = look ? look[0] * s : 46;
      const slip = look ? 0 : (Math.random() - 0.5) * 60;
      particles.hit(e.x - hit.kx * wide + slip, e.y - mid - hit.ky * wide * 0.7 + slip * 0.4, look ? 13 + look[1] * 0.24 * s : 25);
    }
    vxStruck.length = 0;
  }

  function killBurst(event, state) {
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
      || bestiary.killCauses.has(event.cause) || arsenal.killCauses.has(event.cause) || legend.killCauses.has(event.cause) || formFx.killCauses.has(event.cause) || (state && state.draft && (KIT_CAUSE_WEAPON[event.cause] || KIT_ELEMENT_BY_ID[event.cause] || /^e[lt]:/.test(event.cause)));
    const flareKill = event.cause === 'flare' || event.cause === 'lantern';
    // 맞은 몸이 튕겨 나갔다가 솜뭉치로 터진다(killFx.js). 등대에서 터진 폭발은 등대에서 바깥으로, 나머지는 주인공에게서 바깥으로
    const home = event.cause === 'burst' || flareKill ? state.lighthouse : state.player;
    kills.fling(event, home.x, home.y, busy, !(state && state.draft && fusedEl(state, KIT_CAUSE_WEAPON[event.cause])));
    if (((event.cause === 'burst' || flareKill || experimentKill) && ++burstKillsThisFrame > 10) || (killHeat > 10 && event.kind === 'moth')) {
      // 폭발 자체가 큰 연출이므로 11번째부터는 튕기는 몸만(섬광 · 빛 없음).
      return;
    }
    if (experimentKill && burstKillsThisFrame <= 24) { thread.onKill(event); graze.onKill(event); roster.onKill(event); bestiary.onKill(event); arsenal.onKill(event); }
    // 터지는 모양 · 조각은 killFx가 몹 몸 색으로 그린다. 여기는 떠오르는 불씨와 주변 빛만
    const size = event.kind === 'lump' ? 2 : event.kind === 'biter' ? 1.3 : 1;
    if (q === 1) p.burst(x, y - 18 * size, n(2 * size), { kind: 'dot', color: '#ffc46a', speed: 50, life: 0.7, size: 1.6, gravity: -70, additive: false });
    if (flashes.length < 12) flashes.push({ x, y, r: (q < 1 ? 34 : 46) * size, life: 0.16, max: 0.16 });
    if (event.kind === 'lump') {
      p.burst(x, y - 20, 4, { kind: 'smoke', color: 'rgba(110,98,112,0.5)', speed: 60, life: 0.8, size: 12, endSize: 20, gravity: -20 });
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

  let bankText = null; // 마지막 귀환 숫자(×N)
  let hudInsetNow = 0; // 위쪽 HUD의 아래 끝(px, main.js가 잰다)
  let bossBehind = false; // 보스가 위쪽 HUD 뒤에 서 있다(render)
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
      addFlash(camera, 0.16, '#ffe9b8');
      p.burst(event.x, event.y - 30, 34, { kind: 'spark', color: '#ffe08a', speed: 420, life: 0.55, size: 2.8 });
      p.burst(event.x, lampY, 10, { kind: 'glow', color: '#fff0c0', speed: 160, life: 0.6, size: 7 });
    } else if (tier === 2) {
      addTrauma(camera, 0.7);
      addFlash(camera, 0.24, '#ffe9b8');
      p.burst(event.x, event.y - 30, 56, { kind: 'spark', color: '#ffe08a', speed: 560, life: 0.65, size: 3 });
      p.burst(event.x, event.y - 30, 24, { kind: 'glow', color: '#9ff0dc', speed: 300, life: 0.9, size: 9 });
      p.burst(event.x, lampY, 16, { kind: 'glow', color: '#fff0c0', speed: 220, life: 0.8, size: 8, gravity: -40 });
    } else {
      addTrauma(camera, 1);
      addFlash(camera, 0.34, '#ffedc4');
      p.burst(event.x, event.y - 30, 90, { kind: 'spark', color: '#ffe08a', speed: 720, life: 0.8, size: 3.2 });
      p.burst(event.x, event.y - 30, 36, { kind: 'glow', color: '#9ff0dc', speed: 380, life: 1.1, size: 11 });
      // 빛 꽃잎이 천천히 내려앉는다
      p.burst(event.x, event.y - 60, 40, { kind: 'glow', color: '#ffe6a0', speed: 300, life: 1.8, size: 4, drag: 2.4, gravity: 20 });
    }
    // v0.26: 불길로 끌려 탈 나방(pulled)까지 더한 수. 끌기는 1.6초 안에 거의 다 탄다
    const total = (event.kills || 0) + (event.pulled || 0);
    // 메아리 폭발 · 바로 이은 귀환의 숫자가 앞 숫자에 겹쳐 둘 다 못 읽던 것: 앞의 것을 지운다
    if (total >= 3 && bankText && bankText.kind === 'text' && bankText.text[0] === '×') bankText.alpha = 0;
    const textY = event.y - 166;
    if (total >= 3) bankText = p.spawn({ kind: 'text', text: `×${total}`, x: insideX(event.x, textY), y: textY, size: 24 + Math.min(22, total / 3) + tier * 2 + (gold ? 4 : 0), life: gold ? 1.8 : 1.5, color: gold ? '#ffd45a' : '#fff2c4', additive: false });
  }

  // 귀환 명판("+5명" · "하트 +1" · "대폭발")이 떠 있는 동안 폭발 숫자는 그 아래에 머문다: 등대의 남쪽에서 맡기면 둘이 한자리에 겹쳤다(v0.40)
  // 맡기고 달려가면 숫자가 화면 끝으로 밀려나 잘렸다: 떠 있는 동안은 늘 화면 안에 붙든다
  const bankTextOn = () => Boolean(bankText && bankText.active && bankText.kind === 'text' && bankText.text[0] === '×' && bankText.alpha > 0);
  function holdBankText(floor) {
    if (!bankTextOn()) return;
    bankText.x = insideX(bankText.x, bankText.y, 12 + bankText.text.length * bankText.size * 0.31 * camera.zoom);
    if (!floor) return;
    const s = worldToScreen(camera, bankText.x, bankText.y);
    if (Math.abs(s.x - cssWidth / 2) > 130) return;
    const low = floor + 8 + (bankText.size * 0.6 + bankText.lift) * camera.zoom - s.y;
    if (low > 0) bankText.y += low / camera.zoom;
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
    if (state) vxHitBeat(state.player.x, state.player.y);
    else vxHitBeat();
    const viewPad = 120;
    const bare = Boolean(state && state.arena); // v0.36 시험장은 트인 들판이다: 나무와 집이 이펙트를 가리지 않게
    if (!bare) for (const prop of scene.world.props) {
      if (!isOnScreen(camera, prop.x, prop.y - 30, viewPad)) continue;
      pushDraw(prop.y, 1, prop, prop.kind === 'house' ? clamp(villageLit - prop.variant * 4, 0, 4) : 0);
    }
    pushDraw(towerY + 2, 2, null);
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
    const hero = dawnScene.active() ? dawnScene.hero(state.player, clock) : state.player;
    pushDraw(hero.y, 7, hero);
    for (const enemy of state.enemies) {
      // v0.21 막 보스는 몸·다리가 커서(v0.27 다리 끝 ±155, 배 위로 200) 가장자리에서 툭 나타나지 않게 넉넉히 본다
      if (!isOnScreen(camera, enemy.x, enemy.y, state.voyage ? (enemy.midboss ? 420 : 110) : enemy.midboss ? 260 : 50)) continue;
      pushDraw(enemy.y, 8, enemy);
    }
    if (dawnScene.active()) {
      dawnScene.collect(pushDraw, clock);
      if (scene.fx) scene.fx.collect(pushScene, state, true); // 배는 새벽에도 제자리에 있다
      return;
    }
    const boss = state.boss;
    if (boss && boss.state !== 'dead') pushDraw(boss.y, 10, boss);
    if (scene.fx) scene.fx.collect(pushScene, state); // type 20
    if (seaBoss) seaBoss.collect(pushSeaBoss, state); // type 21(솟은 다리 · 굽이치는 몸)
    festival.collect(pushDraw, state);
    roster.collect(pushDraw, state); // v0.18 도담 포탑·토템(type 13)
    bestiary.collect(pushBestiary, state); // v0.19 type 14
    arsenal.collect(pushArsenal, state); // v0.19 type 15
    pickupFx.collect(pushPickup, state); // v0.19 type 16
    legend.collect(pushLegend, state); // v0.21 type 17(불꽃 요새)
    if (fallenAt < 0) {
      toolFx.collect(pushTool, state); // v0.29 type 18(굴렁쇠 · 팽이 · 부메랑)
      evoFx.collect(pushEvo, state); // v0.30 type 19(수레바퀴 · 왕팽이 · 표창 · 박격포 · 장승 · 로봇)
    }
  }

  // 흡수: 맡긴 순서대로 한 명씩 아치를 그리며 등불실로 날아든다(도착 시각 = 흡수 사건 시각).
  const absorbPos = { x: 0, y: 0, k: 0 };
  const dropAt = { x: 0, y: 0, up: 0, fast: 0, spin: 0 }; // v0.22 쏟아지는 사람의 그릴 자리 차이(signatureFx.dropOffset)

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

  // top = 조명과 이펙트 위에 한 번 더 그리는 때(drawCaravanTop): 몸만 그린다
  // v0.31 풍차 날개: 한 장을 구워 굴대에서 천천히 돌린다(바람 부는 밤에는 바람만큼 빨라진다)
  let sails = null;
  let sailAngle = 0.35;
  function drawSails(x, y) {
    const half = PL_SAIL + 8;
    if (!sails) {
      const k = Math.min(3, Math.max(1.5, camera.zoom * pixelRatio));
      sails = document.createElement('canvas');
      sails.width = sails.height = Math.ceil(half * 2 * k);
      const g = sails.getContext('2d');
      g.setTransform(k, 0, 0, k, half * k, half * k);
      g.lineJoin = 'round';
      g.lineCap = 'round';
      plSails(g);
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(sailAngle);
    ctx.drawImage(sails, -half, -half, half * 2, half * 2);
    ctx.restore();
  }

  function drawItem(item, state, top = false) {
    const ref = item.ref;
    switch (item.type) {
      case 1:
        if (ref.kind === 'house') sprites.draw(ctx, ref.kind, ref.x, ref.y, { variant: ref.variant, lit: item.a });
        else {
          const skin = WILD_PROPS[ref.kind] && stepLook(stepNow).prop ? stepNow : null;
          const lean = SWAY_PROPS[ref.kind] ? stepFx.sway(ref.x, ref.y) : 0; // 바람 부는 밤에는 나무가 휜다
          if (lean) {
            ctx.save();
            ctx.transform(1, 0, lean, 1, -lean * ref.y, 0); // 밑동은 그 자리에 두고 위로 갈수록 밀린다
          }
          sprites.draw(ctx, ref.kind, ref.x, ref.y, { variant: ref.variant, lit: ref.lit, skin });
          if (lean) ctx.restore();
        }
        if (ref.kind === 'windmill') drawSails(ref.x + PL_HUB.x, ref.y + PL_HUB.y);
        break;
      case 2: {
        const night = state && mode === 'night';
        sprites.draw(ctx, 'tower', towerX + (night ? bestiary.towerShake() : 0), towerY + 2);
        if (night) {
          golden.drawTowerExtras(state);
          bestiary.drawTowerExtras(state); // v0.19 갉힌 자국·위험할 때 어두워지는 등실
          if (state.voyage) scene.fx.drawLamp(state); // v0.38 거북이 단 큰 유리 · 뒷거울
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
        if (state.voyage) { // v0.38 바다의 사람은 함지박을 타고 떠 있다
          scene.fx.drawFolk(ref, state, false);
          break;
        }
        if (ref.kid) {
          // 손주: 0.75배 아이 스프라이트. 길을 잃으면 웅크려 깜빡이고, 172초 뒤에는 등대로 걸어간다.
          const walking = ref.status === 'homing' || ref.status === 'hiding';
          sprites.draw(ctx, 'kid', ref.x, ref.y, {
            time: clock * 1.1 + ref.id * 0.37, turn: walking ? folkTurn(ref, true) : undefined, moving: walking, variant: ref.variant, pose: walking ? 'walk' : 'crouch',
            lit: ref.status === 'homing', flip: walking ? ref.facing < 0 : (ref.id % 2) === 1, scale: 0.75,
          });
          break;
        }
        if (ref.dancing) {
          // 장날 춤: 박자에 맞춰 뛰고 방향을 바꾼다. 랑은 제자리에서 북을 친다.
          const beat = clock * 2 + ref.id * 0.5;
          const drummer = ref.named === 'rang';
          const look = { time: clock * 1.4 + ref.id * 0.37, moving: false, variant: ref.variant, named: ref.named, lit: true };
          if (drummer) {
            ctx.save();
            ctx.translate(ref.x, ref.y);
            ctx.rotate(Math.sin(beat * Math.PI) * 0.07);
            sprites.draw(ctx, 'villager', 0, 0, { ...look, pose: 'walk', flip: ref.facing < 0 });
            ctx.restore();
          } else sprites.hop(ctx, 'villager', ref.x, ref.y, beat % 1, 11, { ...look, pose: 'cheer', flip: Math.floor(beat) % 2 === 1 });
          break;
        }
        if (dawnScene.active()) {
          // 아직 못 데려온 주민도 해가 뜨면 일어나 팔을 흔든다
          sprites.hop(ctx, 'villager', ref.x, ref.y, clamp(((clock * 1.05 + ref.id * 0.27) % 1) / 0.72, 0, 1), 9, { time: clock + ref.id * 0.37, moving: false, variant: ref.variant, named: ref.named, pose: 'cheer', lit: true, flip: (ref.id % 2) === 1 });
          break;
        }
        const crouched = ref.status !== 'hiding';
        if (ref.captive && sig.dropOffset(ref, dropAt)) {
          // v0.22 우리에서 쏟아지는 중: 포물선 위에서 팔을 들고 날아 내려앉는다. 그림자는 땅을 따라간다
          sprites.shade(ctx, ref.x + dropAt.x, ref.y + dropAt.y + dropAt.up, 10 - Math.min(5, dropAt.up * 0.08), 0.36);
          ctx.save();
          ctx.translate(ref.x + dropAt.x, ref.y + dropAt.y);
          ctx.rotate(dropAt.spin);
          ctx.scale(1 - dropAt.fast * 0.1, 1 + dropAt.fast * 0.14);
          sprites.draw(ctx, 'villager', 0, 0, { time: clock * 1.6 + ref.id * 0.37, moving: false, variant: ref.variant, named: ref.named, pose: 'cheer', lit: false, air: true, flip: ref.facing < 0 });
          ctx.restore();
          break;
        }
        sprites.draw(ctx, 'villager', ref.x, ref.y, {
          time: clock + ref.id * 0.37, turn: crouched ? undefined : folkTurn(ref, false), moving: !crouched, variant: ref.variant, named: ref.named,
          pose: crouched ? 'crouch' : 'walk', lit: false, flip: crouched ? (ref.id % 2) === 1 : ref.facing < 0,
        });
        break;
      }
      case 5: {
        if (ref.seal) {
          seals.drawLine(ref, state); // v0.21 줄에 선 봉인 상자
          break;
        }
        if (state.voyage) {
          scene.fx.drawFolk(ref, state, true);
          break;
        }
        // 줄에 선 사람: 실제로 나아가는 동안만 뛴다(피오가 뛰어도 제자리인 사람은 서 있다)
        const turn = folkTurn(ref, ref.kid);
        const walks = gaitSpeed(ref, clock).v > 14;
        sprites.draw(ctx, ref.kid ? 'kid' : 'villager', ref.x, ref.y, {
          time: clock + ref.id * 0.37, turn: walks ? turn : undefined, moving: walks, variant: ref.variant, named: ref.named, lit: true, flip: ref.facing < 0, scale: ref.kid ? 0.75 : 1,
        });
        break;
      }
      case 6: {
        const pos = absorbPosition(ref, state.lighthouse);
        if (ref.seal) {
          seals.drawAbsorb(ref, pos.x, pos.y, pos.k); // v0.21 맡긴 봉인 상자가 등대로 빨려 든다
          break;
        }
        if (Math.random() < 0.8) particles.spawn({ kind: 'glow', x: pos.x, y: pos.y - 12, size: 7, life: 0.35, color: ref.named || ref.captive ? '#c6f6e6' : ref.kid ? '#ffc8a0' : '#ffe6a0' });
        if (ref.kid) sprites.draw(ctx, 'kid', pos.x, pos.y, { time: clock, moving: true, variant: ref.variant, lit: true, pose: 'cheer', air: true, scale: (1 - pos.k * 0.55) * 0.75 });
        else sprites.draw(ctx, 'villager', pos.x, pos.y, { time: clock * 1.5, moving: true, variant: ref.variant, named: ref.named, lit: true, scale: 1 - pos.k * 0.55, pose: 'cheer', air: true });
        break;
      }
      case 7: {
        const down = state.phase === 'fallen' || state.result === 'fallen';
        if (state && state.voyage && scene.fx) { // v0.35 내 배와 그 위의 주인공
          const faint = top > 0 && top < 1 ? top : 0;
          scene.fx.drawSail(state, (px, py) => drawDeckHero(ref, state, px, py, faint), faint || 1);
          break;
        }
        const player = ref;
        const blink = !down && player.inv > 0 && Math.floor(clock * 18) % 2 === 0;
        if (state.experiment === 'builder') {
          // v0.18 도담(설치 캐릭터): 피오 대신 대장장이 도담을 그린다(같은 자리·방향·무적 깜빡임)
          roster.drawHero(player, state, blink ? 0.45 : 1, down, heroLook, sig.heroGlow(), heroTurn(player, state));
          break;
        }
        // variant 1 = 잔칫상 목도리(보리의 금빛 선물)를 두른 피오
        const weaverLook = state.experiment === 'weaver' ? 2 : 0; // v0.17 다올: 보라 망토
        if (!down && !top && weaverLook) drawBarrier(player);
        // v0.19 피오·다올 몸짓: 걷는 쪽으로 기울고 딛을 때 눌리며, 서 있으면 숨을 쉰다(rosterFx.drawRunner, 그림은 같은 'pio')
        // v0.22 외형 열쇠(무기마다 큰 모습: 등불 지팡이·별 모자·별빛 망토·달무리 머리띠)와 진화 번쩍임(0.5초 흰빛)
        roster.drawRunner(player, state, blink ? 0.45 : 1, down, (player.guard && !down ? 1 : 0) + weaverLook, clock, heroLook, sig.heroGlow(), heroTurn(player, state));
        if (!down && !top) drawOverdriveRing(state, player);
        break;
      }
      case 8:
        drawEnemy(ref, state);
        break;
      case 10:
        drawBoss(ref, state);
        break;
      case 11:
        if (state.voyage) scene.fx.drawTub(ref); // v0.38 바다에서는 함지박을 타고 모인다
        else dawnScene.drawItem(ctx, sprites, ref, clock);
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
      case 21:
        seaBoss.drawItem(ref, state);
        break;
      case 20:
        scene.fx.drawItem(item, state); // 바다의 것(거북 머리 · 바위 · 뒤집힌 배 · 떠다니는 것 · 갈림길 팻말)
        break;
      case 17:
        legend.drawItem(item, state);
        break;
      case 18:
        toolFx.drawItem(item, state);
        break;
      case 19:
        evoFx.drawItem(item, state);
        break;
      default:
        break;
    }
  }

  // 걸음이 돈 바퀴 수: 나아간 거리로 센다(gait.js)
  const heroTurn = (who, state) => gaitTurn(who, GAIT_STRIDE[state.experiment === 'builder' ? 'dodam' : state.experiment === 'weaver' ? 'daol' : 'pio'], clock);
  const folkTurn = (ref, kid) => gaitTurn(ref, kid ? GAIT_STRIDE.kid : GAIT_STRIDE.folk, clock, 3.2);

  // v0.17 다올의 빛 결계: 발밑 둘레 34(밀어내는 거리)에 옅은 보라 고리. 숨 쉬듯 밝아졌다 어두워진다.
  function drawBarrier(player) {
    const pulse = 0.55 + 0.25 * Math.sin(clock * 3.2);
    ctx.save();
    ctx.translate(player.x, player.y - 4);
    ctx.scale(1, 0.7);
    vxBand(ctx, 0, 0, 34, 4.4, '#b48cff', 0.6 * pulse);
    ctx.restore();
  }

  // v0.16 탄막 폭주 시계: 피오 발밑 둘레에 남은 시간 고리(실험 색, 맥박). 끝나기 1초 전부터 깜빡인다.
  function drawOverdriveRing(state, player) {
    const until = state.overdriveUntil || 0;
    if (!state.experiment || state.t >= until) return;
    const left = until - state.t;
    const frac = Math.max(0, Math.min(1, left / (state.overdriveSpan || 1)));
    const tint = state.experiment === 'graze' ? '#ffb050' : '#78f5e0';
    const fade = left < 1 && Math.floor(clock * 10) % 2 === 0 ? 0.4 : 1;
    const cx = player.x;
    const cy = player.y - 16;
    ctx.save();
    // 어두운 홈 위에 남은 시간만큼 찬 띠: 밝은 이펙트 위에서도 얼마 남았는지 읽힌다
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.55 * fade;
    ctx.strokeStyle = '#150c1d';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.95 * fade;
    ctx.strokeStyle = tint;
    ctx.lineWidth = 3.8;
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

  // 적이 바라보는 쪽(±1)
  function enemyDir(enemy) {
    return enemy.kind !== 'moth' && enemy.facing < 0 ? -1 : 1;
  }
  // 맞는 반응(v0.31): 하얗게 번쩍이는 세기는 vfxArt.vxHitState, 밀리고 눌리는 몸짓은 mobGait.mobPose 한 군데서 셈한다.
  const mobOpts = { turn: 0, flip: false, variant: 0, white: false, alpha: 1, look: '' }; // 몹마다 되쓴다(할당 없음)
  function lumpDust(x, y) {
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      particles.spawn({ kind: 'smoke', x: x + side * 5, y: y + 1, vx: side * (24 + Math.random() * 20), vy: -7 - Math.random() * 8, size: 3, endSize: 10, life: 0.36 + Math.random() * 0.1, color: 'rgba(150,136,120,0.38)', additive: false });
    }
  }
  function drawEnemy(enemy, state) {
    if (seaBoss && seaBoss.owns(enemy.kind)) { // v0.35 무쇠집게 · 대왕문어 · 이무기
      seaBoss.drawBoss(enemy, lastStateT, state.player);
      return;
    }
    if (scene.fx && scene.fx.drawEnemy(enemy)) return; // v0.38 바다의 적(seaMobFx.js)
    if (enemy.look === 'fish' && scene.fx) { // 날치: 위에서 본 몸을 가는 쪽으로 돌려 그린다
      scene.fx.drawFish(enemy, lastStateT, 1);
      return;
    }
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
    if (enemy.practice) {
      // v0.15 연습 무리(조는 나방): 느린 날갯짓, 살짝 흐린 몸, 천천히 오르내림. 위협이 아니라 목표로 읽히게.
      const doze = Math.sin(clock * 1.7 + enemy.id * 0.9) * 2.2;
      sprites.draw(ctx, enemy.kind, enemy.x, enemy.y + doze, { time: clock * 0.22 + enemy.id * 0.31, flip: (enemy.id % 2) === 1, variant: 0, frameRate: 14, alpha: 0.78 });
      return;
    }
    // v0.15 빛실에 엉킨 나방은 잘게 떤다(빛 가닥은 threadFx).
    if (enemy.tangledUntil > lastStateT && !frozen) shake += Math.sin(clock * 55 + enemy.id) * 1.2;
    // v0.17 다올 빛실 화상: 타는 적 위로 작은 불티가 오른다(프레임마다 확률로, 많아도 몇 개)
    if (enemy.burnUntil > lastStateT && Math.random() < 0.35) particles.spawn({ kind: 'spark', x: enemy.x + (Math.random() - 0.5) * enemy.radius, y: enemy.y - enemy.radius * 0.6, vy: -60 - Math.random() * 40, vx: (Math.random() - 0.5) * 30, size: 2.2, life: 0.35, color: Math.random() < 0.5 ? '#ffb35c' : '#c9a2ff' });
    const m = mobPose(enemy, enemy.kind, pose, enemyDir(enemy), clock, frozen);
    const x = enemy.x + shake + m.ox;
    const y = enemy.y + m.oy;
    if (m.thud && !frozen && busy < 0.8 && isOnScreen(camera, x, y, 10)) lumpDust(x + m.foot * 11, y);
    // v0.21 막 사이 숨 고르기: 물러나는 나방(enemy.retreatUntil)이 흐려진다(위협이 아니게 읽힌다)
    const fade = enemy.kind === 'moth' && enemy.retreatUntil > lastStateT ? mothFade : 1;
    const { white } = vxHitState(enemy, clock);
    mobOpts.turn = m.p;
    mobOpts.flip = m.dir < 0;
    mobOpts.variant = pose;
    mobOpts.white = false;
    mobOpts.alpha = fade;
    mobOpts.look = MB_TINTS[enemy.tint] || '';
    const plain = Math.abs(m.wide - 1) < 0.004 && Math.abs(m.tilt) < 0.01 && Math.abs(m.tall - 1) < 0.004;
    if (!plain) {
      // 발밑을 축으로 기울고, 맞으면 옆으로 퍼지며 눌린다(mobGait.js)
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(m.tilt * m.dir);
      ctx.scale(m.wide, m.tall);
    }
    sprites.draw(ctx, enemy.kind, plain ? x : 0, plain ? y : 0, mobOpts);
    if (white > 0.01) {
      mobOpts.white = true;
      mobOpts.alpha = white * fade;
      sprites.draw(ctx, enemy.kind, plain ? x : 0, plain ? y : 0, mobOpts);
    }
    if (!plain) ctx.restore();
    bestiary.drawEnemyOver(enemy, lastStateT); // v0.19 우두머리 테·체력 막대 등
  }

  // 가까이 있는 막 보스(살아 있고 주인공 둘레 화면 1.5배 안): 보스전 배율로 물러난다. 마지막 보스는 state.boss 길이 맡는다
  // 지금 싸우는 보스(마지막 보스 · 막 보스 · 바다 보스)
  function bossNow(state) {
    if (state.boss && state.boss.state !== 'dead') return state.boss;
    const d = state.director;
    if (!d) return null;
    const alive = e => e && !e.dead && e.kind !== 'boss' && Number.isFinite(e.x) && Number.isFinite(e.y);
    return alive(d.actBossRef) ? d.actBossRef : alive(d.midboss) ? d.midboss : null;
  }
  function actBossNear(state) {
    const ref = bossNow(state);
    if (!ref || ref === state.boss) return null;
    const pl = state.player;
    return Math.abs(ref.x - pl.x) <= camera.viewW * 0.75 && Math.abs(ref.y - pl.y) <= camera.viewH * 0.75 ? ref : null;
  }

  // v0.22 보스·포획자 몸 바로 뒤: 어둠 껍데기와 등의 우리(signatureFx)
  function drawShellAndCages(e) {
    const t0 = performance.now();
    sig.drawBossOver(e);
    v22Ms += performance.now() - t0;
  }

  // 큰 몸이 발을 디딜 때마다 이는 흙먼지
  function bossDust(x, y, k) {
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1;
      particles.spawn({ kind: 'smoke', x: x + side * (6 + Math.random() * 10), y, vx: side * (34 + Math.random() * 40) * k, vy: -12 - Math.random() * 14, size: 6 * k, endSize: 18 * k, life: 0.45 + Math.random() * 0.15, color: 'rgba(150,132,112,0.4)', additive: false });
    }
  }
  // 장수풍뎅이(v0.27 새 그림 bossArt.js): 몸은 여기서(조명 아래), 불씨·눈·불의 날개는 drawEyes에서(조명 위)
  function drawBoss(boss, state) {
    const cue = stage.cue(boss);
    const p = baPoseFor(boss);
    const s = (boss.radius || BA_R.beetle) / BA_R.beetle;
    p.x = boss.x;
    p.y = boss.y;
    p.s = s;
    p.time = clock;
    p.skin = boss.look || 0;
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
    // 걸음: 발은 땅에 붙고 몸이 지나간다. 돌진할 때는 큰 걸음으로 내달린다
    const landed = baWalk(boss, p, clock, boss.state === 'charge' ? 190 : 92);
    if (landed && !cue && busy < 0.9) bossDust(boss.x + (Math.floor(p.walk * 2) % 2 ? 46 : -46) * s, boss.y + 2, boss.state === 'charge' ? 1.5 : 1);
    if (cue) {
      baWalkCue(p, cue, 100 * s);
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
      p.hop *= 1.5;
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
    } else if (boss.state === 'wings') {
      // 날갯바람: 등껍질을 활짝 열고 날개를 친다(칠 때마다 몸이 눌린다)
      const open = clamp(boss.sp.t / 0.55, 0, 1);
      const beat = Math.sin(clock * 24);
      p.mode = 'still';
      p.open = open * (0.86 + 0.14 * beat);
      p.crouch = 5 * open + 3 * beat * open;
      p.heat = 1 + 0.6 * open;
    } else if (boss.state === 'starCall') {
      // 별 부르기: 뿔을 하늘로 쳐든다
      const k = Math.min(1, boss.sp.t / 0.4);
      p.mode = 'aim';
      p.k = -k * (0.9 + 0.1 * Math.sin(clock * 20));
      p.open = 0.3 * k;
      p.heat = 1 + 0.8 * k;
    } else if (boss.state === 'horn') {
      // 땅 치기: 뿔을 천천히 들었다가 마지막에 내리친다. 친 여운이 다음 동작의 첫머리에 남는다
      const k = clamp(1 - boss.timer / (boss.timerMax || 1), 0, 1);
      const drop = clamp((k - 0.88) / 0.12, 0, 1);
      const after = boss.sp.n > 1 ? Math.max(0, 1 - k * 4) : 0;
      p.mode = 'aim';
      p.k = after ? 1.5 * after : -1.5 * easeOutCubic(Math.min(1, k * 1.4)) * (1 - drop) + 1.5 * drop;
      p.sy = 1 + 0.08 * Math.min(1, k * 1.4) * (1 - drop) - 0.12 * after;
      p.sx = 1 - 0.03 * Math.min(1, k * 1.4) * (1 - drop) + 0.1 * after;
      p.heat = 1 + k;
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
  // 피오의 빛탄: 물방울 모양 한 장(vfxArt.vxBolt). v0.23 오너("별똥별 이펙트 때문에 몹도 안 보임")대로 꼬리는 짧게, 흰 줄기는 쓰지 않는다
  const shotBorn = new WeakMap(); // 탄 → 처음 그린 시각
  function drawShots(state) {
    const starry = state.cards.evolved.split;
    const level = Math.min(5, Math.max(1, state.cards.owned.split || 1));
    const gold = sgInfused(state);
    // 바쁠 때 주민·포탄을 옅게(피오 탄은 그대로)
    const dim = 1 - busy * 0.4;
    const starFrame = Math.floor(clock * 14) % 6;
    const el = state.draft && state.draft.fused && state.draft.fused.split ? state.draft.fused.split.el : null;
    const look = forgeLook(forgeStar(state, 'split')); // 대장간 모습
    const color = el ? taColor(el) : gold ? 'gold' : level >= 5 && !look ? '#ff9c3a' : VX_FORGED[look];
    const size = (starry ? 5.4 : level >= 5 ? 6.4 : level >= 3 ? 5.6 : 5) * (gold ? 1.06 : 1);
    const stretch = level >= 4 ? 1.12 : level >= 2 ? 1 : 0.9;
    let glows = 0;
    for (const shot of state.shots) {
      if (shot.from !== 'pio') continue;
      if (!isOnScreen(camera, shot.x, shot.y, 30)) continue;
      if (glows++ < 24) {
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.34;
        ctx.drawImage(glowSprite(el ? color : '#ffb84a'), shot.x - 15, shot.y - 15, 30, 30);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      // 막 나온 탄은 작게 시작해 날아가며 제 크기가 된다(여러 갈래가 한 점에서 겹치면 조개껍데기로 보였다)
      let born = shotBorn.get(shot);
      if (born === undefined || born > clock) shotBorn.set(shot, born = clock);
      const grow = 0.35 + 0.65 * Math.min(1, (clock - born) / 0.14);
      vxDrawBolt(ctx, shot.x, shot.y, shot.vx, shot.vy, size * grow, color, stretch);
      if (state.draft) arPut(ctx, 'bullet', shot.x, shot.y, size * grow * 2.15, Math.atan2(shot.vy, shot.vx), color, look);
      // 별가루 부채(진화): 머리 별. v0.23 PM: 별 15px, 꼬리 중간의 둘째 별은 뺐다
      if (starry) ctx.drawImage(starSprite('gold', (starFrame + (shot.hitId ? 3 : 0)) % 6), shot.x - 7.5, shot.y - 7.5, 15, 15);
    }
    for (const shot of state.shots) {
      // 피오 탄은 위에서, 반딧불·포탑·불새 탄은 rosterFx, 눈보라 얼음 조각은 arsenalFx가 따로 그린다
      if (shot.from === 'pio' || shot.from === 'firefly' || shot.from === 'turret' || shot.from === 'phoenix' || shot.from === 'iceShard') continue;
      ctx.globalAlpha = dim;
      // 별가루: v0.23 PM 별 14px → 10px, 꼬리 줄은 뺐다
      if (shot.from === 'star') ctx.drawImage(starSprite('gold', starFrame), shot.x - 5, shot.y - 5, 10, 10);
      else vxDrawBolt(ctx, shot.x, shot.y, shot.vx, shot.vy, shot.from === 'cannon' ? 8 : 4.6, shot.from === 'cannon' ? '#ffb45a' : '#ffe08a');
    }
    ctx.globalAlpha = 1;
  }

  function drawLineThread(state) {
    if (!state.line.length) return;
    // 피오와 주민을 잇는 금빛 실(행렬이 하나로 읽히게)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([4, 7]);
    ctx.lineDashOffset = -clock * 30;
    ctx.beginPath();
    ctx.moveTo(state.player.x, state.player.y - 10);
    for (const villager of state.line) ctx.lineTo(villager.x, villager.y - 10);
    ctx.strokeStyle = 'rgba(21,12,29,0.5)';
    ctx.lineWidth = 4.4;
    ctx.stroke();
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawLighthouseRing(state) {
    const lh = state.lighthouse;
    const ready = lh.charge >= 1;
    const pulse = 0.5 + Math.sin(clock * 4) * 0.5;
    ctx.lineCap = 'butt';
    ctx.setLineDash([13, 10]);
    ctx.lineDashOffset = -clock * 20;
    ctx.beginPath();
    ctx.arc(lh.x, lh.y, lh.radius, 0, TAU);
    ctx.lineWidth = 6.5;
    ctx.strokeStyle = 'rgba(21,12,29,0.42)';
    ctx.stroke();
    ctx.lineWidth = 3.6;
    ctx.strokeStyle = ready ? `rgba(255,214,122,${0.62 + pulse * 0.3})` : 'rgba(120,200,190,0.5)';
    ctx.stroke();
    ctx.setLineDash([]);
    if (!ready) {
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(lh.x, lh.y, lh.radius, -Math.PI / 2, -Math.PI / 2 + TAU * lh.charge);
      ctx.strokeStyle = 'rgba(21,12,29,0.6)';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = '#8ff0da';
      ctx.lineWidth = 5;
      ctx.stroke();
    } else if (state.line.length) {
      ctx.fillStyle = `rgba(255,214,122,${0.05 + pulse * 0.06})`;
      ctx.beginPath();
      ctx.arc(lh.x, lh.y, lh.radius, 0, TAU);
      ctx.fill();
    }
    bestiary.drawBeacon(state); // v0.19 새벽 등대 불빛 고리(체력)·갉힌 자리
  }

  // 등대 불빛의 세기: 체력이 위험하면 깜빡이고, 깜깜한 밤에는 체력만큼 어두워진다
  const lampLevel = state => bestiary.beamLevel(state) * stepFx.beaconK(state);
  function addLights(state) {
    // v0.27 보스 등장 동안은 둘레 불빛을 죽여 어둠 속에 보스만 남긴다(보스 빛은 아래 stage.addLights가 원래 세기로)
    lighting.dim(stage.introOn() ? 1 - 0.78 * stage.view().dark : 1);
    const player = state.player;
    const fallenK = fallenAt >= 0 ? clamp((clock - fallenAt) / 1.6, 0, 1) : 0;
    const flicker = fallenK > 0 ? 0.6 + Math.sin(clock * 31) * 0.2 + Math.sin(clock * 13) * 0.2 : 1;
    // 열기(실험 B)가 오르면 등불 색이 호박색 → 주황빛 붉은색 → 흰 금빛으로 바뀐다(열기가 없으면 기본 등불 그대로).
    const lamp = graze.pioLight();
    const sight = stepFx.sight(state); // v0.32 깜깜한 밤은 보이는 데가 좁다(등대 불빛이 줄수록 더)
    lighting.add(player.x, player.y - 16, (sight || 150 + state.line.length * 10) * (1 + lamp.grow) * (1 - fallenK * 0.55), flicker * lamp.k, lamp.warm, 0.4 * flicker * lamp.a);
    if (sight) lighting.add(player.x, player.y - 16, sight * 0.72, 0.9 * flicker); // 가운데는 또렷하게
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
    else lighting.add(lh.x, lh.y - 60, (250 + (lh.charge >= 1 ? 30 : 0)) * (0.8 + 0.2 * beacon) + lh.flash * 200, (1 - fallenK * 0.4) * beacon, '#9ff0dc', (0.22 + lh.flash * 0.16) * beacon);
    lighting.add(lh.x, lh.y - 116, 90 * beacon, beacon, '#fff0c0', 0.4 * beacon);
    for (const shot of state.shots) if (shot.from === 'cannon') lighting.add(shot.x, shot.y, 50, 0.5);
    for (const burst of bursts) {
      const k = burst.t / burst.dur;
      // 금빛 귀환은 흰빛 대신 금빛으로 밝힌다(겹쳐도 하얗게 날지 않게).
      if (burst.gold) lighting.add(burst.x, burst.y, burst.radius * (0.4 + k), 1 - k, '#ffc94a', 0.22 * (1 - k));
      else lighting.add(burst.x, burst.y, burst.radius * (0.4 + k), 1 - k, '#ffdc94', 0.2 * (1 - k)); // 흰빛을 세게 더하면 밝은 돌바닥이 하얗게 탔다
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
    strikes.addLights(lighting);
    toolFx.addLights(lighting, state); // v0.28
    evoFx.addLights(lighting, state); // v0.30
    stepFx.addLights(lighting, state);
    moveFx.addLights(lighting, state);
    if (seaBoss) seaBoss.addLights(lighting, state);
    sig.addLights(lighting, state); // v0.22 껍데기 깨짐·우리 열림·머금기 빛
    v21Ms += performance.now() - t21;
    festival.addLights(lighting, state);
    for (const stone of state.stones) if (!stone.broken) lighting.add(stone.x, stone.y - 36, 76, 0.85, '#ffcf7a', 0.28);
    const boss = state.boss;
    if (boss && boss.state !== 'dead' && !stage.cue(boss) && baPoseFor(boss).sink < 0.8) lighting.add(boss.x, boss.y - 76, boss.state === 'stun' ? 250 : 206, 0.78, boss.phase2 ? '#ff5a2a' : '#ff7a3a', boss.state === 'stun' ? 0.24 : 0.12);
    lighting.dim(1);
    stage.addLights(lighting, state); // v0.27 등장·처치·되찾은 불씨 빛
    // 재덩이 불씨 빛(진흙 덩이도 갈라진 틈의 불씨는 같다)
    for (const enemy of state.enemies) if (enemy.kind === 'lump') lighting.add(enemy.x, enemy.y - 24, 56, 0.45, '#ff8a3d', 0.16);
    if (scene.fx) scene.fx.addLights(lighting, state, lampLevel(state));
    // 마을 집 창문 불빛(누적 구조 수만큼 켜진다)
    if (!state.arena) for (const house of scene.world.houses) {
      const lit = clamp(villageLitNow - house.variant * 4, 0, 4);
      if (lit > 0 && isOnScreen(camera, house.x, house.y, 80)) lighting.add(house.x, house.y - 26, 40 + lit * 16, 0.8, '#ffcf7a', 0.2);
    }
    scene.ambience.addLights(lighting, camera, clock, stepLook(stepNow).air);
  }

  // ── 조명 위 레이어 ──
  // 적 눈 + 몸의 불씨 빛. 눈은 2개가 항상 보인다(화면 원칙 5).
  function drawEyes(state) {
    ctx.globalCompositeOperation = 'screen';
    const ember = glowSprite('#ff9a4a', 32);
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
      const art = SP_MOB_ART[enemy.kind];
      if (!art || enemy.elite || enemy.look || enemy.voy) continue; // 바다의 적은 눈까지 몸 그림에 있다
      const pose = enemyPose(enemy);
      // 몸과 같은 몸짓(같은 프레임이면 셈한 값을 돌려받는다): 기울거나 밀린 만큼 눈도 따라간다
      const m = mobPose(enemy, enemy.kind, pose, enemyDir(enemy), clock, enemy.frozenUntil > state.t);
      const at = mbEyeAt(enemy.kind, pose, enemy.practice ? 0 : m.f);
      const lx = at.x * art * m.wide;
      const ly = at.y * art;
      const dir = m.dir;
      const ex = enemy.x + m.ox + dir * (lx * Math.cos(m.tilt) - ly * Math.sin(m.tilt));
      let ey = enemy.y + m.oy + lx * Math.sin(m.tilt) + ly * Math.cos(m.tilt);
      if (enemy.practice) {
        // 조는 연습 나방: drawEnemy와 같은 느린 오르내림, 배의 불씨는 옅게, 눈은 감는다(아래).
        ey += Math.sin(clock * 1.7 + enemy.id * 0.9) * 2.2;
        ctx.globalAlpha = 0.28;
        ctx.drawImage(ember, ex - 7, ey + 4, 14, 14);
        ctx.globalAlpha = 1;
      } else if (enemy.kind === 'moth') {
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
            ctx.drawImage(flameGlow, ex - ux * back - size / 2, ey + 8 - uy * back - size / 2, size, size);
          }
          ctx.globalAlpha = 1;
          ctx.drawImage(flameGlow, ex - 14, ey - 6, 28, 28);
        }
        ctx.globalAlpha = 0.45 * fadeM;
        ctx.drawImage(ember, ex - 7, ey + 4, 14, 14);
        ctx.globalAlpha = fadeM;
      } else if (enemy.kind === 'biter') {
        // 꼬리물이: 어둠 속에서도 길쭉한 몸이 자홍 테두리로 희미하게 읽힌다(나방의 둥근 불씨와 구별).
        ctx.globalAlpha = pose === 1 ? 0.5 : 0.28;
        ctx.drawImage(biterGlow, enemy.x - 22 + 2 * dir, enemy.y - 22, 44, 18);
        ctx.globalAlpha = 1;
      } else if (enemy.kind === 'lump') {
        ctx.globalAlpha = enemy.state === 'telegraph' ? 0.7 : 0.35;
        ctx.drawImage(ember, ex - 20, ey - 12, 40, 40);
        ctx.globalAlpha = 1;
      }
      const eyeLook = MB_EYES[enemy.kind];
      if (enemy.sleep > 0 || enemy.practice) {
        // 합창 자장가로 잠든 적·조는 연습 나방: 눈을 감은 채(가는 빛줄 두 개) 희미하게 빛난다.
        const eye = mbEyeSprite(eyeLook, true, deepEyes);
        ctx.drawImage(eye.canvas, ex - eye.w / 2, ey - eye.h / 2, eye.w, eye.h);
        continue;
      }
      const eye = mbEyeSprite(eyeLook, false, deepEyes);
      if (warnOn && enemy.kind === 'moth') {
        const dx = enemy.x - pl.x;
        const dy = enemy.y - pl.y;
        const reach = enemy.radius + contact;
        if (dx * dx + dy * dy < reach * reach && !(enemy.stun > 0)) {
          const fadeH = enemy.retreatUntil > state.t ? mothFade : 1;
          ctx.globalAlpha = (0.75 + 0.25 * Math.sin(clock * 40)) * fadeH;
          ctx.drawImage(hot, ex - 10, ey - 10, 20, 20);
          ctx.globalAlpha = fadeH;
          ctx.drawImage(eye.canvas, ex - eye.w * 0.65, ey - eye.h * 0.65, eye.w * 1.3, eye.h * 1.3);
          ctx.globalAlpha = 1;
          continue;
        }
      }
      ctx.drawImage(eye.canvas, ex - eye.w / 2, ey - eye.h / 2, eye.w, eye.h);
      if (enemy.kind === 'moth') ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (seaBoss) seaBoss.drawGlow(state); // v0.35 바다의 보스: 눈 · 불 · 때릴 데의 금빛
    const boss = state.boss;
    if (boss && boss.state !== 'dead') {
      ctx.globalCompositeOperation = 'source-over';
      if (boss.type === 'beetle') drawBossGlow(ctx, 'beetle', baPoseFor(boss)); // 불씨·눈·불의 날개(조명 위)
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

  // 예고 문법: 몹의 공격은 모두 빨강(VX_FOE). 채움이 짙게 깜빡이면 0.3초 뒤 발동. v0.30: 보라 점선 · 흰 깜빡임은 우리 이펙트와 섞여 없앴다(오너 테스트 #9)
  function drawTelegraphs(state) {
    const blinkOn = Math.floor(clock * 16) % 2 === 0;
    for (const hazard of state.hazards) {
      if (hazard.resolved) continue;
      const k = clamp(hazard.t / hazard.dur, 0, 1);
      const final = hazard.dur - hazard.t < TELEGRAPH_FLASH;
      ctx.fillStyle = 'rgba(255,40,50,0.16)';
      ctx.beginPath();
      ctx.arc(hazard.x, hazard.y, hazard.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = final && blinkOn ? 'rgba(255,30,40,0.68)' : 'rgba(255,60,56,0.44)';
      ctx.beginPath();
      ctx.arc(hazard.x, hazard.y, hazard.r * (0.15 + k * 0.85), 0, TAU);
      ctx.fill();
      // 차오르는 가장자리 한 줄, 그리고 먹 밑줄 위의 굵은 테: 밝은 이펙트 위에서도 어디까지인지 보인다
      ctx.strokeStyle = 'rgba(255,150,130,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hazard.x, hazard.y, hazard.r * (0.15 + k * 0.85), 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hazard.x, hazard.y, hazard.r, 0, TAU);
      ctx.strokeStyle = 'rgba(44,6,18,0.6)';
      ctx.lineWidth = 7.5;
      ctx.stroke();
      ctx.strokeStyle = final && blinkOn ? VX_FOE.hot : VX_FOE.line;
      ctx.lineWidth = final && blinkOn ? 5 : 3.6;
      ctx.stroke();
    }
    for (const enemy of state.enemies) {
      if (enemy.dead || enemy.kind !== 'biter' || enemy.state !== 'telegraph') continue;
      const k = clamp(1 - enemy.timer / 0.9, 0, 1);
      const final = enemy.timer < TELEGRAPH_FLASH;
      const hot = final && blinkOn;
      // 어두운 밑줄을 먼저 깔아 금빛 기둥·폭발 고리·장날 빛 위에서도 붉은 점선이 묻히지 않게 한다.
      ctx.beginPath();
      ctx.moveTo(enemy.x, enemy.y - 10);
      ctx.lineTo(enemy.aimX, enemy.aimY - 8);
      ctx.setLineDash([8, 7]);
      ctx.lineDashOffset = -clock * 60;
      ctx.strokeStyle = VX_FOE.ink;
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = hot ? VX_FOE.hot : VX_FOE.line;
      ctx.lineWidth = 3 + k * 1.6;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(enemy.aimX, enemy.aimY - 8, 9 + k * 7, 0, TAU);
      ctx.fillStyle = hot ? VX_FOE.fillHot : `rgba(255,50,54,${0.26 + k * 0.3})`;
      ctx.fill();
      ctx.strokeStyle = VX_FOE.ink;
      ctx.lineWidth = 5.4;
      ctx.stroke();
      ctx.strokeStyle = hot ? VX_FOE.hot : VX_FOE.line;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    const boss = state.boss;
    if (boss && boss.state === 'telegraph') {
      const k = clamp(1 - boss.timer / boss.telegraphMax, 0, 1);
      const final = boss.timer < TELEGRAPH_FLASH;
      const length = boss.laneLength; // 석등에 막히면 석등까지만
      const half = BOSS.chargeWidth / 2;
      ctx.save();
      ctx.translate(boss.x, boss.y); // v0.40 부딪히는 자리 그대로(전에는 20 위에 그려 아래쪽에서 억울하게 맞았다)
      ctx.rotate(Math.atan2(boss.dirY, boss.dirX));
      ctx.fillStyle = VX_FOE.area;
      ctx.fillRect(0, -half, length, half * 2);
      ctx.fillStyle = final && blinkOn ? VX_FOE.fillHot : VX_FOE.fill;
      ctx.fillRect(0, -half, length * k, half * 2);
      ctx.strokeStyle = VX_FOE.ink;
      ctx.lineWidth = 6.4;
      ctx.strokeRect(0, -half, length, half * 2);
      ctx.strokeStyle = final && blinkOn ? VX_FOE.hot : VX_FOE.line;
      ctx.lineWidth = 3;
      ctx.strokeRect(0, -half, length, half * 2);
      // 진행 방향 화살촉
      ctx.fillStyle = final && blinkOn ? VX_FOE.hot : VX_FOE.arrow;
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

  // v0.29 주인공과 줄은 늘 우리 무기 위에: 무기 다섯이 진화하면 굴렁쇠 · 반딧불 · 폭발 · 연기가 주인공을 덮어 어디 있는지 보이지 않았다.
  // 이펙트를 다 그린 뒤 같은 그림을 제 색으로 한 번 더 그린다. 적의 예고는 그 뒤에 그리므로 여전히 맨 위다.
  // 나무 · 집 · 등대 · 보스 뒤에 선 사람은 건너뛴다(앞으로 튀어나와 보이지 않게. 주인공은 drawPlayerGhost가 반투명으로 비춘다)
  const caravanCovers = [];
  let sailZoom = 1; // 바다에서는 조금 넓게 보고, 배가 등대에서 멀리 나가면 둘이 함께 들게 더 물러난다(voyageHelm.seaZoom)
  function drawCaravanTop(state) {
    if (state.voyage) { // v0.38 갯마을: 내 배와 줄에 매단 함지박. 배는 언제나 등대 불빛 한가운데에 있어 다시 그리지 않으면 하얗게 묻힌다
      for (let i = 0; i < drawCount; i++) {
        const item = drawPool[i];
        if (item.type !== 7 && (item.type !== 5 || item.ref.seal)) continue;
        const { x, y } = item.ref;
        const behind = (towerY > y && towerY - y < 132 && Math.abs(towerX - x) < 26) || scene.fx.behindHead(x, y); // 등대나 거북의 머리 뒤
        if (behind && item.type !== 7) continue;
        drawItem(item, state, behind ? 0.6 : true); // 내 배는 가려져도 비쳐 보인다: 늦은 판에는 등대 뒤에서 내 폭발에 묻혀 어디 있는지 몰랐다
      }
      return;
    }
    caravanCovers.length = 0;
    for (let i = 0; i < drawCount; i++) {
      const item = drawPool[i];
      const ref = item.ref;
      if (item.type === 2) caravanCovers.push([towerX, towerY, 26, 128]);
      else if (item.type === 1 && (ref.kind === 'tree' || ref.kind === 'house' || ref.kind === 'nest')) caravanCovers.push([ref.x, ref.y, 30, 40]);
      else if (item.type === 10) caravanCovers.push([ref.x, ref.y + 10, 90, 130]);
      else if (item.type === 8 && ref.midboss) caravanCovers.push([ref.x, ref.y + 8, 70, 110]);
    }
    for (let i = 0; i < drawCount; i++) {
      const item = drawPool[i];
      if (item.type !== 5 && item.type !== 7) continue;
      const { x, y } = item.ref;
      if (caravanCovers.some(([cx, cy, w, h]) => cy > y && cy - y < h && Math.abs(cx - x) < w)) continue;
      drawItem(item, state, true);
    }
  }

  // v0.40 적의 탄은 우리 이펙트를 다 그린 뒤에, 주인공보다도 위에 그린다: 무기가 여럿이면 내 불길과 폭발이 적 탄을 덮어 맞고서야 알았다(오너 테스트 #16)
  function drawFoeShots(state) {
    beasts.drawShots(state); // 거미줄 덩이
    bestiary.drawShots(state); // 가시
    moveFx.drawShots(state); // 바람 칼날
    if (state.voyage) scene.fx.drawFoeShots(state); // 먹물 · 물줄기 · 파도 · 술통
  }

  // v0.35 갑판에 선 주인공: 서 있는 모습으로 그린다. 쓰러졌으면 주저앉는다
  function drawDeckHero(ref, state, px, py, alpha = 0) {
    const down = state.phase === 'fallen' || state.result === 'fallen';
    const still = Object.assign(Object.create(Object.getPrototypeOf(ref)), ref, { x: px, y: py, moving: false });
    const a = alpha || (!down && ref.inv > 0 && Math.floor(clock * 18) % 2 === 0 ? 0.45 : 1);
    if (state.experiment === 'builder') roster.drawHero(still, state, a, down, heroLook, sig.heroGlow(), 0);
    else roster.drawRunner(still, state, a, down, (ref.guard && !down ? 1 : 0) + (state.experiment === 'weaver' ? 2 : 0), clock, heroLook, sig.heroGlow(), 0);
  }

  // 피오가 예고 장판 안에 있거나 보스·나무 뒤에 가려지면, 맨 위에 반투명 실루엣을 한 번 더 그려 항상 위치가 보이게 한다.
  function drawPlayerGhost(state) {
    const pl = state.player;
    if (state.voyage) { // v0.35 배 전체가 표적이라 예고 위에 배의 테두리를 비춘다
      scene.fx.drawGhost(state);
      return;
    }
    let hidden = false;
    for (const hazard of state.hazards) {
      if (!hazard.resolved && Math.abs(pl.x - hazard.x) < hazard.r + 10 && Math.abs(pl.y - hazard.y) < hazard.r + 10) { hidden = true; break; }
    }
    const boss = state.boss;
    if (!hidden && moveFx.hidesPlayer(state)) hidden = true;
    if (!hidden && beasts.hidesPlayer(state)) hidden = true; // v0.21 심지 고리 · 돌진 띠 · 실 채찍 띠·왕거미 몸
    if (!hidden && boss && !boss.dead && boss.state !== 'dead' && baPoseFor(boss).sink < 0.5 && Math.abs(pl.x - boss.x) < 90 && pl.y < boss.y + 10 && boss.y - pl.y < 120) hidden = true;
    if (!hidden && boss && boss.state === 'telegraph') {
      // 돌진 예고 띠 안쪽인지(띠 좌표계로 변환)
      const dx = pl.x - boss.x;
      const dy = pl.y - boss.y;
      const along = dx * boss.dirX + dy * boss.dirY;
      const side = Math.abs(-dx * boss.dirY + dy * boss.dirX);
      if (along > 0 && along < boss.laneLength && side < BOSS.chargeWidth / 2 + 10) hidden = true;
    }
    if (!hidden && towerY > pl.y && towerY - pl.y < 128 && Math.abs(towerX - pl.x) < 26) hidden = true; // v0.29 등대 뒤
    if (!hidden) {
      for (let i = 0; i < drawCount; i++) {
        const item = drawPool[i];
        const box = item.type === 1 && HIDE_BOX[item.ref.kind];
        if (!box) continue;
        const ref = item.ref;
        if (ref.y > pl.y && ref.y - pl.y < box[1] && Math.abs(ref.x - pl.x) < box[0]) { hidden = true; break; }
      }
    }
    if (!hidden) return;
    const down = state.phase === 'fallen' || state.result === 'fallen';
    if (state.experiment === 'builder') {
      roster.drawHero(pl, state, GHOST_ALPHA, down, heroLook, 0, heroTurn(pl, state), false);
      return;
    }
    // 다올(weaver)은 보라 망토 팔레트(variant +2)를 그대로 쓴다.
    roster.drawRunner(pl, state, GHOST_ALPHA, down, (pl.guard && !down ? 1 : 0) + (state.experiment === 'weaver' ? 2 : 0), clock, down ? '' : heroLook, 0, heroTurn(pl, state), false);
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
        ctx.fillStyle = 'rgba(21,12,29,0.8)';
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
      ctx.fillStyle = 'rgba(21,12,29,0.8)';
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
        ctx.globalCompositeOperation = 'screen';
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
      ctx.globalCompositeOperation = 'screen';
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
      // 레벨업: 피오 위로 청록 빛기둥이 솟았다가 가늘어진다. 흰빛으로 채우지 않아 피오가 그대로 보인다
      const rise = easeOutCubic(Math.min(1, k * 2.6));
      vxColumn(ctx, state.player.x, state.player.y + 4, 46 * (1 - k * 0.75), 250 * rise, 'mint', (1 - k) * 0.85);
      if (pl.band) vxBand(ctx, state.player.x, state.player.y - 2, 14 + 44 * rise, 6 * (1 - k), 'mint', 1 - k);
    }
  }

  // 등대 폭발(귀환) · 보스 처치. v0.29: 흰 쐐기 · 흰 기둥 · 고리 두세 겹을 겹쳐 더하던 것을 굵은 충격 띠 하나 + 또렷한 빛살 + 등실의 터짐 그림으로
  function drawBursts(dt) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const burst = bursts[i];
      burst.t += dt;
      const k = burst.t / burst.dur;
      if (k >= 1) { bursts.splice(i, 1); continue; }
      const cy = burst.y - 20;
      const r = burst.radius * easeOutCubic(Math.min(1, k * 1.4));
      const fade = 1 - k;
      const color = burst.gold ? 'gold' : burst.tier === 0 ? 'mint' : 'light';
      const lx = burst.x;
      const ly = burst.boss ? burst.y - 60 : burst.y - 116;
      // 등실에서 뻗는 빛살: 길고 짧은 쐐기가 번갈아. 앞 40%에서만 보이고 가늘어지며 사라진다
      const rk = clamp(k / 0.42, 0, 1);
      if (burst.tier >= 1 && rk < 1) {
        const rays = burst.tier === 3 ? 16 : burst.tier === 2 ? 12 : 8;
        const reach = burst.radius * (burst.tier === 3 ? 0.8 : 0.62) * easeOutCubic(Math.min(1, rk * 2.2));
        const from = reach * 0.9 * rk * rk;
        ctx.globalAlpha = 0.62 * (1 - rk);
        ctx.fillStyle = burst.gold ? '#ffcb3e' : '#ffe39a';
        ctx.beginPath();
        for (let j = 0; j < rays; j++) {
          const a = burst.seed + (j / rays) * TAU;
          const len = reach * (j % 2 ? 0.66 : 1);
          const wa = (j % 2 ? 0.035 : 0.055) * (1 - rk * 0.7);
          ctx.moveTo(lx + Math.cos(a) * from, ly + Math.sin(a) * from);
          ctx.lineTo(lx + Math.cos(a - wa) * len, ly + Math.sin(a - wa) * len);
          ctx.lineTo(lx + Math.cos(a) * len * 1.12, ly + Math.sin(a) * len * 1.12);
          ctx.lineTo(lx + Math.cos(a + wa) * len, ly + Math.sin(a + wa) * len);
          ctx.closePath();
        }
        ctx.fill();
      }
      // 번짐은 아주 옅게 한 번: 둘레가 환해지는 만큼만
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = fade * fade * (burst.gold ? 0.14 : burst.tier === 0 ? 0.08 : 0.12 + burst.tier * 0.02);
      ctx.drawImage(glowSprite(burst.gold ? '#ffc94a' : '#ffdf9a', 128), lx - r, cy - r, r * 2, r * 2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      // 충격 띠 하나: 실제로 맞는 반지름까지 퍼진다
      vxBand(ctx, lx, cy, r, (burst.tier === 0 ? 7 : 13 + burst.tier * 4) * fade + 1.6, color, Math.min(1, fade * 1.5) * (burst.gold ? 0.8 : 0.9));
      if (burst.boss) {
        // 보스: 몸 곳곳이 차례로 터지고 마지막에 크게 한 번. 한 장을 크게 늘리면 납작한 종이 별로 보였다
        for (let j = 0; j < 9; j++) {
          const q = (burst.t - j * 0.075) / (j === 8 ? 0.62 : 0.46);
          if (q <= 0 || q >= 1) continue;
          const a = j * 2.4;
          const far = j === 8 ? 0 : 26 + (j % 4) * 13;
          vxBoom(ctx, lx + Math.cos(a) * far, ly + Math.sin(a) * far * 0.8, j === 8 ? 104 : 42 + (j % 3) * 11, q, j % 3 === 1 ? '#c9a2ff' : color, 0.16);
        }
      } else {
        const bk = burst.t / (0.42 + burst.tier * 0.04);
        if (bk < 1) vxBoom(ctx, lx, ly, 40 + burst.tier * 20, bk, color, 0.12);
      }
    }
    ctx.globalCompositeOperation = 'screen';
    for (let i = roars.length - 1; i >= 0; i--) {
      const roar = roars[i];
      roar.t += dt;
      if (roar.t < 0) continue;
      const k = roar.t / roar.max;
      if (k >= 1) { roars.splice(i, 1); continue; }
      ctx.globalCompositeOperation = 'source-over';
      vxBand(ctx, roar.x, roar.y, 30 + easeOutCubic(k) * 280, 9 * (1 - k) + 1, roar.red ? '#ff4a2a' : '#ff8a4a', (1 - k) * 0.8);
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
    ctx.globalCompositeOperation = 'screen';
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
    if (state && !stage.quiet() && !(dawnScene.active() && dawnScene.progress(clock) > 0.4)) { // v0.27 보스 연출 동안 말풍선 · 화살표는 쉰다. 해가 떠도 쉰다(새벽에는 판의 시계가 멈춰 마지막 말풍선이 끝까지 남았다)
      const under = (options.hudInset || 0) + 6; // 위쪽 HUD(보스 체력 막대 · 할 일 줄) 아래 끝: 말풍선 몸통은 이 아래로만 뜬다
      for (const bubble of state.bubbles) {
        // 자리가 정해진 말풍선(예: 금빛 귀환 때 등대 위)은 그 자리에 띄운다.
        // 새벽 장면의 말풍선(예: 누리 "저 강 건너도 불이 꺼졌대")은 등대 앞 모임에 선 그 주민 위에 띄운다.
        const caged = bubble.named === 'nuri' && state.boss && state.boss.state !== 'dead';
        const owner = bubble.x != null
          ? { x: bubble.x, y: bubble.y + 50 }
          : caged
            ? { x: state.boss.x, y: state.boss.y - 120 }
            : (state.line.find(villager => villager.named === bubble.named) || state.lost.find(villager => villager.named === bubble.named)
              || (dawnScene.active() ? dawnScene.figure(bubble.named) : null));
        if (!owner) continue;
        const s = worldToScreen(camera, owner.x, owner.y - 50);
        if (s.x < 10 || s.x > w - 10 || s.y < 40 || s.y > h - 10) continue;
        const label = `${bubble.text}`;
        const tw = bdBubbleWidth(ctx, label) + 6;
        // 화면 가장자리에서 잘리지 않게 말풍선 몸통만 안쪽으로 당긴다(꼬리는 주인 위치 그대로).
        const bx = clamp(s.x, tw / 2 + 6, w - tw / 2 - 6);
        const by = Math.max(s.y - 27, under); // 보스 이름과 체력 막대에 겹쳐 둘 다 못 읽던 것(HUD는 캔버스 위에 있다)
        bdBubble(ctx, label, bx, by, s.x, s.y + 6, by <= s.y - 27);
      }
      if (!state.arena && (state.phase === 'playing' || state.phase === 'cards' || state.phase === 'chest')) {
        golden.drawScreen(state, w, h, bankTextOn(), options.bannerBottom || 0);
        drawIndicators(state, w, h);
        bestiary.drawScreen(state, w, h);
        seals.drawScreen(state, w, h); // v0.21 봉인 상자·부엉이 둥지(상자 표시보다 먼저)
        pickupFx.drawScreen(state, w, h);
        arsenal.drawScreen(state, w, h);
      }
    }
    const stick = options.stick;
    if (stick && stick.active) bdStick(ctx, stick.ox, stick.oy, stick.kx, stick.ky, stick.radius);
    if (state && state.tutorial.step === 'move' && !(stick && stick.active)) {
      // 첫 판: 손이 조이스틱을 쥐고 양옆으로 끈다
      const t = (clock % 2) / 2;
      const cy = h * 0.72;
      const kx = w / 2 + Math.sin(t * TAU) * 44;
      const ky = cy - Math.abs(Math.cos(t * TAU)) * 6;
      const show = clamp(0.3 + Math.sin(t * Math.PI) * 1.2, 0, 1);
      bdStick(ctx, w / 2, cy, kx, ky, 56, show);
      bdHand(ctx, kx + 2, ky + 4, show);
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

  // 바다에서 화면 밖에 모여 있는 사람들(가까운 셋까지): 몇 명인지 배지에 적는다. 등대를 비우고 다녀올지 스스로 고른다
  const crowdSeen = new Map();
  function seaCrowds(state) {
    const { player, lost } = state;
    const { home, room } = VOYAGE;
    crowdSeen.clear();
    for (const v of lost) {
      if (!v.crowd || v.status === 'hiding') continue;
      const at = crowdSeen.get(v.crowd);
      if (at) { at.x += v.x; at.y += v.y; at.n += 1; } else crowdSeen.set(v.crowd, { look: 'folk', color: '#ffc860', x: v.x, y: v.y, n: 1 });
    }
    const list = [];
    for (const at of crowdSeen.values()) {
      at.x /= at.n;
      at.y /= at.n;
      if (at.n < 3 || Math.abs(at.x - home.x) > room.side + 260 || at.y > home.y + room.down || at.y < home.y - room.up - 420) continue; // 배가 닿지 못할 데는 가리키지 않는다
      at.d = Math.hypot(at.x - player.x, at.y - player.y);
      list.push(at);
    }
    return list.sort((a, b) => a.d - b.d).slice(0, 3);
  }
  function drawIndicators(state, w, h) {
    const margin = 28;
    const topEdge = 70;
    const lh = state.lighthouse;
    const sea = Boolean(state.voyage); // 바다에서는 등대가 언제나 화면 안에 있다: 보스와 먼바다에 모여 있는 사람들을 가리킨다
    // 등대 화살표는 화면 밖이면 항상 보인다. 첫 맡기기 전(줄이 있을 때) 맥동하고,
    // v0.12: 등대가 충전됐고 맡기기 인원이 금빛 문턱(n) 이상이면 금빛으로 맥동한다(v0.11의 5명 기준 대체).
    const firstBankPending = state.stats.banks === 0 && state.line.length > 0;
    const goldReady = golden.lighthouseGoldReady(state);
    // v0.19 빛갉이가 등대를 갉는 중이면 등대 화살표가 붉게 빨리 맥동한다(위협이 금빛 준비보다 먼저)
    const gnawed = bestiary.gnawCount() > 0 || raidOn(state); // v0.31 등대 습격은 예고부터
    // v0.28 진화할 준비가 되면 등대 화살표가 속성 색으로 뛰고 진화할 무기 그림이 붙는다
    const fuse = nextFuse(state);
    const items = sea ? seaCrowds(state) : [{ look: 'lamp', x: lh.x, y: lh.y - 40, color: gnawed ? '#ff6a4a' : fuse ? taColor(fuse.el) : goldReady || firstBankPending ? '#ffd27a' : '#7fe8d0', pulse: gnawed || Boolean(fuse) || goldReady || firstBankPending, gold: goldReady && !gnawed && !fuse, danger: gnawed, fuse }];
    const seen = new Set();
    if (!sea) for (const villager of state.lost) {
      if (villager.status === 'hiding' || villager.status === 'homing') continue;
      // 손주와 장날 춤꾼은 사건 표시(festival)가, v0.21 봉인 상자는 sealFx 배지가, 부엉이 둥지는 UI 화살표(남은 초)가 따로 가리킨다.
      if (villager.kid || villager.dancing || seals.marked(villager)) continue;
      const key = villager.named || villager.cluster || villager.id;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ look: villager.named || 'folk', x: villager.x, y: villager.y - 10, color: villager.status === 'dropped' ? '#ffffff' : '#ffc860', named: villager.named, dot: true });
    }
    const boss = bossNow(state); // 1 · 2막 보스도 화면 밖이면 가리킨다(카메라는 주인공만 따라간다)
    if (boss) items.push({ look: BD_BOSS[boss.type || boss.kind] || 'boss', x: boss.x, y: boss.y - 40, color: '#ff5a4a', under: true, size: 1.24 });
    // v0.21 §5.1 봉인 도둑 부엉이: 화면 밖에서 오는 쪽을 주황으로 맥동해 가리킨다(떠나는 도둑은 빼고)
    for (const enemy of state.enemies) {
      if (enemy.thief && !enemy.dead && enemy.state !== 'leave') items.push({ look: 'thief', x: enemy.x, y: enemy.y - 30, color: '#ff9a3c', pulse: true });
    }
    for (const item of items) {
      const s = worldToScreen(camera, item.x, item.y);
      const top = item.under ? Math.max(topEdge, hudInsetNow + 22) : topEdge; // 보스는 위쪽 HUD 뒤에 서도 화면 밖으로 친다: HUD 바로 아래에서 가리킨다(v0.40)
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
      if (item.danger || item.gold) {
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = item.danger ? 0.5 + 0.4 * Math.sin(clock * 14) : 0.45 + 0.35 * Math.sin(clock * 8);
        ctx.drawImage(glowSprite(item.danger ? '#ff6a4a' : '#ffc94a', 32), x - 30, y - 30, 60, 60);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
      // v0.29 민무늬 점 · 화살 대신 그 모습이 든 배지(markerArt.js)
      bdDraw(ctx, item.look, item.color, x, y, Math.atan2(dy, dx), pulse * (item.size || (item.dot && !item.named ? 0.84 : 1)));
      if (item.n) { // 몇 명
        ctx.font = '800 13px Afterlight, "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#150c1d';
        ctx.strokeText(`${item.n}명`, x, y + 19);
        ctx.fillStyle = '#ffe9a8';
        ctx.fillText(`${item.n}명`, x, y + 19);
      }
      if (item.fuse && !item.danger) {
        const d = Math.hypot(dx, dy) || 1;
        const s = 40 * (1 + 0.08 * Math.sin(clock * 8));
        ctx.drawImage(kiCanvas(item.fuse.weapon, item.fuse.el), x - (dx / d) * 30 - s / 2, y - (dy / d) * 30 - s / 2, s, s);
      }
    }
    if (!sea) festival.drawIndicators(state, w, h, topEdge);
  }

  // 쓰러짐: 등불이 깜빡이며 꺼지고, 색이 빠지고, 어둠이 피오 쪽으로 조여 온다.
  // 졌을 때: 세상은 빛깔을 잃고 둘레가 가라앉는다. 쓰러진 주인공(등대가 꺼졌으면 등대와 갉아먹던 빛갉이)만 제 빛깔로 남는다.
  // 전에는 주인공이 몹과 제 탄 속에 묻혔고, 등대가 꺼져도 화면은 주인공만 비춰 왜 졌는지 안 보였다
  const FALLEN_SPOT = Object.freeze({ hero: [-14, 62], tower: [-52, 118], ship: [0, 86] }); // [중심 높이, 밝은 반지름](세계 단위)
  let darkTower = null;
  // 불이 꺼진 등대: 제 모양에만 밤을 씌운 그림이 k만큼 덮인다(창 · 문 · 등실의 불빛이 사그라든다)
  function drawDarkTower(k) {
    if (!darkTower) {
      darkTower = document.createElement('canvas');
      darkTower.width = 240;
      darkTower.height = 340;
      const g = darkTower.getContext('2d');
      g.scale(2, 2);
      g.translate(60, 156);
      g.lineJoin = 'round';
      g.lineCap = 'round';
      prDrawTower(g);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(13,15,40,0.72)';
      g.fillRect(-60, -156, 120, 170);
    }
    ctx.globalAlpha = k;
    ctx.drawImage(darkTower, towerX - 60, towerY + 2 - 156, 120, 170);
    ctx.globalAlpha = 1;
    if (Math.random() < 0.3) particles.spawn({ kind: 'smoke', x: towerX + (Math.random() - 0.5) * 8, y: towerY - 118, vx: 6, vy: -26, size: 5, endSize: 15, life: 1.4, color: 'rgba(150,146,176,0.5)', additive: false });
  }
  function drawFallenOverlay(state) {
    const k = clamp((clock - fallenAt - (state.voyage ? 0.35 : 0)) / 0.9, 0, 1); // 바다에서는 배가 부서지는 것을 먼저 보여 준다
    const tower = state.lighthouse.hp <= 0;
    const [up, r] = tower ? FALLEN_SPOT.tower : state.voyage ? FALLEN_SPOT.ship : FALLEN_SPOT.hero;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'saturation';
    ctx.globalAlpha = k * 0.85;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = k;
    applyCameraTransform(ctx, camera, pixelRatio);
    const cx = tower ? towerX : state.player.x;
    const cy = (tower ? towerY : state.player.y) + up;
    const dim = ctx.createRadialGradient(cx, cy, r, cx, cy, r * 3.4);
    dim.addColorStop(0, 'rgba(9,8,26,0)');
    dim.addColorStop(1, 'rgba(9,8,26,0.8)');
    ctx.fillStyle = dim;
    ctx.fillRect(camera.x - camera.viewW, camera.y - camera.viewH, camera.viewW * 2, camera.viewH * 2);
    ctx.globalAlpha = 1;
    for (let i = 0; i < drawCount; i++) {
      const item = drawPool[i];
      if (tower ? item.type === 2 || item.type === 8 && item.ref.kind === 'gnawer' && Math.hypot(item.ref.x - towerX, item.ref.y - towerY) < 90 : item.type === 7) drawItem(item, state, true);
      if (tower && item.type === 2) drawDarkTower(k);
    }
    if (Math.random() < 0.5) {
      const vx = camera.x + (Math.random() - 0.5) * camera.viewW;
      const vy = camera.y - camera.viewH / 2 + Math.random() * camera.viewH * 0.4;
      particles.spawn({ kind: 'shard', x: vx, y: vy, vx: 10, vy: 30, gravity: 10, drag: 0.5, size: 1.8, life: 2.4, color: '#7a7478', spin: 3, additive: false });
    }
  }

  // ── 메인 그리기 ──
  function render(state, dt, options = {}) {
    mark = performance.now();
    if (mode === 'title') return idle(dt); // v0.29 시작 화면은 자기 그림(ui/titleArt.js)이 덮는다
    let t21 = 0; // v0.21 새 그림 구간 시작 시각(v21Ms에 더한다)
    clock += dt;
    sprites.beginFrame();
    burstKillsThisFrame = 0;
    villageLitNow = options.villageLit ?? 0;
    lastStateT = state ? state.t : 0;
    mobTime(lastStateT);
    hudInsetNow = options.hudInset || 0;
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
    kills.update(dt);
    strikes.update(dt);
    numbers.update(dt);
    killHeat *= Math.exp(-dt * 6);
    const night = mode === 'night' && state;
    // v0.27 보스 연출 시간표와 카메라 배율(보스전은 조금 물러나고, 등장 · 처치는 당긴다)
    if (night) bossSeenUpdate(state);
    stage.calm(prefersReduced || shakeOff || Boolean(options.reduceMotion));
    stage.update(dt, night ? state : null, Boolean(night && state.phase !== 'ended' && ((state.boss && state.boss.state !== 'dead') || actBossNear(state))));
    const cine = stage.view();
    bossLean = night ? cine.lean : 0;
    bossShot = cine.on && cine.follow > 0.25;
    const calmDawn = prefersReduced || shakeOff || Boolean(options.reduceMotion);
    const dawnShot = night && dawnScene.active() ? dawnScene.shot(state.player, clock, cssHeight, camera.baseZoom, calmDawn) : null;
    const atSea = night && Boolean(state.voyage); // 바다에서는 멀리 본다: 배가 크고, 앞에서 오는 배를 먼저 봐야 한다
    const seaK = atSea ? (dawnShot || state.phase === 'dawn' ? VOYAGE.zoom : seaZoom(camera.baseW / 2, camera.baseH / 2, VOYAGE.fit.hud / camera.baseZoom, state.player.x - VOYAGE.home.x, state.player.y - VOYAGE.home.y)) : 1;
    sailZoom += (seaK - sailZoom) * Math.min(1, dt * VOYAGE.cam.ease);
    zoomCamera(camera, night ? Math.max(Math.min(0.78, sailZoom), cine.fight * cine.zoom * (dawnShot ? dawnShot.zoom : 1) * sailZoom) : 1);
    // 깬 순간 다가가는 동안에는 사람을 그 배율로 다시 굽는다(키운 그림은 흐리다). 다음 판이 시작되면 되돌린다
    if (Boolean(dawnShot) !== dawnSharp) {
      dawnSharp = Boolean(dawnShot);
      sprites.setScale(camera.baseZoom * pixelRatio * (dawnSharp ? 2.2 : 1));
    }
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
    const fight = night && !dawnScene.active() && fallenAt < 0 && !(state.voyage && state.phase === 'dawn'); // v0.29 새벽이 오거나 쓰러지면 무기 · 탄 · 떨어진 것 · 예고는 모두 걷힌다(사람과 몹만 남는다)
    if (night && boss && boss.state === 'dead') ashTurn = Math.min(1, ashTurn + dt * 0.5);
    if (ashTimer > 0) ashTimer -= dt;
    if (night) {
      // 바쁜 구간: 물결 예고·진행, 장날 진행, 적 밀집(120마리 이상)
      const event = state.event;
      const crowded = state.phase === 'playing' && (state.wave.warningAt !== null || state.t < state.wave.activeUntil
        || (event && event.id === 'market' && event.stage === 'active') || state.enemies.length > 120);
      busy += ((crowded ? 1 : 0) - busy) * Math.min(1, dt * 3);
      golden.update(dt, state, busy);
      thread.update(dt, state, golden.numberSpot());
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
      evoFx.update(dt, state, options.guideDt ?? dt);
      stepFx.update(dt, state);
      moveFx.update(dt, state);
      aimFx.update(dt, state);
      guideFx.update(options.guideDt ?? dt, options.guide || null, state.player);
      const wind = windNow(state);
      sailAngle = (sailAngle + dt * (0.35 + (wind ? wind.k * 2.4 : 0))) % TAU;
      const look = sig.lookKey(state);
      if (look !== warmedLook) warmHeroLook(state, look);
      v22Ms += performance.now() - t21;
      festival.update(dt, state);
      if (state.voyage) { // v0.35 바다가 거북이 나아가는 만큼 흐른다
        scene.world.sail(state, dt, dawnK > 0);
        scene.fx.tone = scene.world.tone;
      }
      if (scene.fx) scene.fx.update(dt, state);
      // 장날 등불 줄은 예고(130초) 때 미리 굽는다(140초 시작 프레임이 튀지 않게).
      if (event && event.id === 'market' && event.stage === 'announce' && garlandFor !== event) {
        garlandFor = event;
        sprites.prewarm(() => festival.prebake(event, EVENTS.market.ringR));
      }
    }

    if (night) {
      const pl = state.player;
      if (dawnK > 0) {
        // 깬 순간: 카메라가 등대 앞에서 기뻐하는 주인공에게 다가간다(dawn.js shot)
        if (dawnShot) updateCamera(camera, dawnShot.x, dawnShot.y, dt, 9);
      } else if (fallenAt >= 0 && state.lighthouse.hp <= 0) {
        updateCamera(camera, towerX, towerY - 60, dt); // 등대가 꺼져서 졌으면 등대를 보여 준다
      } else if (state.voyage) {
        updateCamera(camera, state.voyage.cam.x, state.voyage.cam.y, dt, 40); // 창은 등대와 내 배 사이를 본다(코어가 이미 부드럽게 옮긴다)
      } else {
        // v0.30 오너 테스트 #9 "보스가 나와도 화면중심은 캐릭터가 되어야": 보스 · 금빛 귀환 · 맵 끝 어디서도 가운데는 주인공이다.
        // 전에는 보스와 등대 쪽으로 25~60% 당기고 맵 끝에서 멈췄다. 화면 밖 보스는 가장자리 배지가 가리킨다
        updateCamera(camera, pl.x, pl.y - viewLift(), dt, 12);
      }
    }
    if (night && cine.follow > 0.001) {
      cineBase.on = true;
      cineBase.x = camera.x;
      cineBase.y = camera.y;
      camera.x = lerp(camera.x, cine.x, cine.follow);
      camera.y = lerp(camera.y, cine.y, cine.follow);
    }
    // v0.40 보스가 위쪽 HUD 뒤에 섰나: main.js가 그동안 HUD를 옅게 해 보스와 과녁이 비친다. 들고 날 때 깜빡이지 않게 나가는 문턱을 더 아래에 둔다
    const hid = fight && !bossShot ? bossNow(state) : null;
    const hidAt = hid && !hid.airborne ? worldToScreen(camera, hid.x, hid.y - 40) : null;
    bossBehind = Boolean(hidAt) && hidAt.x > 0 && hidAt.x < cssWidth && hidAt.y > -50 && hidAt.y < hudInsetNow + (bossBehind ? 46 : 16);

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
      scene.fx.drawUnder(state, dawnScene.active(), lampLevel(state)); // 그 마을의 땅 위(인물 아래)
      lap('water');
    }
    particles.draw(ctx, 'under');
    if (fight) {
      strikes.drawUnder();
      golden.drawUnder(state, busy); thread.drawUnder(state); graze.drawUnder(state); roster.drawUnder(state); emberFx.drawUnder(state); formFx.drawUnder(state); toolFx.drawUnder(state); evoFx.drawUnder(state); pickupFx.drawUnder(state); bestiary.drawUnder(state); arsenal.drawUnder(state);
      t21 = performance.now();
      legend.drawUnder(state); // v0.21 달무리 바닥 빛
      beasts.drawUnder(state); // v0.21 거미줄 판(인물보다 먼저: 밟고 서 있는 것으로 보이게)
      moveFx.drawUnder(state); // v0.33 갈라지며 퍼지는 땅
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
    for (let i = 0; i < drawCount; i++) {
      drawItem(drawPool[i], state, night && !fight); // 싸움이 끝나면 몸만(보호막 · 고리 없이)
      if (night && scene.fx) scene.fx.wade(drawPool[i], state);
    }
    if (night) stage.drawBody(); // v0.27 처치 중인 보스 몸
    lap('sprites');

    // 밤 조명. v0.29: 땅을 밝고 또렷하게 다시 그려서 어둠 막은 옅어졌다(0.8 → 0.46). 옛 어둠은 등불 밖의 그림을 다 지웠다
    const baseDark = night && state.voyage ? scene.fx.dark(state) : 0.46; // 바다는 달빛을 되비쳐 뭍보다 밝다(바다마다 다르다)
    let darkness = night ? baseDark : 0.4;
    let tint = '#050a18';
    if (night) {
      addLights(state);
      // v0.21 막 하늘: 1막은 그대로, 2막은 짙은 남색, 3막은 붉은 기운이 도는 보랏빛(막이 바뀌면 2.5초 동안 섞는다)
      const sky = actSky.shade(state);
      stepFx.tint(state, sky); // v0.27 단계마다 밤 색이 다르다(꺼져 가는 밤은 등대 불빛만큼 어두워진다)
      darkness = lerp(baseDark + sky.dark, baseDark * 0.78, ashTurn);
      let tr = sky.r;
      let tg = sky.g;
      let tb = sky.b;
      // v0.20 깊은 밤: 어둠이 조금 더 짙고 남보랏빛(붉은 달 기운·불티는 bestiaryFx가 조명 위에)
      if (bestiary.deepNight(state)) {
        darkness = Math.min(0.9, darkness + 0.035);
        // 1막은 v0.20 그대로(남보라), 2·3막은 막 색이 바뀐 만큼 그 위에 얹는다
        tr = 16 + (tr - 5) * 0.6;
        tg = 8 + (tg - 10) * 0.6;
        tb = 38 + (tb - 24) * 0.6;
      }
      if (dawnK > 0) {
        // 새벽: 어둠 막 자체가 남색 → 복숭앗빛으로 바뀌며 옅어진다(추가 전체 화면 합성 없이 따뜻해진다).
        // v0.21: 지금 막의 어둠 색(3막이면 붉은 보랏빛)에서 이어서 바뀐다.
        darkness = lerp(darkness, 0.07, dawnK);
        tr = lerp(tr, 210, dawnK);
        tg = lerp(tg, 120, dawnK);
        tb = lerp(tb, 80, dawnK);
      }
      tint = `rgb(${Math.round(tr)},${Math.round(tg)},${Math.round(tb)})`;
      if (fallenAt >= 0) darkness = Math.min(0.95, darkness + clamp((clock - fallenAt) / 1.6, 0, 1) * 0.2);
      if (cine.dark > 0) darkness = lerp(darkness, 0.965, cine.dark); // v0.27 보스 등장 · 처치: 둘레가 까맣게 가라앉는다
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
    const voyaging = Boolean(night && state.voyage); // v0.38 바다의 등대 불빛은 scene.fx가 그린다(내 배 쪽을 비춘다)
    if (dawnK < 0.6 && !voyaging) drawBeam(night ? state : null);
    // 바쁠 때 배경 반딧불·떠오르는 불티를 줄인다(적이 묻히지 않게).
    scene.ambience.drawOver(ctx, camera, clock, dt, particles, (1 - dawnK) * (1 - busy * 0.6), stepLook(stepNow).air);
    if (night && scene.fx) scene.fx.drawOverDark(state, (1 - dawnK) * (1 - busy * 0.5) * (stage.introOn() ? 1 - stage.view().follow : 1), lampLevel(state));
    lap('beam');
    if (fight) {
      if (!state.arena) drawLighthouseRing(state);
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
      moveFx.drawWorld(state);
      if (seaBoss) seaBoss.drawWorld(state);
      if (!bossShot) {
        bossPane.grab(bossNow(state), pixelRatio);
        emberFx.drawWorld(state); // v0.27 불씨 능력(불길 · 불덩이 · 빛 화살 …)
        formFx.drawWorld(state); // v0.27 둘째 진화(불구덩이 · 번개 그물 · 포탄 · 던지는 등불 …)
        toolFx.drawWorld(state); // v0.28 새 무기 · 속성
        evoFx.drawWorld(state); // v0.30 진화한 무기
      }
      sig.drawWorld(state); // v0.22 껍데기 테·금, 성난 보스, 머금기 고리·줄 등불, 붙잡혔던 사람, 예고 원 "보스 들어옴"
      v22Ms += performance.now() - t21;
      lap('expWorld');
      if (!voyaging) drawLineThread(state); // 바다에서는 함지박을 이은 밧줄이 보인다
      drawShots(state);
      roster.drawShots(state);
      arsenal.drawShots(state);
      t21 = performance.now();
      legend.drawShots(state); // v0.21 불꽃 탄
      v21Ms += performance.now() - t21;
      if (voyaging) scene.fx.drawShots(state); // v0.35 거북의 포탄
      if (ashTimer > 0) scene.ambience.ashFall(particles, camera, ashTimer);
    }
    lap('shots');
    if (fight) { strikes.draw(); kills.draw(); sparkStruck(); }
    if (voyaging) scene.fx.drawFx(state); // v0.35 폭발 · 포연 · 물보라 · 날씨
    drawBursts(dt);
    drawPillars(dt, night ? state : null);
    if (fight) {
      golden.drawFxOver(state);
      thread.drawFx(state);
      graze.drawFx(state);
      roster.drawFx(state);
      if (!bossShot) {
        emberFx.drawFx(state);
        formFx.drawFx(state);
        toolFx.drawFx(state);
        evoFx.drawFx(state);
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
    holdBankText(options.bannerBottom || 0);
    particles.draw(ctx, 'over');
    bossPane.put();
    if (fight) { golden.drawOverParticles(state); numbers.draw(); }
    if (night) {
      if (!bossShot && fight && cine.dark <= 0) drawCaravanTop(state);
      if (fight && !bossShot) { guideFx.drawShade(state); drawFoeShots(state); }
      if (!voyaging) { stage.drawOrbit(state, false); stage.drawOrbit(state, true); }
    }
    lap('particles');
    if (fight) {
      drawEyes(state);
      lap('eyes');
      drawStunMarks(state);
      golden.drawSleep(state);
      drawDropTimers(state);
      drawSnapsAndHugs(dt);
      if (seaBoss) seaBoss.drawInk(); // v0.33 화면에 튄 먹물(예고는 그 위에 보인다)
      drawTelegraphs(state);
      if (voyaging) scene.fx.drawTele(state, Math.floor(clock * 16) % 2 === 0, bossShot); // v0.38 상어의 길 · 복어와 해파리의 고리 · 떼가 몰려오는 쪽(보스를 비추는 동안에는 쉰다)
      t21 = performance.now();
      beasts.drawTele(state); // v0.21 새 적 예고(피오 반투명 실루엣보다 먼저)
      moveFx.drawTele(state, Math.floor(clock * 16) % 2 === 0);
      v21Ms += performance.now() - t21;
      if (!bossShot) aimFx.drawTarget(state); // v0.40 금빛 과녁
      drawGuideMarks(state);
      drawPlayerGhost(state);
      if (!bossShot && cine.dark <= 0) aimFx.drawSelf(state); // v0.40 내가 맞는 자리
      if (!bossShot && cine.dark <= 0) guideFx.drawMarks(state);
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
      evoFx.drawTop(state, () => drawItem({ type: 7, ref: state.player, a: 0 }, state, true)); // 진화하는 순간: 주인공은 어둠 위로
      stage.drawOver(state); // v0.27 등장 빛줄기·처치·떠오른 불씨
      seals.drawTop(state); // v0.21 둥지 남은 시간 고리
      v21Ms += performance.now() - t21;
      lap('expTop');
    } else lap('eyesTele');
    if (dawnK > 0) dawnScene.drawSky(ctx, cssWidth, cssHeight, pixelRatio, clock, particles, camera, skyline => {
      // 등대와 사람들은 아침 볕에 노랗게 물들지 않게 그 위에 다시 그린다. 해돋이 풍경(아래 끝 skyline, 화면 높이) 앞에 서는 것은
      // 발이 그 아래에 있는 것뿐이다: 화면 위쪽에 남아 있던 사람이 하늘에 떠 보이지 않게
      const line = camera.y - camera.offsetY + (skyline - cssHeight / 2) / camera.zoom;
      applyCameraTransform(ctx, camera, pixelRatio);
      if (voyaging) scene.fx.drawDawn(state); // 등대를 업은 거북도
      for (let i = 0; i < drawCount; i++) if (DAWN_CROWD.has(drawPool[i].type) && drawPool[i].y > line) drawItem(drawPool[i], state, true);
    }, calmDawn);
    if (night && fallenAt >= 0) drawFallenOverlay(state);
    drawScreenLayer(night ? state : null, options);
    lap('screen');
    // 미리 굽기: 대기열을 조금씩(시작 화면은 idle)
    // 이펙트 묶음(색마다 2~3ms)은 다른 그림을 다 구운 뒤에: 둘을 한 프레임에 하면 판 첫머리가 밀렸다
    if (night && state.phase !== 'ended') {
      const ships = voyaging ? scene.fx.pump(PREWARM_MS) : 0; // v0.35 배와 거북 그림이 먼저다: 곧 화면에 들어온다
      if (ships === 0 && sprites.pump(PREWARM_MS) === 0 && !vxWarmup()) kills.warmup();
    }
    else if (night) sprites.pump(PREWARM_MS);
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
      const top = camera.y - camera.viewH / 2 - 40;
      vxColumn(ctx, lh.x, lh.y - 100, 58, Math.max(60, lh.y - 100 - top), 'mint', 0.62 * pulse);
      vxBand(ctx, lh.x, lh.y, lh.radius + Math.sin(clock * 4) * 6, 5, 'mint', 0.8 * pulse);
    }
    const boss = state.boss;
    if (boss && boss.hintStone >= 0 && state.t < boss.hintUntil) {
      const stone = state.stones[boss.hintStone];
      if (stone && !stone.broken) {
        const pulse = 0.6 + Math.sin(clock * 9) * 0.4;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = '#57e6ff'; // 하늘빛 = 나를 지켜 주는 것(금빛은 때릴 것)
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(stone.x, stone.y - 22, 26, 34, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.drawImage(glowSprite('#8fe9ff'), stone.x - 40, stone.y - 62, 80, 80);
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
    setTitleHero(char) { titleHero = char || 'pio'; },
    // 시작 화면에서 고른 밤: 그 마을의 그 단계 땅을 미리 칠해 둔다(다 못 칠했으면 판을 시작할 때 마저 칠한다)
    setTitleStep(id, night = 'orchard') {
      titleStep = id || 'calm';
      titleNight = night;
      worldOf(night).dress(titleStep);
    },
    // 밤 소개 화면이 떠 있는 동안 ms만큼씩 그 땅과 새 몹을 준비한다. 다 됐으면 true
    prepare(ms, id, night = 'orchard') {
      const until = performance.now() + ms;
      titleStep = id;
      titleNight = night;
      worldOf(night).dress(id);
      return worldOf(night).ready(until);
    },
    setLift(top) { liftTop = top; },
    bossBehind: () => bossBehind,
    setHitNumbers(on) { numbers.setEnabled(on); }, // 설정의 '피해 숫자'
    fusing: () => Boolean(evoFx.fusing()), // 진화 · 각성하는 순간을 보여 주는 중인가(그동안 공격 안내는 기다린다)
    handleEvent,
    render,
    get world() { return scene.world; },
    night: () => scene.id,
    stats: () => ({ particles: particles.count(), sprites: sprites.size(), pending: sprites.pending(), builds: sprites.counters(), lights: lighting.count(), groundBuild: buildLog, busy: Math.round(busy * 100) / 100, cam: { x: camera.x, y: camera.y, zoom: camera.zoom, w: camera.viewW, h: camera.viewH, ox: camera.offsetX, oy: camera.offsetY }, timing: Object.fromEntries(Object.entries(timing).map(([k, v]) => [k, Math.round(v * 100) / 100])), raw: { ...timingRaw }, v22: lastV22, look: heroLook }),
  };
}
