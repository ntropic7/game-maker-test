// v0.28 판마다 주워 쓰는 무기 · 속성 · 진화의 목록과 수치(설계 docs/design/afterlight-v028-draft.md).
// 오너 테스트 #8: "무기가 거의 고정 세 개", "진화는 한 개뿐", "중간부턴 업그레이드할 게 없다" → 모든 캐릭터가 함께 쓰는 무기를 판마다 네 개 줍고,
// 무기 5단계 + 속성 3단계를 등대에서 합친다. 어떤 무기든 어떤 속성과도 합쳐지고, 합친 무기는 끝없이 오른다.
// 이 파일은 잎 모듈이다(config만 읽는다): items.js가 배율을 여기서 읽어도 import 고리가 생기지 않는다.
// 켜는 법: startNight({ draft: { open: [무기 id…], avoid: [지난 판 첫 창 id…] } }). 없으면 v0.27 규칙 그대로다.
import { PIO_WEAPONS, DAOL_WEAPONS, BUILDER, THREAD, PLAYER } from './config.js';

export const KIT_WEAPON_SLOTS = 4; // 기본 무기 말고 네 칸
export const KIT_ELEMENT_SLOTS = 2;
export const KIT_GEAR_SLOTS = 3;
export const KIT_VILLAGE_SLOTS = 3;
export const KIT_WEAPON_MAX = 5;
export const KIT_ELEMENT_MAX = 3;

// 단계별 수치. 배열은 [1, 2, 3, 4, 5]단계. 카드 글은 이 수치에서 바로 만든다(kitLine): 글과 수치가 어긋날 수 없다
export const TOOL_SPEC = Object.freeze({
  // 파리채: 가까운 적 쪽 바닥을 크게 내리친다. 3단계부터 앞뒤로 두 번
  swatter: Object.freeze({ damage: [26, 34, 40, 52, 68], every: [1.5, 1.4, 1.35, 1.2, 1.05], radius: [60, 66, 72, 80, 90], swings: [1, 1, 2, 2, 2], reach: 76, look: 190, windup: 0.13, gap: 0.24, push: 230 }),
  // 모기향: 둘레 연기 안에 든 적이 계속 다치고 조금 느려진다
  coil: Object.freeze({ damage: [9, 12, 15, 20, 24], radius: [78, 88, 100, 112, 128], tick: 0.4, slow: 0.86 }),
  // 분무기: 걷는 반대쪽으로 뿌린다(도망칠 때 뒤따라오는 적이 맞는다)
  spray: Object.freeze({ damage: [9, 12, 15, 19, 24], range: [150, 166, 182, 202, 224], half: [0.42, 0.46, 0.5, 0.55, 0.62], on: [1.1, 1.2, 1.35, 1.5, 1.7], every: [2.2, 2.1, 2.05, 2, 1.9], tick: 0.14, push: 26, turn: 7 }),
  // 팽이: 화면 안에 늘 돌아다닌다. 적과 화면 끝에 부딪혀 튕긴다(한 번 튕기면 plough초 동안은 닿는 적을 뚫고 간다). seek초 헛돌면 적 쪽으로 튼다
  top: Object.freeze({ damage: [40, 49, 60, 74, 92], count: [1, 2, 2, 3, 4], speed: [300, 315, 330, 345, 360], r: 21, again: 0.3, plough: 0.24, seek: 0.3, halfW: 170, halfH: 250, knock: 5, bossScale: 0.55 }),
  // 부메랑: 멀리 갔다가 내게 돌아온다. 오가며 모두 꿰뚫는다
  boomerang: Object.freeze({ damage: [22, 27, 33, 41, 52], count: [1, 1, 2, 2, 3], every: [1.9, 1.8, 1.8, 1.6, 1.5], far: [210, 225, 240, 255, 275], r: [15, 16, 17, 19, 22], speed: 330, look: 320, again: 0.3, knock: 4 }),
  // 굴렁쇠: 걷는 쪽으로 굴러가며 모두 뚫는다
  hoop: Object.freeze({ damage: [36, 45, 51, 60, 73], count: [1, 1, 2, 2, 3], every: [1.7, 1.6, 1.65, 1.6, 1.55], r: [26, 30, 32, 36, 42], life: [1.4, 1.5, 1.6, 1.8, 2], speed: 265, fan: 0.42, push: 150 }),
  // 쇠공: 줄에 매달려 끌려온다. 빨리 휘두를수록 아프다. 줄에 닿은 적도 chain배로 다친다
  flail: Object.freeze({ damage: [98, 127, 164, 211, 273], len: [104, 114, 124, 136, 150], r: [22, 25, 28, 32, 38], again: 0.28, slowAt: 80, fastAt: 330, minScale: 0.55, maxScale: 1.6, push: 190, chain: 0.4, chainR: 9 }),
  // 징: 울릴 때마다 소리가 퍼지며 밀어낸다. 3단계부터 두 번 울린다
  gong: Object.freeze({ damage: [21, 27, 33, 42, 54], radius: [118, 132, 146, 164, 188], every: [2.7, 2.6, 2.5, 2.3, 2.1], rings: [1, 1, 2, 2, 2], speed: 400, second: 0.32, secondScale: 0.6, band: 22, push: 290 }),
  // 비눗방울: 둥둥 떠가다 닿은 적을 hold초 가둔 뒤 터진다. 터질 때 둘레(pop)도 함께 맞는다
  bubble: Object.freeze({ damage: [14, 16, 18, 21, 25], count: [2, 3, 3, 4, 5], every: [1.7, 1.6, 1.5, 1.4, 1.3], r: [17, 19, 21, 23, 26], pop: [44, 47, 51, 55, 60], speed: 118, life: 3.4, look: 330, turn: 2.6, hold: 0.42, push: 120 }),
  // 지뢰: 걸을 때 발밑에 놓는다
  landmine: Object.freeze({ damage: [30, 38, 48, 61, 78], radius: [60, 68, 76, 86, 98], every: [1.35, 1.25, 1.15, 1.05, 0.95], max: [6, 8, 10, 12, 14], arm: 0.4, trigger: 24, spacing: 34, push: 130, walk: 60 }),
  // ── v0.31 캐릭터마다 따로 나오는 무기(charTools.js) ──
  // 산탄(피오): 가까운 적 쪽으로 부채꼴. 코앞에서 쏠수록 많이 맞고 크게 밀린다
  scatter: Object.freeze({ damage: [36, 42, 49, 58, 70], pellets: [6, 7, 8, 9, 11], every: [1.2, 1.15, 1.1, 1, 0.9], range: [176, 184, 194, 204, 220], pierce: [1, 2, 2, 2, 3], half: 0.5, speed: 620, r: 8, push: 210, look: 220, boss: 0.6 }),
  // 저격(피오): 가장 튼튼한 적을 aim초 겨눈 뒤 한 줄로 꿰뚫는다
  snipe: Object.freeze({ damage: [110, 156, 182, 238, 310], shots: [1, 1, 2, 2, 3], every: [1.9, 1.8, 1.75, 1.6, 1.4], len: 470, w: 12, aim: 0.36, gap: 0.16, look: 380, push: 170, rest: 0.3 }),
  // 핑퐁(피오): 공이 적에서 적으로 튕긴다. 곁에 다른 적이 없으면 내게 돌아왔다가 다시 간다
  pong: Object.freeze({ damage: [60, 64, 69, 75, 84], balls: [1, 1, 2, 2, 3], bounces: [7, 9, 9, 11, 13], every: [1.35, 1.3, 1.3, 1.2, 1.1], speed: 500, r: 11, look: 320, hop: 200, push: 110, boss: 0.45 }),
  // 분신(피오): 뒤를 따라다니면서 저마다 가까운 적을 쏜다
  twin: Object.freeze({ count: [1, 1, 2, 2, 3], damage: [50, 56, 58, 64, 72], fire: [0.46, 0.4, 0.4, 0.34, 0.28], pierce: [1, 1, 1, 2, 2], far: 60, range: 230, speed: 480, r: 7, boss: 0.45 }),
  // 실(다올): 지나간 길이 곧 무기다. damage는 초당. fresh초 만에 다시 닿으면 touch배 한 방, 닿아 있는 동안은 tick초마다 조금씩
  silk: Object.freeze({ damage: [34, 48, 62, 78, 96], tick: 0.3, fresh: 0.9, touch: 2.4, push: 70 }),
  // 장판(다올): 적이 모인 곳에 저절로 깔린다. damage는 초당, land = 깔리는 순간의 배수
  blaze: Object.freeze({ damage: [11, 14, 17, 21, 27], r: [50, 56, 62, 70, 80], count: [1, 1, 2, 2, 2], every: [2.4, 2.3, 2.3, 2.2, 2], time: [2.8, 3, 3, 3.3, 3.6], tick: 0.3, look: 250, fly: 0.26, land: 3, boss: 2.4 }),
  // 바늘(다올): 꿰뚫고 지나간 자리에 실이 남는다
  needle: Object.freeze({ damage: [17, 19, 24, 25, 26], count: [1, 2, 2, 3, 4], every: [1.45, 1.4, 1.35, 1.25, 1.1], range: [250, 265, 280, 300, 320], seam: [1.4, 1.6, 1.8, 2.1, 2.4], seamHit: 0.22, seamR: 9, tick: 0.3, speed: 660, r: 13 }),
  // 올가미(다올): 떼에 던져 가운데로 끌어모은 뒤 조인다
  lasso: Object.freeze({ damage: [36, 46, 60, 77, 98], r: [66, 72, 80, 88, 98], count: [1, 1, 1, 2, 2], every: [2.1, 2, 1.85, 1.8, 1.65], look: 260, fly: 0.24, pull: 0.42, to: 20, stun: 0.35, boss: 1.8 }),
  // 연(다올): 실에 매달려 날면서 떼를 덮친다. 연줄에 닿은 적도 line배로 다친다
  kite: Object.freeze({ damage: [15, 18, 21, 25, 30], count: [1, 1, 2, 2, 3], len: [145, 158, 172, 188, 208], r: [23, 25, 27, 30, 34], speed: 330, turn: 5.4, again: 0.4, line: 0.3, lineR: 8, push: 130, boss: 1.6 }),
  // 모루(도담): 떼 위로 떨어진다
  anvil: Object.freeze({ damage: [44, 56, 72, 84, 102], r: [50, 54, 58, 63, 69], count: [1, 1, 1, 2, 2], every: [2.5, 2.3, 2.15, 2.15, 1.95], look: 250, warn: 0.34, stun: 0.45, push: 120, boss: 1.8 }),
  // 수레(도담): 떼 쪽으로 굴러가며 앞의 적을 밀고 가다가 끝에서 부서진다
  cart: Object.freeze({ damage: [34, 41, 50, 54, 66], count: [1, 1, 1, 2, 2], r: [28, 30, 32, 35, 39], run: [300, 330, 360, 400, 440], every: [2.1, 1.95, 1.85, 1.85, 1.65], speed: 310, blast: 58, blastHit: 1.4, again: 0.3, push: 330, look: 300, boss: 1.6 }),
});

