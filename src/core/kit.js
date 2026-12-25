// v0.28 판마다 주워 쓰는 무기 · 속성 · 진화의 목록과 수치(설계 docs/design/afterlight-v028-draft.md).
// 오너 테스트 #8: "무기가 거의 고정 세 개", "진화는 한 개뿐", "중간부턴 업그레이드할 게 없다" → 모든 캐릭터가 함께 쓰는 무기를 판마다 네 개 줍고,
// 무기 5단계 + 속성 3단계를 등대에서 합친다. 어떤 무기든 어떤 속성과도 합쳐지고, 합친 무기는 끝없이 오른다.
// 이 파일은 잎 모듈이다(config만 읽는다): items.js가 배율을 여기서 읽어도 import 고리가 생기지 않는다.
// 켜는 법: startNight({ draft: { open: [무기 id…], avoid: [지난 판 첫 창 id…] } }). 없으면 v0.27 규칙 그대로다.
import { PIO_WEAPONS, DAOL_WEAPONS, BUILDER, THREAD, WEAVER, PLAYER } from './config.js';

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
  // 철퇴: 사슬에 매달려 끌려온다. 빨리 휘두를수록 아프다. 사슬에 닿은 적도 chain배로 다친다
  flail: Object.freeze({ damage: [76, 98, 126, 162, 210], len: [104, 114, 124, 136, 150], r: [22, 25, 28, 32, 38], again: 0.28, slowAt: 80, fastAt: 330, minScale: 0.55, maxScale: 1.6, push: 190, chain: 0.4, chainR: 9 }),
  // 징: 울릴 때마다 소리가 퍼지며 밀어낸다. 3단계부터 두 번 울린다
  gong: Object.freeze({ damage: [21, 27, 33, 42, 54], radius: [118, 132, 146, 164, 188], every: [2.7, 2.6, 2.5, 2.3, 2.1], rings: [1, 1, 2, 2, 2], speed: 400, second: 0.32, secondScale: 0.6, band: 22, push: 290 }),
  // 벌집: 벌이 가장 튼튼한 적에게 붙어 쏘고, 쓰러지면 다음 적으로 간다. 붙어 있는 다른 적도 splash배로 다친다
  hive: Object.freeze({ damage: [9, 11, 14, 18, 23], count: [3, 4, 5, 6, 8], tick: [0.42, 0.4, 0.38, 0.35, 0.32], look: 300, speed: 430, stick: 9, splashR: 34, splash: 0.2, bossScale: 1.2 }),
  // 지뢰: 걸을 때 발밑에 놓는다
  landmine: Object.freeze({ damage: [30, 38, 48, 61, 78], radius: [60, 68, 76, 86, 98], every: [1.35, 1.25, 1.15, 1.05, 0.95], max: [6, 8, 10, 12, 14], arm: 0.4, trigger: 24, spacing: 34, push: 130, walk: 60 }),
});

