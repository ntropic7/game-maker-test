// 게임 사건 → 소리·음악 연결표. 사운드 담당이 이 파일과 audio.js만 고쳐 믹스를 조정한다.
// 사건 목록과 필드는 docs/design/afterlight-v014-experiments.md 4절(v0.14 실험), docs/design/afterlight-v011-engine.md의 "사건" 절, afterlight-v012-engine.md 3절, afterlight-v013-engine.md 2·3절,
// afterlight-v019-stage1.md 5~7절(v0.19 1탄)을 따른다.
// 일부러 소리를 내지 않는 사건: shotHit(enemyHit이 대신), light·runEnd·enemySpawned·clusterAppeared·villagerHiding·tutorial(화면 연출로 충분),
// slam(같은 프레임의 hazardImpact가 대신), bankResult·tip·nearMiss(배너·팁 글자), hurtPulse·hazardFizzle(화면 연출),
// v0.19: spineHit(같은 순간 playerHit cause 'spine'이 '콕'을 낸다), chestOpened 뒤 UI 룰렛(소리는 AUDIO_CHEST 길이에 맞춰 스스로 멈춘다).
import { VOYAGE_CUES, voyageMood } from './voyageCues.js';

const SOUND = {
  ...VOYAGE_CUES, // v0.35 항해(voyageCues.js)
  shot: 'shoot',
  storyLine: 'storyLine', // v0.31 이야기 말풍선이 하나 뜰 때(event.who)
  enemyHit: 'hit',
  enemyKilled: 'kill',
  villagerJoined: 'join',
  villagerRecovered: 'recover',
  villagerDropped: 'drop',
  bankStart: 'bankStart',
  absorb: 'absorb',
  bankQuiet: 'bankQuiet',
  burst: 'burst',
  levelUp: 'levelUp',
  cardsOffered: 'cardsOffered',
  cardChosen: 'cardChosen',
  playerHit: 'hurt',
  heal: 'heal',
  fallen: 'fallen',
  telegraph: 'telegraph',
  biterDash: 'biterDash',
  hazardImpact: 'impact',
  waveWarning: 'waveWarning',
  waveStart: 'waveStart',
  bossWarning: 'bossWarning',
  bossArrive: 'bossArrive',
  bossRoar: 'bossRoar',
  bossCharge: 'bossCharge',
  bossStun: 'bossStun',
  bossRecover: 'bossRecover',
  bossPhase2: 'bossPhase2',
  bossHit: 'bossHit',
  bossDefeated: 'bossDefeated',
  // v0.27 보스 연출 신호(main.js cineSignal): 떨어짐 · 눈 뜸 · 걸음 · 포효 · 금 · 불씨 되찾음
  cineLand: 'cineLand',
  bossLeap: 'bossLeap',
  bossLeapUp: 'bossLeapUp',
  bossSlam: 'cineLand',
  cineEyes: 'cineEyes',
  cineEye: 'cineEye',
  cineStep: 'cineStep',
  cineRoar: 'cineRoar',
  cineCrack: 'cineCrack',
  emberGet: 'emberGet',
  emberHome: 'emberHome',
  nuriFreed: 'nuriFreed',
  // v0.27 불씨 능력(core/emberRun.js) · 스테이지 단계(core/stepRules.js)
  emberPicked: 'emberPick',
  emberBlast: 'emberBlast',
  emberSpikes: 'emberSpikes',
  emberWalk: 'emberWalk',
  emberBite: 'emberBite',
  emberFriend: 'emberFriend',
  emberFire: 'emberFire',
  emberBounce: 'emberBounce',
  emberGuard: 'emberGuard',
  emberSwirl: 'emberSwirl',
  windWarn: 'windWarn',
  windStart: 'windBlow',
  starFall: 'starFall',
  starHit: 'starHit',
  // v0.32 단계마다 나오는 몹(core/stepPacks.js · stepMobs.js) · 떨어진 별 · 달라진 보스(core/stepBoss.js)
  hopperPack: 'hopperPack',
  hopperJump: 'hopperJump',
  batWarn: 'batWarn',
  batFly: 'batFly',
  starbugCall: 'starbugCall',
  starPick: 'starPick',
  starEat: 'starEat',
  eggHatch: 'eggHatch',
  fireDrop: 'fireDrop',
  // v0.33 보스 특기(core/bossSpecial.js · bossMoves.js). bossSpecial은 이어지는 예고가 소리를 낸다
  moveWarn: 'moveWarn',
  moveGo: 'moveGo',
  moveRing: 'moveRing',
  burrToss: 'burrToss',
  // v0.33 갯마을 보스 등장 신호(main.js cineSignal) · 보스 · 몹 · 물때. crabDash · octoRise · octoFan · imugiPass는 같은 순간의 moveWarn · moveGo가 소리를 낸다
  cineSnap: 'cineSnap',
  cineLamp: 'cineLamp',
  cineRise: 'cineRise',
  crabClaw: 'crabClaw',
  octoHide: 'octoHide',
  octoBurst: 'octoBurst',
  inkScreen: 'inkScreen',
  imugiSink: 'imugiSink',
  imugiSurface: 'imugiSurface',
  imugiSpitAim: 'imugiSpitAim',
  imugiSpit: 'imugiSpit',
  moverPop: 'bubblePop',
  clamDig: 'clamDig',
  clamRise: 'clamRise',
  clamFire: 'clamFire',
  jellyDive: 'jellyDive',
  // v0.34 내가 모는 배(core/sail.js · sailRam.js)와 바다의 떼(core/shoreMobs.js · shorePacks.js)
  tideRide: 'tideRide',
  boatHop: 'boatHop',
  ram: 'shipRam',
  ramCombo: 'tideHaul',
  shipSting: 'shipSting',
  castaway: 'castaway',
  schoolCome: 'schoolCome',
  fishAim: 'fishAim',
  fishLeap: 'fishLeap',
  fishFlop: 'fishFlop',
  crabHole: 'crabHole',
  crabPop: 'crabPop',
  bloom: 'bloom',
  starSplash: 'starSplash',
  tideSweep: 'tideSweep',
  tideHaul: 'tideHaul',
  tideBoss: 'tideBoss',
  shellOpen: 'shellOpen',
  jarOpen: 'jarOpen', // 밀물에 떠내려온 항아리
  windBlade: 'windBlade',
  stoneSmash: 'impact',
  guestKilled: 'guestKilled',
  // v0.27 둘째 진화(core/evoForms.js)
  pillar: 'formBeam',
  fireflyHop: 'formHop',
  orbitToss: 'formToss',
  bigStarWarn: 'formStarWarn',
  bigStarFall: 'formStarFall',
  firePillar: 'formFlame',
  iceSpread: 'formFrost',
  netZap: 'fieldZap',
  shellShot: 'formShot',
  shellBoom: 'formShell',
  bomblets: 'formPop',
  bombletBoom: 'emberBlast',
  crowStomp: 'formStomp',
  // v0.28 줍는 무기(core/tools.js) · 속성(core/elements.js) · 진화(core/fuse.js). 맞는 소리는 enemyHit이 맡으므로 toolHit · beeSting · elSpread · elFire · toolDrop · fuseLater는 소리가 없다
  toolSwat: 'toolSwat',
  toolGong: 'toolGong',
  toolMine: 'mineBoom',
  toolThrow: 'toolThrow',
  toolPop: 'toolPop',
  castStart: 'castStart', // v0.31 진화한 무기 · 캐릭터 무기(core/casts.js). 종류(kind)마다 소리가 다르다
  castHit: 'castHit',
  elZap: 'elZap',
  elPop: 'elPop',
  elFrost: 'formFrost',
  elFreeze: 'freeze',
  // v0.33 속성의 특기(core/traits.js). traitFire · traitCloud · traitQuake는 때리는 소리에 묻혀 소리가 없다
  traitBolt: 'traitBolt',
  traitSpikes: 'formFrost',
  traitShatter: 'traitShatter',
  traitGust: 'traitGust',
  traitBoom: 'traitBoom',
  fuseReady: 'evoReady',
  fused: 'fused',
  fuseWipe: 'fuseWipe',
  chestGain: 'chestClaimed',
  ashRain: 'ashRain',
  cagedVillagers: 'caged',
  dawn: 'dawn',
  lighthouseReady: 'lighthouseReady',
  cannon: 'cannon',
  tailPulse: 'tailPulse',
  namedAppeared: 'named',
  bubble: 'bubble',
  // v0.12 금빛 귀환
  previewShow: 'previewShow',
  previewHide: 'previewHide',
  previewTick: 'previewTick',
  previewGold: 'previewGold',
  goldReturn: 'goldReturn',
  evolved: 'evolved',
  starShards: 'starShards',
  cometBurn: 'cometBurn',
  netCast: 'netCast',
  netRejoin: 'netRejoin',
  vortex: 'vortex',
  flare: 'flare', // v0.26 등대 불길(끌기 시작)
  scarfSaved: 'scarfSaved',
  chorus: 'chorus',
  eventAnnounce: 'eventAnnounce',
  eventStart: 'eventStart',
  eventEnd: 'eventEnd',
  kidFound: 'kidFound',
  kidsAll: 'kidsAll',
  // v0.20 구조 목표: 달성은 풍물 잔치 징글(맡기기 폭발 0.45초 뒤), 누리가 기다리면(새벽이 미뤄짐) 부드럽게 조이는 신호
  missionDone: 'missionDone',
  dawnBlocked: 'dawnBlocked',
  kidHome: 'kidHome',
  dawnTeaser: 'dawnTeaser',
  nightUnlocked: 'nightUnlocked', // 결과 화면에서 main.js가 보내는 가짜 사건 {type:'nightUnlocked', id}
  // v0.14 핵심 재미 실험(docs/design/afterlight-v014-experiments.md 4절). 실험 A 빛실 올가미, 실험 B 스침 불꽃.
  // emberRingEnd는 소리 없이 둔다(불씨 고리는 시작에 작게만 울리고 조용히 꺼진다). bossWrapped의 기절은 아래 playCue가 이어 붙인다.
  loopClosed: 'loopClosed',
  loopPull: 'loopPull',
  emberRing: 'emberRing',
  starBurst: 'starBurst',
  bossWrapped: 'bossWrapped',
  graze: 'graze',
  heatReady: 'heatReady',
  releaseWave: 'releaseWave',
  releaseHit: 'releaseHit',
  heatLost: 'heatLost',
  chainEmber: 'chainEmber',
  fireLane: 'fireLane',
  goldMove: 'goldMove',
  // v0.15 엄지가 무기(docs/design/afterlight-v015-verb-first.md): 새 소리 없이 기존 소리를 잇는다(PM 매핑, 귀로는 아직 못 들어 봤다).
  // 연습 성공 = 손주 다 찾음 팡파르, 연습 중 준비·손 떼기 안내 = 불씨 준비음, 빛실 방패 = 목도리가 막은 피격음.
  practiceDone: 'kidsAll',
  practiceReady: 'heatReady',
  liftHint: 'heatReady',
  threadShield: 'scarfSaved',
  threadCatch: 'hit', // v0.33 다올의 실이 탄을 막았다
  heatShield: 'scarfSaved',
  // v0.18 캐릭터 무기(docs/design/afterlight-v018-roster.md): 새 소리 없이 기존 소리에 잇는다(PM 매핑, 귀로는 못 들어 봤다).
  // 자주 나는 사건(반딧불·포탑 탄)은 사격음, 터지는 사건은 등대 포·폭발 계열, 얼음·번개는 고리·연쇄 소리.
  fireflies: 'shoot',
  turretShot: 'shoot',
  orbitHit: 'hit',
  hammer: 'impact',
  // v0.19 1탄 완성판(docs/design/afterlight-v019-stage1.md §9.3). v0.18 임시 연결(설치·지뢰·토템·얼음·번개)은 제 소리를 갖는다.
  buildPlaced: 'buildPlaced',
  mineBoom: 'mineBoom',
  totemPulse: 'totemPulse',
  freeze: 'freeze',
  fieldZap: 'fieldZap',
  // 아이템·경제
  moteGain: 'moteGain',
  pickup: 'pickup',
  firework: 'firework',
  chestDropped: 'chestDropped',
  chestOpened: 'chestOpened',
  chestClaimed: 'chestClaimed',
  evoReady: 'evoReady',
  rerolled: 'rerolled',
  lanternLit: 'lanternLit',
  lanternDim: 'lanternDim',
  // 무기
  meteorWarn: 'meteorWarn',
  meteorFall: 'meteorFall',
  fireflyBurst: 'fireflyBurst',
  emberSpread: 'emberSpread',
  iceShards: 'iceShards',
  thunder: 'thunder',
  buildCharge: 'buildCharge',
  buildRepair: 'buildRepair',
  buildGone: 'buildGone',
  scarecrowPlaced: 'scarecrowPlaced',
  scarecrowBurst: 'scarecrowBurst',
  // 밤의 적
  burrCharge: 'burrCharge',
  burrFire: 'burrFire',
  appleSplit: 'appleSplit',
  owlMark: 'owlMark',
  owlGrab: 'owlGrab',
  owlMiss: 'owlMiss',
  owlEscape: 'owlEscape',
  owlDrop: 'owlDrop',
  sealThief: 'owlMark', // v0.21 §5.1 봉인 도둑이 가장자리에서 날아올 때: 그쪽에서 부엉 소리가 먼저 들린다
  gnawStart: 'gnawStart',
  gnawerGroup: 'gnawerGroup',
  raidWarn: 'raidWarn', // v0.31 등대 습격: 마을 종
  raidStart: 'gnawerGroup',
  raidWin: 'raidWin',
  eliteSpawn: 'eliteSpawn',
  eliteSummon: 'eliteSummon',
  eliteKilled: 'eliteKilled',
  // 새벽 등대
  lighthouseHit: 'lighthouseHit',
  lighthouseLow: 'lighthouseLow',
  lighthouseOut: 'lighthouseOut',
  lighthouseRepair: 'lighthouseRepair',
  // 중간 보스 왕밤송이
  midbossWarning: 'midbossWarning',
  midbossSpawn: 'midbossSpawn',
  midbossCharge: 'midbossCharge',
  midbossRoll: 'midbossRoll',
  midbossNovaCharge: 'midbossNovaCharge',
  midbossNova: 'midbossNova',
  midbossSpiralCharge: 'midbossSpiralCharge',
  midbossSpiral: 'midbossSpiral',
  midbossPhase2: 'midbossPhase2',
  midbossKilled: 'midbossKilled',
  midbossLeave: 'midbossLeave',
  // v0.21 성장과 10분 한 판(docs/design/afterlight-v021-growth.md §7·§10.2). 막 전환은 징글과 함께 아래 playCue가 막 층(setAct)을,
  // 쉼표는 등대 종과 함께 긴장도 낮추기(actBreak)를 맡긴다. 마을 소리(train·unseal)는 UI가 playCue로 보내는 가짜 사건이다.
  actChange: 'actChange',
  actBreak: 'actBreak',
  actGift: 'actGift',
  revive: 'revive',
  sealDrop: 'sealDrop',
  sealJoin: 'sealJoin',
  sealBanked: 'sealBanked',
  sealLost: 'sealLost',
  nestDrop: 'nestDrop',
  nestRescue: 'nestRescue',
  nestGone: 'nestGone',
  train: 'train',
  unseal: 'unseal',
  spiderSpit: 'spiderSpit',
  webLand: 'webLand',
  wispBlink: 'wispBlink',
  wispBoom: 'wispBoom',
  boarAim: 'boarAim',
  boarCharge: 'boarCharge',
  // v0.22 「빛을 잇는 밤」(docs/design/afterlight-v022-signature.md §2·§3·§11·§12.2). 머금은 동안의 탄 소리는 아래 playCue가 shootLit으로 바꾼다.
  // 막 넘어감은 actChange 그대로(이제 보스가 쓰러진 뒤에만 온다: 엔진이 징을 승리 소리 뒤로 민다). forge는 UI가 playCue로 보내는 가짜 사건.
  infuse: 'infuse',
  infuseEnd: 'infuseEnd',
  shellClose: 'shellClose',
  shellPing: 'shellPing',
  shellCrack: 'shellCrack',
  shellBreak: 'shellBreak',
  bossInRange: 'bossInRange', // 껍데기 보스가 등대 폭발 반경 안으로 들어온 순간(Core-A, 1초에 한 번까지): "지금!" 두 음
  cageOpen: 'cageOpen',
  captiveBanked: 'captiveBanked',
  bossEnrage: 'bossEnrage',
  forge: 'forge',
};