// 속성 여섯. solo = 혼자 있을 때 하는 일, fuse = 진화한 무기에 맞은 적의 상태(타다 · 얼다 · 중독), trait = 때린 자리에 남기는 특기(traits.js)
// solo의 hit = 기준 한 방(elUnit: 나방 체력을 따라 천천히 큰다)의 몇 배, fuse · trait의 share = 그 무기가 준 피해의 몇 배
// v0.33 오너 메모 #12 "속성에 따라 색칠? 이런 것만 바뀌는 것 같아. 기능적으로라도 조금 바꿔 주고": 맞은 적마다 튀던 작은 불티 대신, every초마다 큰 것 하나가 자리에 남는다
// 혼자 있는 속성은 재료다: 3단계라도 5단계 무기의 1/3쯤만 한다. 이보다 세면 합치는 순간 오히려 약해진다(재는 틀로 확인, 오너 테스트 #8)
export const ELEMENT_SPEC = Object.freeze({
  thunder: Object.freeze({
    solo: Object.freeze({ every: [1.5, 1.35, 1.2], count: [1, 2, 3], chain: [1, 2, 2], hit: 3.2, range: 300, jump: 110 }),
    fuse: Object.freeze({ again: 0.3, cap: 20, boss: 0.75 }), // 벼락은 여럿에게 나뉘어 떨어져 보스 앞에서 약하다: 덤을 더 준다
    // 벼락 bolts개가 때린 곳 둘레(range)의 다른 적에게 떨어진다
    trait: Object.freeze({ every: 0.75, bolts: 3, gap: 0.07, range: 220, r: 42, most: 4, share: 0.9 }),
  }),
  flame: Object.freeze({
    solo: Object.freeze({ every: [2.3, 2.1, 1.8], r: [48, 56, 66], life: [2.4, 2.8, 3.2], hit: 0.55, range: 300 }), // hit = 초당
    fuse: Object.freeze({ again: 0.3, time: 2.4, dps: 0.4, spread: 62, spreadCap: 2, cap: 20, boss: 0.4 }),
    // 불바다: 때린 자리가 life초 동안 탄다
    trait: Object.freeze({ every: 1.15, r: 74, life: 3, tick: 0.3, most: 6, share: 0.75, max: 5 }),
  }),
  frost: Object.freeze({
    solo: Object.freeze({ every: [3, 2.7, 2.3], r: [92, 112, 134], slow: [1.8, 2.2, 2.6], freeze: [0, 0, 0.9], hit: 1.4 }),
    fuse: Object.freeze({ again: 0.25, slowTime: 2, need: 4, freeze: 0.9, gap: 2.4, shatter: 1.5, share: 0.12, cap: 20, boss: 0.4 }),
    // 얼음 기둥: 때린 자리를 spikes개가 둘러싸고 솟는다. 적은 지나갈 수 없고, life초 뒤 깨지면서 한 번 더 다친다(land = 솟을 때의 몫)
    trait: Object.freeze({ every: 1.3, spikes: 6, ring: 62, r: 25, life: 2.3, freeze: 0.9, shatter: 1.4, land: 0.55, most: 5, share: 1.35, max: 18 }),
  }),
  venom: Object.freeze({
    solo: Object.freeze({ every: [0.62, 0.54, 0.46], r: [32, 38, 45], life: [2.6, 3.1, 3.6], hit: 0.5, cap: 12 }), // hit = 초당
    fuse: Object.freeze({ again: 0.2, time: 4, base: 0.2, per: 0.08, max: 6, cap: 20, boss: 0.58 }),
    // 독구름: life초 동안 떼를 쫓아다닌다
    trait: Object.freeze({ every: 1.6, r: 70, life: 4.6, speed: 74, look: 260, tick: 0.3, most: 6, share: 0.75, max: 4 }),
  }),
  gust: Object.freeze({
    solo: Object.freeze({ count: [1, 1, 2], r: [70, 86, 100], pull: [120, 140, 165], hit: 0.1, tick: 0.4, speed: 78, look: 260 }),
    fuse: Object.freeze({ again: 0.3, cap: 20, boss: 0.58 }),
    // 회오리: 때린 자리에서 나와 다음 떼까지 달리며 적을 끌고 간다
    trait: Object.freeze({ every: 1.7, r: 92, life: 2.6, speed: 128, look: 320, pull: 230, tick: 0.25, most: 6, share: 0.6, max: 3 }),
  }),
  blast: Object.freeze({
    solo: Object.freeze({ every: [2.1, 1.9, 1.6], r: [52, 60, 70], count: [1, 1, 2], hit: 0.85, range: 290, flight: 0.45 }),
    fuse: Object.freeze({ again: 0.3, cap: 20, boss: 0.4 }),
    // 두 번째 폭발: delay초 뒤 같은 자리가 더 크게 터진다
    trait: Object.freeze({ every: 0.95, delay: 0.38, r: 104, push: 250, most: 7, share: 0.85 }),
  }),
});