// 속성 여섯. 혼자 있을 때 하는 일(solo)과 무기와 합쳤을 때 맞은 적에게 하는 일(hit)
// solo의 hit = 기준 한 방(elUnit: 나방 체력을 따라 천천히 큰다)의 몇 배, 합쳤을 때 share = 그 무기 한 방의 몇 배
// 혼자 있는 속성은 재료다: 3단계라도 5단계 무기의 1/3쯤만 한다. 이보다 세면 합치는 순간 오히려 약해진다(재는 틀로 확인, 오너 테스트 #8)
export const ELEMENT_SPEC = Object.freeze({
  thunder: Object.freeze({
    solo: Object.freeze({ every: [1.5, 1.35, 1.2], count: [1, 2, 3], chain: [1, 2, 2], hit: 3.2, range: 300, jump: 110 }),
    fuse: Object.freeze({ again: 0.45, targets: 3, jump: 135, share: 0.75, cap: 6, boss: 1 }),
  }),
  flame: Object.freeze({
    solo: Object.freeze({ every: [2.3, 2.1, 1.8], r: [48, 56, 66], life: [2.4, 2.8, 3.2], hit: 0.55, range: 300 }), // hit = 초당
    fuse: Object.freeze({ again: 0.3, time: 2.4, dps: 0.85, spread: 62, spreadCap: 3, cap: 20, boss: 1 }),
  }),
  frost: Object.freeze({
    solo: Object.freeze({ every: [3, 2.7, 2.3], r: [92, 112, 134], slow: [1.8, 2.2, 2.6], freeze: [0, 0, 0.9], hit: 1.4 }),
    fuse: Object.freeze({ again: 0.25, slowTime: 2, need: 3, freeze: 1.1, gap: 2.4, shatter: 1.6, share: 0.65, cap: 20, boss: 0.95 }),
  }),
  venom: Object.freeze({
    solo: Object.freeze({ every: [0.62, 0.54, 0.46], r: [32, 38, 45], life: [2.6, 3.1, 3.6], hit: 0.5, cap: 12 }), // hit = 초당
    fuse: Object.freeze({ again: 0.2, time: 4, per: 0.2, max: 6, cloudR: 46, cloudTime: 2.2, cloudShare: 0.8, clouds: 10, cap: 20, boss: 1 }),
  }),
  gust: Object.freeze({
    solo: Object.freeze({ count: [1, 1, 2], r: [70, 86, 100], pull: [120, 140, 165], hit: 0.1, tick: 0.4, speed: 78, look: 260 }),
    fuse: Object.freeze({ again: 0.5, r: 104, pull: 235, share: 0.6, most: 3.4, cap: 4, boss: 0.9 }), // most = 나눠 주는 몫의 합(적이 아무리 많아도 한 방의 most × share배까지)
  }),
  blast: Object.freeze({
    solo: Object.freeze({ every: [2.1, 1.9, 1.6], r: [52, 60, 70], count: [1, 1, 2], hit: 0.85, range: 290, flight: 0.45 }),
    fuse: Object.freeze({ again: 0.35, r: 62, share: 0.85, most: 2.8, cap: 5, boss: 0.95 }),
  }),
});

// 옛 무기를 새 무기와 나란히 맞추는 배율(재는 틀로 맞춘 뒤, 봇 144판에서 진화한 무기가 낸 처치 몫으로 다시 고름: 포탑 41% · 허수아비 6%). 카드에 보이는 피해 숫자에도 곱한다
export const KIT_TUNE = Object.freeze({ split: 1.8, firefly: 1.1, orbit: 1.8, meteor: 1.35, silk: 1.55, turret: 1.85, totem: 1.8, scarecrow: 2.9 });
export const KIT_RING = Object.freeze([1, 1.25, 1.5, 1.75, 2]); // 다올이 원을 닫는 순간의 한 방도 장판 단계를 따라 세진다(예전엔 1단계와 5단계가 같아 올려도 티가 안 났다)
export const KIT_BUILD_EVERY = Object.freeze({ scarecrow: 0.6 }); // 도담 설치물을 다시 세울 때까지의 배수(옛 규칙 18초는 네 무기를 함께 쓰는 판에서 너무 드물다)
const kitTuned = (id, values) => values.map(value => Math.round(value * (KIT_TUNE[id] || 1) * 10) / 10);
export const KIT_SPLIT_PIERCE = Object.freeze([0, 0, 1, 1, 2]); // 탄환 · 포탑 단계별 꿰뚫기(v0.28 판만)
// 반딧불은 첫 무기로 골라도 할 일을 하게 1단계부터 셋, 한 번씩 꿰뚫는다(v0.28 판만. 나머지 수치는 PIO_WEAPONS.firefly)
export const KIT_FIREFLY = Object.freeze({ ...PIO_WEAPONS.firefly, count: Object.freeze([3, 4, 5, 6, 7]), pierce: Object.freeze([1, 1, 2, 2, 3]), interval: Object.freeze([1.3, 1.2, 1.15, 1.1, 1]), damage: Object.freeze([10, 12, 13, 15, 18]) });