// v0.21 왕거미(중간 보스 2): 왕밤송이와 같은 사건 이름에 kind 'queenSpider'가 붙는다(설계 §10.2). 패턴마다 소리를 바꾼다.
// 왕밤송이 사건 → 왕거미 패턴: 돌진 예고선·구르기 → 실 당기기 예고·당김, 가시 고리 예고·발사 → 거미줄 부채(덩이 다섯), 가시 소용돌이 → 새끼 거미 소환.
// core-r가 패턴에 다른 이름을 쓰면 이 표만 고친다. v0.22: 병합된 코어(queenSpider.js)는 부채 예고·부채를 midbossFanAim·midbossFan,
// 실 당기기 예고·당김을 midbossPullAim·midbossPull, 소환을 midbossSummon으로 낸다(앞 셋은 v0.21 표에 없어 소리가 나지 않았다).
const CUE_QUEEN_SOUND = {
  midbossWarning: 'queenWarning',
  midbossSpawn: 'queenSpawn',
  midbossCharge: 'queenPullCharge',
  midbossPullAim: 'queenPullCharge',
  midbossRoll: 'queenPull',
  midbossPull: 'queenPull',
  midbossNovaCharge: 'queenFanCharge',
  midbossFanAim: 'queenFanCharge',
  midbossNova: 'queenFan',
  midbossFan: 'queenFan',
  midbossWeb: 'queenFan',
  midbossSpiralCharge: 'queenSummonCharge',
  midbossSpiral: 'queenSummon',
  midbossSummon: 'queenSummon',
  midbossPhase2: 'queenPhase2',
  midbossKilled: 'queenKilled',
  midbossLeave: 'queenLeave',
};