// 옛 무기를 새 무기와 나란히 맞추는 배율(재는 틀로 맞춘 뒤, 봇 144판에서 진화한 무기가 낸 처치 몫으로 다시 고름: 포탑 41% · 허수아비 6%). 카드에 보이는 피해 숫자에도 곱한다
export const KIT_TUNE = Object.freeze({ split: 1.8, firefly: 4, orbit: 1.8, meteor: 1.35, turret: 1.85, totem: 1.8, scarecrow: 2.5 });
export const KIT_RING_FIELD = 1.5; // 원을 둘러 깐 큰 장판은 저절로 깔리는 장판보다 이만큼 더 뜨겁다(원 그리기는 의무가 아니라 덤이다)
export const KIT_RING = Object.freeze([1.4, 1.75, 2.1, 2.45, 2.8]); // 다올이 원을 닫는 순간의 한 방도 장판 단계를 따라 세진다(예전엔 1단계와 5단계가 같아 올려도 티가 안 났다)
export const KIT_BUILD_EVERY = Object.freeze({ scarecrow: 0.6 }); // 도담 설치물을 다시 세울 때까지의 배수(옛 규칙 18초는 네 무기를 함께 쓰는 판에서 너무 드물다)
// v0.31 도담은 걷는 중에도 세운다: 준비되고 이만큼(초) 지나면 발밑에 저절로 선다. 멈추면 기다리지 않는다(builder.standBuild).
// 넓어진 마을에서는 걷는 시간이 길어, 멈춰야만 서던 설치물이 뒤에 남고 도담만 혼자 약해졌다(봇 20판 가운데 새벽 14, 다른 둘은 40판 모두)
export const KIT_BUILD_WALK = 1.6;
// v0.31 줍는 판의 망치(config BUILDER.hammer를 덮는다): 더 넓게, 더 자주 휘두르고 피해는 포탑 단계를 따른다.
// 도담의 무기는 모두 땅에 서 있어서 몸 가까이를 지키는 것이 망치뿐이다(봇 100판: 맞은 것의 일곱에 다섯이 달라붙은 나방)
export const KIT_HAMMER = Object.freeze({ trigger: 40, radius: 58, knock: 230, cooldown: 0.4 });
// v0.31 캐릭터가 처음부터 드는 무기(탄환 · 포탑)는 단계가 오를수록 한 발도 세진다: 5단계에도 주운 무기의 삼 분의 일이라 다섯 번 올릴 까닭이 없었다
const KIT_SIGN = Object.freeze({ split: Object.freeze([1, 1.1, 1.25, 1.5, 1.85]), turret: Object.freeze([1.3, 1.5, 1.8, 2.2, 2.7]) });
const kitTuned = (id, values) => values.map((value, i) => Math.round(value * (KIT_TUNE[id] || 1) * (KIT_SIGN[id] ? KIT_SIGN[id][i] : 1) * 10) / 10);
export const KIT_SPLIT_PIERCE = Object.freeze([0, 0, 1, 1, 2]); // 탄환 · 포탑 단계별 꿰뚫기(v0.28 판만)
// 반딧불은 첫 무기로 골라도 할 일을 하게 1단계부터 넷, 한 번씩 꿰뚫는다(v0.28 판만. 나머지 수치는 PIO_WEAPONS.firefly)
export const KIT_FIREFLY = Object.freeze({ ...PIO_WEAPONS.firefly, count: Object.freeze([4, 5, 5, 6, 7]), pierce: Object.freeze([1, 1, 2, 2, 3]), interval: Object.freeze([1.3, 1.2, 1.15, 1.1, 1]), damage: Object.freeze([14, 15, 17, 19, 21]), boss: 0.45 });

// v0.31 진화한 무기의 움직임 수치(evoTools.js). 피해는 5단계 수치 × hit.
// 오너 테스트 #10 "아직도 그 무기에 속성만 입힌 것 같다. 이거 진화해서 쓰고 싶다는 느낌을 줘야 돼" → 진화하면 아예 다른 것이 된다. 바탕 무기의 코드는 하나도 쓰지 않는다.
export const EVO_SPEC = Object.freeze({
  // 거인의 손: 떼가 모인 곳 양옆에서 손바닥 둘이 마주친다. squeeze = 가운데로 모이는 힘
  swatter: Object.freeze({ every: 1.5, look: 250, rx: 150, ry: 92, windup: 0.34, stun: 0.4, squeeze: 300, toss: 34, hit: 1.35, boss: 1.4 }),
  // 비룡: 떼 사이를 누비고 다닌다. seg = 몸 마디 수, step = 마디 사이 틱, every초마다 breath초 동안 불을 뿜는다
  coil: Object.freeze({ seg: 11, step: 4, speed: 330, turn: 3.7, look: 260, leash: 300, r: 23, again: 0.32, hit: 1.2, every: 3, breath: 0.85, range: 230, half: 0.4, tick: 0.15, breathHit: 0.7 }),
  // 소독차: 화면을 가로질러 달리며 치고, 지나간 길에 안개를 남긴다
  spray: Object.freeze({ every: 3.2, look: 260, run: 680, speed: 440, r: 42, hit: 4.2, push: 320, step: 48, fogR: 60, fog: 2.6, tick: 0.3, fogHit: 0.62, slow: 0.7 }),
  // 토네이도: 떼를 쫓아다니며 pull 안을 빨아들이고, core에 든 적을 띄워 돌린다
  top: Object.freeze({ speed: 160, look: 340, core: 62, pull: 142, force: 165, spin: 210, tick: 0.25, hit: 0.24, toss: 58, boss: 2.2 }),
  // 초승달: 커다란 초승달 하나가 far까지 갔다가 돌아온다
  boomerang: Object.freeze({ every: 1.85, look: 330, r: 58, far: 420, out: 0.6, hit: 1.6, push: 170 }),
  // 훌라후프: 내 둘레에서 min ↔ max로 커졌다 작아진다
  hoop: Object.freeze({ min: 62, max: 206, breath: 2.3, band: 24, again: 0.42, hit: 0.68, push: 250, spin: 4.4 }),
  // 도깨비방망이: 떼를 내리친다. 잡은 적은 빛을 bonus배로 떨어뜨린다
  flail: Object.freeze({ every: 1.2, look: 215, r: 108, windup: 0.27, stun: 0.3, push: 230, hit: 0.52, toss: 26, bonus: 2, boss: 1.6 }),
  // 범종: 종소리가 화면 끝까지 퍼진다. 맞은 적은 잠깐 멈춘다
  gong: Object.freeze({ every: 3.4, windup: 0.24, radius: 430, speed: 620, stun: 0.55, push: 300, hit: 2.4 }),
  // 고래: 떼 아래에서 솟아올라 leap만큼 날아 다시 떨어진다. 두 번 때린다
  bubble: Object.freeze({ every: 2.8, look: 300, warn: 0.38, r: 116, air: 0.95, leap: 215, high: 128, r2: 100, stun: 0.5, toss: 92, hit: 6.8, hit2: 4.6, boss: 1.35 }),
  // 화산: 걷는 길에 생긴다. 적이 near 안에 오거나 hold초가 지나면 터지고, 용암 bombs개가 떨어진다
  landmine: Object.freeze({ every: 2.1, max: 4, near: 96, arm: 0.5, hold: 4, r: 94, hit: 1.9, push: 240, toss: 52, bombs: 8, span: 1.1, from: 58, to: 176, bombR: 46, bombHit: 0.85, spacing: 90 }),
  // 불꽃놀이: 폭죽이 떼를 쫓아가 크게 터진다
  firefly: Object.freeze({ every: 1.05, count: 5, look: 340, speed: 330, turn: 5.6, life: 1.7, r: 60, push: 90, hit: 0.42, boss: 3.8 }),
  // 해와 달: 커다란 해와 달이 내 둘레를 돈다
  orbit: Object.freeze({ far: 138, r: 31, spin: 2.7, again: 0.42, push: 330, hit: 2.4 }),
  // 혜성: 떼를 지나 화면을 가로지르고 불길을 남긴다
  meteor: Object.freeze({ every: 2.7, look: 280, r: 40, speed: 900, run: 1080, push: 260, hit: 2.6, step: 62, burn: 1.7, burnR: 46, tick: 0.3, burnHit: 0.3 }),
  // ── 캐릭터 무기 ──
  // 해바라기: 발밑에 핀 해바라기가 씨 burst개를 span초 동안 사방으로 뿌린다
  scatter: Object.freeze({ every: 1.5, look: 300, burst: 34, span: 0.6, speed: 430, far: 330, r: 11, pierce: 3, push: 130, hit: 1.3 }),
  // 빛의 창: 머리 위에 뜬 창 count개가 차례로 날아간다. 창 하나는 every초 뒤 다시 뜬다
  snipe: Object.freeze({ count: 5, every: 1.7, gap: 0.2, look: 420, speed: 1150, run: 620, r: 21, push: 200, hit: 1.5, boss: 1.25 }),
  // 핀볼: 내 둘레 기둥 posts개 사이를 공이 별 모양으로 튕긴다. 기둥에 맞을 때마다 둘레가 터진다
  pong: Object.freeze({ posts: 5, far: 166, spin: 0.35, speed: 780, r: 24, push: 240, hit: 1.5, boom: 80, boomHit: 1.7, boss: 2.6 }),
  // 수호신: 커다란 내가 나타나 지팡이를 좌우로 휘두른다
  twin: Object.freeze({ every: 1.7, look: 250, windup: 0.3, gap: 0.34, swings: 2, r: 205, half: 1.35, push: 330, stun: 0.25, hit: 6, boss: 1.2 }),
  // 오로라: 실 위로 장막이 서고, every초마다 장막을 따라 빛이 달린다(run초). reach = 장막에서 닿는 거리
  silk: Object.freeze({ every: 1.5, run: 0.5, reach: 62, push: 200, hit: 1 }),
  // 꽃밭: 꽃 flowers송이가 핀 장판. 적이 near 안에 오면 터지고 regrow초 뒤 다시 핀다. 쓰러진 자리에도 꽃이 핀다(gens번까지)
  blaze: Object.freeze({ every: 2.2, beds: 2, bed: 84, time: 4.4, flowers: 8, near: 34, r: 50, regrow: 1.3, push: 90, hit: 0.9, gens: 3, grow: 2, sprouts: 12, delay: 0.22, boss: 2.2 }),
  // 재봉틀: 커다란 바늘이 len 길이를 stabs번 박고, 실을 당겨 pull 안의 적을 한 줄로 조인다
  needle: Object.freeze({ every: 2.1, look: 270, len: 380, stabs: 11, gap: 0.05, r: 48, toss: 30, pull: 84, stun: 0.5, hit: 1.5, pullHit: 2.6, boss: 2.2 }),
  // 실뜨기: 별 모양으로 실 nodes가닥을 걸고 한꺼번에 조인다
  lasso: Object.freeze({ every: 2.5, look: 280, r: 165, nodes: 7, weave: 0.42, tight: 0.36, to: 52, stun: 0.6, toss: 40, push: 200, lineHit: 0.5, hit: 2.4, boss: 1.4 }),
  // 봉황: dive초 동안 떼를 스치듯 내려왔다 올라간다. 깃털 feathers개가 떨어져 터진다
  kite: Object.freeze({ every: 2.5, look: 290, wide: 640, rise: 230, dive: 0.95, r: 86, push: 220, hit: 5, feathers: 9, featherR: 50, featherHit: 1.5, boss: 2 }),
  // 초가집: 하늘에서 떨어져 깔아뭉개고, second초 뒤 한 번 더 튄다
  anvil: Object.freeze({ every: 2.5, look: 270, warn: 0.42, r: 132, push: 280, stun: 0.7, toss: 46, hit: 3, second: 0.32, r2: 178, hit2: 1.2 }),
  // 기관차: 떼와 떼를 잇는 철길이 깔리고(lay초) 기차 cars칸이 지나간다
  cart: Object.freeze({ every: 3, look: 320, lay: 0.42, run: 760, speed: 620, cars: 5, gap: 48, r: 36, again: 0.2, carHit: 0.8, push: 320, hit: 2, boss: 1.6 }),
});

