// 모든 수치와 콘텐츠 정의. 설계 문서(docs/design/afterlight-v011-lantern-caravan.md)의 값이며 전부 가정치다.
// 밸런스 봇·사람 테스트 결과로 이 파일만 고쳐 조정한다.
// v0.21: 새 이름 있는 주민(모루)의 글은 작가 파일 GROWTH_COPY에서 읽는다(growthCopy.js는 아무것도 import하지 않아 순환이 없다).
import { GROWTH_COPY } from './growthCopy.js';
// v0.33 갯마을 땅 모양(그 파일은 아무것도 import하지 않는다)
import { SHORE_LANTERNS, SHORE_SHELLS, SHORE_ZONES } from './shoreMap.js';
import { SHORE_BEATS, SHORE_RAIDS, SHORE_TIMES } from './shoreTable.js';

// v0.22 게임 판(버전) 하나. 기록 복사(main.js getLog)·판 요약(summary.version)·package.json이 같은 값을 쓴다(설계 v022 §12.5).
// 판을 올릴 때는 여기와 package.json을 함께 고친다.
export const GAME_VERSION = '0.36.0';

// v0.31(오너 테스트 #10 "맵은 좀더 크게하면 좋을것같고"): 1000×1400 → 1600×2200. 등대 둘레의 옛 마을은 그대로 두고(모두 +300, +400) 사방으로 넓혔다.
export const WORLD = Object.freeze({
  width: 1600,
  height: 2200,
  lighthouse: { x: 800, y: 1100 },
});

export const PLAYER = Object.freeze({
  speed: 185, // v0.19 175 → 185(오너: 이동이 조금 뻑뻑하다)
  radius: 12,
  hurtRadius: 9, // 접촉 판정은 그림보다 작게(스치듯 지나가면 안 맞게)
  hearts: 5,
  invulnerable: 1.2,
  hurtRepel: 70, // 맞으면 등불이 번쩍이며 이 반경의 적을 밀어낸다(연속 피격 방지)
  // 초당 발사. v0.21 QA: 5 → 4.5였다가 3차(Core-W, PM: 오너가 아끼는 탄막 밀도)에서 5로 되돌리고 피해로 맞췄다
  fireRate: 5,
  // v0.21 QA(docs/qa/afterlight-v021-balance.md): 10 → 7(성장 0 새벽 45% → 15%). 3차: 연사 5로 되돌리며 초당 피해가 QA 값(4.5발 × 7 = 31.5)과
  // 같게 6.3(5발 × 6.3 = 31.5). 측정(meta-sim 판, 40시드): 성장 0 15% · 초반 27.5%(QA 값 20% · 32.5%, 같은 시드), 잡음 폭 안.
  // 6.5 · 6.6 · 7.0은 성장 0이 35% · 22.5% · 30%(목표 0~15%)로 더 셌다. QA 값과 같은 자리는 맞춤선으로 약 6.4
  shotDamage: 6.3,
  shotSpeed: 560,
  shotRange: 290,
  shotLife: 0.62,
  startX: 800,
  startY: 1400,
});

// v0.19 새벽 등대 불빛(체력). 빛갉이가 갉으면 줄고 맡기기(사람 1명당 1)·수리로 찬다. 0이면 밤이 진다. docs/design/afterlight-v019-stage1.md §6
export const BEACON = Object.freeze({
  hp: 30,
  bankRepairPerVillager: 1, // 맡긴 사람 n(손주 2명 몫)만큼
  lowAt: 0.4, // 이 비율 아래면 경고(사건 lighthouseLow 한 번, HUD 빨강)
  hitEventGap: 0.5, // lighthouseHit 사건 최소 간격(초)
  gnawMax: 0.8, // v0.32 몇 마리가 붙어도 초당 이만큼까지만 갉는다: 다 찬 등대가 37초는 버텨 멀리서도 돌아올 틈이 있다
  sturdyHp: Object.freeze([10, 20]), // 튼튼한 등대 1·2단계 최대치 더하기
  sturdyRegen: Object.freeze([0.15, 0.3]), // 초당 회복
});

// v0.19 꺼진 등롱(과수원 길가, v0.31 넓은 마을에서 10곳: 뒤의 넷은 풍차 · 짚단 밭 · 과수원 · 돌담 옆). 피오가 touchR 안에 오면 켜지고 물건 하나를 떨군다. 켜진 동안 lightR 안 나방은 느려진다(lightSlow).
// litTime 뒤 다시 꺼져 또 밝힐 수 있다. 자리: 구역(북·동·남·서) 길가(Art-1: 소품·나무와 겹치던 세 곳을 옮김). docs/design/afterlight-v019-stage1.md §5.3
export const LANTERNS = Object.freeze({
  touchR: 18,
  lightR: 90,
  litTime: 75,
  drops: Object.freeze([['heal', 0.3], ['magnet', 0.25], ['bomb', 0.2], ['pouch', 0.25]]),
  posts: Object.freeze([
    Object.freeze({ x: 700, y: 640 }), Object.freeze({ x: 961, y: 892 }),
    Object.freeze({ x: 1252, y: 1250 }), Object.freeze({ x: 914, y: 1502 }),
    Object.freeze({ x: 528, y: 1458 }), Object.freeze({ x: 382, y: 950 }),
    Object.freeze({ x: 1330, y: 470 }), Object.freeze({ x: 1350, y: 1770 }),
    Object.freeze({ x: 270, y: 1770 }), Object.freeze({ x: 260, y: 460 }),
  ]),
});

// v0.20 구조 목표와 랭크(오너 v0.19: "아이들을 최소 몇 명 구해야 한다는 조건", "판 전반 진행 대비 랭크").
// 새벽은 누리를 데려오고 + 주민 goal명 이상을 맡겨야 온다. 모자라면 누리는 등대에서 기다리고 밤이 이어진다(주민 무리가 다시 나오고 나방이 온다).
// 봇 측정(8시드): 맡긴 주민 중앙값 69~101(4:00 무렵 52~65). 오너 v0.12 한 판 62명(4분 반).
// v0.21(Core-R): 판이 10분(보스 9:00)이 되어 목표 50 → 90, 첫 판 30 → 60(설계 §3.4: 좋은 손이면 8:30 전에 채운다).
export const MISSION = Object.freeze({
  goal: 90,
  firstNightGoal: 60,
  blockedMothRate: 1.8, // 새벽이 막힌 동안 초당 나방
  blockedRefill: 10, // 새벽이 막힌 동안 빈 구역을 다시 채우는 시간(초)
});

// 랭크: 항목 점수 합(100점) → S·A·B·C·D. 항목: 구조 35 · 새벽 20 · 금빛 귀환 15 · 등대 10 · 무사 10 · 성장 10.
// v0.21(Core-R): 10분 판에 맞춘다. 맡기는 수·금빛·잃는 하트·갉힌 불빛·레벨이 모두 5분 판의 두 배 가까이 되므로
// 만점 문턱을 그만큼 늘려 좋은 판이 B~A, 아주 좋은 판이 S에 머물게 한다(봇 분포는 보고서·v021 테스트 참고).
export const RANK = Object.freeze({
  // 좋은 봇 3종 60판(scripts/balance.mjs --suite=v021): 새벽 판은 대개 A(가끔 S·B), 못 본 판은 B 상한 아래 B~C.
  rescueFull: 150, // 구조 만점 인원(5분 판 90). 새벽 판 맡긴 수 중앙 약 130
  goldEach: 2.5, // 금빛 귀환 1번(눈부신 귀환은 2번 몫). 5분 판 5. 10분 판 금빛 중앙 약 4번
  heartCost: 0.5, // 잃은 하트 1개마다. 5분 판 2. 10분 판은 맞고 맡기기로 채우는 일이 잦아 잃은 하트 중앙 약 8
  beaconLostFull: 60, // 이만큼 불빛을 잃으면 등대 점수 0(5분 판은 BEACON.hp 30)
  evoEach: 2.5, // 진화 1개마다 성장 점수
  levelFrom: 14, // 이 레벨 넘는 1레벨마다 0.5(5분 판 5). 10분 판 끝 레벨 중앙 약 28
  deepBonus: 1.1, // v0.20 깊은 밤: 항목 합 × 1.1(100 상한) 뒤 등급(difficulty.rankScoreFor)
  grades: Object.freeze([['S', 90], ['A', 75], ['B', 60], ['C', 45], ['D', 0]]),
});

export const LINE = Object.freeze({
  spacing: 18,
  maxBase: 12,
  joinRadius: 26,
  villagerRadius: 9,
  villagerFireInterval: 0.8,
  villagerDamage: 8,
  villagerRange: 240,
  villagerShotCapPerTick: 8,
  dropRecoverTime: 4,
  hideWalkSpeed: 55,
  lightBase: 120,
  lightPerVillager: 8,
  lightMax: 216,
});

export const LIGHTHOUSE = Object.freeze({
  radius: 90,
  recharge: 10,
  absorbInterval: 0.12,
  burstBaseRadius: 140,
  burstRadiusPerVillager: 30,
  burstMaxRadius: 500,
  burstBaseDamage: 40,
  burstDamagePerVillager: 15,
  knockback: 120,
  killsPerBonusLight: 4,
  healPerBank: 1,
  healMinVillagers: 3, // 3명 이상 데려와야 폭발이 회복을 준다(조금씩 자주 맡기는 퇴화 전략 억제)
  healPerExtraVillagers: 4, // 그 뒤 4명마다 하트 +1
  bossBurstDamagePerVillager: 25,
  bossStagger: 1.5,
});

// v0.26 등대 불길(설계 docs/design/afterlight-v026-story-flare.md §3): "밤 벌레는 불빛에 몰려들고, 불빛에 탄다".
// - 폭발 피해 × 그때의 밤 세기(enemies.hpCurveScale, nightScale). 같은 사람 수로 밤 끝까지 같은 적을 잡는다(보스 피해는 그대로).
// - 끌기: 폭발 반경 바깥, (폭발 반경 + pullExtra, 최대 pullMax, 금빛 귀환이면 goldPull) 안의 나방(우두머리 제외)이 speed로 등대 불에 날아들어
//   burnR 안에 닿으면 탄다(처치 원인 'flare'). maxTime초 안에 못 닿으면 원래대로 피오를 쫓는다.
// - 등롱: 꺼진 등롱을 밝히면 lantern.r 안 나방이 lantern.time초 동안 등롱으로 날아들어 탄다(처치 원인 'lantern').
export const FLARE = Object.freeze({
  nightScale: true,
  pullExtra: 300, // v0.26 QA: 220이면 좋은 봇 등대 몫 16~21%(도담 9~12%) → 300
  pullMax: 760,
  goldPull: 760, // 금빛 귀환이면 끌기 반경이 바로 최대(줄을 길게 끌고 온 보상: 화면의 나방이 다 날아든다)
  speed: 430,
  burnR: 44,
  maxTime: 1.6,
  lampRise: 100, // 나방이 날아드는 불꽃 자리: 등대 몸 위 등불 높이(그림의 등불은 y−116)
  lantern: Object.freeze({ r: 170, time: 1.2, burnR: 20, rise: 34 }),
});

// 누적 빛 임계값: Lv2..Lv9
export const LEVEL_THRESHOLDS = Object.freeze([3, 10, 22, 40, 65, 100, 145, 200]);

export const ENEMIES = Object.freeze({
  moth: { hp: 10, speed: 66, radius: 11, damage: 1, lightSlow: 0.8, hpGrowthPer90s: 6 }, // v0.21: 90초마다 +6(옛 +5)
  // v0.12: 꼬리 위협을 실제로 겪게 체력 30→40. 줄 8명 이상이면 다음 덮치기까지 3.2초(기본 4초).
  biter: { hp: 40, speed: 78, radius: 13, telegraph: 0.9, dashSpeed: 300, dashTime: 0.55, cooldown: 4, cooldownLongLine: 3.2, longLineAt: 8, aimRange: 260, hitSlack: 8, lead: 0.75 },
  lump: { hp: 120, speed: 38, radius: 22, telegraph: 1.0, slamRadius: 80, cooldown: 5, triggerRange: 70, maxAlive: 3 },
  // ── v0.19 1탄 도감(docs/design/afterlight-v019-stage1.md §7). 수치는 가정치(QA 조정) ──
  // 빛갉이: 맵 가장자리에서 등대로 기어가 등대 몸(attachR)에 붙어 초당 gnawDps씩 불빛을 갉는다. 피오를 쫓지 않고 닿아도 아프지 않다.
  // v0.31 넓은 마을: 1 → 0.3. 3막의 일곱 마리가 붙으면 4초 만에 등대가 꺼져서, 먼 구역에 있으면 알림을 보고도 돌아올 수 없었다(이제 12초 남짓)
  gnawer: { hp: 45, speed: 36, radius: 12, attachR: 44, gnawDps: 0.3, edgeOut: 24 },
  // 밤송이: 피오와 keepMin~keepMax 거리를 지키다 fireRange 안이면 telegraph초 부풀고 가시를 사방으로 쏜다(쿨 cooldown초)
  burr: { hp: 50, speed: 50, radius: 13, keepMin: 170, keepMax: 210, fireRange: 250, telegraph: 0.8, cooldown: 3.2, firstCooldown: [1.2, 2.2], spines: 8 },
  // 썩은 사과: 피오를 쫓다 쓰러지면 애벌레 worms마리로 갈라진다
  apple: { hp: 40, speed: 52, radius: 14, worms: 3, wormSpread: 14, wormPop: 160 },
  worm: { hp: 8, speed: 95, radius: 7 },
  // 도둑 부엉이: 날아서 지형 무시. 목표(길 잃은 주민 → 줄 꼬리) 위 reach 안에 오면 mark초 그림자 원(markR) 예고 뒤 채어
  // 가장 가까운 맵 가장자리로 carrySpeed로 난다. 가장자리 edgeOut 밖으로 나가면 그 주민을 잃는다. 못 채면 retry초 뒤 다시 노린다.
  // 목표는 피오 preferNear 안(화면 근처)의 길 잃은 주민을 먼저 고른다: 보지도 못한 곳에서 채 가지 않게(없으면 줄 꼬리, 그다음 먼 주민).
  owl: { hp: 60, speed: 85, radius: 14, carrySpeed: 55, mark: 0.9, markR: 24, reach: 12, edgeOut: 40, retry: 1.2, hang: 18, preferNear: 420 },
  // 중간 보스 왕밤송이(적 목록 안의 특별한 적, 패턴은 MIDBOSS)
  kingBurr: { hp: 1700, speed: 60, radius: 54 }, // v0.27 몸집 36 → 54(오너 테스트 #7 웅장함). // v0.21 QA(docs/qa/afterlight-v021-balance.md): 1800 → 1400(2:50 등장 뒤 3:40 막 쉼표 전에 쓰러지게). v0.22 QA 2차(docs/qa/afterlight-v022-balance.md): 1400 → 2600(껍데기 깨기 12% × 3 · 머금기로 왕밤송이전 13~43초 → 목표 40~80초). v0.23(docs/qa/afterlight-v023-balance.md): 2600 → 1700(껍데기 깨기 12% × 3이 빠지자 중반 왕밤송이전이 50초였다 → 29초, 목표 25~40초, 오너 '피로감')
  // ── v0.21 10분 과수원 새 적(Core-R, docs/design/afterlight-v021-growth.md §3.2). 행동은 beasts.js, 수치는 가정치(QA 조정) ──
  // 체력 성장: hpGrowthFrom초부터 90초마다 hpGrowthPer90s씩(처음 나오는 순간은 설계 체력 그대로, 판이 깊어질수록 단단해진다).
  // 밤거미: 피오와 keepMin~keepMax를 지키다 spitRange 안이면 cooldown초마다 telegraph초 예고('aim') 뒤 거미줄 덩이를 피오가 갈 자리
  // (lead초 앞)로 뱉는다('spit', 덩이가 flight초 날아간다). 떨어진 자리에 거미줄 판(반경 webR, webLife초, 위에서 피오·주민 이동 ×webSlow).
  spider: { hp: 55, speed: 58, radius: 13, keepMin: 180, keepMax: 220, spitRange: 330, telegraph: 0.8, cooldown: 5, firstCooldown: [1.5, 3], flight: 0.55, lead: 0.7, webR: 46, webLife: 7, webSlow: 0.6, webCap: 14, hpGrowthPer90s: 10, hpGrowthFrom: 220 },
  // 새끼 거미: 왕거미가 부른다. 피오를 곧장 쫓는다(빠르다).
  spiderling: { hp: 12, speed: 112, radius: 7 },
  // 도깨비불: 천천히 떠다니다(float) 피오가 triggerRange 안이면 blinkAim초 예고(도착 자리에 흐린 불꽃, 피오 자리 + 속도×lead초) 뒤
  // 그 자리로 순간이동한다. 그다음 fuse초 심지 고리(ringR)를 보이고 터진다: 고리 안 피오는 하트 1, 고리 안 적은 boomDamage.
  // 심지 동안 쓰러뜨리면 터지지 않는다. 터지면 스스로 사라진다(보상 없음). 몸은 닿아도 아프지 않다(위협은 터짐뿐).
  wisp: { hp: 30, speed: 34, radius: 11, triggerRange: 260, blinkAim: 0.7, fuse: 0.9, ringR: 60, lead: 0.35, boomDamage: 80, firstCooldown: [0.6, 1.6], hpGrowthPer90s: 6, hpGrowthFrom: 310 },
  // 멧돼지: 맵 가장자리에서 떼(herd 수)로 나와 피오에게 걸어온다. aimRange 안이면 telegraph초 예고선(angle 고정) 뒤 곧게 돌진
  // (chargeSpeed로 chargeTime초), rest초 쉬고 다시 조준한다. 닿으면 하트 1, 돌진이 줄을 가로지르면 그 자리부터 주민이 떨어진다(돌진마다 한 번).
  // 조준은 피오가 달리는 쪽을 (예고 + 닿는 시간) × lead만큼 앞지른다: 곧게 달리면 맞고, 예고선을 보고 꺾으면 피한다.
  boar: { hp: 90, speed: 62, radius: 15, aimRange: 360, telegraph: 0.9, chargeSpeed: 320, chargeTime: 1.2, rest: 2, firstCooldown: [0.4, 1.4], hitSlack: 6, lead: 0.8, hpGrowthPer90s: 12, hpGrowthFrom: 440 },
  // ── v0.32 단계마다 새로 나오는 몹(움직임 stepMobs.js, 나오는 때 STEP_PACKS · stepRules.js) ──
  // 메뚜기: sit초 앉았다 crouch초 웅크리고(내려앉을 자리 그림자) air초 동안 hop만큼 뛴다. 돌풍이 불면 바람 쪽으로 wind만큼 더. 떼는 gap 간격으로 내려앉는다
  hopper: { hp: 30, speed: 118, radius: 12, sit: 0.5, crouch: 0.5, air: 0.4, hop: 165, wind: 95, lead: 0.45, gap: 46, hpGrowthPer90s: 12, hpGrowthFrom: 40 },
  // 별벌레: keepMin~keepMax를 지키며 돌다가 cast초 멈춰 내 자리(lead)에 별(반지름 starR, 예고 starWarn초)을 떨어뜨린다
  starbug: { hp: 110, speed: 74, radius: 17, keepMin: 180, keepMax: 240, castRange: 430, cast: 0.5, cooldown: 4.2, firstCooldown: [0.8, 1.6], starR: 48, starWarn: 1.15, lead: 0.55, hpGrowthPer90s: 45, hpGrowthFrom: 60 },
  // 박쥐: 예고한 길을 따라 run만큼 곧게 난다. passes번 지나가면 떠난다
  bat: { hp: 20, speed: 335, radius: 11, wave: 16, run: 1120, passes: 2, hpGrowthPer90s: 9, hpGrowthFrom: 40 },
  // 거미 알: 3단계부터 왕거미가 새끼 거미 대신 낳는다. hatch초 안에 못 깨면 새끼 거미가 나온다(BOSS_SPECIAL.eggs)
  spiderEgg: { hp: 120, speed: 0, radius: 18, hatch: 6.5 },
  // 중간 보스 2 왕거미(적 목록 안의 특별한 적, 패턴은 MIDBOSS.queenSpider · queenSpider.js)
  // v0.33 갯마을의 1막 · 2막 보스(패턴 shoreBoss.js, 수치 SHORE_BOSS)
  kingCrab: { hp: 1900, speed: 70, radius: 56 },
  kingOcto: { hp: 5600, speed: 46, radius: 60 },
  queenSpider: { hp: 6200, speed: 54, radius: 58 }, // v0.27 몸집 40 → 58. // v0.21 QA(docs/qa/afterlight-v021-balance.md): 3500 → 5500(왕거미전 16~18초 → 20~45초). v0.22 QA 2차(docs/qa/afterlight-v022-balance.md): 5500 → 8500(중간 보스전 40~80초). v0.23(docs/qa/afterlight-v023-balance.md): 8500 → 6200(껍데기를 빼고 목표 30~45초. 마지막 측정 46초: 피오 54 · 다올 41 · 도담 37초. 더 내리면 중반 새벽이 위 끝을 넘는다)
});

export const ENEMY_CAP = 200;

// v0.19 적 탄(밤송이·왕밤송이 가시). state.enemyShots. 피오에게만 닿는다(주민·설치물은 지나친다). cap 넘으면 오래된 것부터 지운다
// (성능 목표 적 탄 60 안팎: 왕밤송이 고리 16 + 소용돌이 34 + 밤송이 2마리 16 = 66).
export const SPINES = Object.freeze({ speed: 150, life: 2.2, r: 5, cap: 72 });

// v0.19 우두머리(elite): 종류 체력 × hpMult, 반지름 ×radiusMult, 속도 ×speedMult. 큰 나방은 every초마다 작은 나방 count를 부르고,
// 큰 밤송이는 가시 burrSpines개, 큰 재덩이는 내려찍기 반지름 ×slamMult. 쓰러뜨리면 등불 상자(loot.dropChest).
// v0.21(Core-R): 우두머리 3 큰 멧돼지(8:20). 돌진은 보통 멧돼지와 같고 몸·체력만 크다.
export const ELITE = Object.freeze({
  hpMult: Object.freeze({ moth: 30, lump: 6, burr: 10, boar: 12 }),
  radiusMult: 1.6,
  speedMult: 0.9,
  mothSummon: Object.freeze({ every: 5, first: 2.5, count: 6, r: 46 }),
  burrSpines: 16,
  slamMult: 1.4,
});

// v0.19 중간 보스 왕밤송이(2:45). 체력·속도·반지름은 ENEMIES.kingBurr. ① 가시 고리(novaEvery초마다 novaTelegraph초 예고 → novaCount개)
// ② 굴러 돌진(chargeEvery초마다 chargeTelegraph초 예고선 → chargeSpeed로 chargeTime초, 닿으면 하트 1) ③ 체력 phase2At 아래 가시 소용돌이
// (spiralEvery초마다 spiralTelegraph초 예고 뒤 spiralTime초 동안 spiralGap초에 spiralArms갈래, 한 번에 spiralTurn 라디안씩 돈다). 살아 있는 동안 나방 생성 ×mothScale.
// 밀림(넉백·소용돌이)은 받지 않고, 기절·얼음은 stunCap초까지만 걸리며 풀린 뒤 stunImmune초 동안은 다시 걸리지 않는다.
// v0.27 보스 내려찍기(bossLeap.js): 막 보스 셋이 체력 절반 아래에서 쓴다. 자리가 굳은 뒤 drop초(예고 0.9초 규칙 이상) 안에 원 밖으로 나가면 된다
// (피오 속도 185: 원 가운데에서 0.65초면 벗어난다)
export const LEAP = Object.freeze({
  first: 2.5, // 2단계에 들어가고 이만큼 뒤 첫 내려찍기
  every: 11,
  range: 460, // 피오가 이 안에 있을 때만
  crouch: 0.5,
  air: 1.15, // 뛰어오름 + 그림자가 따라오는 시간
  rise: 0.35, // 그중 떠오르는 시간(이때는 자리가 그대로)
  track: 330, // 그림자가 따라오는 빠르기
  drop: 1.0, // 자리가 굳은 뒤 떨어지기까지(빨간 원)
  r: 112,
  recover: 1.0,
});