// v0.33 갯마을 막 보스: 왕밤송이와 같은 사건 가운데 재료가 다른 것만. 물때(tidePhase)는 단계마다 다른 소리를 낸다(물이 다 찬 동안과 빠진 뒤는 조용하다)
const CUE_SHORE_SOUND = {
  kingCrab: { midbossLeave: 'shoreBossLeave' },
  kingOcto: { midbossLeave: 'shoreBossLeave', midbossPhase2: 'octoPhase2' },
};
const CUE_TIDE_SOUND = { warn: 'tideWarn', wave: 'tideWave', ebb: 'tideEbb' };

// v0.21 전설 무기 사건 → 소리. 이름은 core-w가 확정하므로 바뀌면 이 표만 고친다. legendFire는 무기(weapon)별로 나눈다.
// 은하수는 도는 동안 낮게 흐르는 반짝임(지속음처럼, 과하지 않게), 달무리는 끌어모음과 내리침, 불꽃 망루는 세움·발사·터짐.
const CUE_LEGEND_SOUND = {
  legendFire: { milkyway: 'milkywayFlow', moonHalo: 'moonHaloPull', fireTower: 'fireTowerShot' },
  moonHaloSlam: 'moonHaloSlam',
  fireTowerBuild: 'fireTowerBuild',
  fireTowerShell: 'fireTowerShell',
};