// v0.33 속성마다 진화한 무기가 움직이는 법도 달라진다: 번개 = 더 자주(every, 늘 돌아다니는 것은 fast), 얼음 = 더 크게(size), 독 = 더 오래(time), 바람 = 더 멀리 · 빠르게(reach).
// 화염 · 폭발은 때린 자리에 남는 것이 크다. EVO_MOLD = 무기마다 어느 수치가 그 넷에 드나(같은 낱말이라도 무기마다 뜻이 다르다: 기차의 gap은 칸 사이 거리다)
export const EL_MOLD = Object.freeze({
  thunder: Object.freeze({ every: 0.82, fast: 1.2 }), flame: Object.freeze({}), frost: Object.freeze({ size: 1.2 }), venom: Object.freeze({ time: 1.4 }), gust: Object.freeze({ reach: 1.25 }), blast: Object.freeze({}),
});
const EVO_MOLD = Object.freeze({
  swatter: { every: ['every', 'windup'], size: ['rx', 'ry'], time: ['stun'], reach: ['look'] },
  coil: { every: ['again', 'tick', 'every'], size: ['r'], time: ['breath'], reach: ['speed', 'range'] },
  spray: { every: ['every'], size: ['r', 'fogR'], time: ['fog'], reach: ['speed', 'run'] },
  top: { every: ['tick'], fast: ['speed'], size: ['core'], time: [], reach: ['speed', 'pull', 'force'] },
  boomerang: { every: ['every'], size: ['r'], time: [], reach: ['far', 'look'] },
  hoop: { every: ['again', 'breath'], size: ['band'], time: [], reach: ['max'] },
  flail: { every: ['every', 'windup'], size: ['r'], time: ['stun'], reach: ['look'] },
  gong: { every: ['every'], size: ['radius'], time: ['stun'], reach: ['radius', 'speed'] },
  bubble: { every: ['every'], size: ['r', 'r2'], time: ['stun'], reach: ['leap', 'look'] },
  landmine: { every: ['every'], size: ['r', 'bombR'], time: ['span'], reach: ['to'] },
  firefly: { every: ['every'], size: ['r'], time: [], reach: ['speed', 'look'] },
  orbit: { every: ['again'], size: ['r'], time: [], reach: ['far', 'spin'] },
  meteor: { every: ['every'], size: ['r', 'burnR'], time: ['burn'], reach: ['speed', 'run'] },
  scatter: { every: ['every'], size: ['r'], time: [], reach: ['far', 'speed'] },
  snipe: { every: ['every', 'gap'], size: ['r'], time: [], reach: ['run', 'speed'] },
  pong: { every: [], fast: ['speed'], size: ['r', 'boom'], time: [], reach: ['far', 'speed'] },
  twin: { every: ['every', 'windup', 'gap'], size: ['r'], time: ['stun'], reach: ['half'] },
  silk: { every: ['every', 'run'], size: ['reach'], time: [], reach: ['reach'] },
  blaze: { every: ['every', 'regrow'], size: ['bed', 'r'], time: ['time'], reach: ['near'] },
  needle: { every: ['every', 'gap'], size: ['r', 'pull'], time: ['stun'], reach: ['len'] },
  lasso: { every: ['every', 'weave'], size: ['r'], time: ['stun'], reach: ['look'] },
  kite: { every: ['every'], size: ['r', 'featherR'], time: [], reach: ['wide', 'look'] },
  anvil: { every: ['every'], size: ['r', 'r2'], time: ['stun'], reach: ['look'] },
  cart: { every: ['every'], size: ['r'], time: [], reach: ['run', 'speed'] },
});
const evoMolded = new Map();
// 이 판에서 진화한 무기의 움직임 수치(합친 속성의 몫이 든 것). 그림도 같은 것을 읽는다
export function evoSpec(state, id) {
  const el = fusedEl(state, id);
  if (!el || !EVO_MOLD[id] || !Object.keys(EL_MOLD[el]).length) return EVO_SPEC[id];
  const key = `${id}|${el}`;
  let spec = evoMolded.get(key);
  if (!spec) {
    spec = { ...EVO_SPEC[id] };
    for (const [kind, k] of Object.entries(EL_MOLD[el])) for (const field of EVO_MOLD[id][kind] || []) spec[field] *= k;
    evoMolded.set(key, Object.freeze(spec));
  }
  return spec;
}
// 캐릭터 기본 무기(빛줄기 · 포탄 · 장승 · 로봇: evoForms.js)가 같은 몫을 곱할 때
export function elMold(state, id, kind) {
  const el = fusedEl(state, id);
  return (el && EL_MOLD[el][kind]) || 1;
}

// 진화한 무기: 5단계 모양에 더하는 것(빼는 것은 없다). power = 한 방 배율(재는 틀 scripts/weapon-bench.mjs로 맞춘 값)
export const FUSE_SPEC = Object.freeze({
  perLevel: 0.12, // 진화한 뒤 한 단계마다 한 방 +12%
  slots: 3, // 한 창에 보이는 짝 수
  stop: 1.24, // 합치는 순간 화면이 멎는 시간. 그 사이 렌더(evoFx.js)가 속성이 붙고 → 하얀 그림자로 바뀌고 → 새 모습이 튀어나오는 장면을 보인다
  guard: 2.2, // 그 뒤 무적(멎은 시간은 세지 않는다)
  wipe: Object.freeze({ r: 430, hit: 14, boss: 0.05 }), // 진화하는 순간 화면을 쓸어 버린다(나방 체력의 hit배)
  power: Object.freeze({
    split: 1, silk: 0.7, blaze: 1, turret: 0.48, totem: 1.3, scarecrow: 0.9, firefly: 1.45, orbit: 1.6, meteor: 1.7,
    swatter: 1.3, coil: 1.55, spray: 1.45, top: 1.25, boomerang: 1.45, hoop: 1.5, flail: 1.05, gong: 1.8, bubble: 1.15, landmine: 1.45,
    scatter: 1.5, snipe: 0.38, pong: 0.74, twin: 0.5, needle: 1.4, lasso: 0.9, kite: 1.1, anvil: 1.05, cart: 2.1,
  }),
  // 카드에 적는 배수: 떼를 상대로 5단계 무기의 몇 배나 세지나(재는 틀 scripts/weapon-bench.mjs, 여섯 속성의 가운데. 시험이 어긋나지 않는지 본다)
  times: Object.freeze({
    swatter: 4, coil: 4.5, spray: 3, top: 7.5, boomerang: 3.5, hoop: 4, flail: 6.5, gong: 4.5, bubble: 3.5, landmine: 5, firefly: 5, orbit: 4, meteor: 2.5,
    split: 6.5, silk: 4.5, blaze: 3.5, turret: 6.5, totem: 6.5, scarecrow: 5.5, scatter: 4, snipe: 3, pong: 4.5, twin: 6, needle: 3, lasso: 3.5, kite: 3, anvil: 3, cart: 2.5,
  }),
  // 짝마다 고르는 배율: 속성을 따로 든 것보다 덜 세지는 짝은 올리고, 넘치는 짝은 낮춘다(재는 틀로 맞춘 값)
  pairPower: Object.freeze({
    split: Object.freeze({ gust: 1.22 }), landmine: Object.freeze({ gust: 1.4 }), gong: Object.freeze({ flame: 1.35, frost: 1.35, blast: 1.35 }), meteor: Object.freeze({ gust: 1.1, frost: 1.2 }), snipe: Object.freeze({ gust: 1.1 }), cart: Object.freeze({ gust: 0.85, flame: 1.1, frost: 1.2, blast: 1.15 }),
  }),
  // 캐릭터 기본 무기의 모양이 커지는 몫(개수 · 크기). 함께 쓰는 무기는 EVO_SPEC이 맡는다
  extra: Object.freeze({
    split: Object.freeze({ pierce: 1, r: 1.3 }), silk: Object.freeze({ width: 1.6, big: 2.4, life: 1.6, cap: 1.5 }), blaze: Object.freeze({ max: 1 }), turret: Object.freeze({ max: 1, pierce: 1 }), totem: Object.freeze({ radius: 1.15 }), scarecrow: Object.freeze({ radius: 1.15 }),
  }),
});