// v0.27 불씨 능력 수치(목록 · 글은 embers.js, 매 틱은 emberRun.js, 배율은 emberMult.js).
// hit = 지금 나오는 나방 체력의 몇 배를 깎나(적이 단단해지는 만큼 저절로 따라간다). 보스에게는 hit × bossShare × 최대 체력.
export const EMBER_POWERS = Object.freeze({
  bossShare: 0.0032,
  gearPow: 0.5, // 공격력 배율(장비 · 훈련)이 능력 피해에 얼마나 얹히나(제곱 지수)
  trail: Object.freeze({ gap: 24, r: 27, life: 2.6, cap: 90, tick: 0.35, hit: 0.6 }),
  crowd: Object.freeze({ per: 0.03, max: 0.6 }),
  solo: Object.freeze({ damage: 1.4, speed: 1.15 }),
  chain: Object.freeze({ chance: 0.18, r: 66, hit: 1.3, delay: 0.11, cap: 24 }),
  posts: Object.freeze({ litScale: 2, every: 1.2, range: 270, speed: 360, r: 44, hit: 1.35, rise: 40 }),
  walker: Object.freeze({ base: 5, per: 0.6, max: 13, every: 0.7, r: 138, hit: 1.5 }),
  popup: Object.freeze({ count: 8, perAct: 2, r: 80, hit: 2.6, first: 0.34, gap: 0.07, halfW: 210, halfH: 360 }),
  friend: Object.freeze({ chance: 0.14, max: 8, orbit: 58, wait: 1.1, range: 270, speed: 440, r: 52, hit: 1.9 }),
  glass: Object.freeze({ hearts: 3, damage: 1.6 }),
  // 욕심쟁이 등불: 적 +25%에 경험치만 주던 때는 고르면 새벽이 기대의 절반(봇 10/25)이었다. 단계를 깨고 여는 능력이라 적을 덜 부르고 엽전도 준다(meta.shardsFor)
  greed: Object.freeze({ light: 1.6, enemies: 1.12, shards: 1.5 }),
  stand: Object.freeze({ after: 0.45, from: 46, grow: 46, max: 172, fade: 260, tick: 0.4, hit: 0.62 }),
  quick: Object.freeze({ recharge: 0.5 }),
  spikes: Object.freeze({ every: 6, count: 14, hurtCount: 24, speed: 430, life: 0.8, r: 9, hit: 1.5, pierce: 3 }),
  roller: Object.freeze({ r: 26, speed: 330, halfW: 185, halfH: 290, hit: 2.1, again: 0.45, knock: 26 }),
  webs: Object.freeze({ gap: 58, r: 46, life: 6.5, cap: 26, slow: 0.5, hurt: 1.3 }),
  brood: Object.freeze({ count: 3, range: 200, leap: 0.24, rest: 0.55, r: 30, hit: 1.7, follow: 7 }),
  // v0.33 갯마을 보스의 능력
  surf: Object.freeze({ full: 2.2, speed: 0.3, run: 70, stop: 26, from: 0.3, r: Object.freeze([76, 176]), hit: Object.freeze([1.2, 3.4]), knock: 44 }), // full초 달리면 다 찬다. run보다 느리면 더 차지 않고 stop보다 느리면 터진다
  guard: Object.freeze({ every: 20, r: 128, hit: 1.6, knock: 52 }),
  swirl: Object.freeze({ every: 6, first: 1.2, range: 230, away: 150, r: 128, dur: 1.5, pull: 190, tick: 0.3, hit: 0.35, last: 1.9, lastR: 0.62 }),
  pearl: Object.freeze({ per: 0.02, max: 0.6 }),
});

// v0.27 막 보스 체력이 녹지 않게(damage.js soakBoss): 1초에 최대 체력의 perSec까지는 그대로 깎이고 넘는 몫은 over배만 깎인다.
// burst초어치까지는 한꺼번에 들어간다(크게 한 방 넣는 재미는 그대로). 등대 폭발 · 기절한 장수풍뎅이는 세지 않는다.
// 오너 테스트 #7: 끝까지 키운 판에서 왕거미가 9초 만에 쓰러져 싸움이라 할 것이 없었다
export const BOSS_SOAK = Object.freeze({ perSec: 0.05, burst: 3, over: 0.2 });

export const MIDBOSS = Object.freeze({
  name: '왕밤송이',
  enterTime: 1.2,
  spawnDistance: 320,
  awayFromLighthouse: 180, // 등장 자리는 등대에서 이만큼 떨어진 곳
  keep: 110, // 피오와 이만큼 떨어지면 걷기를 멈춘다
  novaEvery: 4,
  novaFirst: 2.2,
  novaTelegraph: 1.0,
  novaCount: 16,
  chargeEvery: 8,
  chargeFirst: 5,
  chargeRange: 460,
  chargeTelegraph: 1.1,
  chargeSpeed: 380,
  chargeTime: 0.9,
  recover: 0.6,
  novaRecover: 0.4,
  phase2At: 0.5,
  spiralEvery: 9,
  spiralFirst: 1.0,
  spiralTelegraph: 0.9, // 공격 예고 0.9초 규칙(qa D2)
  spiralTime: 2,
  spiralGap: 0.12,
  spiralArms: 2,
  spiralTurn: 0.42,
  stunCap: 0.35,
  stunImmune: 3,
  fieldSlowMin: 0.75, // 장판 안에서도 이보다 느려지지 않는다
  // (v0.21: 첫 판 체력 ×0.7(firstNightHp)은 없앴다. 첫 판도 1분 뒤로는 보통 판이다, 설계 §3.5)
  mothScale: 0.5,
  // ── v0.21 중간 보스 종류별(Core-R) ── 위 값은 왕밤송이(옛 소비자가 MIDBOSS.xxx로 읽는다). 왕거미는 아래 묶음(queenSpider.js).
  // 장면표 NIGHT_BEATS.midbosses[i].kind가 고른다. 체력·속도·반지름은 ENEMIES.queenSpider, 이름은 GROWTH_COPY.enemies.queenSpider.
  // 패턴(예고 0.9초 이상 규칙): ① 거미줄 부채 fanAim(fanTelegraph) → fan: 덩이 fanCount개를 피오 쪽 부채꼴(fanSpread 라디안)로 뱉어
  //   떨어진 자리마다 거미줄 판(webR, 2단계 webR2) ② 실 당기기 pullAim(pullTelegraph, 예고선 pullRange) → pull: 실이 곧게 뻗어
  //   선 안(pullWidth)의 피오를 왕거미 쪽으로 pullDist만큼(pullTime초 동안, 몸 앞 pullStop에서 멈춤) 끈다 ③ 새끼 거미 summonCount마리
  //   (summonEvery초마다, 2단계 summonEvery2). 체력 phase2At 아래에서 거미줄이 커지고 소환이 잦아진다. 살아 있는 동안 나방 ×mothScale.
  queenSpider: Object.freeze({
    enterTime: 1.2,
    spawnDistance: 320,
    awayFromLighthouse: 180,
    keep: 150, // 피오와 이만큼 떨어지면 걷기를 멈춘다(부채·당기기를 쏘는 거리)
    fanEvery: 5.5,
    fanFirst: 2.4,
    fanTelegraph: 0.9,
    fanCount: 5,
    fanSpread: 1.0, // 부채 전체 각(라디안)
    fanMin: 90, // 덩이가 떨어지는 거리(왕거미에서) 하한·상한: 피오 거리로 맞추되 이 사이
    fanMax: 300,
    fanFlight: 0.55,
    webR: 52,
    webR2: 70,
    webLife: 8,
    pullEvery: 9,
    pullFirst: 6,
    pullTelegraph: 1.0,
    pullRange: 430,
    pullWidth: 20, // 실 선의 반폭(피오 피격 반지름은 따로 더한다)
    pullDist: 120,
    pullTime: 0.35,
    pullStop: 30, // 몸(반지름) 앞 이만큼에서 끌림이 멈춘다(끌려와 바로 몸에 닿지는 않게)
    summonEvery: 12,
    summonEvery2: 8,
    summonFirst: 4,
    summonTime: 0.9, // 소환 몸짓(이 시간이 끝나면 새끼가 나온다)
    summonCount: 6,
    summonR: 56,
    recover: 0.6,
    phase2At: 0.5,
    mothScale: 0.5,
  }),
});

// 꼬리물이 출현 압력(v0.12). 동시 상한 = 1 + floor(줄/capDiv), 최대 capMax + 긴 행렬 중첩.
// 줄 guaranteeLine명 이상이 guaranteeAfter초 이어지면 상한과 무관하게 1마리를 보낸다(긴 줄의 위험을 실제로 겪게).
export const BITERS = Object.freeze({ capDiv: 3, capMax: 4, guaranteeLine: 6, guaranteeAfter: 25 });

// ── v0.21 1탄 판 흐름: 10분 과수원 3막(Core-R, docs/design/afterlight-v021-growth.md §3.1). director.js가 이 표대로 장면을 낸다 ──
// 시각은 판 시작부터 초. 1막 0:00 · 2막 3:40 · 3막 7:20(ACTS, 막 이름은 작가 GROWTH_COPY.acts: 초저녁·달밤·동틀 녘) · 보스 9:00.
// 첫 판(튜토리얼)도 1분 뒤로는 보통 판과 같은 장면표다(옛 첫 판 단축 보스 4:30·부엉이 없음·작은 빛갉이 무리 등은 v0.21에서 없앴다, 설계 §3.5).
// 진행자를 멈춘 테스트(helpers clearWorld: mothCarry −1e9)에서는 이 장면들도 멈춘다(director.beatsQuiet). 막 전환은 시각만 보고 늘 일어난다.
export const NIGHT_BEATS = Object.freeze({
  // 빛갉이 무리: from초부터 every초(사이 무작위)마다 counts[무리 번호]마리. 맵 가장자리에서 나온다.
  // 보스 예고 stopBeforeBoss초 전부터는 새 무리가 없다(보스전 한가운데 4마리가 한꺼번에 붙어 7초 만에 등대가 꺼지던 판, 봇 탐침).
  // v0.21: 10분 판이라 표를 늘렸다(약 15무리). siegeFrom초(3막)부터는 한 무리를 맞은편 두 가장자리로 나눠 보낸다(빛갉이 포위).
  gnawers: Object.freeze({ from: 110, every: Object.freeze([25, 30]), counts: Object.freeze([2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 6, 7, 8, 8, 8, 8]), spread: 34, avoidPlayer: 260, stopBeforeBoss: 15, siegeFrom: 440 }),
  // 밤송이: from초부터 every초마다 살아 있는 수가 상한보다 적으면 한 마리. 상한은 [시각, 수] 표
  burrs: Object.freeze({ from: 160, every: 10, maxAlive: Object.freeze([[160, 1], [230, 2], [330, 3], [450, 4]]) }),
  // 썩은 사과: from초부터 every초마다(살아 있는 사과 maxAlive 미만일 때). 2:15 물결 2(몰림)와 함께 시작한다.
  apples: Object.freeze({ from: 135, every: 9, maxAlive: 4 }),
  // 도둑 부엉이: from초(2막)부터 every초마다 1마리, pairFrom초부터 2마리.
  owls: Object.freeze({ from: 220, every: 35, pairFrom: 330 }),
  // v0.21 새 적(ENEMIES.spider·wisp·boar). 밤거미·도깨비불: from초부터 every초마다 살아 있는 수가 상한([시각, 수] 표)보다 적으면 한 마리.
  spiders: Object.freeze({ from: 220, every: 10, maxAlive: Object.freeze([[220, 1], [290, 2], [400, 3], [450, 5]]) }),
  wisps: Object.freeze({ from: 310, every: 4, maxAlive: Object.freeze([[310, 2], [400, 3], [450, 8]]) }),
  // 멧돼지 떼: from초(3막)부터 every초(사이 무작위)마다 herd[0]~herd[1]마리가 한 가장자리(피오에게서 avoidPlayer 넘게)에서 나란히 나온다.
  // 살아 있는 멧돼지가 maxAlive 이상이면 그 차례는 거른다(떼가 쌓여 화면을 덮지 않게).
  boars: Object.freeze({ from: 440, every: Object.freeze([10, 14]), herd: Object.freeze([3, 5]), spread: 40, avoidPlayer: 300, out: 540, maxAlive: 16 }),
  // 우두머리: 1:30 큰 나방, 5:40 큰 재덩이 또는 큰 밤송이(시드 짝수 재덩이), 8:20 큰 멧돼지.
  // v0.23(오너 테스트 #4 "특수조건 피로감"): 1:30 작은 포획자(망태 대장, 옛 captor: true — 우리 하나·껍데기 한 번)를 없앴다.
  // v0.21처럼 보통 큰 나방 우두머리다(우리·경고 줄 없음). captor 칸을 다시 달면 captives.armCaptor 길이 그대로 살아난다.
  elites: Object.freeze([
    Object.freeze({ at: 90, kinds: Object.freeze(['moth']) }),
    Object.freeze({ at: 340, kinds: Object.freeze(['lump', 'burr']) }),
    Object.freeze({ at: 500, kinds: Object.freeze(['boar']) }),
  ]),
  // 물결 4종. ring: 피오 둘레 반지름 r에 count마리가 원으로 나타나 speed로 좁혀 온다. surge·mixed: dur초 동안 나방 ×mult(+ 함께 나오는 적).
  // stream: 한쪽(예고 때 방향을 정한다)에서 피오 dist 앞에 너비 width의 빽빽한 띠로 나타나 speed로 곧게 가로지른 뒤(cross초) 평소처럼 쫓는다.
  waves: Object.freeze([
    Object.freeze({ at: 60, kind: 'ring', count: 24, r: 330, speed: 50, dur: 10 }),
    Object.freeze({ at: 135, kind: 'surge', mult: 3, dur: 15, apples: 3 }),
    Object.freeze({ at: 310, kind: 'stream', count: 40, speed: 120, dist: 440, width: 320, rows: 3, cross: 7.5, dur: 8 }),
    Object.freeze({ at: 470, kind: 'mixed', mult: 3.5, dur: 15, burrs: 2, biters: 2 }),
  ]),
  waveWarning: 5,
  // 중간 보스: 3:00 예고 → 3:10 왕밤송이, 6:30 예고 → 6:40 왕거미. 다음 중간 보스가 오면(또는 보스가 오면) 남은 앞 중간 보스는 보상 없이 떠난다.
  midbosses: Object.freeze([
    // v0.21 QA(docs/qa/afterlight-v021-balance.md): 3:00/3:10 → 2:40/2:50. 3:40 막 숨 고르기에 왕밤송이가 살아 있던 판 33% → 약 20%
    Object.freeze({ kind: 'kingBurr', warning: 160, at: 170 }),
    Object.freeze({ kind: 'queenSpider', warning: 390, at: 400 }),
  ]),
  // (옛 소비자: 첫 중간 보스 시각)
  midboss: Object.freeze({ warning: 160, at: 170 }),
});

// v0.21 막(Core-R): at초에 n막이 시작한다(director가 state.act·state.actAt을 바꾸고 actChange {act, name}을 낸다).
// 막 이름은 GROWTH_COPY.acts[n](작가). 막마다 하늘·음악이 바뀐다(아트·오디오가 state.act·hud.act를 읽는다).
// v0.22(Core-A, 설계 afterlight-v022-signature.md §3.1): 막은 그 막의 보스(boss)가 쓰러져야 넘어간다. 시간으로는 넘어가지 않는다.
// at은 이제 "명목 시각"이다: 장면표(NIGHT_BEATS·TIMELINE의 시각)는 그 시각이 속한 막이 실제로 시작한 때로 옮겨 읽는다
// (director.beatAt: 실제 막 시작 + (명목 − at)). 그래서 왕거미는 2막 시작 + 3:00(400 − 220), 장수풍뎅이는 3막 시작 + 1:40(540 − 440).
// enrageAfter: 보스가 나온 뒤 이만큼 살아 있으면 성난다(TIMELINE.enrage). speed·bossSpeed는 TIMELINE.speedCurve의 기준값(밤 시계)이다.
export const ACTS = Object.freeze([
  Object.freeze({ n: 1, at: 0, boss: 'kingBurr', enrageAfter: 120 }),
  // speed: 그 막에 새로 나오는 적의 걷는 속도 배율(enemies.actSpeedScale, 돌진·가시·부엉이 나르기 속도는 그대로).
  // bossSpeed: 보스가 온 뒤 새로 나오는 적(보스전은 보스가 주인공: 빠른 나방 떼가 멈춰 선 보스전을 덮지 않게, 봇 측정)
  Object.freeze({ n: 2, at: 220, speed: 1.3, boss: 'queenSpider', enrageAfter: 120 }), // 3:40 2막: 부엉이·밤거미 시작. v0.21 QA(docs/qa/afterlight-v021-balance.md): 1.2 → 1.3
  Object.freeze({ n: 3, at: 440, speed: 1.6, bossSpeed: 1.25, boss: 'beetle', enrageAfter: 180 }), // 7:20 3막: 멧돼지 떼, 빛갉이 포위. v0.21 QA(docs/qa/afterlight-v021-balance.md): 1.5 → 1.6
]);

// ── v0.22 빛을 잇는 밤(Core-A, 설계 afterlight-v022-signature.md §2·§3) ──
// 성난 보스(§3.1): 막 보스가 ACTS[n].enrageAfter초 넘게 살아 있으면 성난다(사건 bossEnrage, state.actBoss.enraged).
// 걷기 ×speed, 공격 간격(패턴 대기) ×pace, 둘레 적(나방 생성) ×crowd. 막을 건너뛰지는 않는다.
export const ENRAGE = Object.freeze({ speed: 1.3, pace: 0.7, crowd: 1.3 });

// 빛 머금기(§2): 충전된 맡기기에서 minBank명 이상 맡기면 무기가 빛을 머금는다(state.infusion, infusion.js).
// 길이 = 맡긴 사람(손주 2명 몫) × perVillager + 붙잡혔던 사람 × captiveBonus, 최대 cap초. 금빛 귀환이면 × goldScale(최대 goldCap).
// 머금은 동안 다시 맡기면 남은 시간에 더한다(최대값 안에서). mult·cooldown·baseScale은 Core-W가 무기에 적용한다(이름 고정).
// v0.22 QA 2차(docs/qa/afterlight-v022-balance.md): 1명당 0.8초·최대 10초(금빛 12)면 좋은 봇 머금은 시간 16~21%·머금은 동안 처치 11~19%(목표 30~50%·40% 이상)였다.
// 봇은 3~6명씩 자주 맡긴다(판당 머금기 약 20번, 평균 4~6초). 1명당 2.2초·최대 24초(금빛 30)로 머금은 시간 약 45%·처치 약 42%.
// 머금는 시간이 늘어 평균 화력이 오른 만큼 기본 피해를 0.92 → 0.76으로 낮췄다(힘의 출처를 맡긴 사람으로 옮긴다, 설계 §2).
export const INFUSION = Object.freeze({ minBank: 3, perVillager: 2.2, cap: 24, goldScale: 1.5, goldCap: 30, captiveBonus: 0.5, mult: 1.35, cooldown: 0.8, baseScale: 0.76 });

// 어둠 껍데기(§3.2, captives.js): 막 보스는 체력이 at 비율 아래로 떨어질 때마다(작은 포획자는 captorAt) 껍데기를 닫는다.
// 닫힌 동안 무기 피해 ×closed(금 간 뒤 ×cracked), 경직(기절·얼음·잠·등대 휘청임) 면역. 닫힌 지 crackAfter초면 금이 간다(막힘 방지).
// 보스가 등대 폭발 반경(LIGHTHOUSE 140 + 30n, 최대 500, 보스 몸 반지름 더함) 안에 있을 때 1명 이상 맡기면 깨진다:
// 최대 체력 × breakDamage 피해, stagger초 경직, 우리 하나가 열린다. 깨진 뒤 recloseGap초는 다시 닫지 않는다. "팅" 사건은 pingGap초에 한 번까지.
// v0.23(오너 테스트 #4: "보스에 특수조건 달면 피로감이 심해", PM 결정): 껍데기를 끈다. 문턱이 비어 있으니 어떤 보스도 닫지 않는다
// (옛 at [0.75, 0.5, 0.25] · captorAt [0.5]). 닫히지 않으면 그림·소리·안내·"보스 들어옴"·봇 끌기가 모두 나오지 않는다.
// 막 보스의 우리는 남는다: 보스가 쓰러지면 그 자리에서 한꺼번에 열린다(captives.updateShells → openAllCages). 나머지 값은 옛 그대로 둔다.
export const SHELL = Object.freeze({
  at: Object.freeze([]),
  captorAt: Object.freeze([]),
  closed: 0.2,
  cracked: 0.6,
  crackAfter: 30,
  breakDamage: 0.12,
  stagger: 2.5,
  recloseGap: 2.5,
  pingGap: 0.15,
});

// 붙잡힌 사람(§3.3·§3.4, captives.js): 막 보스는 우리 cages개(각 perCage명), 작은 포획자는 captorCages개(각 captorPerCage명)를 지고 나온다.
// v0.23: 껍데기·작은 포획자가 없어 우리는 막 보스가 쓰러질 때 그 자리에서 한꺼번에 열린다(captorCages·captorPerCage는 쓰지 않는다).
// 우리가 열리면 사람들이 등대 원 가장자리 밖 spill만큼에(보스 쪽, 호 spread 라디안) 쏟아진다. 이름 있는 사람은 그 보스의 마지막 우리에
// (named: 왕밤송이 대장장이 모루 — 대장간이 닫힌 성장 판에서만, 왕거미 악사 랑 — 그 판에 랑이 아직 안 나왔을 때만). 누리는 지금처럼 장수풍뎅이가 쓰러지면.
export const CAPTIVES = Object.freeze({
  cages: 3,
  perCage: 3,
  captorCages: 1,
  captorPerCage: 2,
  named: Object.freeze({ kingBurr: 'moru', queenSpider: 'rang', kingCrab: 'moru', kingOcto: 'rang' }),
  spill: 70,
  spread: 0.9,
});

// v0.21 막 사이 숨 고르기(D5, 설계 §5·§10.2): 2막·3막이 시작되면 dur초 동안 새 적이 나오지 않는다(보스·중간 보스는 예외).
// 그때 화면의 나방은 빛을 피해 바깥으로 물러난다(retreat × 나방 속도, 그림은 흐리게). 시작에 막 선물(빛 없이 레벨업 카드 한 번).
// 쉼표 동안 뒤로 밀린 장면(빛갉이·밤송이·사과·부엉이·밤거미·도깨비불·멧돼지·재덩이·꼬리물이)은 그만큼 늦게 온다(한꺼번에 몰리지 않게).
export const ACT_BREAK = Object.freeze({ dur: 10, retreat: 0.9 });