// v0.19 1탄 적응형 배경음: HUD 연결(main.js의 setIntensity)이 없어도 사건만으로 긴장도가 잠깐 오르게 하는 신호 [단계, 유지 초].
// HUD가 이어서 오면 둘 중 큰 쪽을 쓴다. 우두머리를 쓰러뜨리면 짧은 물결 단계(2)로 바꿔 천천히 내려온다.
const STAGE_PULSE = {
  waveWarning: [2, 8],
  waveStart: [2, 20],
  eliteSpawn: [3, 45],
  lighthouseLow: [3, 15],
  raidWarn: [3, 20],
  midbossWarning: [3, 8],
};

// v0.22 빛을 머금은 동안(state.infusion = { until, dur, gold }, 설계 §12.1)의 탄 소리는 조금 밝게: 이 사건들의 사격음을 shootLit으로 낸다.
// until이 지났으면(코어가 아직 null로 비우지 않았어도) 머금지 않은 것으로 본다.
const CUE_LIT_SHOTS = new Set(['shot', 'fireflies', 'turretShot']);
const cueInfused = state => Boolean(state?.infusion) && !(Number.isFinite(state.infusion.until) && Number.isFinite(state.t) && state.t >= state.infusion.until);

// 한 사건에 맞는 효과음을 내고, 장면이 바뀌는 사건이면 음악도 바꾼다.
// state를 넘기면 피오 위치로 사건의 좌우 방향을 들려준다(장날 예고 북). 없어도 동작한다.
export function playCue(audio, event, state = null) {
  const type = event.type;
  // v0.21 심지가 타는 도깨비불이 쓰러지면(어떤 처치든) 남은 틱을 걷고 '푸시식' 꺼진다. 심지가 없던 도깨비불이면 소리 없음.
  if (type === 'enemyKilled' && event.kind === 'wisp') audio.play('wispSnuff', event, state?.player?.x);
  // 새벽에 남은 적이 녹아 사라지는 처치와, 폭발이 한꺼번에 쓰러뜨린 처치는 개별 팝을 내지 않는다(폭발음이 반짝임으로 대신).
  if (type === 'enemyKilled' && (event.cause === 'dissolve' || event.cause === 'burst')) return;
  if (type === 'enemyKilled' && state?.voyage && event.cause === 'ram') return; // v0.35 들이받아 부순 배는 voySmash가 낸다
  let sound = SOUND[type];
  if (event.kind === 'queenSpider' && CUE_QUEEN_SOUND[type]) sound = CUE_QUEEN_SOUND[type];
  if (CUE_SHORE_SOUND[event.kind]?.[type]) sound = CUE_SHORE_SOUND[event.kind][type];
  if (type === 'tidePhase') sound = CUE_TIDE_SOUND[event.phase];
  if (type === 'starHit' && state?.voyage) sound = 'starSplash';
  if (type === 'eliteSpawn' && event.kind === 'flagship') sound = 'voyFlag'; // 해적 기함
  const legend = CUE_LEGEND_SOUND[type];
  if (legend) sound = typeof legend === 'string' ? legend : legend[event.weapon] || null;
  // v0.19 불새 포탑(진화) 탄은 일반 사격음 대신 짧은 새소리.
  if (type === 'turretShot' && event.evolved) sound = 'phoenixShot';
  if (sound === 'shoot' && CUE_LIT_SHOTS.has(type) && cueInfused(state)) sound = 'shootLit';
  if (sound) audio.play(sound, event, state?.player?.x);
  // 보스를 6초 안에 두 번 감으면 껍질이 풀려 기절한다. core가 기절 사건(bossStun)을 따로 보내도 소리 쪽 쿨다운이 겹침을 막는다.
  if (type === 'bossWrapped' && event.count >= 2) audio.play('bossStun', { ...event, broken: true }, state?.player?.x);
  // 카드 고르는 동안 음악을 멀리 들리게 한다. cardChosen 직후 cardsOffered가 오면(연속 카드) 집중을 유지한다.
  if (type === 'cardsOffered') audio.cardsFocus(true);
  else if (type === 'cardChosen') audio.cardsFocus(false);
  if (type === 'bossWarning') audio.music('battle', 1.2, { keepFocus: true });
  if (type === 'bossArrive' || type === 'bossRoar') audio.music('battle', 1.0, { keepFocus: true }); // 예고를 놓친 경우 대비
  // 새벽: 보스곡을 걷어 내고 징글이 지나간 뒤 정비곡이 들어온다.
  if (type === 'dawn') audio.music('rest', 2.0, { inDelay: 4.0 });
  if (type === 'fallen') audio.setFocus(false);
  // 반딧불 장날: 진행되는 동안 과수원 층 박자에 맞춘 북 겹침을 음악 버스에 깐다(곡이 바뀌거나 판이 끝나면 스스로 걷힌다).
  if (type === 'eventStart' && event.id === 'market') audio.festival(true);
  if (type === 'eventEnd') audio.festival(false);
  // v0.19 1탄 적응형 배경음: 사건 신호와 중간 보스 곡. 상자를 여는 동안(시간 멈춤)은 카드처럼 음악을 멀리 둔다.
  if (STAGE_PULSE[type]) audio.pulseIntensity?.(...STAGE_PULSE[type]);
  if (type === 'tidePhase') {
    if (event.phase === 'warn') audio.pulseIntensity?.(2, 9); // 물이 들어오기 직전: 음악도 물결 단계로
    audio.tide?.(event.phase);
  }
  if (type === 'eliteKilled') audio.pulseIntensity?.(2, 6, { replace: true });
  if (type === 'midbossSpawn' && !event.guest) audio.midbossMusic?.(true); // 5단계 마지막에 함께 나온 보스는 장수풍뎅이 곡을 그대로 둔다
  if (type === 'midbossKilled' || type === 'midbossLeave') audio.midbossMusic?.(false);
  if (type === 'chestOpened') audio.cardsFocus(true);
  else if (type === 'chestClaimed') audio.cardsFocus(false);
  // v0.20 결과 화면(UI가 가짜 사건으로 보낼 때): 랭크 도장 {type:'rankReveal', grade, delay?}, 도전 과제 {type:'achievementUnlocked', count?}
  if (type === 'rankReveal') audio.rankStamp?.(event.grade, { delay: event.delay || 0 });
  if (type === 'achievementUnlocked') audio.achievement?.(event.count || 1);
  // v0.21 막: 막 층을 2.5초에 걸쳐 올린다(쉼표 중이면 쉼표가 끝날 때). 쉼표는 긴장도를 낮추고 새 막 층을 미뤘다가 함께 올린다.
  if (type === 'actChange') audio.setAct?.(event.act);
  if (type === 'actBreak') audio.actBreak?.(event.dur, { act: event.act });
  // v0.22 쉼표 끝은 판 시계가 정확하다(카드 창 등으로 늦어져도): 그 순간 새 막 층과 긴장도를 함께 올린다.
  if (type === 'actBreakEnd') audio.actBreakEnd?.();
}