// 누적 빛 문턱(레벨 2부터). 상한이 없다: 9분 판에 22~25번 오른다(v0.27은 6:40에 29번을 다 올리고 그 뒤가 비었다)
const KIT_LIGHT_STEPS = [20, 34, 50, 66, 82, 97, 112, 126, 140, 154, 168, 182, 196, 210, 224, 238, 252, 266, 280, 294, 306, 318, 330, 342, 354];
export const KIT_LIGHT_LEVELS = Object.freeze((() => {
  const out = [];
  let sum = 0;
  for (let i = 0; i < 90; i++) {
    sum += i < KIT_LIGHT_STEPS.length ? KIT_LIGHT_STEPS[i] : 354 + 12 * (i - KIT_LIGHT_STEPS.length + 1);
    out.push(sum);
  }
  return out;
})());
export const KIT_FIRST_LIGHT_LEVELS = Object.freeze([3, ...KIT_LIGHT_LEVELS.slice(1)]); // 첫 판(튜토리얼)은 첫 등대에서 첫 창

// 카드 뽑기 무게(kitDraft.js)
export const KIT_OFFER = Object.freeze({
  weights: Object.freeze({ ownWeapon: 3.2, ownElement: 3.4, newWeapon: 2.4, newElement: 2.4, fused: 2, ownGear: 1.5, newGear: 1.2, ownVillage: 1.1, newVillage: 0.8 }),
  freshWeaponUntil: 3, // 이 창까지는 새 무기를 꼭 한 장
  elementFrom: 3, // 이 창부터는 속성이 하나도 없으면 꼭 한 장
  dryMax: 2, // 가진 무기 · 속성의 다음 단계가 이만큼 안 나오면 꼭 넣는다
  sideMax: 2, // 장비 · 마을 카드는 한 창에 이만큼까지
  goldGain: 2, // 금빛 창 카드는 두 단계씩
  starPull: 0.15, // 대장간 ★마다 그 무기가 새 무기 카드로 나올 무게
  charPull: 4, // 새 무기 카드의 절반이 그 캐릭터만 쓰는 무기가 되게 올리는 무게의 상한(하나만 남으면 계속 그것만 나오지 않게)
  startOwn: 1, // 첫 창에 나오는 전용 무기 수
});

// 속성을 품은 대장: 쓰러뜨리면 그 속성이 든 상자를 떨군다(색으로 보인다). 과수원 장면표의 대장 시각을 이것으로 바꾼다
export const KIT_ELITES = Object.freeze([
  Object.freeze({ at: 42, kinds: Object.freeze(['moth']) }),
  Object.freeze({ at: 90, kinds: Object.freeze(['moth']) }),
  Object.freeze({ at: 225, kinds: Object.freeze(['burr', 'moth']) }),
  Object.freeze({ at: 340, kinds: Object.freeze(['lump', 'burr']) }),
  Object.freeze({ at: 500, kinds: Object.freeze(['boar']) }),
]);

// 마을 아이템의 마지막 단계(v0.27까지는 금빛 진화였다). 켜면 cards.evolved[id]
export const KIT_TOP = Object.freeze({
  tailLantern: '줄 뒤를 노리는 적부터 태웁니다',
  echo: '폭발한 뒤 적을 등대로 빨아들입니다',
  knot: '떨어진 주민이 알아서 돌아옵니다',
});

// 느려짐(enemies.fieldSlow): 얼음 속성 · 모기향 연기
export const KIT_SLOW = Object.freeze({ chill: 0.55, coil: TOOL_SPEC.coil.slow });

// 막 보스가 1초에 깎이는 몫의 상한(damage.soakBoss). 진화한 무기 넷은 v0.27의 상한(5%)을 늘 채워 보스전이 20초 남짓으로 끝났다(봇 84판, v0.27은 40초쯤).
// stun = 기절한 장수풍뎅이는 이만큼 배로 받는다(전에는 상한이 없어 한 번 기절하면 8초 만에 끝나기도 했다)
// last = 마지막 보스의 몫: 기절과 등대 폭발이 더해져 막 보스보다 빨리 끝났다(봇 63판: 왕밤송이 41초 · 왕거미 39초 · 장수풍뎅이 27초)
export const KIT_SOAK = Object.freeze({ perSec: 0.034, burst: 3, over: 0.12, stun: 2.4, last: 0.66 });

// 주워 쓰는 판의 밤: 시각에 따라 체력에 곱한다(difficulty.deepScale). v0.27의 EMBER_NIGHT(능력을 얻을 때마다 밤이 세진다) 자리다.
// 진화하는 순간 적도 함께 단단해지면 "진화했는데 약해진 것 같다"가 된다. 그래서 무엇을 얻었는지와 상관없이 시각으로만 오른다
export const KIT_NIGHT = Object.freeze({
  hp: Object.freeze([[0, 1], [90, 1], [200, 1.6], [330, 2.6], [440, 3.4], [540, 4.2]].map(row => Object.freeze(row))),
  bossHp: Object.freeze([[0, 1.2], [180, 1.7], [390, 2.2], [500, 3.1]].map(row => Object.freeze(row))),
  mothRate: Object.freeze([[0, 1], [180, 1.05], [330, 1.15], [440, 1.2]].map(row => Object.freeze(row))),
});

// 기본 배율: v0.27의 INFUSION.baseScale(0.76) 자리. 무기 칸이 다섯이라 하나하나는 조금 낮춘다(봇으로 맞춘 값)
export const KIT_BASE = 0.8;

const kitFreeze = def => Object.freeze(def);
const kitW = (id, name, what, extra = {}) => kitFreeze({ id, cat: 'weapon', name, icon: id, max: KIT_WEAPON_MAX, what, chars: null, signature: null, ...extra });
// 단위 없는 길이(크기 · 거리 · 속도)는 처음 단계의 몇 %인지로 보인다: "크기 54 → 60"은 아무 뜻이 없다
const KIT_PCT = new Set(['크기', '범위', '폭발 범위', '거리', '속도', '줄 길이', '유인 범위']);
const kitStat = (key, label, values, unit = '', extra = {}) => kitFreeze({ key, label, values, unit, pct: KIT_PCT.has(label) && !unit, lower: label === '쿨타임', gain: null, ...extra });
const toolStat = (id, key, label, unit = '', extra = {}) => kitStat(key, label, TOOL_SPEC[id][key], unit, extra);