export const TIMELINE = Object.freeze({
  firstBiter: 34,
  lumpsFrom: 120,
  lumpInterval: 20,
  // v0.19: 물결 시각은 NIGHT_BEATS.waves(옛 소비자 HUD·테스트용 시각 목록). 나방 배율은 물결마다(NIGHT_BEATS.waves[].mult).
  waves: Object.freeze(NIGHT_BEATS.waves.map(wave => wave.at)),
  waveWarning: 5,
  waveDuration: 15,
  waveMultiplier: 3,
  // v0.21: 보스 9:00(첫 판도 같다). 판 중 사건은 4:10 예고 → 4:20 시작 → 4:52 끝(event)
  bossWarning: 530,
  bossArrive: 540,
  // [시각, 초당 나방] 구간 사이는 선형 보간. v0.21: 10분 곡선(막마다 오르고 보스 직전이 정점, 보스전은 낮춘다). 봇으로 맞춘 가정치.
  // (적 상한 ENEMY_CAP 200에 닿으면 더 늘지 않는다: 3막 압박은 아래 체력 곡선과 새 적이 맡는다)
  // v0.22(Core-A): 시각은 "밤 시계"(enemies.nightClock = 판 시간)다. 보스가 늦게 와도 곡선은 계속 오르고, 막이 일찍 시작해도 뛰지 않는다.
  // 장수풍뎅이전(보스가 나온 뒤)은 bossMothRate([보스가 나온 뒤 초, 초당 나방])를 쓴다(옛 표의 [540, 1.8]·[720, 3]).
  mothRate: [[0, 0.6], [60, 1.9], [150, 2.6], [220, 3.2], [330, 4.0], [440, 5.0], [530, 6.0]],
  bossMothRate: [[0, 1.8], [180, 3]],
  // v0.21 적 체력 곡선 [시각, 배율](enemies.hpCurveScale): 새로 나오는 적·우두머리 체력에 곱한다(중간 보스·보스 제외).
  // 피오 쪽 힘(레벨·무기·장비)이 6분 무렵 거의 다 차므로 그 뒤로 적이 계속 단단해져야 3막에서 쓰러지는 판이 생긴다(봇 측정).
  // 빛갉이는 곱하지 않는다(hpCurveSkip): 등대 꺼짐은 3막 무리 수(포위)로만 늘린다.
  // v0.21 QA(docs/qa/afterlight-v021-balance.md): 병합 뒤 무기 5단계·성장이 들어오자 성장 0 새벽이 83%였다 → 2·3막을 약 2배로(옛 [180,1]·[330,2.2]·[440,3.2]·[530,4.1]·[545,3.1]).
  // 2막 앞부분(4:30)을 더 세게 올리면 도담 끝 단계가 무너져(나방에 둘러싸임) 이 선에서 멈췄다
  // v0.22(Core-A): 밤 시계로 읽는다. 장수풍뎅이전(보스가 나온 뒤)은 hpBoss(옛 표의 [545, 5.9])
  // v0.22 QA 2차(docs/qa/afterlight-v022-balance.md): 3:00부터 ×1.25(붙잡힌 사람 9명 × 보스 셋을 맡겨 하트를 자주 채워 성장 0 새벽 40~65%였다)
  // v0.23(docs/qa/afterlight-v023-balance.md): 5:30부터 ×1.1(옛 [330, 5.75]·[440, 7.75]·[530, 9.75]). 껍데기를 빼고 보스전이 짧아져 막이 일찍 넘어가자
  // (3막 시작이 밤 시계로 15~45초 이르다) 2·3막 적이 그만큼 약하게 나와 중반 새벽이 87~90%(30시드)였다 → 80%(v0.22 76%)
  hpCurve: Object.freeze([[0, 1], [180, 1.6], [270, 4.0], [330, 6.3], [440, 8.5], [530, 10.7]]),
  hpBoss: 5.9,
  hpCurveSkip: Object.freeze(['gnawer']),
  // v0.22(Core-A) 적 걷기 속도 곡선(밤 시계, ACTS[n].speed를 20초에 걸쳐 잇는다): 막이 일찍 시작해도 속도가 뛰지 않는다. 장수풍뎅이전은 bossSpeed
  speedCurve: Object.freeze([[0, 1], [200, 1], [220, 1.3], [420, 1.3], [440, 1.6]]),
  bossSpeed: 1.25,
  firstNightMothScale: 0.6, // 첫 판 첫 1분(설계 §3.5)
  firstNightEase: 1.1, // 첫 판 1분 뒤는 보통 판과 같다(= laterNightMoth)
  firstNightLumpsFrom: 120, // (= lumpsFrom)
  // v0.21 QA: 2.2 → 2.8. PM(3차): 3.2. 첫 판은 구조 목표가 60이라 2.8이면 좋은 봇 튜토리얼 새벽이 35%였다(40시드) → 3.2면 18%.
  // 오너 요구 "기본 능력치로는 클리어가 안 되고 쌓으면 깨진다". 적은 1분 뒤 보통 판과 같고, 첫 판 보스만 조금 더 버틴다(설계 §3.5)
  firstNightBossHp: 4.6, // v0.26: 보통 판 4.2 + 0.4(PM 3차 규칙 그대로) // v0.22 QA 2차(docs/qa/afterlight-v022-balance.md): 3.2 → 5.0(보통 판 2.8 → 4.6과 같은 비율 +0.4. 튜토리얼 새벽 70% → 약 20%). v0.23: 5.0 → 4.0(보통 판 3.6 + 0.4, PM 3차 규칙)
  // 이후 밤: 1~2명씩 자주 맡기는 소극 전략이 쉽게 이기지 않게(오너가 '쉽다'고 하면 이 둘부터 조정)
  laterNightMoth: 1.1,
  // v0.21: 보스가 9:00에 오고 피오가 Lv25 넘게 자라 있어 ×1.15면 보스전이 15~40초였다(봇) → ×2.2(보스전 약 50~80초)
  laterNightBossHp: 4.2, // v0.26 QA: 등대 불길로 2막이 쉬워져 성장 0 새벽이 30%(목표 10~20%)였다 → 마지막 보스만 단단하게(3.6 → 4.2) // v0.23(docs/qa/afterlight-v023-balance.md): 4.6 → 3.6(껍데기 깨기 12% × 3이 빠지자 ×5.0에서 피오 장수풍뎅이전이 중반 112초·초반 새벽 30%였다. 등껍질 ×0.4는 피오 탄에 걸리고 다올 고리에는 안 걸려 셋 차이가 크다. 3.6이면 중반 피오 92 · 다올 30 · 도담 28초). v0.22 QA 2차(docs/qa/afterlight-v022-balance.md): 2.8 → 4.6(껍데기 깨기·머금기로 장수풍뎅이전 27~71초 → 목표 60~110초). 옛: v0.21 QA(docs/qa/afterlight-v021-balance.md): 2.2 → 2.8(성장 0 보스전 50~85초, 끝 단계 20~40초: 약한 손일수록 보스가 길다)
  event: Object.freeze({ announceAt: 250, startAt: 260, endAt: 292 }),
});

export const BOSS = Object.freeze({
  // v0.19 QA: 5200 → 12500(이후 밤 ×1.15 = 14375, 첫 판 ×0.85). 1탄 마무리 보스전을 좋은 봇 약 60초로(전 17~48초).
  hp: 12500,
  // 단계마다 곱하는 몫(1~5단계). v0.33에서 보스가 늘 화면 안으로 따라오자 더 빨리 잡혀 1단계 마지막 싸움이 30초로 끝났다: 50초 안팎으로 맞춘다.
  // 4단계는 불길 돌진이 석등을 부수며 달려 기절이 적다. 같은 체력으로도 90초쯤이라 그대로 둔다
  stepHp: Object.freeze([1.6, 1.25, 1.2, 1, 1.25]),
  // 등껍질 배율. v0.23 PM(오너 테스트 #4 '피로감'): 0.4 → 0.7. 탄('shot')에만 걸리고 다올 고리 · 도담 설치물('loop')은 고정 피해라
  // 0.4면 피오만 보스전이 92초로 길었다(다올 30 · 도담 28초)
  shellMultiplier: 0.7,
  stunMultiplier: 3,
  arenaRadius: 320,
  lanternDistance: 210,
  lanternHits: 2,
  radius: 66, // v0.27 46 → 66(오너 테스트 #7 웅장함)
  stoneRadius: 46, // 돌등에 부딪히는 몸 반지름(몸집이 커져도 기절 횟수는 그대로)
  keep: 104, // 걷다가 피오와 이만큼 떨어지면 멈춘다(몸이 피오를 덮지 않게)
  enterTime: 1.2, // 등장 걸음(초). v0.27 3.2 → 1.2: 보여 주는 일은 등장 연출(render/bossStage.js)이 맡는다
  enterWalk: 192, // 그동안 걸어 나오는 거리
  speed: 46,
  chargeInterval: 6,
  chargeTelegraph: 1.2,
  chargeTelegraphPhase2: 1.0,
  chargeTelegraphQuick: 0.9, // 2연속 돌진의 두 번째도 0.9초 이상 예고한다
  chargeSpeed: 520,
  chargeWidth: 130, // v0.27 70 → 130: 예고 띠 폭이 부딪히는 몸(반지름 66)과 같아야 공정하다
  chargeMaxTime: 1.4,
  stunTime: 3,
  ashInterval: 9,
  ashCount: 5,
  ashRadius: 60,
  ashTelegraph: 1.0,
  phase2At: 0.5,
  summonBiters: 2,
  summonMoths: 12,
  cagedVillagerInterval: 20,
  cagedCount: 3, // v0.12: 2→3명(보스전에서도 금빛 귀환을 노릴 수 있게)
  nuriWalkTime: 8,
});

// 레벨업 카드. stack 2까지. 모든 카드는 고르는 즉시 화면이 바뀐다.
export const CARDS = Object.freeze([
  { id: 'split', name: '갈래 빛', line: '탄 3갈래 · 한 발 피해 −30%', line2: '탄 5갈래 · 한 발 피해 −30%', icon: 'split' },
  { id: 'tailLantern', name: '꼬리 등불', line: '꼬리 3명이 주변 적을 태움', line2: '꼬리 5명이 주변 적을 태움', icon: 'tail' },
  { id: 'knot', name: '매듭', line: '맞아도 1명만 · 되찾기 7초', line2: '맞아도 1명만 · 되찾기 10초', icon: 'knot' },
  { id: 'longLine', name: '긴 행렬', line: '줄 최대 12 → 16명', line2: '줄 최대 16 → 20명', icon: 'long' },
  { id: 'echo', name: '등대 메아리', line: '폭발 1번 더 · 위력 60%', line2: '폭발 2번 더 · 위력 60%', icon: 'echo' },
  { id: 'wideLight', name: '넓은 등대', line: '등대 원 ×1.5 · 충전 7초', line2: '등대 원 ×2 · 충전 5초', icon: 'wide' },
]);

// 이름 있는 주민. 맡긴 직후 레벨업에서 선물 카드가 한 장 끼어든다.
export const NAMED = Object.freeze([
  { id: 'bori', name: '보리 할머니', at: 6, gift: { id: 'bread', name: '빵', line: '최대 하트 +1, 하트 전부 회복' }, lines: ['거기 누구 없니?', '고맙다, 얘야.'], joinNote: 0 },
  { id: 'dodam', name: '대장장이 도담', at: 80, zone: 'east', gift: { id: 'cannon', name: '등대 대포', line: '등대에 붙은 적부터 쏩니다' }, lines: ['여기야! 좀 도와줘!', '고맙다. 같이 가자.'], joinNote: 4 },
  { id: 'rang', name: '악사 랑', at: 80, zone: 'west', gift: { id: 'lullaby', name: '자장가', line: '등대가 폭발하면 남은 적이 잠듭니다' }, lines: ['거기 누구 있어?', '살았다! 고마워!'], joinNote: 7 },
  // 갯마을의 뱃사공(80초). 선물 뱃노래: 배가 더 빨라진다(sail.js)
  { id: 'neoul', name: '뱃사공 너울', at: 80, zone: 'east', gift: { id: 'song', name: '뱃노래', line: '배가 더 빨라집니다' }, lines: ['여기야! 나 좀 태워 줘!', '고마워. 노는 내가 저을게.'], joinNote: 5 },
  // v0.21 대장장이 모루(도담의 스승, Core-M): 80초 슬롯이 아니다. 성장 판에서 대장간이 닫혀 있으면 at초(2:30)에 zone(북쪽)에 나온다(moru.js).
  // 맡기면 대장간이 열린다. 글은 작가의 GROWTH_COPY.moru(calls·join·joinBy·gift), 선물 담금질 수치는 META.moru.temper
  { id: 'moru', name: GROWTH_COPY.moru.name, at: 150, zone: 'north', gift: { id: 'temper', name: GROWTH_COPY.moru.gift.name, line: GROWTH_COPY.moru.gift.line }, lines: [GROWTH_COPY.moru.calls[0], GROWTH_COPY.moru.join], joinBy: GROWTH_COPY.moru.joinBy, joinNote: 2 },
]);

// 누리의 말: 그 판의 주인공을 이름으로 부른다. v0.31: 이야기(ui/storyText.js)에서 넷이 서로 반말을 하므로 판 안에서도 같다
export const NURI_LINES = Object.freeze({
  call: Object.freeze({ pio: '피오! 여기!', daol: '다올! 여기!', dodam: '도담! 여기!' }),
  freed: Object.freeze({ pio: '살았다!', daol: '살았다!', dodam: '살았다!' }),
  // v0.26 새벽(이야기 끝): 누리가 등대 불을 다시 켠다(설계 v026 §4.4)
  dawn: Object.freeze({ pio: '불 켠다!', daol: '불 켠다!', dodam: '불 켠다!' }),
});
// 금빛 귀환 때 함께 온 이름 있는 주민의 한마디(등대 위 말풍선). 말투는 주민마다 다르다(문체 지침 §8)
// v0.28: 판 중 말풍선을 줄여 비웠다(오너 테스트 #8). 있으면 그 말을 띄운다
export const GOLD_RETURN_LINES = Object.freeze({});

export const GIFTS = Object.freeze({
  bread: { maxHeartBonus: 1 },
  cannon: { interval: 3, damage: 40, range: 300 },
  lullaby: { stun: 2 },
  song: { sail: 1.14 }, // 뱃노래(너울): 배 빠르기 배율(sail.js)
});

// ── v0.12 금빛 귀환 ──
// 충전된 등대에 맡길 때 사람 n(손주는 2명 몫)과 폭발 반경 안 적 K가 둘 다 문턱 이상이면 금빛이다.
// 0단계 측정(유인 봇, 12시드): 이후 밤 6·12에서 유인 2.7회/판, 욕심 2.6회/판, 1~2명 0회. 첫 판 5·8에서 균형 1.8회/판.
export const GOLD = Object.freeze({
  n: 6,
  k: 12,
  // v0.21 QA(docs/qa/afterlight-v021-balance.md): 첫 판 금빛 문턱 5·8 → 6·12(= 보통 판). 쉬운 문턱 탓에 튜토리얼이 새벽 70%였다(설계 §3.5: 첫 1분만 쉽고 나머지는 보통,
  // 보통 2막에서 쓰러진다) → 20%, 쓰러진 시각 중앙 7:15
  firstNightN: 6,
  firstNightK: 12,
  dazzlingN: 11, // QA 600판 재계산: 10이면 욕심 봇이 판마다 눈부신 귀환(0.93회/판), 11이면 약 0.3회/판
  dazzlingK: 25,
  bossWeight: 6, // 보스는 적 6마리로 센다
  previewDistance: 260, // 등대 원 가장자리에서 이 거리 안이면 예고 원과 ×K
  promiseGrace: 1.5, // 예고 원이 금빛이 된 뒤 이 시간 안에 들어가면, 그사이 적이 줄어도 금빛 약속을 지킨다
  previewTicks: [5, 10, 15, 20, 25],
  previewQuietBefore: 60, // 첫 판 0~60초에는 예고를 숨긴다(규칙 5개 보호)
  followRadius: 200,
  hitStop: 0.35,
  kidsAllLight: 8,
  bossStagger: 3,
  bossDamagePerVillager: 40,
});

// 금빛 등불 카드: 진화 4장(기본 카드를 1장 이상 가졌을 때), 금빛 선물 3장(그 주민과 함께 금빛이거나 이미 선물을 고른 경우), 채움 1장.
// 설명은 한 줄(18자 안쪽). 세부 수치는 EVOLVE에 있다.
export const GOLD_CARDS = Object.freeze([
  { id: 'evo:split', base: 'split', kind: 'evolve', name: '별 탄환', line: '탄환이 적을 뚫고 별이 튑니다', icon: 'evo-split' },
  { id: 'evo:tailLantern', base: 'tailLantern', kind: 'evolve', name: '불꼬리', line: '줄 끝에 다가온 적이 불탑니다', icon: 'evo-tail' },
  { id: 'evo:knot', base: 'knot', kind: 'evolve', name: '그물', line: '주민이 떨어진 자리의 적을 묶습니다', icon: 'evo-knot' },
  { id: 'evo:echo', base: 'echo', kind: 'evolve', name: '소용돌이 등대', line: '폭발한 뒤 적을 끌어당깁니다', icon: 'evo-echo' },
  { id: 'gold:bread', gift: 'bread', from: 'bori', kind: 'goldGift', name: '잔칫상', line: '최대 하트 +1, 쓰러질 때 1번 버팁니다', icon: 'gold-bread' },
  { id: 'gold:cannon', gift: 'cannon', from: 'dodam', kind: 'goldGift', name: '쌍둥이 대포', line: '등대 대포 2문', icon: 'gold-cannon' },
  { id: 'gold:lullaby', gift: 'lullaby', from: 'rang', kind: 'goldGift', name: '긴 자장가', line: '등대 폭발에 맞은 적이 잠듭니다', icon: 'gold-lullaby' },
  { id: 'wick', kind: 'wick', name: '양초', line: '최대 하트 +1 · 등대 즉시 충전', icon: 'wick' },
]);
// 도감 순서(결과 화면·저장): 진화 4 + 금빛 선물 3
export const CODEX_GOLD = Object.freeze(['split', 'tailLantern', 'knot', 'echo', 'bread', 'cannon', 'lullaby']);

export const EVOLVE = Object.freeze({
  star: { pierce: 1, every: 5, shards: 4, damage: 6, speed: 380, life: 0.32 },
  comet: { tail: 5, radius: 50, damage: 30, interval: 0.25 },
  net: { radius: 70, hold: 3, rejoinAfter: 6 },
  vortex: { radius: 300, duration: 2.5, pull: 90, lastEchoScale: 1.5 },
  chorus: { sleep: 3, damageTaken: 1.5 },
  twinCannon: { biterFirst: true },
  wick: { maxHearts: 1 },
});

// ── v0.12 판 중 사건 ── v0.21 과수원: 250초(4:10) 예고 → 260초(4:20) 시작 → 292초(4:52) 끝
// 시각은 밤 진행표의 event가 정한다(nightEvent.js). 아래 세 값은 과수원 값과 같다(옛 소비자 UI·테스트용).
export const EVENTS = Object.freeze({
  announceAt: 250,
  startAt: 260,
  endAt: 292,
  // 장날 나방: 고리로 몰리는 떼는 최대 swarmCap마리(넘치면 평소처럼 피오를 쫓는다). 떼가 한꺼번에 덮쳐 쓰러지는 판을 줄이려고 1.6→1.3(밸런스 600판).
  // v0.26(설계 v026 §5): 사건마다 할 일 · 남은 시간 · 보상을 사건 칸에 보인다. duration초 안에 해내면 등대 앞에 금빛 상자(reward).
  // 장날 성공 = 장터 사람(랑 포함 villagers + 1명) 모두 등대로, 손주 찾기 성공 = 손주 count명 모두 등대로(몇 번에 나눠도 된다).
  market: { host: 'rang', name: '장날', ringR: 90, villagers: 7, mothScale: 1.3, swarmCap: 36, retargetR: 300, killsPerLight: 2, recharge: 7, danceSpeed: 0.9, duration: 40, reward: 'goldChest' },
  grandkids: { host: 'bori', name: '손주 찾기', count: 4, weight: 2, homeSpeed: 60, duration: 45, reward: 'goldChest' },
  // v0.33 떠내려온 배(갯마을에만, driftBoat.js): 뱃고동이 울릴 때 맵 밖에서 나타나 물마루에 실려 오고, 밀물 동안 물가를 따라 떠간다.
  // 배에서 reach 안에 있으면 hop초에 한 명씩 뛰어내린다(처음은 first초). duration은 배가 물가에 닿은 때부터 잰다(밀물 20 + 빠짐 5 + 등대로 데려갈 시간)
  // come = 물이 이미 차 있을 때 맵 밖에서 물가까지 오는 시간(초), cruise = 물가를 따라 오가는 빠르기. reachSea = 내가 배에 타고 있을 때 건너올 수 있는 거리
  boat: { host: 'neoul', name: '떠내려온 배', villagers: 8, reach: 116, reachSea: 165, first: 0.35, hop: 0.9, duration: 38, come: 8, cruise: 46, reward: 'goldChest' },
  graceAfter: 8, // 사건이 끝난 뒤 이 시간 안에 시작한 맡기기도 사건 맡기기로 센다(장날 174초 눈부신 결함)
  rewardDrop: Object.freeze({ dx: 0, dy: 118 }), // v0.26 성공 상자가 떨어지는 자리(등대 중심에서)
});

// 길 잃은 주민 무리가 나타나는 구역(등대 기준 방향). far는 더 위험하지만 1.5배.
// v0.31: 네 방향에 네 모퉁이를 더했다. 자리마다 눈에 띄는 것이 하나씩 있다(place = render/world.js가 세우는 것).
// 앞의 넷은 큰길 끝(world.js가 이 차례로 길을 낸다), 뒤의 넷은 샛길 끝이다. 멀어진 만큼 한 무리의 사람 수를 늘렸다(CLUSTER).
export const ZONES = Object.freeze([
  { id: 'north', x: 790, y: 590, far: { x: 850, y: 270 }, place: 'elder' }, // 당산나무
  { id: 'east', x: 1270, y: 1030, far: { x: 1470, y: 910 }, place: 'market' }, // 장터
  { id: 'south', x: 820, y: 1650, far: { x: 760, y: 1960 }, place: 'pavilion' }, // 정자
  { id: 'west', x: 330, y: 1150, far: { x: 130, y: 1270 }, place: 'well' }, // 우물
  { id: 'northeast', x: 1220, y: 600, far: { x: 1400, y: 330 }, place: 'mill' }, // 풍차
  { id: 'southeast', x: 1262, y: 1600, far: { x: 1430, y: 1890 }, place: 'hay' }, // 짚단 밭
  { id: 'southwest', x: 370, y: 1610, far: { x: 170, y: 1890 }, place: 'orchard' }, // 과수원
  { id: 'northwest', x: 368, y: 600, far: { x: 190, y: 330 }, place: 'wall' }, // 돌담 과수원
]);
export const CLUSTER = Object.freeze({ activeZones: 4, minSize: 3, maxSize: 4, refillDelay: 36, farChance: 0.35, farMultiplier: 1.7, spread: 38 });

export const ONBOARDING = Object.freeze({
  stepTimeout: 6,
  bori: { x: 800, y: 1320 },
  second: { x: 860, y: 1305 },
  freeLeft: { x: 490, y: 1100 },
  freeRight: { x: 1120, y: 1040 },
  firstMoths: 3,
  approachMoths: 6,
  chaseMoths: 8,
  slowMothSpeed: 40,
});