// v0.19 적응형 배경음: HUD 요약 → { level 0~4, midboss, boss, deep }. main.js가 밤 동안 매 프레임 audio.setIntensity(mood.level, mood)로 넘긴다.
// 0 고요(판 처음 18초, 첫 판은 40초) · 1 싸움 · 2 물결(예고·진행) · 3 우두머리 생존 또는 등대 위험(불빛 40% 아래) · 4 중간 보스 생존.
// v0.20 deep: hud.difficulty가 'deep'이면 true(깊은 밤 어둡게). HUD에 difficulty가 없으면 undefined라 엔진은 setNight로 정한 값을 둔다.
// 새 HUD 필드(wave·elites·midboss·beacon)가 없으면 옛 필드(waveActive·waveWarning)로 대신하고, 없는 것은 없는 대로 둔다.
// v0.21 act: hud.act.n(1~3, 설계 §10.2 hud.act { n, name, t })이 있을 때만 붙인다. 없으면 필드도 없다(엔진은 지금 막을 둔다).
export function musicIntensity(hud) {
  if (!hud) return { level: 1, midboss: false, boss: false, deep: undefined };
  if (hud.voyage) return { level: voyageMood(hud), midboss: Boolean(hud.midboss) && hud.midboss.hp > 0, boss: false, deep: hud.difficulty === undefined || hud.difficulty === null ? undefined : hud.difficulty === 'deep' };
  const boss = hud.bossHp !== null && hud.bossHp !== undefined;
  const midboss = Boolean(hud.midboss) && !(hud.midboss.hp <= 0);
  const wave = hud.wave && typeof hud.wave === 'object' ? Boolean(hud.wave.active || hud.wave.warning) : Boolean(hud.waveActive || hud.waveWarning);
  const elites = Array.isArray(hud.elites) && hud.elites.some(elite => !(elite?.hp <= 0));
  let level = (Number.isFinite(hud.t) ? hud.t : Infinity) < (hud.firstNight ? 40 : 18) ? 0 : 1;
  if (wave) level = 2;
  if (elites || hud.beacon?.low) level = 3;
  if (midboss) level = 4;
  const deep = hud.difficulty === undefined || hud.difficulty === null ? undefined : hud.difficulty === 'deep';
  const act = Number.isFinite(hud.act?.n) ? hud.act.n : Number.isFinite(hud.act) ? hud.act : undefined;
  return act === undefined ? { level, midboss, boss, deep } : { level, midboss, boss, deep, act };
}

// 장면별 배경음: 제목·결과는 정비곡, 밤은 구조곡(보스는 사건으로 전환). v0.19: 과수원 밤의 구조곡은 소리 엔진이 과수원 층으로 튼다.
// v0.21 마을 화면은 마을 테마(audio.setScene('village')와 같다).
export const SCENE_MUSIC = { title: 'rest', night: 'rescue', result: 'rest', village: 'village' };