// 무기 목록. step = 그 단계를 깨면 열린다(0 = 처음부터). what = 처음 얻을 때 카드 한 줄. stats = 단계마다 바뀌는 수치(카드 글이 여기서 나온다)
export const KIT_WEAPONS = Object.freeze([
  // ── 함께 쓰는 무기 13 ──
  kitW('swatter', '파리채', '가까운 적을 파리채로 내리칩니다', { step: 0, stats: [toolStat('swatter', 'swings', '연속', '번'), toolStat('swatter', 'damage', '피해'), toolStat('swatter', 'radius', '크기'), toolStat('swatter', 'every', '쿨타임', '초')] }),
  kitW('coil', '모기향', '주변에 모기향 연기를 피웁니다', { step: 0, stats: [toolStat('coil', 'damage', '피해'), toolStat('coil', 'radius', '범위')] }),
  kitW('spray', '분무기', '등 뒤로 벌레약을 뿌립니다', { step: 0, stats: [toolStat('spray', 'damage', '피해'), toolStat('spray', 'range', '거리'), toolStat('spray', 'on', '뿌리는 시간', '초')] }),
  kitW('top', '팽이', '여기저기 튕기면서 적을 때립니다', { step: 0, stats: [toolStat('top', 'count', '팽이', '개'), toolStat('top', 'damage', '피해'), toolStat('top', 'speed', '속도')] }),
  kitW('boomerang', '부메랑', '던지면 적을 때리고 돌아옵니다', { step: 0, stats: [toolStat('boomerang', 'count', '부메랑', '개'), toolStat('boomerang', 'damage', '피해'), toolStat('boomerang', 'far', '거리'), toolStat('boomerang', 'every', '쿨타임', '초')] }),
  kitW('hoop', '굴렁쇠', '걷는 방향으로 굴러가며 적을 뚫습니다', { step: 1, stats: [toolStat('hoop', 'count', '굴렁쇠', '개'), toolStat('hoop', 'damage', '피해'), toolStat('hoop', 'r', '크기'), toolStat('hoop', 'every', '쿨타임', '초')] }),
  kitW('flail', '쇠공', '쇠공을 끌고 다닙니다. 빠를수록 세집니다', { step: 1, stats: [toolStat('flail', 'damage', '피해'), toolStat('flail', 'r', '크기'), toolStat('flail', 'len', '줄 길이')] }),
  kitW('gong', '징', '징을 울려 주변 적을 밀어냅니다', { step: 0, stats: [toolStat('gong', 'rings', '연속', '번'), toolStat('gong', 'damage', '피해'), toolStat('gong', 'radius', '범위'), toolStat('gong', 'every', '쿨타임', '초')] }),
  kitW('bubble', '비눗방울', '적을 비눗방울에 가뒀다가 터뜨립니다', { step: 2, stats: [toolStat('bubble', 'count', '비눗방울', '개'), toolStat('bubble', 'damage', '피해'), toolStat('bubble', 'pop', '폭발 범위'), toolStat('bubble', 'every', '쿨타임', '초')] }),
  kitW('landmine', '지뢰', '지나간 자리에 지뢰를 놓습니다', { step: 0, stats: [toolStat('landmine', 'damage', '피해'), toolStat('landmine', 'radius', '폭발 범위'), toolStat('landmine', 'max', '최대', '개'), toolStat('landmine', 'every', '쿨타임', '초')] }),
  kitW('firefly', '반딧불', '반딧불이 적을 끝까지 쫓아갑니다', { step: 0, stats: [kitStat('count', '반딧불', KIT_FIREFLY.count, '마리'), kitStat('damage', '피해', kitTuned('firefly', KIT_FIREFLY.damage)), kitStat('pierce', '관통', KIT_FIREFLY.pierce, '번'), kitStat('interval', '쿨타임', KIT_FIREFLY.interval, '초')] }),
  kitW('orbit', '회전 등불', '내 주위를 돌면서 적을 때립니다', { step: 0, stats: [kitStat('count', '등불', PIO_WEAPONS.orbit.count, '개'), kitStat('damage', '피해', kitTuned('orbit', PIO_WEAPONS.orbit.damage)), kitStat('hitR', '크기', PIO_WEAPONS.orbit.hitR), kitStat('radius', '거리', PIO_WEAPONS.orbit.radius)] }),
  kitW('meteor', '운석', '적이 있는 곳에 운석이 떨어집니다', { step: 3, stats: [kitStat('count', '운석', PIO_WEAPONS.meteor.count, '개'), kitStat('radius', '폭발 범위', PIO_WEAPONS.meteor.radius), kitStat('interval', '쿨타임', PIO_WEAPONS.meteor.interval, '초')] }),
  // ── 캐릭터 기본 무기(처음부터 갖고 있고 네 칸에 세지 않는다) ──
  kitW('split', '탄환', '가까운 적을 자동으로 쏩니다', { chars: ['pio'], signature: 'pio', stats: [kitStat('shots', '탄환', PIO_WEAPONS.split.spread.map(list => list.length), '발'), kitStat('pierce', '관통', KIT_SPLIT_PIERCE, '번'), kitStat('damage', '피해', kitTuned('split', PIO_WEAPONS.split.damageScale.map(value => value * PLAYER.shotDamage))), kitStat('r', '크기', PIO_WEAPONS.split.r)] }),
  kitW('silk', '실', '지나간 길에 적을 태우는 실이 남습니다', { chars: ['daol'], signature: 'daol', stats: [toolStat('silk', 'damage', '피해', '/초'), kitStat('life', '지속 시간', [0, 1, 2, 3, 4].map(i => THREAD.lifetime + DAOL_WEAPONS.silk.lifePerLevel * i), '초'), kitStat('width', '굵기', DAOL_WEAPONS.silk.width.map(v => Math.round(v * 100)), '%')] }),
  kitW('blaze', '장판', '적이 모인 곳에 장판을 깝니다', { chars: ['daol'], signature: 'daol', stats: [toolStat('blaze', 'count', '장판', '개'), toolStat('blaze', 'damage', '피해', '/초'), toolStat('blaze', 'r', '크기'), toolStat('blaze', 'every', '쿨타임', '초')] }),
  kitW('turret', '포탑', '포탑을 세웁니다. 멈춰 있으면 더 빠릅니다', { chars: ['dodam'], signature: 'dodam', stats: [kitStat('max', '최대', BUILDER.turret.max, '개'), kitStat('damage', '피해', kitTuned('turret', [0, 1, 2, 3, 4].map(() => BUILDER.turret.damage))), kitStat('shots', '한 번에', BUILDER.turret.shots, '발'), kitStat('pierce', '관통', KIT_SPLIT_PIERCE, '번'), kitStat('fire', '쿨타임', BUILDER.turret.fire, '초'), kitStat('life', '지속 시간', BUILDER.turret.life, '초')] }),
  // ── 캐릭터마다 따로 나오는 무기(네 칸에 든다) ──
  kitW('scatter', '산탄', '가까운 적에게 총알을 넓게 뿌립니다', { chars: ['pio'], step: 0, stats: [toolStat('scatter', 'pellets', '총알', '발'), toolStat('scatter', 'damage', '피해'), toolStat('scatter', 'pierce', '관통', '번'), toolStat('scatter', 'range', '거리'), toolStat('scatter', 'every', '쿨타임', '초')] }),
  kitW('snipe', '저격', '가장 튼튼한 적을 노려 꿰뚫습니다', { chars: ['pio'], step: 0, stats: [toolStat('snipe', 'shots', '연속', '발'), toolStat('snipe', 'damage', '피해'), toolStat('snipe', 'every', '쿨타임', '초')] }),
  kitW('pong', '핑퐁', '공이 적들 사이를 튕겨 다닙니다', { chars: ['pio'], step: 0, stats: [toolStat('pong', 'balls', '공', '개'), toolStat('pong', 'bounces', '튕기는 횟수', '번'), toolStat('pong', 'damage', '피해'), toolStat('pong', 'every', '쿨타임', '초')] }),
  kitW('twin', '분신', '분신이 따라다니면서 같이 쏩니다', { chars: ['pio'], step: 0, stats: [toolStat('twin', 'count', '분신', '명'), toolStat('twin', 'pierce', '관통', '번'), toolStat('twin', 'damage', '피해'), toolStat('twin', 'fire', '쿨타임', '초')] }),
  kitW('needle', '바늘', '적을 꿰뚫고 지나간 자리에 실을 남깁니다', { chars: ['daol'], step: 0, stats: [toolStat('needle', 'count', '바늘', '개'), toolStat('needle', 'damage', '피해'), toolStat('needle', 'seam', '실 지속 시간', '초'), toolStat('needle', 'every', '쿨타임', '초')] }),
  kitW('lasso', '올가미', '적을 한데 모아 꽉 조입니다', { chars: ['daol'], step: 0, stats: [toolStat('lasso', 'count', '올가미', '개'), toolStat('lasso', 'damage', '피해'), toolStat('lasso', 'r', '크기'), toolStat('lasso', 'every', '쿨타임', '초')] }),
  kitW('kite', '연', '연이 날아다니면서 적을 들이받습니다', { chars: ['daol'], step: 0, stats: [toolStat('kite', 'count', '연', '개'), toolStat('kite', 'damage', '피해'), toolStat('kite', 'len', '줄 길이'), toolStat('kite', 'r', '크기')] }),
  kitW('totem', '토템', '불을 뿜는 토템을 세웁니다', { chars: ['dodam'], step: 0, stats: [kitStat('max', '최대', BUILDER.totem.max, '개'), kitStat('radius', '범위', BUILDER.totem.radius), kitStat('slow', '감속', BUILDER.totem.slow, '', { gain: '맞은 적이 느려짐' })] }),
  kitW('scarecrow', '허수아비', '적을 끌어모은 뒤 폭발합니다', { chars: ['dodam'], step: 0, stats: [kitStat('max', '최대', BUILDER.scarecrow.max, '개'), kitStat('burstDamage', '폭발 피해', BUILDER.scarecrow.burstDamage), kitStat('taunt', '유인 범위', BUILDER.scarecrow.taunt), kitStat('hp', '체력', BUILDER.scarecrow.hp)] }),
  kitW('anvil', '모루', '적 머리 위로 모루를 떨어뜨립니다', { chars: ['dodam'], step: 0, stats: [toolStat('anvil', 'count', '모루', '개'), toolStat('anvil', 'damage', '피해'), toolStat('anvil', 'r', '크기'), toolStat('anvil', 'every', '쿨타임', '초')] }),
  kitW('cart', '수레', '수레를 굴려 적을 밀어냅니다', { chars: ['dodam'], step: 0, stats: [toolStat('cart', 'count', '수레', '대'), toolStat('cart', 'damage', '피해'), toolStat('cart', 'run', '거리'), toolStat('cart', 'every', '쿨타임', '초')] }),
]);
export const KIT_WEAPON_BY_ID = Object.freeze(Object.fromEntries(KIT_WEAPONS.map(item => [item.id, item])));
export const KIT_SHARED = Object.freeze(KIT_WEAPONS.filter(item => !item.chars).map(item => item.id));
// 처음에는 닫힌 함께 쓰는 무기, 열리는 차례대로. 스테이지 단계를 깨거나 봉인 상자를 등대로 데려오면 열린다
export const KIT_LATE = Object.freeze(KIT_WEAPONS.filter(item => !item.chars && item.step > 0).sort((a, b) => a.step - b.step).map(item => item.id));
// 전설(3막 보스가 떨구는 봉인 상자. 대장간에서 엽전으로 푼다)
export const KIT_LEGENDS = Object.freeze({ pio: 'milkyway', daol: 'moonHalo', dodam: 'fireTower' });
// 대장간 목록: 기본 무기 → 그 캐릭터만 쓰는 무기 → 함께 쓰는 무기 → 전설
export const kitForgeIds = char => [
  ...KIT_WEAPONS.filter(item => item.signature === char).map(item => item.id),
  ...KIT_WEAPONS.filter(item => item.chars && item.chars.includes(char) && item.signature !== char).map(item => item.id),
  ...KIT_SHARED,
  KIT_LEGENDS[char],
];