// ── v0.33 물때(갯마을의 규칙 하나, core/tide.js) ── v0.34 물이 들면 배를 몬다(core/sail.js)
// 밀물(high) → 빠짐(ebb) → 썰물(low) → 예고(warn: 뱃고동, 갯골에 물이 찬다) → 물마루(wave) → 밀물.
// 밀물과 썰물의 길이는 갯마을 시간표(shoreTable.js SHORE_TURNS)가 정한다: 밤의 절반 넘게 배 위에 있고, 썰물은 짧은 갯벌걷이다.
// 물마루가 지나가는 순간 갯벌에 선 벌레는 쓸려 간다. 나는 배에 올라 물마루를 탄다(SAIL.surf)
// 물마루의 빠르기 = reach × (1 − warnLevel) ÷ wave = 초당 122px: 벌레(66~110)보다 빠르고 나(185)보다 느리다
export const TIDE = Object.freeze({
  warn: 5, wave: 1.7, ebb: 5, // 초
  fight: Object.freeze({ high: 24, low: 17 }), // 막 보스가 반쯤 다친 뒤로 밀물과 썰물이 번갈아 드는 길이(초)
  warnLevel: 0.2, // 예고 동안 물이 차는 높이(갯골과 가장 먼 바닥)
  reach: 260, // 뭍에서 이만큼 떨어지면 가장 낮은 바닥
  cell: 20, // 높이를 미리 셈해 두는 칸(px)
  band: 0.075, // 물마루의 두께(높이)
  mob: 0.6, swim: 1.12, // 물속 걸음 배율: 걷는 벌레 · 헤엄치는 벌레(나는 물에 들어서면 배에 오른다)
  shallow: 0.1, // 물가에서 이만큼(약 26px)은 발목 물이다: 배에 오르지도 떠내려가지도 않는다
  hold: 1.2, drift: 1.5, // 물속에서 줄 끝 사람이 버티는 시간 · 그다음 한 명씩 떠내려가는 간격(초)
  elite: 0.18, eliteStun: 1.6, boss: 2.6, // 대장이 물마루에 맞으면 잃는 체력(비율)과 기절(초) · 보스가 휘청이는 시간(초)
  float: 80, // 물에 뜬 사람이 뭍으로 밀려오는 빠르기(px/초)
  shellR: 20, // 조개를 여는 거리
  drops: Object.freeze([['pearl', 0.43], ['pouch', 0.23], ['heal', 0.09], ['magnet', 0.13], ['bomb', 0.12]]), // 한 판에 열두 개쯤 연다. 등대가 하트를 안 주는 밤(5단계)에는 moonHeal만큼만 하트이고 나머지는 진주다
  moonHeal: 0.7, // 5단계에서 하트 자리가 정말 하트일 확률: 한 판에 하나쯤. v0.34 갯벌을 걷는 때가 줄어 여는 조개도 열여섯에서 열하나로 줄었다(그래서 0.35 → 0.7)
  pearl: 2, // 진주 하나 = 판이 끝날 때 엽전 몇 닢(meta.shardsFor). v0.34 배로는 한 판에 마흔 개쯤 줍고 사람도 두 배 가까이 데려와서 3닢을 2닢으로 낮췄다
  // 밀물이 실어 오는 항아리: 물이 다 차면 내 둘레 from만큼 떨어진 물 위에 count개가 떠서 speed로 흘러간다. 배로 스치면 깨지고, 남은 것은 다음 물마루가 가져간다
  jars: Object.freeze({ count: 5, from: Object.freeze([210, 620]), speed: 16, r: 24, drops: Object.freeze([['pearl', 0.6], ['pouch', 0.2], ['magnet', 0.1], ['bomb', 0.1]]) }),
  haul: Object.freeze([[12, 1], [25, 3], [45, 6]]), // 한 번의 물마루에 쓸려 간 벌레 수 → 물마루가 남기는 진주(떼를 끌고 나갔다 온 값)
});

// ── v0.34 내가 모는 배(core/sail.js · sailRam.js) ── 물에 들어서면 오르고, 뭍이나 갯벌에 닿으면 내린다.
// 배는 미끄러진다: 노를 저으면 서서히 빨라지고(pull), 손을 떼도 한참 흘러간다(glide). 빠르기가 곧 무기다: ram보다 빠르면 작은 벌레를 들이받아 잡고 닿아도 아프지 않다.
// 하나 받을 때마다 배가 느려지므로(drag) 떼 한가운데에 오래 있으면 멈춰 서고, 그때부터는 물린다
export const SAIL = Object.freeze({
  speed: 325, pull: 2.5, turn: 3.6, glide: 1.25, // 걷기는 185
  ram: 170, drag: 0.94, steps: Object.freeze([1, 1.25, 1.3, 1.38, 1.46]), // steps = 단계마다 ram에 곱하는 값: 밤이 깊을수록 떼가 억세서 더 빨라야 받아 낸다. 힘은 벌레 체력을 따라 세지므로 이것이 없으면 뒤 단계의 바다가 오히려 쉽다
  power: Object.freeze([0.55, 1.05]), // 들이받는 힘 = 지금 나방 체력 × (첫째 + 둘째 × 빠르기 비율). 빠르게만 몰면 떼의 벌레는 밤 끝까지 한 번에 잡힌다
  chief: 2.2, chiefRest: 1.4, // 대장과 보스는 몇 배로 다치고 배가 튕겨 난다. 같은 것을 다시 들이받을 수 있을 때까지(초)
  combo: Object.freeze({ gap: 1.2, pearls: Object.freeze([[8, 1], [14, 2], [22, 4]]) }), // gap초 안에 이어서 들이받아 잡은 수 → 끊겼을 때 남는 진주
  surf: 170, // 물마루를 타면 이만큼 더 빨라진다
  gust: 105, // 돌풍이 배를 미는 빠르기(걷는 나는 STEP_WIND.player 64)
  splash: Object.freeze({ r: 230, push: 250, surf: 130 }), // 바다에 떨어진 별똥별의 물결: r 안의 배를 push만큼 밀고, 잠깐 surf만큼 더 빠르다
  dock: 40, // 등대 섬 물가에서 이만큼 안이면 탄 사람이 등대로 뛰어내린다(내가 내릴 필요가 없다)
  scoop: 58, // 물에 뜬 사람은 이만큼만 스쳐도 배에 오른다(걸을 때는 35)
  beside: 62, call: 190, hail: 0.13, // 물가(beside 안)에 배를 대면 call 안의 섬 사람이 hail초마다 한 명씩 뛰어와 탄다
  castaway: Object.freeze({ groups: 3, size: Object.freeze([3, 5]), most: 34 }), // 물이 다 찰 때마다 떠내려오는 무리 수 · 한 무리의 사람 수 · 길 잃은 사람이 이만큼 있으면 더 오지 않는다
  zoom: 0.86, // 배에 타면 이만큼 넓게 본다
  seats: 6, tow: 114, // 배 하나에 여섯 자리. 넘으면 뒤에 배가 하나 더 달린다
});

// ── v0.33 갯마을의 몹(core/shoreMobs.js) ──
// 몹은 "맡은 일"(enemy.kind: 떼 · 꼬리 물기 · 내려찍기 …)이 과수원과 같고 모습(enemy.look)이 마을 것이다: 난이도 셈은 그대로 두고
// 그림과 이름, 움직임이 다르다. 표에 없는 일(과수원 사과)은 이 마을에 없다
export const SHORE_LOOKS = Object.freeze({ moth: 'crab', biter: 'skipper', lump: 'hermit', gnawer: 'starfish', burr: 'clam', owl: 'gull', spider: 'octo', wisp: 'jelly', boar: 'mantis' });
export const SHORE_SEA_LOOK = Object.freeze({ moth: 'fish' }); // v0.34 떼의 벌레는 물 위에서는 날치다
export const SHORE_MOBS = Object.freeze({
  // 게(v0.34): 저마다 갈지자로 오던 것을 한 박자로 맞췄다. 모두 같은 쪽으로 척척 걷다가(walk) 함께 멈춰 집게를 들고(rest) 반대쪽으로 간다.
  // lean = 앞으로 1 갈 때 옆으로 가는 몫. 그래서 떼가 나를 가운데 두고 돌다가 거꾸로 돈다. pace로 다가오는 빠르기를 맞춘다
  crab: Object.freeze({ lean: 1.7, walk: 1.05, rest: 0.3, pace: 2.0 }),
  // 게 구멍: 갯벌 near 거리에 warn초 동안 거품이 끓다가 every초마다 한 마리씩 나온다. 구멍 하나에 size마리
  hole: Object.freeze({ near: Object.freeze([215, 330]), warn: 0.9, every: 0.16, size: Object.freeze([4, 6, 8]), hatch: 0.3 }),
  // 게 행렬: 줄(apart 간격)마다 pack마리씩 뭉쳐 gap을 두고 번갈아 반대쪽으로 지나간다. 틈으로 건너거나 줄 사이에 선다
  march: Object.freeze({ apart: 104, pack: 4, step: 40, gap: 150, packs: 3, speed: 128, from: 330, cross: 8.5 }),
  // 날치 떼: 떼 하나가 한 몸처럼 헤엄쳐(cruise) 내 앞길로 온다. aim 안에서 지느러미를 세우고(warn) 한꺼번에 뛰어올라 덮친 뒤(leap) 지나쳤다가(past) 돌아온다.
  // 배가 빠르면 마주 받아 잡고, 느리면 물린다. size = 막마다 한 떼의 마릿수. 물이 빠지면 갯벌에 남아 파닥이다(flop초) 마른다
  fish: Object.freeze({ size: Object.freeze([8, 11, 13]), cruise: 1.55, turn: 1.9, lead: 0.7, aim: 235, warn: 0.42, leap: 0.72, leapLen: 235, past: 0.9, gap: 27, lag: 0.1, flop: 5.5, from: Object.freeze([470, 560]) }),
  // 짱뚱어: 톡톡 튀며 다가온다(hop초에 한 번, 뜬 동안 빠르고 내려앉으면 잠깐 멈춘다)
  skipper: Object.freeze({ hop: 0.62, air: 0.55, fast: 1.62, slow: 0.26 }),
  // 조개: 한자리에 붙어 있다. 닫혀 있으면 단단하고(받는 피해 ×armor), 입을 벌려(charge) 나를 겨눠 진주를 쏜 뒤 open초 동안 벌리고 있다.
  // 내가 digAt보다 멀어지면 갯벌로 파고들어(dig, 그동안 맞지 않는다) 내 앞쪽 near 거리에서 솟는다(rise). v0.34 물이 들면 파고든 채 물이 빠지기를 기다린다
  clam: Object.freeze({ armor: 0.35, shots: 3, spread: 0.24, eliteShots: 7, open: 1.9, rest: 3.3, digAt: 330, dig: 0.9, rise: 0.7, near: Object.freeze([175, 235]), shotSpeed: 150, shotLife: 2.2 }),
  // 해파리: 물에서만 산다. 다가와 물속으로 잠겼다가 나와 가까운 물에서 떠올라 전기 고리를 터뜨린다(그래도 살아 있다). 물이 빠지면 dry초 뒤 마른다
  // v0.34 배로 들이받으면 감전된다(sting: 배의 빠르기에 곱한다). 해파리 밭(bloom)은 잠기지 않고 떠 있기만 하는 것들이다: 내 앞길 둘레 reach 안에 apart 간격으로 솟아(rise) life초 머문다. 배로 사이를 누비는 자리다
  jelly: Object.freeze({ rest: 4.2, reach: 95, dry: 2.6, from: Object.freeze([210, 430]), lastCall: 5, sting: 0.15, bloom: Object.freeze({ reach: 580, apart: 156, drift: 15, rise: 1.1, life: 17 }) }),
});

export const SHORE_TIMELINE = Object.freeze({ ...TIMELINE, ...SHORE_TIMES });
export const SHORE_ACTS = Object.freeze(ACTS.map((act, i) => Object.freeze({ ...act, boss: ['kingCrab', 'kingOcto', 'imugi'][i] })));

// ── 밤 정의(v0.13~) ── 밤마다 다른 것: 맵 크기·등대 위치(world), 길 잃은 주민 구역(zones), 진행표(timeline), 보스, 사건.
// 과수원은 v0.12까지의 상수를 그대로 가리킨다(동작 불변). 코어는 이 상수들 대신 state.night·state.world를 읽는다.
// v0.33 마을을 잇는 길(설계 docs/design/afterlight-v033-road-and-bosses.md §1): 1단계로 모든 마을을 돈 뒤 2단계가 열린다.
// 다 만든 마을만 이 줄에 넣는다. 나중에 끼워 넣어도 저장은 그대로 이어진다(save.js stepUnlocked)
export const ROAD = Object.freeze(['orchard', 'shore']);
// 같은 단계에서 뒤 마을의 몹 체력에 곱하는 값(1~5단계. 보스는 같다). 마을이 하나 더 뒤면 늘어난 몫도 한 번 더 붙는다
// 갯마을(v0.34, 봇으로 잼): 2단계는 사람을 배로 실어 나르며 하트를 채우는 속도가 메뚜기와 돌풍을 앞질러, 그대로 두면 열여덟 판에 열일곱 판을 깼다.
// 5단계는 그만큼 자란 무기가 갯벌의 떼를 쉽게 치워 4단계보다 쉬웠다(4단계 41%, 5단계 49%)
export const ROAD_LATER = Object.freeze([1, 1.25, 1.04, 1, 1.08]);

export const NIGHTS = Object.freeze({
  // beats = 장면표(NIGHT_BEATS), acts = 3막(ACTS). 막이 없는 밤(시험용)은 판 내내 1막이다.
  orchard: Object.freeze({ id: 'orchard', name: '과수원 마을', short: '과수원', world: WORLD, zones: ZONES, timeline: TIMELINE, beats: NIGHT_BEATS, acts: ACTS, boss: 'beetle', events: Object.freeze(['market', 'grandkids']), teaser: Object.freeze({ place: '갯마을', line: '' }),
    // v0.31 손주 넷이 숨은 자리: 큰길 넷의 끝이 아니라 네 모퉁이 가까운 쪽(먼 끝 넷을 45초에 돌 수는 없다)
    kidSpots: Object.freeze([{ x: 790, y: 590 }, { x: 1250, y: 1040 }, { x: 820, y: 1640 }, { x: 350, y: 1150 }]),
    raidBox: Object.freeze({ x: 500, y: 700 }) }), // 등대로 기어오는 벌레는 맵 끝이 아니라 등대에서 이만큼 떨어진 네모의 가장자리에서 나온다(옛 맵 크기: 걸어오는 시간이 그대로)
  // v0.33 갯마을: 물때(tide.js)가 땅을 바꾼다. shells가 있는 밤만 물때가 돌고 배를 몬다. v0.34 시간표는 제 것이다(shoreTable.js). 배에 탄 채 바다에서 시작한다
  shore: Object.freeze({ id: 'shore', name: '갯마을', short: '갯마을', world: WORLD, zones: SHORE_ZONES, timeline: SHORE_TIMELINE, beats: SHORE_BEATS, acts: SHORE_ACTS, boss: 'imugi', events: Object.freeze(['boat', 'market', 'grandkids']), raids: SHORE_RAIDS, // 갯마을 첫 판은 이 마을에만 있는 배부터
    // v0.34 배로는 걸을 때의 두 배 가까이 데려온다(봇: 한 판에 150 → 280명). 그래서 목표도 크고, 하트가 차는 인원은 배 한 척(6명) · 두 척(12명)이다.
    // 그 뒤로도 배 한 척(healMore)에 하트 하나다
    goal: 150, heal: Object.freeze([3, 8, 12, 12, 0]), healMore: 6,
    shells: SHORE_SHELLS, lanternPosts: SHORE_LANTERNS, looks: SHORE_LOOKS, playerStart: Object.freeze({ x: 560, y: 1470 }),
    marketZone: 'south', slot80: 'neoul', // 장날은 밀물에도 안 잠기는 선착장 섬에서 열리고, 80초에는 뱃사공이 온다
    kidSpots: Object.freeze([{ x: 752, y: 470 }, { x: 1360, y: 1040 }, { x: 868, y: 1730 }, { x: 240, y: 1190 }]),
    raidBox: Object.freeze({ x: 500, y: 700 }) }),
});

// ── v0.20 깊은 밤(어려움, Core-N) ── 판 옵션 difficulty: 'normal' | 'deep'(createRun → state.difficulty). 첫 판(튜토리얼)은 언제나 보통.
// 해금(밤마다 첫 새벽)·따로 기록하는 랭크는 save.js(PM). 배율은 src/core/difficulty.js 한곳에서 읽는다. 수치는 봇 측정으로 맞춘 가정치.
export const DIFFICULTY = Object.freeze({
  ids: Object.freeze(['normal', 'deep']),
  deep: Object.freeze({
    name: '깊은 밤',
    enemyHp: 3.4, // v0.33: 2.9 → 3.4(4단계가 3.15로 올랐다). 옛: v0.32: 2.4 → 2.9(4단계가 2.6으로 올랐다. 잘 피하는 봇 scripts/sharp-bot.mjs로 맞췄다). 옛: v0.27(docs/qa/afterlight-v027-balance.md): 2.0 → 2.4. 다 키우면 5단계가 4단계보다 쉬웠다(좋은 봇 9/10). 2.8은 중간쯤 키운 봇이 0/7이라 벽이었다. 옛: v0.22 QA 2차(docs/qa/afterlight-v022-balance.md): 2.2 → 2.0(체력 곡선 ×1.25가 깊은 밤에도 곱해진다). 옛: 보통 적·우두머리 체력(나방 제외). v0.21 QA(docs/qa/afterlight-v021-balance.md): 1.4 → 2.2(끝 단계 깊은 밤 새벽 92~95% → 목표 60~80%)
    mothHp: 3.4, // v0.33: 2.9 → 3.4. 옛: v0.32: 2.4 → 2.9. 옛: v0.27: 2.0 → 2.4(위와 같은 까닭). 옛: v0.22 QA 2차(docs/qa/afterlight-v022-balance.md): 2.2 → 2.0. 옛: v0.21 QA(docs/qa/afterlight-v021-balance.md): 1.4 → 2.2. 나방 체력(따로 둔다: 나방은 가장 많아 한 방에 잡히는지가 캐릭터마다 크게 갈린다)
    enemySpeed: 1.14, // v0.32: 1.12 → 1.14. 옛: v0.21 QA(docs/qa/afterlight-v021-balance.md): 1.08 → 1.12. 보통 적·우두머리 걷는 속도(돌진·가시·부엉이 나르기 속도는 그대로)
    mothRate: 1.25, // 나방 생성량. v0.32: 1.5 → 1.25(나방이 많으면 경험치도 많아 오히려 쉬웠다). 옛: v0.21 QA(docs/qa/afterlight-v021-balance.md): 1.25 → 1.5
    gnawerExtra: 1, // 빛갉이 무리마다 +1
    bossHp: 3, // 보스·중간 보스 체력. v0.33: 2.8 → 3. 옛: v0.32: 2.2 → 2.8. 옛: v0.27: 2.0 → 2.2. 옛: v0.21 QA(docs/qa/afterlight-v021-balance.md): 1.3 → 2.0
    goalAdd: 15, // 구조 목표 +15(v0.21 10분 판, 옛 +10)
    // 캐릭터마다 다른 배율(위 값보다 먼저). 도담: 포탑 한 발(10)이 나방(10)을 한 방에 잡는 문턱과 「멈추면 뚝딱」(멈춰 서야 세운다)이
    // 나방 체력·적 속도에 특히 약하다(봇 30시드: 위 값 그대로면 도담 좋은 봇 0% → 이 값으로 40~53%. 피오 73~80%·다올 60~77%).
    // 도담(설치)은 깊은 밤에 나방 체력·속도 그대로, 빛갉이 추가 없음
    // v0.21 QA(docs/qa/afterlight-v021-balance.md): 도담 면제는 그대로 둔다(나방 체력 1.2·1.6로 바꿔 봤으나 50%·45%로 떨어져 되돌림)
    // v0.21 QA 3차(docs/qa/afterlight-v021-balance.md 3차 절): 3차 도담(토템·포탑 서로 지킴 등)은 끝+깊은 밤 100%(목표 60~80%).
    //   도담: 나방 체력·속도 면제를 없애고 빛갉이 추가 없음만 남긴다(20시드: 면제 그대로 100% · 빛갉이만 면제 75%(40시드) · 면제 없음 65%).
    //   다올: 적·나방 체력 2.2 → 2.8(20~40시드: 2.2 90% · 2.6 65~80% · 3.0 70%). 마지막 40시드: 피오 63% · 다올 75% · 도담 75%.
    // v0.22 QA 2차(docs/qa/afterlight-v022-balance.md): 다올 2.8 → 2.2(체력 곡선 ×1.25 뒤 2.5면 다올 깊은 밤 45%, 2.2면 75%(40시드))
    // v0.27: 다올 2.2 → 2.6(위와 같은 비율)
    byChar: Object.freeze({ dodam: Object.freeze({ gnawerExtra: 0 }), daol: Object.freeze({ enemyHp: 3.25, mothHp: 3.25 }) }),
  }),
});

// ── v0.27 스테이지 단계(설계 docs/design/afterlight-v027-embers.md §5) ── 판 옵션 step 1~5(createRun → state.step). 한 단계를 깨면 다음이 열린다.
// 단계마다 규칙이 하나씩 다르다(움직임은 stepRules.js). scale = 보통 밤에 곱하는 값(읽기는 difficulty.deepScale), 5단계는 옛 깊은 밤 자리(DIFFICULTY.deep).
// 글: name · rule(무엇이 새로 나오나, 한 줄) · penalty(내가 손해 보는 것, 한 줄. 오너 "뭔가의 패널티 그리고 컨셉등 단계마다 적용되어야") · mob(그 단계의 새 몹 id). shards = 판 끝 엽전 배율. 단계를 깨면 열리는 불씨 능력은 embers.js EMBER_LIST의 step
export const STAGE_STEPS = Object.freeze([
  Object.freeze({ n: 1, id: 'calm', healMin: 3, name: '맑은 밤', rule: '', penalty: '', mob: null, shards: 1, scale: null, goalAdd: 0 }),
  Object.freeze({ n: 2, id: 'wind', healMin: 5, name: '바람 부는 밤', rule: '메뚜기 떼가 나오고, 벌레들이 등대를 습격합니다', penalty: '돌풍이 불면 몸이 밀립니다', mob: 'hopper', shards: 1.3, goalAdd: 5,
    scale: Object.freeze({ enemyHp: 1.68, mothHp: 1.68, enemySpeed: 1.08, mothRate: 1, bossHp: 1.78 }) }),
  Object.freeze({ n: 3, id: 'star', healMin: 9, name: '별똥별 밤', rule: '떨어진 별을 벌레가 먹으면 별벌레가 됩니다', penalty: '별똥별에 맞으면 하트를 잃습니다', mob: 'starbug', shards: 1.6, goalAdd: 10,
    scale: Object.freeze({ enemyHp: 3, mothHp: 3, enemySpeed: 1.13, mothRate: 1, bossHp: 2.9 }) }),
  Object.freeze({ n: 4, id: 'dim', healMin: 10, name: '깜깜한 밤', rule: '어둠 속에서 박쥐 떼가 날아옵니다', penalty: '주변만 보이고, 등대 체력이 계속 줄어듭니다', mob: 'bat', shards: 2, goalAdd: 10,
    scale: Object.freeze({ enemyHp: 3.15, mothHp: 3.15, enemySpeed: 1.14, mothRate: 1.04, bossHp: 2.95 }) }),
  Object.freeze({ n: 5, id: 'moon', healMin: 0, name: '붉은 달 뜬 밤', rule: '보스가 처음부터 분노한 상태입니다', penalty: '등대에서 하트가 회복되지 않습니다', mob: null, shards: 2.5, goalAdd: 15, scale: null }),
]);
export const STEP_MAX = STAGE_STEPS.length;
// v0.27 불씨 능력을 얻은 만큼 밤도 세진다(능력 하나마다 더하는 비율, difficulty.deepScale에 곱한다). 불씨가 밝아질수록 벌레가 더 몰려온다는 이야기와도 맞다.
// 이것 없이는 좋은 봇이 단계와 성장에 상관없이 15판 중 14판을 이겼다(docs/qa/afterlight-v027-balance.md)
// 캐릭터마다 다르다(셋이 비슷한 비율로 새벽을 보게): 셋 다 0.18이면 피오 41% · 다올 92% · 도담 89%였고, 아래 값이면 81% · 71% · 67%(봇 126판)다
export const EMBER_NIGHT = Object.freeze({
  pio: Object.freeze({ enemyHp: 0.17, mothHp: 0.17, mothRate: 0.1, bossHp: 0.1 }),
  daol: Object.freeze({ enemyHp: 0.23, mothHp: 0.23, mothRate: 0.15, bossHp: 0.12 }),
  dodam: Object.freeze({ enemyHp: 0.26, mothHp: 0.26, mothRate: 0.17, bossHp: 0.13 }),
});
// v0.32 돌풍은 패널티가 된다: 26초마다 가끔 40으로 밀던 것을 더 자주(gap) · 더 세게(나 64, 걷는 속도의 3분의 1) 민다. 맞바람이면 그만큼 느려진다
export const STEP_WIND = Object.freeze({ first: 22, gap: Object.freeze([9, 14]), warn: 1.6, dur: 6, player: 64, moth: 120, heavy: 40 });
// 떨어진 자리의 빛 구슬(motes)은 하나만: 셋이던 때는 한 밤에 백오십 번쯤 떨어지는 별만으로 레벨이 4~5 높아, 3단계가 2단계보다 쉬웠다(v0.33에서 잼)
export const STEP_STAR = Object.freeze({ first: 18, gap: Object.freeze([7.5, 10.5]), warn: 1.45, r: 60, near: 90, far: 230, count: Object.freeze([2, 3, 4]), hit: 5, boss: 0.03, motes: 1, light: 2,
  // v0.32 떨어진 별 조각: life초 남는다. 내가 reach 안에 가면 주워서 둘레 burst의 벌레를 다치게 한다(나방 체력 × power). arm초가 지나면 벌레가 먹고 별벌레가 된다
  piece: Object.freeze({ life: 9, arm: 1.4, reach: 34, burst: 135, power: 6, eatR: 20, pull: 190, max: 6, motes: 4 }),
  bugs: Object.freeze([[0, 2], [200, 3]]) }); // 함께 살아 있는 별벌레 상한([시각, 수])