// v0.30 진화한 도구의 움직임 수치(evoTools.js · tools.js · weapons.js). 5단계 수치(TOOL_SPEC)가 바탕이고 여기 적힌 것만 달라진다.
// 오너 테스트 #9 "지금은 단순 속성부여 같아 보인다": 진화하면 무기마다 움직이는 법이 바뀐다. 무엇을 하는지는 KIT_EVOLVED의 한 줄
export const EVO_SPEC = Object.freeze({
  swatter: Object.freeze({ wide: 1.6, squeeze: 210, windup: 0.18 }), // 쌍파리채: 양옆 wide배까지 덮고 가운데로 몰아친다
  coil: Object.freeze({ grow: 1.2, every: 0.34, drops: 3, reach: 1.3, splash: 40, hit: 1.15 }), // 먹구름: every초마다 적 drops마리 위로 빗줄기(hit = 연기 한 번의 몇 배)
  spray: Object.freeze({ arms: 4, half: 0.27, spin: 2.3, range: 1.15 }), // 스프링클러: 네 줄기가 쉬지 않고 돈다
  top: Object.freeze({ r: 2.35, hit: 1.75, again: 0.34, shock: 92, shockHit: 0.8, gap: 0.5, push: 200 }), // 왕팽이: 적에 튕기지 않고 뚫고 다니다 화면 끝에 부딪히면 둘레가 울린다
  boomerang: Object.freeze({ r: 1.5, stay: 0.9, gap: 0.2, hit: 0.62, drift: 26 }), // 표창: 멀리 간 자리에서 stay초 동안 돌며 gap초마다 벤다
  hoop: Object.freeze({ r: 1.4, count: 2, speed: 300, out: 0.95, push: 190 }), // 수레바퀴: out초 굴러갔다가 내 쪽으로 되돌아 지나간다
  flail: Object.freeze({ spin: 3.7, reach: 0.95, breathe: 0.13, r: 1.12, hit: 0.34 }), // 쌍철퇴: 걷지 않아도 둘이 마주 보고 돈다(쉬지 않고 닿으니 한 번은 hit배로 낮다)
  gong: Object.freeze({ radius: 1.25, back: 0.55, speed: 430 }), // 범종: 끝까지 퍼진 울림이 되돌아오며 한 번 더 때린다
  hive: Object.freeze({ hit: 4.1, r: 34, speed: 660, rest: 0.22, past: 120, look: 330, lines: 8, push: 240, bossScale: 1 }), // 여왕벌: 적이 가장 많이 늘어선 쪽으로 뚫고 지나간다
  landmine: Object.freeze({ lay: 3, side: 52, chain: 124, delay: 0.09, r: 1.08, max: 13, hit: 0.76 }), // 지뢰밭: 셋씩 놓고, 하나가 터지면 chain 안의 지뢰가 이어서 터진다
  orbit: Object.freeze({ count: 12, arms: 2, from: 30, far: 236, turns: 0.6, time: 3, spin: 0.55, hitR: 19, hit: 1.15, gap: 0.42 }), // 풍등: 두 갈래로 돌며 멀리 퍼져 나간다
  meteor: Object.freeze({ every: 0.33, star: 3.6 }), // 유성우: 작은 운석이 쉬지 않고, star초마다 큰 별 하나
});