const kitE = (id, name, pre, color, dark, what, fused, stats) => kitFreeze({ id, cat: 'element', name, pre, icon: `el-${id}`, max: KIT_ELEMENT_MAX, color, dark, what, fused, stats });
const soloStat = (id, key, label, unit = '') => kitStat(key, label, ELEMENT_SPEC[id].solo[key], unit);
// 속성: what = 혼자 있을 때, fused = 무기와 합쳤을 때, pre = 진화한 무기 이름 앞에 붙는 말(벼락 토네이도)
export const KIT_ELEMENTS = Object.freeze([
  kitE('thunder', '번개', '벼락', '#ffe95c', '#a8761a', '가까운 적에게 벼락이 떨어집니다', '공격이 빨라지고 주변에 벼락이 떨어집니다', [soloStat('thunder', 'count', '벼락', '번'), soloStat('thunder', 'every', '쿨타임', '초')]),
  kitE('flame', '화염', '화염', '#ff8a3c', '#a03a10', '적이 모인 곳에 불이 납니다', '때린 자리에 불이 나서 계속 탑니다', [soloStat('flame', 'r', '범위'), soloStat('flame', 'life', '지속 시간', '초')]),
  kitE('frost', '얼음', '얼음', '#8fe3ff', '#2a6f9a', '주변 적을 느리게 하고 가끔 얼립니다', '더 커지고, 때린 자리에 얼음 기둥이 솟습니다', [soloStat('frost', 'r', '범위'), soloStat('frost', 'freeze', '빙결', '초'), soloStat('frost', 'every', '쿨타임', '초')]),
  kitE('venom', '독', '맹독', '#a6e84f', '#4a7a1c', '지나간 자리에 독을 남깁니다', '때린 자리에서 독구름이 나와 적을 쫓아갑니다', [soloStat('venom', 'r', '범위'), soloStat('venom', 'life', '지속 시간', '초')]),
  kitE('gust', '바람', '돌풍', '#d6fff0', '#3f8f7c', '회오리가 적을 빨아들입니다', '더 멀리 가고, 회오리가 나와 적을 끌고 갑니다', [soloStat('gust', 'count', '회오리', '개'), soloStat('gust', 'r', '크기')]),
  kitE('blast', '폭발', '폭발', '#ff9de0', '#a0367a', '적이 모인 곳에 폭죽을 던집니다', '때린 자리가 잠시 뒤 더 크게 터집니다', [soloStat('blast', 'count', '폭죽', '개'), soloStat('blast', 'r', '폭발 범위'), soloStat('blast', 'every', '쿨타임', '초')]),
]);
export const KIT_ELEMENT_BY_ID = Object.freeze(Object.fromEntries(KIT_ELEMENTS.map(item => [item.id, item])));

// v0.31 진화하면 다른 것이 된다(팽이 → 토네이도). "번개 왕팽이"는 아무리 봐도 팽이에 번개를 입힌 것이다(오너 테스트 #10).
// v0.33 그 이름 앞에 속성마다 정해진 말이 붙는다: 벼락 토네이도 · 얼음 토네이도(오너 메모 #12 "속성이 다르면 수식어를 다르게"). 하는 일도 다르다(EL_MOLD · trait).
// what = 카드 · 가방의 한 줄. show = 아직 진화하지 않은 무기 카드에 미리 보이는 그림의 속성(든 속성이 있으면 그것). form = 옛 진화 움직임을 함께 켜는 표시. 나머지는 EVO_SPEC
const kitEvo = (name, what, show, form = null) => kitFreeze({ name, what, show, form });
export const KIT_EVOLVED = Object.freeze({
  swatter: kitEvo('거인의 손', '큰 손 두 개가 적을 내리칩니다', 'thunder'),
  coil: kitEvo('비룡', '용이 날아다니며 불을 뿜습니다', 'flame'),
  spray: kitEvo('소독차', '적을 치고 달리며 약을 뿌립니다', 'venom'),
  top: kitEvo('토네이도', '적을 쫓아가 빨아들입니다', 'gust'),
  boomerang: kitEvo('초승달', '큰 초승달이 날아갔다 돌아옵니다', 'thunder'),
  hoop: kitEvo('훌라후프', '커졌다 작아지며 적을 밀어냅니다', 'blast'),
  flail: kitEvo('도깨비방망이', '잡은 적이 경험치를 2배로 줍니다', 'flame'),
  gong: kitEvo('범종', '종소리를 들은 적이 모두 멈춥니다', 'thunder'),
  bubble: kitEvo('고래', '고래가 적들 밑에서 솟아오릅니다', 'frost'),
  landmine: kitEvo('화산', '걸어간 길에서 용암이 터집니다', 'flame'),
  firefly: kitEvo('불꽃놀이', '폭죽이 적을 쫓아가 터집니다', 'blast'),
  orbit: kitEvo('해와 달', '해와 달이 내 주위를 돕니다', 'flame'),
  meteor: kitEvo('혜성', '화면을 가로질러 불길을 남깁니다', 'frost'),
  split: kitEvo('광선', '빛줄기 둘이 돌면서 적을 벱니다', 'thunder', 'b'),
  scatter: kitEvo('해바라기', '사방으로 해바라기씨를 쏩니다', 'flame'),
  snipe: kitEvo('빛의 창', '창 다섯 개가 적에게 날아갑니다', 'thunder'),
  pong: kitEvo('핀볼', '쇠구슬이 기둥에 튕겨 터집니다', 'blast'),
  twin: kitEvo('수호신', '거대한 분신이 지팡이를 휘두릅니다', 'thunder'),
  silk: kitEvo('오로라', '오로라가 실을 타고 적을 태웁니다', 'gust'),
  blaze: kitEvo('꽃밭', '적이 밟으면 터지는 꽃이 핍니다', 'blast'),
  needle: kitEvo('재봉틀', '커다란 바늘이 적을 박음질합니다', 'frost'),
  lasso: kitEvo('실뜨기', '별 모양 실로 묶어서 조입니다', 'venom'),
  kite: kitEvo('봉황', '적을 덮치고 깃털을 떨어뜨립니다', 'flame'),
  turret: kitEvo('박격포', '적이 모인 곳에 포탄을 쏩니다', 'flame', 'b'),
  totem: kitEvo('장승', '주변 적을 끌어당깁니다', 'gust', 'b'),
  scarecrow: kitEvo('로봇', '로봇이 걸어 다니며 적을 밟습니다', 'thunder', 'b'),
  anvil: kitEvo('초가집', '하늘에서 초가집이 떨어집니다', 'gust'),
  cart: kitEvo('기관차', '철길이 깔리고 기차가 지나갑니다', 'flame'),
});