// v0.32 단계의 새 몹 떼(core/stepPacks.js). 첫 떼 first초, 그 뒤 every초마다(셋이 차례로 오는 5단계는 mixed초마다). counts = [시각, 마릿수], cap = 함께 살아 있는 상한
export const STEP_PACKS = Object.freeze({
  steps: Object.freeze({ wind: Object.freeze(['hopper']), dim: Object.freeze(['bat']), moon: Object.freeze(['hopper', 'bat', 'starbug']) }),
  first: 34,
  every: Object.freeze([16, 21]),
  mixed: Object.freeze([13, 17]),
  bossScale: 0.6, // 보스가 있는 동안의 마릿수
  hopper: Object.freeze({ counts: Object.freeze([[0, 6], [120, 8], [240, 11], [360, 14], [470, 17]]), cap: 34, out: 400 }),
  // 박쥐: cols줄로 gap 간격. warn초 동안 길을 보여 주고 out만큼 떨어진 곳에서 날아든다. 돌아설 때는 warnAgain초
  // crossAt(명목 시각)부터는 두 떼가 열십자로 엇갈려 온다(crossLag초 늦게, 저마다 crossScale배)
  bat: Object.freeze({ counts: Object.freeze([[0, 8], [120, 10], [240, 12], [360, 15], [470, 18]]), cap: 40, out: 560, cols: 4, gap: 30, warn: 1.3, warnAgain: 1.1, lead: 0.5, crossAt: 220, crossLag: 0.6, crossScale: 0.7 }),
  starbug: Object.freeze({ counts: Object.freeze([[0, 1], [240, 2]]), cap: 4 }),
});
// v0.33 보스 특기(core/bossSpecial.js, 설계 docs/design/afterlight-v033-road-and-bosses.md §2). 오너 메모 #12 "같은보스여도 단계별 패턴이 달라야하고"
// 1단계는 기본 공격만 한다. 2단계부터 byStep에서 그 단계의 특기 하나를 쓴다: 나타나서 first초 뒤에 처음, 그 뒤로 every초마다.
// 앞 단계의 특기는 이어지지 않는다. 5단계만 제 특기와 앞 단계 셋을 번갈아 쓴다. 예고는 모두 0.89초 이상이다(시험 v033-boss).
export const BOSS_SPECIAL = Object.freeze({
  first: 2.2,
  every: 9.5,
  // 폰 화면은 가로 440 × 세로 888이고 늘 내가 가운데다: 옆으로 220만 떨어져도 보스가 안 보인다. 안 보이는 보스가 특기를 쓰면 누가 하는 일인지 모른다
  // (고치기 전에는 셋 중 하나가 화면 밖에서 시작했고, 싸우는 동안 보스가 보이는 시간이 60%였다)
  seen: Object.freeze([200, 350]), // 나와 가로 · 세로로 이 안에 있을 때만 특기와 서서 하는 기본 공격을 시작한다(구르기 · 돌진 · 지나가기는 멀어도 한다)
  rush: 240, // 화면 밖이면 이 속도로 달려와 모습을 보인다(내 걸음은 185: 190이면 곧장 달아나는 나를 끝내 못 따라잡았다). 화면에 들어오면 제 걸음으로 돌아온다
  rest: 0.95, // 특기가 끝난 뒤 숨 고르는 시간(때릴 틈)
  byStep: Object.freeze({
    kingBurr: Object.freeze(['rolls', 'burrRain', 'shadows', 'thorns']),
    queenSpider: Object.freeze(['swing', 'eggs', 'pounce', 'jail']),
    beetle: Object.freeze(['wings', 'starRows', 'fireRun', 'quake']),
    kingCrab: Object.freeze(['sweep', 'foam', 'burrow', 'hurl']),
    kingOcto: Object.freeze(['clock', 'ambush', 'inkstorm', 'whirl']),
    imugi: Object.freeze(['wrap', 'thunder', 'spouts', 'beams']),
  }),
  // ── 왕밤송이 ──
  rolls: Object.freeze({ count: 3, telegraph: 0.85 }), // 세 번 이어 구르기: 둘째부터의 예고(초)
  burrRain: Object.freeze({ charge: 0.6, waves: 3, gap: 1.15, count: 3, warn: 1.2, r: 36, near: Object.freeze([120, 210]), spines: 4, speed: 150, life: 1.15 }), // 밤송이 비: 떨어진 자리에서 가시가 네 갈래로 튄다
  shadows: Object.freeze({ volleys: 2, telegraph: 1.25, again: 1.05, half: 42, from: 250, len: 540, run: 1.05 }), // 그림자 구르기: 저까지 셋이 세 방향에서
  thorns: Object.freeze({ rings: 3, gap: 0.62, count: 16 }), // 세 겹 가시: 고리마다 반 칸씩 어긋난다
  // ── 왕거미 ──
  swing: Object.freeze({ times: 2, warn: 1.2, again: 1.0, R: 360, sweep: 0.86, half: 46, run: 0.95, high: 150, low: 12 }), // 그네 타기
  eggs: Object.freeze({ count: 3, max: 6, r: 118, brood: 4 }), // 한 번에 낳는 알, 함께 있는 상한, 낳는 거리, 알 하나에서 나오는 새끼
  pounce: Object.freeze({ long: 3, hops: 3, crouch: 0.42, again: 0.16, air: 0.8, rise: 0.22, track: 300, drop: 0.92, r: 84, web: 62, webLife: 4.5 }), // 천장에서 덮치기(반쯤 다치기 전에는 한 번 적게: 숨어 있는 동안은 때릴 수 없다): 내려앉은 자리에 거미줄이 남는다
  jail: Object.freeze({ casts: 3, first: 0.3, gap: 0.95, warn: 1.0, spokes: 3, len: 250, half: 7, ring: 138 }), // 거미줄 감옥: 살 셋(여섯 갈래)과 그 사이를 잇는 줄
  // ── 장수풍뎅이 ──
  wings: Object.freeze({ warn: 1.05, blow: 3.1, push: 52, every: 1, lock: 0.5, blades: 3, spread: 0.54, speed: 195, r: 11, life: 2.8 }), // 날갯바람: 밀어내며 바람 칼날을 날린다
  starRows: Object.freeze({ call: 0.45, marches: 2, gap: 2.1, rows: 3, apart: 142, count: 7, step: 78, lag: 0.16, warn: 1.1, r: 39 }), // 별똥별 줄: 셋이 나란히 걸어온다. 두 번째는 옆에서
  fireRun: Object.freeze({ charges: 3, every: 44, r: 27, life: 5, lag: 0.25 }), // 불길 돌진: 세 번 이어 달리고 every마다 불이 남는다
  quake: Object.freeze({ warn: 1.15, slams: 3, gap: 0.95, r0: 74, r1: 520, speed: 205, band: 26, gaps: 3, gapHalf: 0.47, turn: Object.freeze([0.55, 0.95]) }), // 뿔로 땅 치기
  // ── 왕집게(shoreSpecial.js) ──
  sweep: Object.freeze({ casts: 4, warn: 1.05, gap: 0.95, off: 0.92, half: 1.17, r0: 20, r1: 285, last: Object.freeze({ half: 1.95, r1: 260, warn: 1.35 }) }), // 집게 휘두르기: 왼쪽 · 오른쪽을 번갈아 쓸고, 마지막은 앞쪽을 다 쓴다(뒤가 비어 있다)
  foam: Object.freeze({ long: 2, charge: 0.7, rows: 4, gap: 1.4, count: 8, step: 60, hole: 2, r: 25, speed: 108, warn: 0.75, life: 5.4 }), // 거품 담장: 거품이 줄지어 흘러온다. 빈 데로 지나간다
  burrow: Object.freeze({ long: 3, hops: 3, crouch: 0.5, again: 0.2, air: 1.0, rise: 0.3, track: 230, drop: 0.95, r: 98, web: 0, webLife: 0, under: true }), // 모래 속으로: 파고들어 발밑에서 솟는다
  hurl: Object.freeze({ long: 1.5, throws: 2, warn: 1.25, again: 1.0, past: 36, min: 230, max: 470, wide: Object.freeze([104, 150]), half: 32, run: 1.75 }), // 집게 던지기: 던진 집게가 크게 돌아 되돌아온다
  // ── 왕문어 ──
  clock: Object.freeze({ cones: 8, warn: 1.15, gap: 0.34, half: 0.42, r0: 40, r1: 350, behind: 1.75 }), // 다리 휩쓸기: 시곗바늘처럼 한 바퀴. 이미 쓸고 간 자리로 넘어간다
  ambush: Object.freeze({ long: 3, hops: 3, fade: 0.6, warn: 1.15, stay: 0.6, arms: 4, len: 330, half: 26, r: 80 }), // 위장 습격: 사라졌다가 발밑에서 솟으며 네 방향을 친다
  inkstorm: Object.freeze({ charge: 0.65, dark: 6.2, waves: 3, gap: 1.75, first: 86, step: 78, count: 7, lag: 0.1, warn: 1.0, r: 43, fan: Object.freeze([1, 2, 3]), spread: 0.62 }), // 먹물 어둠: 화면이 먹물에 가려지고 다리가 땅을 뚫으며 달려온다
  whirl: Object.freeze({ long: 2.5, warn: 1.25, run: 5.4, spin: 0.6, arms: 3, r0: 40, len: 420, half: 23, pull: 58 }), // 소용돌이: 끌어당기며 다리 셋이 돈다
  // ── 이무기 ──
  wrap: Object.freeze({ long: 4, rings: 2, warn: 1.15, again: 0.9, r0: 285, r1: 66, speed: -76, band: 44, gap: 0.52, turn: 0.34, crush: 78 }), // 몸으로 에워싸기: 좁아지는 고리. 머리와 꼬리 사이로 빠져나간다
  thunder: Object.freeze({ call: 0.75, volleys: 3, gap: 1.95, chain: 4, lag: 0.32, warn: 1.0, r: 46, lead: 0.4 }), // 번개: 가는 쪽을 따라온다
  spouts: Object.freeze({ call: 0.6, count: 3, warn: 1.15, life: 7.5, speed: 88, r: 34, seek: 0.85, from: 250 }), // 물기둥: 셋이 나를 따라 떠돈다
  beams: Object.freeze({ long: 1.5, call: 0.6, volleys: 4, gap: 1.4, warn: 1.1, apart: 132, count: 5, len: 1200, half: 20 }), // 여의주 빛줄기: 가로 · 세로 · 빗금 · 격자
  title: Object.freeze({ 2: '푸른', 3: '별빛', 4: '검은', 5: '붉은' }), // 단계마다 붙는 이름. 몸 빛깔도 같다(render/bossArt.js BA_SKINS)
  duo: Object.freeze({ from: 5, hp: 0.4 }), // 장수풍뎅이가 반쯤 다치면 왕밤송이가 함께 나온다(체력은 보통 왕밤송이의 hp배. 특기는 쓰지 않는다)
});
// ── v0.33 갯마을의 보스(shoreBoss.js 왕집게 · 왕문어, imugi.js 이무기). 단계마다 다른 특기는 위 BOSS_SPECIAL ──
// 자리가 굳은 예고는 모두 0.9초 이상이다. 왕집게는 물마루에 휘청이고, 왕문어와 이무기는 물이 빠질 때 갯벌에 얹힌다(TIDE.boss)
export const SHORE_BOSS = Object.freeze({
  kingCrab: Object.freeze({
    enterTime: 1.2, spawnDistance: 320, awayFromLighthouse: 180, keep: 165, phase2At: 0.5, mothScale: 0.5,
    circle: 0.95, turnEvery: Object.freeze([2.2, 3.6]), // 나를 가운데 두고 옆걸음으로 돈다(걷는 속도의 배율, 방향을 바꾸는 간격)
    slamEvery: 4.4, slamFirst: 2.0, slamWarn: 1.0, slamAgain: 0.9, slamR: 86, slamReach: 270, stuck: 1.15, // 집게 내려치기: 치고 나면 집게가 박힌다(때릴 틈)
    dashEvery: 8.5, dashFirst: 5, dashWarn: 1.15, dashRange: 470, dashLen: 500, dashRun: 2.1, dashHalf: 60, recover: 0.8, // 옆걸음 돌진: 끝까지 갔다가 되돌아온다
  }),
  kingOcto: Object.freeze({
    enterTime: 1.2, spawnDistance: 320, awayFromLighthouse: 180, keep: 175, phase2At: 0.5, mothScale: 0.5,
    riseEvery: 6.8, riseFirst: 2.2, riseWarn: 1.0, riseR: 42, riseCount: 3, riseCount2: 5, riseNear: Object.freeze([100, 175]), // 솟는 다리: 땅에서 다리가 솟고
    slapAfter: 0.35, slapWarn: 1.05, slapLen: 235, slapHalf: 19, // 솟은 다리가 나를 겨눠 쓰러진다
    fanEvery: 9, fanFirst: 5.5, fanWarn: 1.05, fanArms: 3, fanSpread: 0.5, fanLen: 430, fanHalf: 27, fanAgain: 0.95, recover: 0.8, // 다리 내려치기: 몸에서 부채꼴로(반쯤 다치면 사이사이로 한 번 더)
  }),
});
export const IMUGI = Object.freeze({
  hp: 12500, keep: 180, speed: 54, swim: 1.3, // 물이 찬 동안은 빠르다. 장수풍뎅이와 같은 체력(봇: 지나간 뒤 가까이 솟아 얹히게 하고 나서 9500이면 40~52초로 너무 짧았다)
  passEvery: 8, passFirst: 3.2, sink: 0.55, passWarn: 1.2, passAgain: 1.0, passFrom: 400, passLen: 820, passRun: 1.05, half: 50, tail: 400, // 긴 몸으로 지나가기: 잠수 → 띠 예고 → 머리부터 꼬리까지 지나간다
  spitEvery: 5.6, spitFirst: 5.5, spitWarn: 0.95, spitGap: 0.62, spitCount: 5, spitSpread: 0.3, spitWaves: 1, spitWaves2: 3, spitSpeed: 195, spitR: 12, spitLife: 2.8, // 물대포: 부채꼴 물덩이
  near: 180, far: 290, chase: 2.5, beach: 2.4, recover: 0.9, stunTime: 3, // 지나간 뒤 솟는 거리, 이보다 멀면 chase초 뒤 다시 지나와 따라잡는다, 마른 땅에 솟아 얹힌 시간, 물이 빠질 때 얹힌 시간
});
// 막 보스 여섯: last = 마지막 보스(state.boss), 나머지는 중간 보스(적 목록 안의 특별한 적)
export const BOSSES = Object.freeze({
  kingBurr: Object.freeze({ night: 'orchard', act: 1 }), queenSpider: Object.freeze({ night: 'orchard', act: 2 }), beetle: Object.freeze({ night: 'orchard', act: 3, last: true }),
  kingCrab: Object.freeze({ night: 'shore', act: 1 }), kingOcto: Object.freeze({ night: 'shore', act: 2 }), imugi: Object.freeze({ night: 'shore', act: 3, last: true }),
});
// v0.31 등대 습격(raid.js, 오너 테스트 #10): from단계부터 판마다 세 번. at = 명목 시각(보스 170 · 400 · 540과 판 중 사건 250~305를 피한다)
// counts = 단계(2단계부터)마다 세 번의 마릿수, sides = 몰려오는 방향 수(moreFrom단계부터 하나 더), bigs = 큰 벌레 수, gold = 보상이 황금 상자인가
// gnaw = 한 마리가 1초에 갉는 등대 체력. 등대 체력 30에서 첫 습격을 통째로 놔두면 약 25초 만에 꺼진다(보통 등대벌레는 1초에 0.3)
export const RAID = Object.freeze({
  from: 2,
  at: Object.freeze([100, 326, 488]),
  warn: 6,
  late: 40,
  rest: 8,
  out: 560,
  row: 3,
  gap: 32,
  speed: 1.7,
  gnaw: 0.2,
  heal: 5,
  counts: Object.freeze([Object.freeze([6, 9, 12]), Object.freeze([8, 12, 15]), Object.freeze([7, 11, 14]), Object.freeze([10, 15, 20])]),
  sides: Object.freeze([1, 1, 2]),
  moreFrom: 5,
  bigs: Object.freeze([0, 1, 2]),
  big: Object.freeze({ hp: 6, size: 1.6, gnaw: 3, speed: 0.85 }),
  gold: Object.freeze([false, false, true]), // v0.32 황금 상자 둘 → 하나(습격이 있는 2단계가 오히려 쉬웠다: 오너 테스트 #11)
});
export const STEP_DIM = Object.freeze({ drain: 0.15, floor: 0.12, warnAt: 0.4, crowd: 0.4 });

// ── 핵심 재미 실험: A 빛실 올가미(thread) · B 불씨 심지(graze). docs/design/afterlight-v015-verb-first.md ──
// 같은 과수원·같은 적에서 엄지 동작만 다르게 해 오너가 비교한다. 수치는 모두 가정치다.
// v0.15(2026-12-02 오너 테스트 뒤): v0.14는 자동 사격이 그대로라 새 동작이 "안 써도 되는 덧붙임"이었다(A 고리 1번, B 떼기 0번).
// 그래서 v0.15는 자동 사격을 껐다. 오너 v0.15 테스트(2026-12-03): "아예 미사일 쏘는 기능이 없네", "몹 잡기도 너무 힘들다"(36초·64초에 쓰러짐).
// v0.16: 자동 사격은 기본 판 그대로 되살리고, 엄지 동작은 그 위의 "큰 한 방"이다. 연습·설명 카드·미리 보기로 쓰는 법은 확실히 알린다.
export const EXPERIMENT = Object.freeze({
  ids: Object.freeze(['thread', 'graze', 'weaver', 'builder']),
  // v0.17 새 캐릭터 다올(weaver): 총을 쏘지 않는다(장판 캐릭터). 오너 v0.16: "탄막이 기존처럼 나오면 달라지는 게 없다 →
  // 캐릭터 특성으로 탄막 대신 장판딜 위주 캐릭". 빛실(thread) 규칙 위에 빛실 화상·기본 장판을 얹는다(WEAVER).
  noFire: Object.freeze(['weaver', 'builder']), // v0.18 도담(builder)도 직접 쏘지 않는다(설치물이 싸운다)
  autoFire: true, // v0.16: 자동 사격 되살림(v0.15 false는 오너에게 "사격이 없어 잡기 너무 힘들다")
  excludeCards: Object.freeze([]), // (v0.15는 사격 카드를 뺐다. 사격이 돌아와 모두 나온다)
  excludeGold: Object.freeze([]),
  // 사격이 없는 실험(다올)은 사격·자동 피해 카드와 그 진화가 나오지 않는다
  noFireCards: Object.freeze(['split', 'tailLantern']),
  noFireGold: Object.freeze(['evo:split', 'evo:tailLantern']),
  mothsImmuneToShots: false, // (v0.14 규칙. 사격이 없어 쓰지 않는다)
  shotDamageScale: 1,
  villagerDamageScale: 1,
  mothRateScale: 1.3, // 실험 판 나방 출현 배율. v0.16: 사격 + 탄막 폭주로 봇 클리어 100% → 고리·심지가 감쌀 무리를 늘린다(1.8에서도 봇 94~100%)
  // 실험별로 다르게. 다올(사격 없음)은 기본 판과 같은 나방(탐침: 0.85이면 고리 봇 100% · 안 감는 봇 93%).
  // v0.19 QA: 도담 1.0 → 0.9. 보스전이 길어지자 도담 좋은 봇이 피오·다올보다 20%p 넘게 낮았다(설치는 화면 밖 나방 떼에 늦다)
  mothRateByExp: Object.freeze({ weaver: 1.0, builder: 0.9 }),
  // 연습 무리 다음, 새 동작을 실전에서 쓰게: 9초·24초에 피오 근처로 나방 떼(느리게)
  opening: Object.freeze([Object.freeze({ at: 9, count: 10 }), Object.freeze({ at: 24, count: 12 })]),
  openingDistance: 230,
  openingSpeed: 0.75,
  openingShotImmune: 0,
  // 연습 무리: 1.2초에 피오 옆에 조는 나방(움직이지 않고 닿아도 아프지 않다). 따라 할 모양이 보이고, 해 보면 한꺼번에 터진다.
  practice: Object.freeze({
    at: 1.2,
    timeout: 16, // 이때까지 다 못 잡으면 남은 나방이 깨어난다
    distance: 150,
    ring: Object.freeze({ count: 8, r: 22, guideR: 64 }), // A: 가운데 1 + 둘레 7, 점선 원 반지름 64(둘레 402 < 기본 실 420)
    corridor: Object.freeze({ perRow: 4, gap: 56, spacing: 30 }), // B: 2줄 × 4마리 통로(줄 사이 56)
    grazeGain: 8, // B: 연습 나방 스침 불씨(초당 상한 없음)
    slowScale: 0.5, // B: 연습 중 불씨가 준비되면 시간이 느려지고 "손을 떼세요!"
    slowMax: 2, // 게임 시간 2초(실제 4초)
  }),
  xformLevels: Object.freeze([3, 6]), // 이 레벨에 처음 오를 때 변신 카드가 나온다
  goldK: 12, // (예전 값, 아래 동사별 값을 쓴다)
  dazzlingK: 25,
  // 새 동작 금빛: 한 번에 쓰러뜨린 수(보스 6)
  loopGold: 12, // v0.19 QA 8 → 12: 다올 시작 나방 떼(9·24초) 고리마다 금빛 창이 열려 판당 12.6번(30초 안 진화·심지) → 7.5번
  loopDazzling: 20,
  releaseGold: 20,
  releaseDazzling: 36,
  killsPerLight: 4, // 새 동작으로 쓰러뜨린 적 4마리마다 빛 1(등대 보너스와 같은 비율)
  introAt: 8, // 첫 안내 시각
});