// 진화한 무기: 5단계 모양에 더하는 것(빼는 것은 없다). power = 한 방 배율(재는 틀 scripts/weapon-bench.mjs로 맞춘 값)
export const FUSE_SPEC = Object.freeze({
  perLevel: 0.12, // 진화한 뒤 한 단계마다 한 방 +12%
  slots: 3, // 한 창에 보이는 짝 수
  stop: 1.24, // 합치는 순간 화면이 멎는 시간. 그 사이 렌더(evoFx.js)가 속성이 붙고 → 하얀 그림자로 바뀌고 → 새 모습이 튀어나오는 장면을 보인다
  guard: 2.2, // 그 뒤 무적(멎은 시간은 세지 않는다)
  wipe: Object.freeze({ r: 430, hit: 14, boss: 0.05 }), // 진화하는 순간 화면을 쓸어 버린다(나방 체력의 hit배)
  power: Object.freeze({
    split: 1.5, silk: 1.65, blaze: 1.6, turret: 1.5, totem: 1.6, scarecrow: 1.75, firefly: 1.5, orbit: 1.5, meteor: 1.7,
    swatter: 1.6, coil: 1.5, spray: 1.5, top: 1.5, boomerang: 1.5, hoop: 1.6, flail: 1.5, gong: 1.6, hive: 1.4, landmine: 1.5,
  }),
  // 짝마다 고르는 배율: 속성을 따로 든 것보다 덜 세지는 짝은 올리고, 넘치는 짝은 낮춘다(재는 틀로 맞춘 값)
  pairPower: Object.freeze({}),
  // 옛 무기의 모양이 커지는 몫(개수 · 크기). 도구 열 가지와 등불 · 운석은 EVO_SPEC이 맡는다
  extra: Object.freeze({
    firefly: Object.freeze({ count: 2 }), split: Object.freeze({ pierce: 1, r: 1.3 }), silk: Object.freeze({ width: 1.3, big: 2.4 }), blaze: Object.freeze({ max: 1 }), turret: Object.freeze({ max: 1, pierce: 1 }), totem: Object.freeze({ radius: 1.15 }), scarecrow: Object.freeze({ radius: 1.15 }),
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
const KIT_PCT = new Set(['크기', '범위', '폭발 범위', '거리', '속도', '사슬 길이', '유인 범위']);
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
  kitW('flail', '철퇴', '빨리 움직일수록 세게 때립니다', { step: 1, stats: [toolStat('flail', 'damage', '피해'), toolStat('flail', 'r', '크기'), toolStat('flail', 'len', '사슬 길이')] }),
  kitW('gong', '징', '징을 울려 주변 적을 밀어냅니다', { step: 0, stats: [toolStat('gong', 'rings', '연속', '번'), toolStat('gong', 'damage', '피해'), toolStat('gong', 'radius', '범위'), toolStat('gong', 'every', '쿨타임', '초')] }),
  kitW('hive', '벌집', '벌이 체력 많은 적부터 공격합니다', { step: 2, stats: [toolStat('hive', 'count', '벌', '마리'), toolStat('hive', 'damage', '피해')] }),
  kitW('landmine', '지뢰', '지나간 자리에 지뢰를 놓습니다', { step: 0, stats: [toolStat('landmine', 'damage', '피해'), toolStat('landmine', 'radius', '폭발 범위'), toolStat('landmine', 'max', '최대', '개'), toolStat('landmine', 'every', '쿨타임', '초')] }),
  kitW('firefly', '반딧불', '적을 끝까지 쫓아갑니다', { step: 0, stats: [kitStat('count', '반딧불', KIT_FIREFLY.count, '마리'), kitStat('damage', '피해', kitTuned('firefly', KIT_FIREFLY.damage)), kitStat('pierce', '관통', KIT_FIREFLY.pierce, '번'), kitStat('interval', '쿨타임', KIT_FIREFLY.interval, '초')] }),
  kitW('orbit', '회전 등불', '내 주위를 돌면서 적을 때립니다', { step: 0, stats: [kitStat('count', '등불', PIO_WEAPONS.orbit.count, '개'), kitStat('damage', '피해', kitTuned('orbit', PIO_WEAPONS.orbit.damage)), kitStat('hitR', '크기', PIO_WEAPONS.orbit.hitR), kitStat('radius', '거리', PIO_WEAPONS.orbit.radius)] }),
  kitW('meteor', '운석', '적이 있는 곳에 운석이 떨어집니다', { step: 3, stats: [kitStat('count', '운석', PIO_WEAPONS.meteor.count, '개'), kitStat('radius', '폭발 범위', PIO_WEAPONS.meteor.radius), kitStat('interval', '쿨타임', PIO_WEAPONS.meteor.interval, '초')] }),
  // ── 캐릭터 기본 무기(처음부터 갖고 있고 네 칸에 세지 않는다) ──
  kitW('split', '탄환', '가까운 적을 자동으로 쏩니다', { chars: ['pio'], signature: 'pio', stats: [kitStat('shots', '탄환', PIO_WEAPONS.split.spread.map(list => list.length), '발'), kitStat('pierce', '관통', KIT_SPLIT_PIERCE, '번'), kitStat('damage', '피해', kitTuned('split', PIO_WEAPONS.split.damageScale.map(value => value * PLAYER.shotDamage))), kitStat('r', '크기', PIO_WEAPONS.split.r)] }),
  kitW('silk', '실', '지나간 길에 불붙은 실을 남깁니다', { chars: ['daol'], signature: 'daol', stats: [kitStat('damage', '피해', [0, 1, 2, 3, 4].map(i => Math.round(WEAVER.trailDps * (1 + DAOL_WEAPONS.silk.burnPerLevel * i))), '/초'), kitStat('life', '지속 시간', [0, 1, 2, 3, 4].map(i => THREAD.lifetime + DAOL_WEAPONS.silk.lifePerLevel * i), '초'), kitStat('width', '굵기', DAOL_WEAPONS.silk.width.map(v => Math.round(v * 100)), '%')] }),
  kitW('blaze', '장판', '실로 한 바퀴 두르면 안쪽이 불탑니다', { chars: ['daol'], signature: 'daol', stats: [kitStat('max', '장판', DAOL_WEAPONS.blaze.countAdd.map(v => WEAVER.fieldMax + v), '개'), kitStat('damage', '피해', DAOL_WEAPONS.blaze.power.map(v => Math.round(WEAVER.fieldDps * (1 + v))), '/초'), kitStat('time', '지속 시간', DAOL_WEAPONS.blaze.timeAdd.map(v => WEAVER.fieldTime + v), '초')] }),
  kitW('turret', '포탑', '멈춰 서면 포탑을 세웁니다', { chars: ['dodam'], signature: 'dodam', stats: [kitStat('max', '최대', BUILDER.turret.max, '개'), kitStat('shots', '한 번에', BUILDER.turret.shots, '발'), kitStat('pierce', '관통', KIT_SPLIT_PIERCE, '번'), kitStat('fire', '쿨타임', BUILDER.turret.fire, '초'), kitStat('life', '지속 시간', BUILDER.turret.life, '초')] }),
  // ── 도담만 나오는 무기(네 칸에 든다) ──
  kitW('totem', '토템', '멈춰 서면 불을 뿜는 토템을 세웁니다', { chars: ['dodam'], step: 0, stats: [kitStat('max', '최대', BUILDER.totem.max, '개'), kitStat('radius', '범위', BUILDER.totem.radius), kitStat('slow', '감속', BUILDER.totem.slow, '', { gain: '맞은 적이 느려짐' })] }),
  kitW('scarecrow', '허수아비', '적을 끌어모은 뒤 폭발합니다', { chars: ['dodam'], step: 0, stats: [kitStat('max', '최대', BUILDER.scarecrow.max, '개'), kitStat('burstDamage', '폭발 피해', BUILDER.scarecrow.burstDamage), kitStat('taunt', '유인 범위', BUILDER.scarecrow.taunt), kitStat('hp', '체력', BUILDER.scarecrow.hp)] }),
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

const kitE = (id, name, color, dark, what, fused, stats) => kitFreeze({ id, cat: 'element', name, icon: `el-${id}`, max: KIT_ELEMENT_MAX, color, dark, what, fused, stats });
const soloStat = (id, key, label, unit = '') => kitStat(key, label, ELEMENT_SPEC[id].solo[key], unit);
// 속성: what = 혼자 있을 때, fused = 무기와 합쳤을 때
export const KIT_ELEMENTS = Object.freeze([
  kitE('thunder', '번개', '#ffe95c', '#a8761a', '가까운 적에게 벼락이 떨어집니다', '맞은 적 옆으로 번개가 튑니다', [soloStat('thunder', 'count', '벼락', '번'), soloStat('thunder', 'every', '쿨타임', '초')]),
  kitE('flame', '화염', '#ff8a3c', '#a03a10', '적이 모인 곳에 불이 납니다', '맞은 적에게 불이 붙고 옆으로 번집니다', [soloStat('flame', 'r', '범위'), soloStat('flame', 'life', '지속 시간', '초')]),
  kitE('frost', '얼음', '#8fe3ff', '#2a6f9a', '주변 적을 느리게 하고 가끔 얼립니다', '맞은 적이 느려지다가 얼어붙습니다', [soloStat('frost', 'r', '범위'), soloStat('frost', 'freeze', '빙결', '초'), soloStat('frost', 'every', '쿨타임', '초')]),
  kitE('venom', '독', '#a6e84f', '#4a7a1c', '지나간 자리에 독을 남깁니다', '맞을 때마다 독이 쌓입니다', [soloStat('venom', 'r', '범위'), soloStat('venom', 'life', '지속 시간', '초')]),
  kitE('gust', '바람', '#d6fff0', '#3f8f7c', '회오리가 적을 빨아들입니다', '맞은 곳으로 적이 끌려옵니다', [soloStat('gust', 'count', '회오리', '개'), soloStat('gust', 'r', '크기')]),
  kitE('blast', '폭발', '#ff9de0', '#a0367a', '적이 모인 곳에 폭죽을 던집니다', '맞은 자리에서 폭발이 일어납니다', [soloStat('blast', 'count', '폭죽', '개'), soloStat('blast', 'r', '폭발 범위'), soloStat('blast', 'every', '쿨타임', '초')]),
]);
export const KIT_ELEMENT_BY_ID = Object.freeze(Object.fromEntries(KIT_ELEMENTS.map(item => [item.id, item])));

// v0.30 진화한 무기: 무기마다 새 이름 · 새 모습 · 새 움직임이 하나씩 있다(오너 테스트 #9 "진화하면 좀 더 진화하는 느낌을").
// 속성은 그 위에 색과, 맞은 적에게 하는 일을 얹는다: 벌집 + 번개 = 번개 여왕벌.
// 이름은 몹 이름과도 겹치지 않게 짓는다(반딧불의 진화가 몹 도깨비불과 이름이 같아 요정으로 바꿨다).
// what = 카드 · 가방의 한 줄. form = 옛 진화 움직임을 함께 켜는 표시('a' = WEAPON_EVOLVE, 'b' = WEAPON_FORMS). 나머지는 EVO_SPEC
const kitEvo = (name, what, form = null) => kitFreeze({ name, what, form });
export const KIT_EVOLVED = Object.freeze({
  swatter: kitEvo('쌍파리채', '파리채 두 개로 양쪽에서 내리칩니다'),
  coil: kitEvo('먹구름', '구름이 따라다니며 비를 쏟아붓습니다'),
  spray: kitEvo('스프링클러', '빙글빙글 돌면서 사방에 뿌립니다'),
  top: kitEvo('왕팽이', '커다란 팽이가 적을 뚫고 다닙니다'),
  boomerang: kitEvo('표창', '날아간 자리에 머물면서 계속 벱니다'),
  hoop: kitEvo('수레바퀴', '굴러갔다가 다시 돌아옵니다'),
  flail: kitEvo('쌍철퇴', '철퇴 두 개가 저절로 돌아갑니다'),
  gong: kitEvo('범종', '종소리가 퍼졌다가 되돌아옵니다'),
  hive: kitEvo('여왕벌', '여왕벌이 적을 뚫고 날아다닙니다'),
  landmine: kitEvo('지뢰밭', '세 개씩 깔리고 연달아 터집니다'),
  firefly: kitEvo('요정', '적을 맞히면 다음 적에게 튑니다', 'b'),
  orbit: kitEvo('풍등', '돌면서 점점 멀리 퍼집니다'),
  meteor: kitEvo('유성우', '운석이 쉬지 않고 쏟아집니다'),
  split: kitEvo('광선', '빛줄기 두 개가 돌면서 적을 꿰뚫습니다', 'b'),
  silk: kitEvo('가시덩굴', '닿은 적을 덩굴로 묶습니다', 'b'),
  blaze: kitEvo('분수', '장판 안에서 기둥이 솟아오릅니다', 'b'),
  turret: kitEvo('박격포', '적이 모인 곳에 포탄을 쏩니다', 'b'),
  totem: kitEvo('장승', '주변 적을 끌어당깁니다', 'b'),
  scarecrow: kitEvo('로봇', '걸어 다니면서 적을 밟습니다', 'b'),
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
  swatter: 'swatter', coil: 'coil', spray: 'spray', top: 'top', boomerang: 'boomerang', hoop: 'hoop', flail: 'flail', gong: 'gong', hive: 'hive', landmine: 'landmine',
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
  const tune = KIT_TUNE[weaponId] || 1;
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
// 무기 이름: 진화하면 "번개 왕팽이"
export function kitName(state, id) {
  const def = kitDef(id);
  if (!def) return id;
  const el = state ? fusedEl(state, id) : null;
  return el ? fusedName(id, el) : def.name;
}
export const fusedName = (weaponId, el) => `${KIT_ELEMENT_BY_ID[el].name} ${KIT_EVOLVED[weaponId].name}`;

// 진화 카드의 숫자: 한 방이 얼마나 세지나 + 눈에 보이게 늘어나는 것 하나(오너 테스트 #8 "진화했는데 약해진 것 같다").
// 따로 적지 않고 실제 배율(draftPower · fuseExtra가 읽는 표)에서 읽는다. 다른 움직임이 붙어 한 방을 낮춘 짝은 공격력 줄이 없다
// 가방 설명도 같은 것을 쓴다(plus = 진화한 뒤 오른 단계)
const FUSE_COUNTS = ['count', 'balls', 'max'];
const FUSE_SIZES = [['radius', '크기'], ['r', '크기'], ['range', '거리'], ['width', '굵기']];
export function fuseGain(weaponId, el, plus = 0) {
  const def = KIT_WEAPON_BY_ID[weaponId];
  const pair = FUSE_SPEC.pairPower[weaponId];
  const power = ((pair && pair[el]) || 1) * (FUSE_SPEC.power[weaponId] || 1.5) * (1 + FUSE_SPEC.perLevel * plus);
  const extra = FUSE_SPEC.extra[weaponId] || {};
  const parts = [];
  if (power >= 1.08) parts.push(`공격력 +${Math.round((power - 1) * 100)}%`);
  const more = FUSE_COUNTS.find(key => extra[key]);
  if (more) {
    const stat = more === 'count' ? def.stats.find(entry => entry.key === 'count') : null;
    parts.push(`${stat ? stat.label : KIT_EVOLVED[weaponId].name} +${extra[more]}${stat ? stat.unit : '개'}`);
  } else {
    const size = FUSE_SIZES.find(([key]) => extra[key]);
    if (size) parts.push(`${size[1]} +${Math.round((extra[size[0]] - 1) * 100)}%`);
    else if (extra.pierce) parts.push(`관통 +${extra.pierce}번`);
  }
  return parts;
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