// 피해 원인 → 무기 id(damage.js가 무기별 피해를 세고, 진화한 무기의 속성을 부른다). 속성 자신의 피해(el-…)는 여기 없다: 되풀이해 물리지 않는다
export const KIT_CAUSE_WEAPON = Object.freeze({
  shot: 'split', star: 'split', pillar: 'split',
  firefly: 'firefly', fireflyBurst: 'firefly',
  orbit: 'orbit', halo: 'orbit',
  meteor: 'meteor', crater: 'meteor',
  burn: 'silk', starWrap: 'silk',
  loop: 'blaze', ember: 'blaze', emberPool: 'blaze', firePillar: 'blaze', ring: 'blaze',
  turret: 'turret', phoenix: 'turret', shell: 'turret',
  totem: 'totem',
  scarecrow: 'scarecrow', stomp: 'scarecrow',
  milkyway: 'milkyway', milkyDust: 'milkyway', moonHalo: 'moonHalo', fireTower: 'fireTower',
  swatter: 'swatter', coil: 'coil', dragon: 'coil', spray: 'spray', truck: 'spray', fog: 'spray', top: 'top', storm: 'top', boomerang: 'boomerang', hoop: 'hoop', flail: 'flail', gong: 'gong', bubble: 'bubble', landmine: 'landmine',
  silk: 'silk', veil: 'silk', flare: 'silk', field: 'blaze', petal: 'blaze', needle: 'needle', stitch: 'needle', lasso: 'lasso', kite: 'kite', kiteLine: 'kite',
  scatter: 'scatter', snipe: 'snipe', pong: 'pong', twin: 'twin', anvil: 'anvil', cart: 'cart',
});

// ── 도우미(상태를 읽기만 한다) ──
export function createDraft(options) {
  if (!options) return null;
  return {
    open: Array.isArray(options.open) ? [...options.open] : null, // 열린 함께 쓰는 무기(null = 모두)
    avoid: Array.isArray(options.avoid) ? [...options.avoid] : [], // 지난 판 첫 창에 나온 것(첫 창에서 뒤로 미룬다)
    start: true, // 첫 무기 고르기가 밀려 있다
    windows: 0, // 레벨업 창 수
    fused: {}, // 무기 id → { el, t, plus(진화한 뒤 더 올린 단계) }
    fusions: [], // 진화한 순서 [{ weapon, el, t }]
    fusing: null, // 진화 연출 { weapon, el, t0 }
    dry: { weapon: 0, element: 0 }, // 가진 무기 · 속성의 다음 단계가 안 나온 창 수(운이 나쁠 때 채워 준다)
    hits: [], // 진화한 무기가 맞힌 것(damage.js가 넣고 elements.js가 비운다)
    readyAt: null, // 진화가 준비된 시각(HUD "등대에서 진화")
    want: false, // 준비된 채 등대 원에 들어왔다(진화 창이 열릴 때까지 기억한다)
    skip: false, // "나중에"를 눌렀다(원 밖으로 나가면 풀린다)
    startOffer: [], // 첫 창에 나온 무기 id(다음 판에서 뒤로 미룬다)
  };
}

export const kitDef = id => KIT_WEAPON_BY_ID[id] || KIT_ELEMENT_BY_ID[id] || null;
export const isElement = id => Boolean(KIT_ELEMENT_BY_ID[id]);
export function fusedEl(state, weaponId) {
  const item = state.draft && state.draft.fused[weaponId];
  return item ? item.el : null;
}
// 진화한 뒤 더 올린 단계 수(owned는 5에서 멈춘다: 단계 표를 읽는 옛 코드가 넘친 칸을 읽지 않게)
export function fusePlus(state, weaponId) {
  const item = state.draft && state.draft.fused[weaponId];
  return item ? item.plus : 0;
}
// 진화한 무기의 덧붙는 모양(없으면 fallback). key = count · radius · r …
export function fuseExtra(state, weaponId, key, fallback) {
  if (!fusedEl(state, weaponId)) return fallback;
  const extra = FUSE_SPEC.extra[weaponId];
  return extra && extra[key] !== undefined ? extra[key] : fallback;
}
// 무기 한 방 배율(items.weaponPower가 곱한다)
export function draftPower(state, weaponId) {
  const sign = KIT_SIGN[weaponId];
  const tune = (KIT_TUNE[weaponId] || 1) * (sign ? sign[Math.max(1, Math.min(5, state.cards.owned[weaponId] || 1)) - 1] : 1);
  if (!fusedEl(state, weaponId)) return tune;
  const form = FUSE_SPEC.pairPower[weaponId] && FUSE_SPEC.pairPower[weaponId][fusedEl(state, weaponId)];
  return tune * (form || 1) * (FUSE_SPEC.power[weaponId] || 1.5) * (1 + FUSE_SPEC.perLevel * fusePlus(state, weaponId));
}
// 가진 속성 [{ id, level }](칸 순서 = 목록 순서)
export function ownedElements(state) {
  const owned = state.cards.owned;
  return KIT_ELEMENTS.filter(item => (owned[item.id] || 0) > 0).map(item => ({ id: item.id, level: owned[item.id] }));
}
// 이 캐릭터에게 나오는 무기인가(기본 무기 포함)
export const kitFor = (item, char) => !item.chars || item.chars.includes(char);
export function kitOpen(state, id) {
  const def = KIT_WEAPON_BY_ID[id];
  if (!def || !state.draft) return false;
  if (def.chars) return true;
  return !state.draft.open || state.draft.open.includes(id);
}
// 네 칸에 든 무기 수(기본 무기와 전설 시험 칸은 세지 않는다)
export function draftWeaponCount(state, char) {
  const owned = state.cards.owned;
  let n = 0;
  const trial = state.trial ? state.trial.weapon : null; // 봉인 상자에서 바로 얻은 무기는 칸을 쓰지 않는다
  for (const item of KIT_WEAPONS) if (item.signature !== char && item.id !== trial && kitFor(item, char) && (owned[item.id] || 0) > 0) n++;
  return n;
}
// 무기 이름: 진화하면 새 이름(벼락 토네이도)
export function kitName(state, id) {
  const def = kitDef(id);
  if (!def) return id;
  const el = state ? fusedEl(state, id) : null;
  return el ? fusedName(id, el) : def.name;
}
// 속성을 모르면(아직 안 가졌으면) 수식어 없이
export const fusedName = (weaponId, el = null) => `${el ? `${KIT_ELEMENT_BY_ID[el].pre} ` : ''}${KIT_EVOLVED[weaponId].name}`;

// 진화 카드의 숫자(오너 테스트 #8 "진화했는데 약해진 것 같다"): 아예 다른 무기라 한 방끼리는 견줄 수 없다. 재어 본 배수 하나만 적는다
export const fuseGain = (weaponId, plus = 0) => `공격력 ${Math.round(FUSE_SPEC.times[weaponId] * (1 + FUSE_SPEC.perLevel * plus) * 10) / 10}배`;
// 진화하면 무엇이 되나: 무기 카드와 가방이 그림과 이름으로 미리 보인다(오너 테스트 #10 "이거 진화해서 쓰고 싶다")
export function kitInto(state, weaponId) {
  if (!KIT_EVOLVED[weaponId] || fusedEl(state, weaponId)) return null;
  const [own] = ownedElements(state).sort((a, b) => b.level - a.level);
  return { weapon: weaponId, name: fusedName(weaponId, own ? own.id : null), el: own ? own.id : KIT_EVOLVED[weaponId].show };
}

// 단계 카드 한 줄: 나아지는 수치만 "부메랑 1 → 2개 · 피해 22 → 26"(크기는 "크기 +11%")
const kitAt = (stat, level) => stat.values[Math.min(stat.values.length, level) - 1];
const kitShow = value => (value >= 10 ? Math.round(value) : value); // 10이 넘으면 소수점은 읽기만 어렵다
export function kitLine(def, level, was = level - 1) {
  if (was < 1) return def.what;
  const parts = [];
  for (const stat of def.stats) {
    const from = kitAt(stat, was);
    const to = kitAt(stat, level);
    if (from === to || (stat.lower ? to > from : to < from)) continue;
    if (stat.gain) parts.push(stat.gain);
    else if (stat.pct) parts.push(`${stat.label} +${Math.round((to / from - 1) * 100)}%`);
    else parts.push(from === 0 ? `${stat.label} ${kitShow(to)}${stat.unit}` : `${stat.label} ${kitShow(from)} → ${kitShow(to)}${stat.unit}`);
  }
  return parts.slice(0, 2).join(' · '); // 카드 한 줄: 앞에서부터 두 가지(목록이 중요한 것부터다)
}
// 지금 단계의 수치 줄(가방 · 정보 창)
export function kitNow(def, level) {
  if (level < 1) return '';
  const parts = [];
  for (const stat of def.stats) {
    const value = kitAt(stat, level);
    if (!value) continue;
    if (stat.gain) parts.push(stat.gain);
    else if (stat.pct) {
      if (level > 1) parts.push(`${stat.label} ${Math.round((value / stat.values[0]) * 100)}%`);
    } else parts.push(`${stat.label} ${kitShow(value)}${stat.unit}`);
  }
  return parts.join(' · ');
}

// 처음 열린 무기 + 깬 단계로 열린 무기 id(깬 단계 수 0~5)
export function kitOpenIds(cleared = 0, found = []) {
  return KIT_WEAPONS.filter(item => !item.chars && ((item.step || 0) <= cleared || found.includes(item.id))).map(item => item.id);
}