export const THREAD = Object.freeze({
  // v0.16: 실은 길이가 아니라 시간으로 남는다(최근 5초 + 줄 1명마다 0.1초(최대 +1.2) + 긴 빛실 단계마다 1.5초).
  // 오너 v0.15: "원 그리는 지속시간도 짧고" — 실 420(2.4초 걷기)으로는 사람 손 속도의 원이 닫히기 전에 꼬리가 사라졌다(연습 실패).
  lifetime: 5,
  lifetimePerVillager: 0.1,
  lifetimeVillagerMax: 1.2,
  lifetimePerLevel: 1.5, // 긴 빛실 카드 단계마다
  hardCap: 1400, // 실 길이 상한(넉백 등으로 빨리 움직여도 계산량이 늘지 않게)
  maxBase: 420, // (v0.15 길이 상한. 지금은 쓰지 않는다)
  perVillager: 30,
  maxCap: 900,
  longPerLevel: 120,
  step: 6, // 실 점 간격
  closeDist: 24, // 이 안이면 닫힘
  snapDist: 40, // 이 안이고 그쪽으로 가고 있으면 자동으로 붙여 닫는다
  snapDot: 0.3,
  skipRecent: 40, // 머리에서 실을 따라 40 안쪽은 닫힘(교차·붙임)에 쓰지 않는다
  nearDist: 90, // 미리 보기가 시작되는 거리
  minLength: 150,
  minArea: 1600, // 반지름 약 23 원
  previewEvery: 0.066, // 미리 보기 계산 간격(초)
  previewPolyMax: 32,
  // 나방은 빛실의 빛에 끌린다: 실이 이만큼 길면, 실 가운데(점들의 무게중심)로 모인다. 원을 그리면 떼가 원 안으로 들어온다.
  lureMinLength: 120,
  lureRange: 320,
  lurePlayerRange: 36, // 피오가 이만큼 가까우면 피오를 쫓는다(v0.15: 70이면 반지름 60 원 안의 나방이 모두 피오를 쫓아 감기가 곧 피격이었다)
  captureMargin: 36, // 고리 경계 바깥 36 안의 적도 함께 터진다(v0.16: 사격이 안쪽을 먼저 비워 고리의 85%가 빈 채로 닫혔다. v0.15 12)
  cooldown: 0.35,
  damageBase: 50, // 나방(10)·꼬리물이(40)는 한 방, 재덩이(120)는 2~3번
  damagePerVillager: 8,
  sharpPerLevel: 0.5, // 날선 빛실 카드 단계마다 피해 +50%
  chainStep: 0.1, // 6초 안 연속 고리마다 피해 +10%(최대 +50%)
  chainMultMax: 1.5,
  chainWindow: 6,
  chainMax: 8,
  killsPerChargeSecond: 6, // 고리로 쓰러뜨린 적 6마리마다 등대 충전 1초
  hitStop: 0.06,
  polyMax: 64, // 사건에 싣는 다각형 점 수 상한
  ember: Object.freeze({ duration: 8, dps: 30, slow: 0.5, max: 3 }),
  pull: Object.freeze({ duration: 0.6, speed: 140, damageScale: 1.2 }),
  spiral: Object.freeze({ window: 3.5, rays: 6, length: 280, width: 36, damageScale: 1.2, sweepGap: 0.4 }),
  // v0.19 QA: 피해 ×2 → ×1.5, 기절 3 → 2초. 다올 봇이 보스를 쉬지 않고 감아 기절이 거의 끊기지 않았다(보스전 13초)
  bossWrap: Object.freeze({ damageScale: 1.5, window: 6, count: 2, stun: 2 }),
  guideUntil: 60, // (v0.14 값)
  guideIdle: 12, // 연습 뒤 이만큼 고리를 못 닫았으면 점선 원 안내
  // v0.15 빛실 엉킴: 실에 닿은 나방은 실에 엉겨 거의 못 움직인다(실이 덫이자 울타리). 자동 사격이 없어도 쫓아오는 나방이
  // 피오 뒤의 실에 먼저 걸리고, 걸린 나방은 고리 경계(captureMargin)에 들어 함께 잡힌다.
  tangle: Object.freeze({ range: 10, hold: 0.25, slow: 0.12 }),
  closeInvuln: 1.0, // 고리를 닫는 순간 1초 무적(v0.15: 사격이 없어 0.6이면 닫자마자 맞았다)
  // v0.15 빛실 방패: 실이 이만큼 길면 맞을 때 하트 대신 실이 끊어진다(B 불씨 방패와 짝. 그리던 고리가 판돈이다)
  // QA(30시드): 240이면 걷기만 해도 1.4초에 켜져 고리 안 쓰는 봇이 43% 클리어. 420(기본 실 전체)이면 7%, 고리 봇 83%
  shieldAt: Infinity, // v0.16: 끔(사격이 돌아와 방패가 필요 없다. v0.15 값 420)
});

export const HEAT = Object.freeze({
  band: 24, // 스침 띠: 접촉 거리 바깥 24 안(v0.14 18: 사람 손에는 좁았다)
  bandPouch: 30,
  minSpeed: 80,
  perEnemyCd: 0.5,
  maxPerSecond: 36,
  max: 100,
  ready: 25,
  big: 60,
  gain: Object.freeze({ moth: 5, biter: 12, biterDash: 25, lumpSlam: 30 }),
  killGain: 3, // v0.16: 피오 곁에서 사격으로 쓰러진 적 하나마다(준비 25까지 사람 손 기준 약 5~8초)
  killRange: 110,
  fastPerLevel: 0.4, // 센 불씨 카드 단계마다 스침 불씨 +40%
  lumpBand: Object.freeze([88, 104]), // 내려찍기 피격 반경(87.2) 바깥
  decayDelay: 2.5,
  decayDelayPouch: 4,
  decayRate: 12,
  // 심지: 지나온 길. 떼면 피오 쪽부터 꼬리 쪽으로 24마다 터진다.
  fuse: Object.freeze({ base: 220, perVillager: 25, cap: 520, longPerLevel: 120, step: 6, blastSpacing: 24 }),
  waveGap: 0.025,
  radiusBase: 34,
  radiusPerHeat: 0.3,
  damageBase: 30,
  damagePerHeat: 0.6,
  hintDelay: 0, // 준비되면 바로 "손을 떼면 펑!"(v0.15 2.5초: 오너 "언제 터지는지 모르겠다")
  autoAt: 100, // 불씨가 가득 차면 손을 안 떼도 저절로 터진다(v0.16)
  fizzleTipGap: 8, // 준비 전에 손을 떼면 "불씨가 더 모여야 터져요"(이 간격으로 한 번)
  holdMs: 150, // 이만큼 넘게 누른 뒤 떼야 떼기(짧은 탭은 무시)
  invuln: 1.0,
  hitStop: 0.12,
  bigHitStop: 0.18,
  bossStun: 1,
  // 보스는 떼기 한 번에 한 번만 맞는다. QA(30시드): ×1이면 보스전 중앙 262초(A는 34초), ×3이면 116초·클리어 93%
  bossDamageScale: 3,
  carryScale: 0.5, // 들고 가기: 등대 폭발 × (1 + 열기/100 × 0.5)
  shieldAt: 25, // 열기 25 이상이면 맞을 때 하트 대신 열기가 흩어진다(방패)
  carryGoldNDrop: 2,
  chain: Object.freeze({ delay: 0.3, radius: 40, damage: 25, generations: 2 }),
  lane: Object.freeze({ duration: 3, radius: 30, damage: 15, interval: 0.5 }),
});

// v0.16 탄막 폭주: 엄지 동작이 자동 사격을 키운다(사격과 다투지 않는다). 원을 닫거나(A) 불씨를 터뜨리면(B) 몇 초 동안
// 피오 사격 ×2 + 양옆 두 발, 줄 주민 사격 ×2. 오너 v0.14 "탄막만 줄어든 느낌" · v0.15 "미사일 쏘는 기능이 없네" → 탄막이 이 게임의 손맛이다.
// v0.16 봇 탐침: 자동 사격만 되살리면 고리 처치가 전체의 3~12%뿐(사격이 먼저 잡는다) → 동작의 보상을 "더 많은 탄"으로 준다.
export const OVERDRIVE = Object.freeze({
  fireMult: 2, // 피오 초당 발사 ×2
  sideShots: Object.freeze([-0.22, 0.22]), // 양옆에 더 쏘는 각도(라디안)
  villagerMult: 2, // 줄 주민 발사 간격 ÷2
  max: 8, // 남은 시간 상한(초)
  loop: 3, // A: 적을 1마리 이상 감은 고리
  loopEmpty: 1, // A: 빈 고리
  loopGold: 5, // A: 금빛 올가미(쓰러뜨린 수 8 이상)
  releaseBase: 2, // B: 떼기 = 2 + 열기/25초(25 → 3초, 100 → 6초)
  releasePerHeat: 1 / 25,
  practice: 4, // 연습 성공: 첫 맛보기
});

// v0.17 다올(장판 캐릭터). 빛실은 THREAD 규칙(5초 수명·교차 닫힘·미리 보기·엉킴)을 그대로 쓰고 아래를 더한다.
// ① 빛실 화상: 실에 닿은 적은 종류와 상관없이 초당 피해(실이 곧 얇은 장판) ② 기본 장판: 닫은 고리 안이 몇 초 동안 불타는 장판
// ③ 사격 없음(피오·줄 주민 모두). 줄 주민은 장판을 뜨겁게 하고 실을 늘린다. 수치는 모두 가정치(QA 봇 조정).
export const WEAVER = Object.freeze({
  speedScale: 1.08, // 감고 다니는 캐릭터라 조금 빠르게(175 → 189)
  trailDps: 21, // 빛실에 닿은 적이 초당 받는 피해(나방 체력 10 → 약 0.6초). v0.21 QA(docs/qa/afterlight-v021-balance.md): 24 → 21(다올 성장 0 새벽 25~30% → 10%)
  trailRange: 12, // 실 점에서 이 거리 + 적 반지름/2 안이면 닿음
  trailPerLevel: 0.5, // 타는 빛실 카드 단계마다 +50%
  fieldTime: 6, // 장판 지속(초)
  fieldTimePerLevel: 2, // 오래 타는 장판 카드 단계마다
  fieldDps: 27, // 장판 안 적이 초당 받는 피해. v0.21 QA(docs/qa/afterlight-v021-balance.md): 30 → 27
  fieldPowerPerLevel: 0.4, // 뜨거운 장판 카드 단계마다 +40%
  fieldPerVillager: 0.06, // 줄 1명마다 장판 피해 +6%(최대 +60%)
  fieldVillagerMax: 0.6,
  // v0.19 용감한 주민(brave 1·2단계): 줄 1명마다 장판 피해 +9%/+12%(최대도 같은 비율로 +90%/+120%)
  braveFieldPerVillager: Object.freeze([0.09, 0.12]),
  braveFieldVillagerMax: Object.freeze([0.9, 1.2]),
  fieldSlow: 0.5, // 장판 안 적 이동 ×0.5
  fieldMax: 3, // 동시에 깔 수 있는 장판 수
  fieldCountPerLevel: 1, // 겹 장판 카드 단계마다
  trailBossScale: 0.5,
  fieldBossScale: 1.0, // 장판 안 보스: 초당 피해 × 1.0(껍질 무시). v0.19 QA 1.5 → 1.0(다올 보스전이 다른 캐릭터의 1/4)
  shieldAt: Infinity, // 빛실 방패(실이 이만큼 길면 맞을 때 하트 대신 실이 끊어진다). 탐침: 600이어도 효과 미미 → 끔
  // v0.33 실과 장판은 날아오는 탄(가시 · 진주 · 물)을 막는다. 머리에서 이만큼 지난 실부터: 앞에서 오는 탄은 피해야 하고, 뒤에서 오는 탄은 실이 막는다
  catchFrom: 34,
});
// 나방이 몸에 붙지 못하게 밀어내는 캐릭터(멀리서 쏘지 않는 둘): 몸에서 radius 안에 들어온 나방을 초당 speed로 민다.
// v0.33 다올 34 · 140 → 46 · 185, 도담도 함께. 피오처럼 앞을 쓸지 못해 하트를 두 배로 잃었다(봇 25판씩: 피오 6.4 · 다올 11.8 · 도담 11.5개).
// 도담은 이 자리에 멈춘 나방이 망치에 닿는다. 결과는 docs/qa/afterlight-v033-balance.md
export const MOTH_PUSH = Object.freeze({ radius: 46, speed: 185, heroes: Object.freeze(['weaver', 'builder']) });

// ── v0.18 캐릭터와 무기: 피오(탄막, 실험 없음) · 다올(장판, weaver) · 도담(설치, builder). docs/design/afterlight-v018-roster.md ──
// 캐릭터 = 싸우는 방식, 무기 = 그 방식 안의 다양화. 새 무기는 레벨업 카드로 얻고 1~3단계로 오른다. 수치는 모두 가정치(QA 봇 조정).
export const CHARACTERS = Object.freeze({
  pio: Object.freeze({ id: 'pio', name: '피오', style: '탄막', experiment: null }),
  daol: Object.freeze({ id: 'daol', name: '다올', style: '장판', experiment: 'weaver' }),
  dodam: Object.freeze({ id: 'dodam', name: '도담', style: '설치', experiment: 'builder' }),
});

// v0.21(Core-W) 무기 5단계: 아래 단계 배열은 [1, 2, 3, 4, 5]단계 값이다. 1~3단계는 v0.20 그대로 두고, 4~5단계는 10분 판 후반용으로
// 눈에 보이는 것(개수·크기·덧붙는 효과)을 올린다. 진화 조건은 5단계 + 짝 장비(items.readyEvolutions). 설계: afterlight-v021-growth.md §4
export const PIO_WEAPONS = Object.freeze({
  // v0.21 빛탄(시작 무기) 단계표. 1~3단계는 combat.js에 박혀 있던 값 그대로(한 줄기 → 3갈래 → 5갈래, 갈래면 한 발 ×0.7).
  // 4단계 7갈래, 5단계 굵은 빛탄(반지름 7, 한 발 ×0.9). spread = 갈래 각도(라디안), damageScale = PLAYER.shotDamage에 곱하는 값
  split: Object.freeze({
    spread: Object.freeze([
      Object.freeze([0]),
      Object.freeze([-0.2, 0, 0.2]),
      Object.freeze([-0.38, -0.19, 0, 0.19, 0.38]),
      Object.freeze([-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45]),
      Object.freeze([-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45]),
    ]),
    damageScale: Object.freeze([1, 0.7, 0.7, 0.7, 0.9]),
    r: Object.freeze([5, 5, 5, 5, 7]),
  }),
  // 반딧불: 적을 쫓아가는 유도탄
  firefly: Object.freeze({
    // QA(30시드): 3단계 피해 16은 90~180초 나방(체력 15)을 한 방에 잡아 3단계 몫이 45%로 튀었다 → 14(38%)
    // v0.21 4단계 5마리, 5단계 6마리 · 두 번 꿰뚫음
    // v0.21 QA(docs/qa/afterlight-v021-balance.md): 피해 [12,12,14,14,16] → [10,10,12,12,14](피오 성장 0 처치의 60%가 반딧불)
    interval: [1.4, 1.2, 1.2, 1.1, 1.0], count: [2, 3, 4, 5, 6], damage: [10, 10, 12, 12, 14], pierce: [0, 0, 1, 1, 2],
    speed: 230, turn: 7, life: 2.2, seek: 340, r: 5,
  }),
  // 회전 등불: 피오 둘레를 도는 등불
  orbit: Object.freeze({
    // QA: 1단계 몫이 2%로 거의 일하지 않았다 → 반지름·피해·회전을 함께 올려 몫 9/15/31%(3단계에서 빛탄·반딧불과 비슷)
    // v0.21 4단계 5개 · 더 넓게, 5단계 커다란 등불(닿는 반지름 hitR 18). 등불 6개는 진화(해무리) 몫으로 남긴다
    // v0.22 QA 2차(docs/qa/afterlight-v022-balance.md): 피해 [16,16,20,22,24] → [18,18,22,24,26](기본 피해를 낮춘 뒤 피오 초반 25%. 시험 칸으로 성장 0에도 들어오므로 +2만)
    count: [2, 3, 4, 5, 5], radius: [60, 66, 74, 80, 86], damage: [18, 18, 22, 24, 26], knock: [0, 0, 60, 60, 70],
    spin: 4.4, hitR: [13, 13, 13, 13, 18], perEnemyCd: 0.4,
  }),
  // v0.19 별똥: interval초마다 피오 range 안 적 count마리 자리에 그림자(warn초) → 떨어져 반지름 radius 안 적 모두에게 damage.
  // 과녁이 없으면 retry초 뒤 다시 본다. firstAt = 얻은 뒤 첫 별똥까지. v0.21 4단계 4개씩 · 더 크게, 5단계 더 자주 · 더 크게
  // v0.21 QA(docs/qa/afterlight-v021-balance.md): 피해 34 → 38(봉인 2를 푼 피오 중반 새벽 70% → 90%)
  meteor: Object.freeze({ interval: [2.4, 2.0, 1.6, 1.6, 1.4], count: [1, 2, 3, 4, 4], radius: [44, 44, 54, 58, 62], damage: 38, range: 260, warn: 0.5, knock: 4, retry: 0.3, firstAt: 0.8 }),
  // v0.19 용감한 주민(구조대 brave 1·2단계): 줄 주민 발사 간격 배율
  braveInterval: Object.freeze([0.75, 0.5]),
});

export const DAOL_WEAPONS = Object.freeze({
  // v0.19 빛실(시작 무기, 옛 긴 빛실·타는 빛실 카드를 합침): 2단계부터 단계마다 실 수명 +1.5초 · 화상 +50%
  // v0.21 4·5단계: 실 길이는 3단계에서 이미 THREAD.hardCap에 닿아 더 길어 보이지 않는다 → 빛실이 굵어진다(닿는 폭 width배, 그림은 state.thread.silkWidth)
  silk: Object.freeze({ lifePerLevel: 1.5, burnPerLevel: 0.5, width: Object.freeze([1, 1, 1, 1.25, 1.5]) }),
  // v0.19 불 장판(시작 무기, 옛 오래 타는·뜨거운·겹 장판 카드를 합침): 1단계 6초·초당 30·최대 3 → 2단계 +2초·피해 +40% → 3단계 장판 +1·피해 +80%
  // v0.21 4단계 10초·초당 60, 5단계 장판 5개·초당 66
  blaze: Object.freeze({ timeAdd: [0, 2, 2, 4, 4], power: [0, 0.4, 0.8, 1.0, 1.2], countAdd: [0, 0, 1, 1, 2] }),
  // 얼음 장판: 고리를 닫을 때 안의 적이 언다(stun). 장판이 더 느리게 한다. 3단계는 언 적이 모든 피해 ×1.5
  // v0.21 4단계 2.5초 얼림, 5단계 서리: 얼음 장판에 들어온 적도 frostTime초 언다(한 적은 frostGap초에 한 번) · 언 적 피해 ×2
  iceField: Object.freeze({ freeze: [1.4, 2.0, 2.0, 2.5, 2.5], slow: 0.35, shatter: [1, 1, 1.5, 1.5, 2], frost: [0, 0, 0, 0, 1], frostTime: 0.8, frostGap: 3 }),
  // 번개 장판: 장판마다 주기적으로 안의 적에게 번개, 가까운 적으로 튄다. v0.21 4단계 세 줄기, 5단계 네 줄기 · 더 자주(작가 단계 줄 축)
  zapField: Object.freeze({ interval: [0.7, 0.5, 0.5, 0.5, 0.4], strikes: [1, 1, 2, 3, 4], damage: 22, chain: [2, 3, 3, 3, 3], chainDamage: 15, chainRange: 80 }),
});

// 도담(설치): 직접 쏘지 않는다. v0.19 「멈추면 뚝딱」: 포탑·토템·허수아비는 멈춰 서야 세우고(still), 지뢰는 걷는 동안 떨군다.
// 설치물마다 쿨다운이 돌고 다 돌면 1개가 준비된다(쌓이지 않는다). 설계: docs/design/afterlight-v019-stage1.md §3.3
export const BUILDER = Object.freeze({
  hearts: 6, // 튼튼한 대장장이
  buildPerVillager: 0.04, // 줄 1명마다 설치 쿨다운 −4%(최대 −40%)
  buildVillagerMax: 0.4,
  // v0.19 용감한 주민(brave 1·2단계): 줄 1명마다 설치 쿨다운 −6%/−8%(최대 −50%)
  bravePerVillager: Object.freeze([0.06, 0.08]),
  braveVillagerMax: 0.5,
  // v0.19 멈춤: 입력 크기 input 미만이고 실제 속도 speed 미만이 hold초 이어지면 멈춤 → 망치 고리가 charge초에 차면 준비된 설치물 하나를 세운다.
  // 같은 종류 설치물 간격(spacing) 안이면 새로 세우지 않고 고쳐 세운다(수명을 처음으로). tipUntil: 첫 안내("손을 떼고 멈춰 봐")를 띄우는 마지막 시각
  still: Object.freeze({ input: 0.15, speed: 25, hold: 0.3, charge: 0.35, tipUntil: 16, firstGlow: 2 }),
  mineWalkSpeed: 60, // 지뢰는 이 속도 이상으로 걸을 때만 떨군다
  // v0.21 QA(docs/qa/afterlight-v021-balance.md): 망치 18·140·0.7 → 26·180·0.5. 도담은 멈춰 세우는 동안 나방에 둘러싸여 쓰러진다(피격의 60~70%가 나방)
  hammer: Object.freeze({ trigger: 30, radius: 40, damage: 26, knock: 180, cooldown: 0.5 }),
  // v0.21 포탑 4단계 5개, 5단계 세 발씩 · 더 오래 · 더 빨리(세 발은 0.12라디안 간격 부채꼴)
  // v0.21 QA(docs/qa/afterlight-v021-balance.md): 포탑 피해 10 → 9, 지뢰 피해 45 → 40. 도담의 힘을 처음 무기에서 봉인 무기(토템·허수아비·불꽃 요새)로 옮겼다(성장 곡선이 평평했다)
  // v0.22 QA 2차(docs/qa/afterlight-v022-balance.md): 포탑 9 → 7 · 지뢰 40 → 36 · 토템 40 → 32. 3차 도담(토템·포탑 서로 지킴)은 머금는 동안 설치 준비도 빨라 세 캐릭터 가운데 가장 셌다
  //   (성장 0 30% · 초반 73%, 40시드). 바꾼 뒤 15% · 53% · 중반 75%(40시드)
  turret: Object.freeze({ every: [3, 3, 3, 3, 3], max: [3, 4, 4, 5, 5], life: [14, 14, 18, 18, 22], fire: [0.45, 0.35, 0.35, 0.35, 0.3], shots: [1, 1, 2, 2, 3], range: 230, damage: 7, shotSpeed: 420, spacing: 50, firstAt: 0.8 }),
  // v0.21 지뢰 4단계 12개 · 더 크게, 5단계 더 크게 펑 + 큰 불(불 반지름 × fireScale)
  mine: Object.freeze({ every: [1.6, 1.6, 1.6, 1.6, 1.6], max: [6, 9, 9, 12, 12], arm: 0.5, trigger: 22, radius: [64, 76, 76, 84, 92], damage: 36, knock: 120, spacing: 30, fire: [0, 0, 1, 1, 1], fireScale: [1, 1, 1, 1, 1.4], fireTime: 2, fireRadius: 40, fireDps: 20, firstAt: 1.4 }),
  // v0.21 토템 4단계 4개 · 더 넓게, 5단계 5개 · 더 넓게
  // v0.21 QA(docs/qa/afterlight-v021-balance.md): 토템 피해 22 → 40, 수명 12 → 15. 봉인을 풀면 포탑 차례를 빼앗아 오히려 약해지던 도담(초반 10%)을 초반 25~40%로
  // v0.21 3차(Core-W): turretBoost = 토템 불 고리 반경 안 포탑의 쏘는 간격 배율. 그 포탑은 토템이 서 있는 동안 수명도 줄지 않고,
  // 포탑을 품은 토템도 수명이 줄지 않는다(서로 지킨다, builder.js)
  // (토템이 포탑을 돕는다. 봉인을 풀면 약해지던 도담 고치기: 토템만 푼 중반 QA 50% → 83%, 40시드. 0.6은 봉인 둘 판이 더 약해졌다)
  totem: Object.freeze({ every: [6, 6, 6, 6, 6], max: [2, 3, 3, 4, 5], life: 15, pulse: 1.1, radius: [80, 100, 100, 110, 120], damage: 32, slow: [0, 0, 1, 1, 1], spacing: 40, firstAt: 2.6, turretBoost: 0.7 }), // QA: 18이면 1단계 몫 5% → 22
  // v0.19 허수아비: taunt 안의 적(빛갉이 포함, 보스 제외)이 허수아비를 노린다(enemies.js가 builder.tauntAt으로 묻는다).
  // 체력 hp, 몸(bodyR + 적 반지름)에 닿은 적마다 초당 drain씩 깎인다. life초 뒤나 부서지면 불타며 터진다(burstRadius 안 burstDamage).
  // v0.21 4단계 더 넓게 끌고 더 큰 불길, 5단계 허수아비 3개
  // v0.21 QA(docs/qa/afterlight-v021-balance.md): 허수아비 간격 9 → 18초, 체력 [60..180] → [300..900], 펑 [30..70] → [80..200]. 허수아비는 도담 바로 옆(builder BUILD_OFFSET)에
  // 서서 적을 도담 쪽으로 끌어모은다 → 자주 세울수록 도담이 약해졌다(중반 0%). 자리 옮기기는 로직이라 Core-W에 제안했다
  // v0.21 3차(Core-W, 봉인 A/B): 자리를 70·130 떨어뜨리면 봉인 둘 판이 더 약해졌고(45% → 30%·10%, 20시드), 끌기 반경을 줄여도 약해졌다(15%).
  // 수치(간격 10 · 펑 ×1.5)만으로는 허수아비만 푼 판이 안 푼 판보다 약했다(60% · 73%, 40시드): 3막에는 멈춰 세울 틈이 없어 허수아비가 일을 못 한다.
  // 그래서 수치는 QA 값 그대로 두고 "허수아비 구하기"(맞은 순간 준비된 허수아비가 저절로 선다, builder.scarecrowRescue)를 더했다
  scarecrow: Object.freeze({ every: [18, 18, 18, 18, 18], max: [1, 1, 2, 2, 3], taunt: [150, 180, 210, 230, 250], hp: [300, 450, 600, 750, 900], life: [8, 10, 12, 12, 14], burstRadius: [60, 60, 80, 90, 100], burstDamage: [80, 110, 140, 170, 200], drain: 10, bodyR: 14, spacing: 50, firstAt: 2 }),
});

// v0.19 무기 진화 12종(최대 단계 무기 + 짝 장비 → 상자·금빛 창에서 받는다. items.js EVOLUTIONS). 별가루 부채는 EVOLVE.star를 그대로 쓴다.
// 별 감기(빛실)는 THREAD.spiral 별 폭발을 쓴다. 수치는 모두 가정치(QA 봇 조정).
// v0.21: 최대 단계가 5가 되어 진화는 5단계 + 짝 장비다. 진화가 5단계보다 약해지지 않게 유성우만 올렸다(피해 30 → 36, 반지름 44 → 60:
// 5단계 별똥 1.4초마다 4개·반지름 62보다 넓이×피해가 약 1.4배).
export const WEAPON_EVOLVE = Object.freeze({
  firefly: Object.freeze({ extra: 2, burstRadius: 36, burstDamage: 14 }), // 도깨비 반딧불: 마리 +2, 맞으면 펑
  orbit: Object.freeze({ count: 6, rMin: 70, rMax: 110, breath: 2.4, burnTime: 3, burnDps: 12 }), // 해무리: 반지름이 breath초 주기로 숨쉬고, 닿은 적은 burnTime초 탄다
  meteor: Object.freeze({ every: 0.25, range: 300, damage: 36, radius: 60 }), // 유성우: 0.25초마다 피오 300 안 아무 적에게
  blaze: Object.freeze({ pools: 3, poolRadius: 36, poolTime: 3, spread: 0.8 }), // 불바다: 꺼지는 장판이 불 웅덩이 3개(장판 반지름 × spread 안쪽에 흩뿌림)
  iceField: Object.freeze({ freezeAdd: 1, shards: 6, shardDamage: 20, shardSpeed: 320, shardLife: 0.4, shardR: 4 }), // 눈보라: 언 채 쓰러지면 얼음 조각
  zapField: Object.freeze({ every: 1.5, damage: 40 }), // 천둥 장판: 장판마다 1.5초에 한 번 안의 모든 적
  turret: Object.freeze({ pierce: 2, damage: 16, maxAdd: 1, shotR: 6 }), // 불새 포탑: 꿰뚫는 불새 탄, 수명 무한(넘치면 가장 오래된 것이 빠짐), 최대 +1
  mine: Object.freeze({ chainRange: 90, radiusMult: 1.5, chainDelay: 0.1 }), // 연쇄 지뢰: 터지면 90 안 지뢰도 0.1초 뒤 터지고, 늘 불을 남긴다
  totem: Object.freeze({ pulse: 0.8, radius: 130, lifeMult: 2 }), // 봉화대
  scarecrow: Object.freeze({ taunt: 260, secondDelay: 0.6, ringTime: 3, ringDps: 20 }), // 도깨비 허수아비: 두 번 터지고 불 고리
});

// v0.27 진화 갈래(설계 docs/design/afterlight-v027-embers.md §6): 무기마다 진화가 둘이고, 진화하는 순간 하나를 고른다.
// 첫째(A)는 위 WEAPON_EVOLVE 그대로, 둘째(B)는 여기. 둘째는 5단계 무기 위에 얹혀 움직이는 법이 달라진다(evoForms.js).
// 셈 기준: 5단계 무기의 1.7~2.2배 처치량(첫째와 같은 자리). 보스 한 마리에게 약한 것은 bossScale로 메운다
export const WEAPON_FORMS = Object.freeze({
  split: Object.freeze({ spin: 2.7, length: 235, width: 36, damage: 32, bossScale: 4.5, push: 220, shots: 1 }), // 빛기둥: 앞뒤 두 줄기(한쪽 length)가 초당 spin(라디안)으로 둘레를 돌며 크게 민다. 부챗살 대신 shots단계 가는 빛탄
  firefly: Object.freeze({ hops: 7, hop: 190, speed: 340, damageScale: 1.15, bossScale: 2.5, life: 0.9 }), // 튀는 반딧불: 맞힐 때마다 hop 안 다음 적으로 튄다
  orbit: Object.freeze({ every: 2.3, dur: 1.15, far: 250, damageScale: 1.7, hitR: 24, gap: 0.24 }), // 던지는 등불: every초마다 far까지 갔다 돌아온다
  meteor: Object.freeze({ every: 2.8, warn: 0.85, range: 300, radius: 118, damage: 130, bossScale: 1.4, burn: 3, dps: 26, tries: 14 }), // 큰 별: 가장 몰린 곳에 하나, 불구덩이 burn초
  silk: Object.freeze({ lifeMult: 1.7, capMult: 1.6, burnScale: 1.35, hold: 0.8, gap: 2.2 }), // 질긴 빛실: 오래 남고, 걸린 적은 hold초 묶인다(한 적은 gap초에 한 번)
  blaze: Object.freeze({ every: 1.1, retry: 0.3, radius: 52, damage: 60, bossScale: 1.4, stun: 0.35 }), // 불기둥: 장판마다 every초에 하나 솟는다
  iceField: Object.freeze({ radius: 84, delay: 0.24, gens: 3, gap: 3, damage: 24, seeds: 18, time: 1.6 }), // 번지는 얼음: 언 적 둘레가 delay초 뒤 차례로 언다(gens번)
  zapField: Object.freeze({ every: 0.4, half: 26, damage: 26, bossScale: 1.2, reach: 640, hero: 460 }), // 번개 그물: 장판 가운데끼리(가까우면 다올까지) 잇는다
  turret: Object.freeze({ every: 1.4, range: 330, flight: 0.55, radius: 84, damage: 50, bossScale: 4.5, tries: 12, stagger: 0.28 }), // 대포 포탑: 수명 무한, 몰린 곳에 포탄
  mine: Object.freeze({ pieces: 4, reach: 92, delay: 0.42, radiusScale: 0.62, damageScale: 0.8 }), // 튀는 지뢰: 작은 지뢰 넷이 튀어 나가 한 번 더
  totem: Object.freeze({ pull: 175, speed: 64, swirl: 46, heavy: 0.4, lifeMult: 2, damageScale: 1.15, bossScale: 1.6 }), // 회오리 토템: 끌어당기며 돌린다
  scarecrow: Object.freeze({ speed: 60, look: 400, near: 118, stomp: 0.8, stompR: 60, stompDamage: 34, hpMult: 1.6, lifeAdd: 6, burstScale: 1.3, retarget: 0.6 }), // 걷는 허수아비
});

// v0.19 무기별 처치 원인(state.stats.byCause 키). 가방 화면 "무기별 몫"과 QA 처치 몫이 같은 표를 쓴다.
// 얼음 장판은 진화 전에는 직접 처치가 없다(얼리기만 한다). 줄 주민 탄은 'villager', 망치는 'hammer', 등대는 'burst'·'cannon'.
export const WEAPON_KILL_CAUSES = Object.freeze({
  split: Object.freeze(['shot', 'star', 'pillar']), // pillar부터 iceSpread·net·shell·stomp까지는 v0.27 둘째 진화(evoForms.js)
  firefly: Object.freeze(['firefly', 'fireflyBurst']),
  orbit: Object.freeze(['orbit', 'halo']),
  meteor: Object.freeze(['meteor', 'crater']),
  silk: Object.freeze(['burn', 'starWrap']),
  blaze: Object.freeze(['loop', 'ember', 'emberPool', 'firePillar']),
  iceField: Object.freeze(['iceShard', 'iceSpread']),
  zapField: Object.freeze(['zap', 'thunder', 'net']),
  turret: Object.freeze(['turret', 'phoenix', 'shell']),
  mine: Object.freeze(['mine', 'fire', 'bomblet']),
  totem: Object.freeze(['totem']),
  scarecrow: Object.freeze(['scarecrow', 'stomp']),
  // v0.21 전설(Core-W): 은하수 갈래 · 5단계 별 부스러기 / 달무리 내리치기 / 불꽃 요새 불꽃 탄
  milkyway: Object.freeze(['milkyway', 'milkyDust']),
  moonHalo: Object.freeze(['moonHalo']),
  fireTower: Object.freeze(['fireTower']),
});


// ── v0.21 전설 무기 3종(Core-W). docs/design/afterlight-v021-growth.md §4 ── 5단계, 진화 없음. 단계 배열은 [1, 2, 3, 4, 5]단계 값.
// 목표 "확실히 센": 같은 시간 처치량이 그 캐릭터 기본 무기 5단계의 1.5~2배. 수치는 가정치(QA 봇 조정). 코드는 legend.js.
// 카드에 덜, 상자에 더(§2.3) 나오는 무게 배율은 items.js 전설 항목의 cardWeight다.
export const LEGEND = Object.freeze({
  // 은하수(피오): 피오(몸 가운데 pivotY)를 축으로 arms갈래 별 강이 spin(라디안/초)으로 돈다. 길이 len, 폭 width 안 적은 갈래가 지날 때마다 damage(꿰뚫음).
  // 단계 축은 작가 단계 줄을 따른다: 2단계 길이 → 3단계 피해 → 4단계 길이·피해 → 5단계 세 줄기·부스러기
  // 한 적은 다음 갈래가 오기까지 걸리는 시간의 gapShare 동안 다시 맞지 않는다(한 갈래 한 번). 5단계는 세 갈래 + 별 부스러기
  // (갈래가 dustEvery번 맞힐 때마다 그 자리에서 바깥쪽으로 dustCount개, 처치 원인 milkyDust). 보스는 몸통이 닿으면 갈래마다 한 번(껍질 받음)
  milkyway: Object.freeze({
    arms: Object.freeze([2, 2, 2, 2, 3]), len: Object.freeze([250, 262, 262, 270, 270]), width: Object.freeze([24, 26, 26, 28, 30]),
    damage: Object.freeze([26, 26, 30, 33, 33]), dust: Object.freeze([0, 0, 0, 0, 1]),
    spin: 0.68, gapShare: 0.7, pivotY: -14, knock: 3, bossScale: 1,
    dustEvery: 4, dustCount: 3, dustDamage: 14, dustSpeed: 320, dustLife: 0.45, dustSpread: 0.5,
  }),
  // 달무리(다올): 원을 닫으면(대기 cooldown초가 지났을 때) 원 중심에 달무리가 뜬다. 끄는 범위 = 원 반지름(coreMin~coreMax로 자름) + reach.
  // pull초 동안 범위 안 적을 붙잡아(기절) 중심 쪽으로 pullSpeed로 끌고(내리치는 범위의 holdShare 안까지), 그다음 내리치는 범위(원 반지름 + slamPad)
  // 안 모두에게 damage. 중간 보스·보스는 끌지 않고 내리칠 때 맞는다(보스는 고정 피해 × bossScale). slamTime = 내리친 빛이 남는 시간(그림)
  // 단계 축(작가 단계 줄): 2단계 끄는 범위 → 3단계 피해 → 4단계 대기 → 5단계 모두
  moonHalo: Object.freeze({
    cooldown: Object.freeze([6, 6, 6, 4.8, 4.2]), reach: Object.freeze([120, 160, 160, 160, 210]), damage: Object.freeze([90, 90, 130, 130, 180]),
    pullSpeed: Object.freeze([150, 170, 170, 170, 200]),
    pull: 1.5, slamTime: 0.45, coreMin: 60, coreMax: 200, slamPad: 50, holdShare: 0.55, bossScale: 1, hitStop: 0.05,
  }),
  // 불꽃 요새(도담, id fireTower. 작가: "불꽃 망루"는 마을 건물 망루와 겹쳐 "불꽃 요새"): 멈춘 지 still초가 되면 도담 뒤(offsetX·offsetY)에
  // 요새(아래 주석의 "망루")를 세운다(최대 max개, 다시 세우기까지 every초). 단계 축(작가 단계 줄): 2단계 표적 수 → 3단계 폭발 → 4단계 지속 → 5단계 표적 수
  // 옛 망루 spacing 안에서 세우면 고쳐 세운다(수명을 처음으로). 망루는 fire초마다 사거리 range 안 적 targets마리에게 불꽃 탄을 쏜다
  // (가까운 순, 이미 고른 과녁의 폭발 반경 × spreadShare 안 적은 건너뛰어 퍼뜨린다). 탄은 flight초 뒤 떨어져 반지름 blast 안 모두에게 damage.
  fireTower: Object.freeze({
    // v0.21 QA(docs/qa/afterlight-v021-balance.md): 표적 [3,5,5,5,7] → [4,5,6,6,8], 피해 [36,38,44,48,56] → [52,58,66,74,86](도담 끝 단계 65% → 90%)
    targets: Object.freeze([4, 5, 6, 6, 8]), blast: Object.freeze([46, 46, 58, 58, 62]), life: Object.freeze([20, 20, 20, 30, 32]),
    damage: Object.freeze([52, 58, 66, 74, 86]), every: Object.freeze([9, 9, 8, 8, 7]),
    still: 1.5, max: 1, spacing: 70, offsetX: 0, offsetY: -34, top: 46, fire: 1.2, firstShot: 0.4, retry: 0.3, range: 300, flight: 0.55,
    spreadShare: 0.8, knock: 4, bossScale: 1,
    // v0.21 3차(Core-W): 등대 중심에서 이 거리 안이면(등대 고리 반경 90 + 여유) 등대 바깥쪽으로 밀어 세운다(요새가 등대를 가리지 않게)
    lighthouseClear: 120,
  }),
});

// 무기 카드(새 무기 = 1단계, 그다음 2·3단계). experiment가 null이면 피오(기본 판) 카드다.
export const WEAPON_CARDS = Object.freeze([
  Object.freeze({ id: 'firefly', name: '반딧불', line: '적을 쫓아가는 반딧불 2마리', line2: '반딧불 3마리, 더 자주', line3: '반딧불 4마리, 더 세고 꿰뚫어요', icon: 'firefly', experiment: null, max: 3, weapon: true }),
  Object.freeze({ id: 'orbit', name: '회전 등불', line: '등불 2개가 피오 둘레를 돌아요', line2: '등불 3개, 더 넓게', line3: '등불 4개, 더 세고 밀어내요', icon: 'orbit', experiment: null, max: 3, weapon: true }),
  Object.freeze({ id: 'iceField', name: '얼음 장판', line: '닫은 고리 안의 적이 얼어요', line2: '더 오래 얼어요', line3: '언 적이 1.5배 아프게 맞아요', icon: 'iceField', experiment: 'weaver', max: 3, weapon: true }),
  Object.freeze({ id: 'zapField', name: '번개 장판', line: '장판에 번개가 내려쳐 튀어요', line2: '번개가 더 자주, 더 멀리 튀어요', line3: '번개가 두 줄기로 내려쳐요', icon: 'zapField', experiment: 'weaver', max: 3, weapon: true }),
  Object.freeze({ id: 'turret', name: '포탑', line: '발밑에 포탑을 세워요', line2: '포탑 4개, 더 빨리 쏴요', line3: '포탑이 두 발씩, 더 오래 서요', icon: 'turret', experiment: 'builder', max: 3, weapon: true, start: 1 }),
  Object.freeze({ id: 'mine', name: '불씨 지뢰', line: '지나간 자리에 지뢰를 놓아요', line2: '지뢰 9개, 더 크게 터져요', line3: '터진 자리에 불이 남아요', icon: 'mine', experiment: 'builder', max: 3, weapon: true }),
  Object.freeze({ id: 'totem', name: '화염 토템', line: '불 고리를 내뿜는 토템을 세워요', line2: '토템 3개, 더 넓게', line3: '불 고리가 적을 느리게 해요', icon: 'totem', experiment: 'builder', max: 3, weapon: true }),
]);

// 실험 전용 강화 카드(보통 카드처럼 2단계). 빠진 사격 카드 자리를 채운다. experiments가 있으면 그 실험들 모두에 나온다.
export const VERB_CARDS = Object.freeze([
  Object.freeze({ id: 'threadLong', name: '긴 빛실', line: '빛실이 1.5초 더 남아요', line2: '빛실이 3초 더 남아요', icon: 'threadLong', experiment: 'thread', experiments: Object.freeze(['thread', 'weaver']) }),
  Object.freeze({ id: 'fieldTime', name: '오래 타는 장판', line: '장판이 2초 더 타요', line2: '장판이 4초 더 타요', icon: 'fieldTime', experiment: 'weaver' }),
  Object.freeze({ id: 'fieldPower', name: '뜨거운 장판', line: '장판 피해 +40%', line2: '장판 피해 +80%', icon: 'fieldPower', experiment: 'weaver' }),
  Object.freeze({ id: 'fieldCount', name: '겹 장판', line: '장판을 1개 더 깔아요', line2: '장판을 2개 더 깔아요', icon: 'fieldCount', experiment: 'weaver' }),
  Object.freeze({ id: 'trailBurn', name: '타는 빛실', line: '빛실 화상 +50%', line2: '빛실 화상 +100%', icon: 'trailBurn', experiment: 'weaver' }),
  Object.freeze({ id: 'threadSharp', name: '날선 빛실', line: '고리 피해 +50%', line2: '고리 피해 +100%', icon: 'threadSharp', experiment: 'thread' }),
  Object.freeze({ id: 'fuseLong', name: '긴 심지', line: '심지 +120 · 더 길게 터져요', line2: '심지 +240 · 더 길게 터져요', icon: 'fuseLong', experiment: 'graze' }),
  Object.freeze({ id: 'heatFast', name: '센 불씨', line: '스칠 때 불씨 +40%', line2: '스칠 때 불씨 +80%', icon: 'heatFast', experiment: 'graze' }),
]);

// 실험 전용 변신 카드(kind 'xform'). 레벨 3·6에 처음 오를 때 나온다.
export const XFORM_CARDS = Object.freeze({
  ringEmber: { id: 'ringEmber', name: '불씨 고리', line: '닫은 고리가 8초 동안 타요', icon: 'ringEmber', experiment: 'thread' },
  ringPull: { id: 'ringPull', name: '당김 고리', line: '닫으면 안쪽 적을 끌어모아 터뜨려요', icon: 'ringPull', experiment: 'thread' },
  spiral: { id: 'spiral', name: '달팽이 감기', line: '고리 안에서 한 번 더 감으면 별 폭발', icon: 'spiral', experiment: 'thread' },
  chainEmber: { id: 'chainEmber', name: '연쇄 불씨', line: '떼기로 쓰러진 적이 한 번 더 터져요', icon: 'chainEmber', experiment: 'graze' },
  fireLane: { id: 'fireLane', name: '불길 길', line: '떼기 자리에 불길이 3초 남아요', icon: 'fireLane', experiment: 'graze' },
  emberPouch: { id: 'emberPouch', name: '불씨 주머니', line: '불씨가 늦게 식고 스침이 넓어져요', icon: 'emberPouch', experiment: 'graze' },
});

// ── v0.19 경제·아이템(Core-A): 카드 가중치·즉시 카드·빛 방울·땅 물건·등불 상자·등대 포·호루라기. docs/design/afterlight-v019-stage1.md §4~5 ──
// 모두 가정치(QA가 봇으로 맞춘다). 이 묶음은 Core-A만 고친다(3방향 합치기 구역).
export const ECONOMY = Object.freeze({
  offer: Object.freeze({
    weights: Object.freeze({ weapon: 3, gear: 2.5, lighthouse: 1.5, caravan: 1.5 }),
    ownedBonus: 1.2, // 가진 아이템의 다음 단계
    freshWeaponLevels: Object.freeze([2, 3, 4]), // 이 레벨 창에는 아직 없는 무기를 1장 넣는다
    freshWeaponOwnedMax: 3, // v0.21 3차(Core-W): 무기를 이만큼 가졌으면 보장하지 않는다(봉인을 풀면 새 무기가 강제로 끼어 주 무기 진화가 늦던 것)
    instantChance: 0.5, // 하트·등대가 낮을 때 즉시 카드가 한 자리를 바꿀 확률
    lowHearts: 0.4, // 하트 40% 이하면 주먹밥
    lowBeacon: 0.4, // 등대 불빛 40% 이하면 등대 수리
    riceHeal: 2,
    pouchShare: 0.5, // 빛 주머니 카드: 지금 레벨 구간의 50%
    firework: Object.freeze({ halfW: 260, halfH: 460, damage: 60 }), // 피오 기준 화면 상자(반폭·반높이) 안 적 모두
  }),
  motes: Object.freeze({
    cap: 120, // 동시 빛 방울 상한(넘치면 가장 가까운 방울에 값을 더한다)
    pickR: 40, // 줍기 반지름(× 바람 방울 gearMult('magnet'))
    speed: 140, // 날아오기 시작 속도
    accel: 2400,
    maxSpeed: 900,
    eatR: 14, // 피오 중심에서 이 안이면 먹힌다
    magnetTime: 1.2, // 자석: 맵의 모든 방울이 이 시간 안에 도착
    gainGap: 0.1, // moteGain 사건 묶음 간격
    spread: 26, // dropMotes가 여러 방울로 나눠 흩는 반지름
    piece: 5, // dropMotes 한 방울 값(대략)
  }),
  pickups: Object.freeze({
    touchR: 16, // 주먹밥·자석·폭죽·빛 주머니 줍기(피오 반지름에 더함)
    heal: 1, // 주먹밥(땅) 하트
    pouchLight: 12, // 빛 주머니(땅) 빛
    bomb: Object.freeze({ radius: 200, damage: 50 }),
    dropOffset: 30, // 등롱 옆에 떨구는 거리
  }),
  chest: Object.freeze({
    touchR: 22, // 상자 닿기(피오 반지름에 더함)
    levels: 1, // 등불 상자: 진화 없으면 단계 1개
    goldLevels: 3, // 금빛 상자: 진화 없으면 단계 3개, 진화가 있으면 진화 + 단계 2개
    weaponWeight: 2, // 상자 단계 뽑기에서 무기 가중
    autoClaim: 8, // 받기를 누르지 않아도 이 실제 시간(초) 뒤 저절로 받는다(봇·테스트 루프가 멈춰 서지 않게)
    edge: 30, // 맵 가장자리 여유
  }),
  // 등대 포 1·2·3단계(3단계 = 포 2문). PM: 옛 도담 선물 포(+쌍둥이)는 판당 370~430마리를 잡아 빛갉이를 혼자 풀었다 → 수수하게.
  // 주의: 포탄은 맞은 자리 둘레 28에 20을 더 준다(combat.updateShots splash, Core-B) → 30 + 20이면 빛갉이(45)는 한 방이다.
  cannon: Object.freeze({ interval: Object.freeze([3.5, 2.5, 2.5]), range: 300, damage: 30, speed: 430, twinOffset: 1.25 }),
  whistle: Object.freeze({ radius: Object.freeze([150, 250]), speed: 60 }), // 호루라기 1·2단계
  lanternHintAt: 15, // 첫 등롱 안내 시각
  lanternHintFirstNight: 60, // 첫 판은 첫 1분(규칙 5개 보호)과 안내가 끝난 뒤
  lanternHintWindow: 15, // 그 뒤 이 시간 안에 다른 안내가 비면 띄우고, 놓치면 접는다(다른 안내와 겹치지 않게)
});

// ── v0.21 판 밖 성장(Core-M): 엽전(코드 id shards)·공통 훈련·캐릭터 특기·일어서기·봉인 상자·부엉이 둥지·대장장이 모루. 설계: docs/design/afterlight-v021-growth.md §2 ──
// 수치는 모두 가정치다(QA가 성장 시뮬로 §3.6 목표에 맞춘다). 이 묶음은 Core-M만 고친다(3방향 합치기 구역).
export const META = Object.freeze({
  // §2.1 엽전(화면 이름은 GROWTH_COPY.currency, 코드 id shards): 판이 끝나면(져도) 받는다. 첫 판(6분 안팎에서 쓰러짐) 120~180, 새벽 판 350~450이 목표.
  shards: Object.freeze({
    perVillager: 1, // 맡긴 주민 1명당(손주는 2명 몫: 구조 목표와 같은 셈)
    // v0.21 QA(docs/qa/afterlight-v021-balance.md): 6초·20마리·30 → 12초·60마리·20. 봇이 주민을 설계 가정(10분 90명)보다 많이 맡겨(새벽 판 130~150명) 새벽 판이 540~600이었다 → 약 380~450
    perSeconds: 12, // 버틴 시간 12초당 1(10분 = 50)
    perKills: 60, // 처치 60마리당 1
    midboss: 20, // 중간 보스 1마리당
    sealCash: 30, // 중간 보스가 떨굴 봉인이 없을 때(그 캐릭터 봉인을 다 찾았을 때) 봉인 대신 받는 몫(결과 항목 id sealCash)
    boss: 60,
    dawn: 50,
    first: 30, // 첫 판(튜토리얼) 보너스
    deep: 2.5, // 5단계 배율(위 합계에 곱한다. STAGE_STEPS 5단계 shards와 같은 값)
    // v0.32 밤을 처음 깬 판에 한 번 더 준다(마을마다 1~5단계). 요약에는 없고 저장할 때 더한다(save.saveGrowthRun, 항목 id stepFirst)
    stepFirst: Object.freeze({
      orchard: Object.freeze([300, 500, 800, 1200, 2000]),
      shore: Object.freeze([400, 650, 1000, 1500, 2500]),
    }),
    stepHero: 0.4, // v0.33 이미 깬 밤을 다른 캐릭터로 처음 깨면 위 값의 이만큼(save.stepHeroBonus, 항목 id heroFirst)
  }),
  // v0.32 값(오너 테스트 #11 "상점이 너무 싸. 몇판만 하면 상점템 다 사겠다"): 공통 전부 2,590 → 30,850, 특기 한 명 910 → 11,450.
  // v0.33 공통 30,850 → 37,250, 특기 11,450 → 13,750: 길이 생겨 밤마다 첫 클리어 보너스와 진주가 더해졌다. 그대로 두면 다섯 판에 열네 칸이었다.
  // 이 값이면 첫 판 뒤에 셋, 다섯 판에 열하나, 다 사는 데 40판쯤이다(다른 게임: 처음에는 판마다 1~3개, 다 사는 데 30~60판. docs/research/afterlight-v033-benchmark.md)
  // §2.2 공통 훈련(char null, 세 캐릭터 모두) + §2.2b 캐릭터 특기(char, 그 캐릭터 판에서만): 화면 순서대로.
  // cost[i] = (i+1)단계로 올리는 값, per = 한 단계 효과. 효과는 둘 중 하나:
  // - mult: state.meta.mult[키] = 1 + 단계 × per(단계마다 더한다: 힘 5단계 = ×1.4, 음수 = 짧아짐). 장비와는 곱으로 쌓인다.
  //   공통 damage·speed·cooldown·magnet은 items.gearMult가, light는 run.addLight가 곱한다. 특기 키는 무기 코드(Core-W)가 items.metaMult로 읽는다.
  // - add: state.meta.add[키] = 단계 × per. hearts 최대 하트 · beacon 등대 불빛 최대 · rerolls 다시 뽑기 · revives 일어서기(meta.applyMeta가 바로 반영),
  //   특기 pioExtra·daolExtra·dodamExtra는 무기 코드(Core-W)가 items.metaAdd로 읽는다.
  train: Object.freeze([
    Object.freeze({ id: 'heart', char: null, max: 3, cost: Object.freeze([600, 1300, 2800]), add: 'hearts', per: 1 }),
    Object.freeze({ id: 'power', char: null, max: 5, cost: Object.freeze([300, 600, 900, 1800, 3200]), mult: 'damage', per: 0.08 }),
    Object.freeze({ id: 'swift', char: null, max: 4, cost: Object.freeze([300, 600, 1100, 2100]), mult: 'speed', per: 0.04 }),
    Object.freeze({ id: 'haste', char: null, max: 4, cost: Object.freeze([400, 800, 1600, 3000]), mult: 'cooldown', per: -0.04 }),
    Object.freeze({ id: 'reach', char: null, max: 3, cost: Object.freeze([200, 450, 900]), mult: 'magnet', per: 0.2 }),
    Object.freeze({ id: 'study', char: null, max: 4, cost: Object.freeze([350, 700, 1400, 2600]), mult: 'light', per: 0.08 }),
    Object.freeze({ id: 'beacon', char: null, max: 3, cost: Object.freeze([250, 600, 1400]), add: 'beacon', per: 5 }),
    Object.freeze({ id: 'reroll', char: null, max: 2, cost: Object.freeze([800, 2200]), add: 'rerolls', per: 1 }),
    Object.freeze({ id: 'revive', char: null, max: 1, cost: Object.freeze([4000]), add: 'revives', per: 1 }),
    // §2.2b 피오: 연사(피오 무기 대기 −5%) · 멀리 쏘기(빛탄 사거리·반딧불 추적 범위 +8%) · 부채살(1단계 빛탄 +1발, 2단계 반딧불 +1마리)
    Object.freeze({ id: 'pioRate', char: 'pio', max: 4, cost: Object.freeze([400, 800, 1600, 3000]), mult: 'pioCooldown', per: -0.05 }),
    Object.freeze({ id: 'pioReach', char: 'pio', max: 3, cost: Object.freeze([350, 800, 1800]), mult: 'pioRange', per: 0.08 }),
    Object.freeze({ id: 'pioExtra', char: 'pio', max: 2, cost: Object.freeze([1500, 3500]), add: 'pioExtra', per: 1 }),
    // §2.2b 다올: 긴 실(빛실 시간 +8%) · 넓은 장판(장판 반경 +6%) · 장판 하나 더(장판 최대 +1, 단계마다)
    Object.freeze({ id: 'daolThread', char: 'daol', max: 4, cost: Object.freeze([400, 800, 1600, 3000]), mult: 'daolThread', per: 0.08 }),
    Object.freeze({ id: 'daolField', char: 'daol', max: 3, cost: Object.freeze([350, 800, 1800]), mult: 'daolField', per: 0.06 }),
    Object.freeze({ id: 'daolExtra', char: 'daol', max: 2, cost: Object.freeze([1500, 3500]), add: 'daolExtra', per: 1 }),
    // §2.2b 도담: 손빠름(설치 준비 −6%) · 튼튼한 설치(설치물 지속 +10%) · 하나 더(1단계 포탑 최대 +1, 2단계 토템·지뢰 최대 +1)
    Object.freeze({ id: 'dodamReady', char: 'dodam', max: 4, cost: Object.freeze([400, 800, 1600, 3000]), mult: 'dodamReady', per: -0.06 }),
    Object.freeze({ id: 'dodamLife', char: 'dodam', max: 3, cost: Object.freeze([350, 800, 1800]), mult: 'dodamLife', per: 0.1 }),
    Object.freeze({ id: 'dodamExtra', char: 'dodam', max: 2, cost: Object.freeze([1500, 3500]), add: 'dodamExtra', per: 1 }),
  ]),
  // D6 부엉이 둥지(§10.2): 부엉이가 가장자리 밖으로 채 간 봉인·주민은 가장자리 안쪽 inset 자리 둥지에 life초 남는다(닿으면 되찾는다)
  nest: Object.freeze({ life: 25, inset: 40 }),
  // §2.6 일어서기: 마지막 하트를 잃는 순간 하트 hearts개로 일어서고 invuln초 무적, 반경 pushR 안 적을 밀어낸다
  revive: Object.freeze({ hearts: 2, invuln: 3, pushR: 150 }),
  // §2.4 봉인 상자: 우두머리는 eliteChance로 떨군다(중간 보스는 꼭, 보스는 전설). 떨어지는 자리는 상자 옆 offset.
  seal: Object.freeze({
    eliteChance: 0.25,
    offset: 34,
    // §5.1 3차 보강 D2 봉인 도둑 부엉이(sealThief.js): 봉인 상자가 줄에 서면 delay초(사이 무작위) 뒤 피오에서 가장 먼 가장자리 밖 outset에
    // count[막]마리(1막 1 · 2막 1 · 3막 2)가 spread씩 벌려 나온다. 몸은 ENEMIES.owl 그대로에 속도 ×speed · 체력 ×hp.
    // 상자 하나에 perBox번까지 부른다(이미 그 상자를 노리는 도둑이 살아 있으면 다시 부르지 않는다). 막 숨 고르기 동안은 끝날 때까지 기다린다.
    // QA 2차 측정: 봉인을 채 가는 판 0%(줄 안의 상자를 노리던 부엉이는 다가오다 맞아 쓰러졌다). 목표: 채 가는 판 20~40% · 끝내 잃는 판 ≤ 10%.
    // reach = 예고(그림자 원)를 시작하는 거리(보통 부엉이 12), track = 예고 동안 그림자 원이 상자를 따라간다(움직이는 줄에서도 채 가게).
    // Core-M 측정: 설계 예시 속도 ×1.15(약 98)는 피오(185~)보다 느려 움직이는 줄을 못 따라잡았다(도둑 15마리 가운데 13마리가 판이 끝날 때까지
    // 쫓기만 함, 채 간 판 6%). 최종(meta-sim 좋은 봇 3종 × 20시드, 성장 0·초반 120판): 채 간 판 29%(35/120) · 끝내 잃은 판 3%(4/120).
    // 캐릭터별: 피오 15% · 다올 성장 0 55%(잃음 20%, 쏘는 무기가 없고 봇이 둥지로 돌아가지 않는다)·초반 0% · 도담 30~60%(잃음 0%).
    thief: Object.freeze({ delay: Object.freeze([3, 4]), count: Object.freeze([0, 1, 1, 2]), speed: 2.8, hp: 2, reach: 60, track: true, perBox: 1, outset: 30, spread: 110 }),
    // 봉인 상자를 든 부엉이(도둑이든 보통이든)는 나르는 속도(ENEMIES.owl.carrySpeed) × carryScale: 무거운 상자라 쫓아가 쏘아 떨굴 틈이 있다
    carryScale: 0.7,
    // 봉인 상자는 등대에서 minFromLighthouse 안에 떨어지면 그 방향으로 이 거리까지 튀어 나간다(0이면 끔). 등대 바로 곁에서 쓰러뜨린 보스의 상자를
    // 줍자마자 맡기면 지켜 갈 길이 없어서다(측정: 피오 봉인이 줄에 선 뒤 맡기기까지 중앙 0.8초).
    // PM(3차): Core-M 제안 420은 화면 폭(VIEW_WIDTH 440)의 거의 전부라, 등대 곁에 선 피오 눈에는 상자가 화면 밖으로 사라진다.
    // 300으로 줄이고, 그림(sealFx)이 쓰러진 자리(fromX·fromY)에서 떨어질 자리까지 날아가게 그려 "튀어 나갔다"가 보이게 한다.
    minFromLighthouse: 300,
  }),
  // §2.3 전설 무기(ITEMS의 legend: true): 레벨업 카드 무게 ×card(덜 나온다), 상자 무게 ×chest(더 나온다)
  legend: Object.freeze({ card: 0.5, chest: 1.5 }),
  // 대장장이 모루(PM 결정, D1 건물지기는 모두 구한 사람): 성장 판(state.meta)에서 대장간이 닫혀 있으면 NAMED moru의 at초(2:30)에 그 구역(북쪽)에
  // 이름 있는 주민으로 나온다. 맡기면 대장간이 열린다(save.applyRun, 요약 moruRescued). recall초 뒤에도 못 데려왔으면 한 번 더 부른다.
  // 판 안 선물 담금질 = 주는 피해 ×temper(고른 뒤 그 판 끝까지)
  moru: Object.freeze({ recall: 10, temper: 1.1 }),
  // v0.22 대장간 강화 ★(설계 v022 §6): 열린 무기(처음 무기·푼 봉인·푼 전설)를 ★1~max로 벼린다. costs[i] = ★(i+1)로 올리는 엽전,
  // 전설은 × legendScale. ★마다 그 무기 기본 피해 +perStarDamage, 빛을 머금었을 때 더하는 몫 +perStarInfusion(★5면 머금기 1.35 → 1.56).
  // 저장 profile.meta.forge[char][weaponId] = ★(save.js), 판 안 state.meta.forge = { [weaponId]: ★ }(meta.applyMeta). 배율 적용은 Core-W(items.forgeStar).
  // v0.32 값: 무기 하나를 ★5까지 900 → 5,400. refund = v0.27까지의 옛 값(없어진 무기의 ★을 돌려줄 때만 쓴다)
  forge: Object.freeze({ costs: Object.freeze([200, 400, 800, 1500, 2500]), refund: Object.freeze([60, 100, 160, 240, 340]), legendScale: 1.5, perStarDamage: 0.04, perStarInfusion: 0.12, max: 5,
    // v0.36 줍는 판의 ★(오너 테스트 #13 "무기강화로 성능 외형 이펙트를 바꿀 수 있게"): 하나마다 바뀌는 것이 정해져 있다. ★1 피해 · ★2 크기 · ★3 하나 더(은빛) · ★4 쿨타임 · ★5 필살(흑금, finisher.js)
    hit: 1.15, size: 1.15, pace: 0.88,
    // ★5 필살(finisher.js): 그 무기로 every마리를 잡을 때마다. hit = 깨무는 벌레 체력의 배수, boss = 큰 적과 보스의 제 체력 가운데 몫, drop = 떨어지는 데 걸리는 시간, stay = 꽂혀 있는 시간
    finish: Object.freeze({ every: 120, look: 300, r: 165, drop: 0.5, stay: 0.55, hit: 2.2, boss: 0.04, push: 420, toss: 62, stun: 0.6 }) }),
  // v0.36 한 판에 진화할 수 있는 수(오너 테스트 #13 "진화개수정해놓고 돈으로 진화제한해제 비싸게파는게낫겠고"). 처음 base번, 대장간에서 costs 차례로 산다: 한 번씩 늘다가 마지막에는 제한이 없어진다
  evo: Object.freeze({ base: 2, costs: Object.freeze([3000, 8000, 20000]) }),
  // v0.36 무기 상자로 만나 본 무기는 이 값만 낸다(원래 값은 kit.js KIT_WEAPONS의 price)
  weaponFound: 0.5,
});

// ── v0.32 시작 아이템(오너 테스트 #11 "스타트아이템은 돈주고 구매해야지") ── 판마다 엽전으로 사서 그 판에만 쓴다. 한 판에 max개까지.
// 앞의 넷은 언제나 팔고, 장비 일곱(gear)은 도전 과제를 달성하면 팔기 시작한다(achievements.js reward.gift). 넣는 곳은 core/loadout.js
// 값(v0.33): 무기 · 레벨 · 다시 뽑기 셋이 210이다. 2단계부터 한 판에 버는 엽전의 1/4~1/3(1단계는 절반이 안 된다). v0.32에서는 500이라 사고 나면 남는 것이 없었다.
// 봇으로 잰 4단계 열두 판: 빈손 5승, 무기 + 레벨 + 다시 뽑기 8승, 장화 + 기름 + 패딩 8승, 부활 하나만 6승(docs/qa/afterlight-v033-balance.md)
export const START_SHOP = Object.freeze({
  max: 3,
  list: Object.freeze([
    Object.freeze({ id: 'startWeapon', price: 70 }), // 시작할 때 무기를 하나 더 고른다
    Object.freeze({ id: 'startLevel', price: 100, to: 3 }), // to 레벨에서 시작한다(카드 창이 그만큼 먼저 열린다)
    Object.freeze({ id: 'startReroll', price: 40, n: 3 }), // 다시 뽑기 +n
    Object.freeze({ id: 'startRevive', price: 200, n: 1 }), // 일어서기 +n
    Object.freeze({ id: 'boots', price: 60, gear: true }),
    Object.freeze({ id: 'bell', price: 40, gear: true }),
    Object.freeze({ id: 'flint', price: 60, gear: true }),
    Object.freeze({ id: 'oil', price: 60, gear: true }),
    Object.freeze({ id: 'bigEmber', price: 50, gear: true }),
    Object.freeze({ id: 'bottle', price: 40, gear: true }),
    Object.freeze({ id: 'coat', price: 80, gear: true }),
  ]),
  keep: 60, // 멈춤의 "처음부터"를 이 시각(초) 안에 누르면 산 것을 그대로 들고 다시 시작한다
});

// §2.3 무기 해방(대장간), 캐릭터마다. start = 처음부터 열린 무기(카드·상자에 나온다).
// seals = 봉인 순서(판에서 못 찾은 것이 이 순서로 떨어진다) · cost = 대장간 해방 값 · legend = 전설(보스가 떨군다).
// 전설 무기 id(milkyway·moonHalo·fireTower)는 Core-W가 ITEMS에 더한다. 없는 동안에도 봉인 상자·해방 기록은 그대로 동작한다.
export const WEAPON_SEALS = Object.freeze({
  pio: Object.freeze({
    start: Object.freeze(['split', 'firefly']),
    seals: Object.freeze([
      Object.freeze({ id: 'orbit', cost: 100, legend: false }),
      Object.freeze({ id: 'meteor', cost: 140, legend: false }),
      Object.freeze({ id: 'milkyway', cost: 3000, legend: true }),
    ]),
  }),
  daol: Object.freeze({
    start: Object.freeze(['silk', 'blaze']),
    seals: Object.freeze([
      // v0.22 PM(docs/qa/afterlight-v022-balance.md §5-1, K2): 다올만 100 → 60. 다올은 힘이 봉인 장판에 몰려 있어(중반 A/B 안 풂 25% · 풂 75%)
      // "싼 것부터" 사는 사람은 훈련·★를 먼저 사서 해방이 6~7판째로 밀렸다(첫 새벽 중앙 7 → 4, 다섯 규칙 합 6 → 4).
      Object.freeze({ id: 'iceField', cost: 60, legend: false }),
      Object.freeze({ id: 'zapField', cost: 140, legend: false }),
      Object.freeze({ id: 'moonHalo', cost: 3000, legend: true }),
    ]),
  }),
  dodam: Object.freeze({
    start: Object.freeze(['turret', 'mine']),
    seals: Object.freeze([
      Object.freeze({ id: 'totem', cost: 100, legend: false }),
      Object.freeze({ id: 'scarecrow', cost: 140, legend: false }),
      Object.freeze({ id: 'fireTower', cost: 3000, legend: true }),
    ]),
  }),
});

// v0.36 시험장(arena.js): 처음 서는 자리 · 판의 시각(적과 속성의 세기가 이 시각을 따른다) · 떼의 수와 나오는 거리 · 한 마리 체력 · 섞이는 비율.
// lost = 이만큼 멀어진 적은 다시 앞에 세운다, room = 주인공 둘레에 비워 두는 자리, build = 도담이 다음 것을 세울 때까지, span = 초당 피해를 재는 몇 초
export const ARENA = Object.freeze({
  x: 800, y: 480, t: 240, level: 5, mobs: 56, near: Object.freeze([120, 330]), far: Object.freeze([330, 450]), lost: 620, room: 52, build: 0.35, crow: Object.freeze([1, 3.2]), fill: 40, span: 3, finishIn: 30,
  idle: 0.6, turn: 1.1, stroll: 0.8, walkers: Object.freeze(['landmine', 'silk']), // 손을 떼고 idle초가 지나면 걷기 시작한다
  hp: Object.freeze({ moth: Object.freeze([90, 200]), biter: Object.freeze([220, 420]), lump: Object.freeze([700, 1300]) }), // [진화 전, 진화 뒤]: 그 무기를 들고 있을 무렵의 밤에 나오는 만큼
  mix: Object.freeze([Object.freeze(['moth', 0.82]), Object.freeze(['biter', 0.12]), Object.freeze(['lump', 0.06])]),
});
