// v0.35 갯마을 항해의 숫자표(설계 docs/design/afterlight-v035-voyage.md). config.js가 읽어 NIGHTS.shore와 ENEMIES에 넣는다.
// 오너 테스트 #13 "배타는거말고 달라진거없음 … 난이도 너무쉬움 … 같은행위 반복하는거같아서". 갯마을은 등대를 오가는 마을이 아니라
// 북쪽 바다로 나아가는 해전이 된다: 무기와 대포로 해적선에 금을 내고, 뱃머리로 들이받아 부수고, 갇힌 사람을 태울수록 배가 커진다.

// 바다는 폭 WIDTH의 긴 띠다. 배는 남쪽 끝에서 떠나 북쪽(y가 작아지는 쪽)으로 간다
export const VOYAGE = Object.freeze({
  width: 900,
  height: 42000,
  start: 900, // 남쪽 끝에서 이만큼 떨어진 곳에서 떠난다
  scroll: 62, // 화면이 북쪽으로 가는 빠르기(초당)
  run: 1.9, // 싸움이 없는 물길(갈림길로 가는 동안)은 바람을 타고 이만큼 빨리 지난다
  zoom: 0.86,
  // 화면(창)의 반: 코어는 폰 크기를 모르므로 세로 폰에서 보이는 만큼으로 셈한다
  view: Object.freeze({ w: 256, h: 515 }),
  room: Object.freeze({ side: 226, up: 330, down: 318 }), // 창 가운데에서 배가 갈 수 있는 끝
  rest: 168, // 떠날 때 배의 자리(창 가운데에서 아래로)
  steer: Object.freeze({ side: 246, up: 214, down: 232, sharp: 10.5, turn: 0.84, turnRate: 7.5 }),
  // 충파: 금이 간 배가 reach 안에 오면 저절로 달려든다. 달려드는 동안과 부순 뒤 safe초는 다치지 않는다
  ram: Object.freeze({ reach: 118, behind: 62, speed: 640, time: 0.5, safe: 0.55, gap: 0.12, away: -0.25,
    shock: 96, shockPer: 15, // 부술 때 둘레로 퍼지는 물결의 반지름 = shock + shockPer × 배 단계
    hurt: 4.5, hurtPer: 0.1, // 그 물결이 다른 배에 주는 피해(벌레 한 마리의 체력을 1로 셈) · 이어 부술수록 hurtPer씩 는다
    push: 190,
    // 이어 부수기로 치는 사이(초, 막마다). v0.37 배가 늘어 3.4초로는 2막부터 끊길 틈이 없었다(봇 여섯 판의 가장 긴 연속 192~242척). 끊길 만해야 이어 가는 맛이 난다
    chain: Object.freeze([2.6, 1.6, 1.2]), chainMax: 12, gale: 1.7, galeSpeed: 1.2, stop: 0.055, stopBig: 0.1 }),
  bump: Object.freeze({ hurt: 0.22, push: 330, grace: 1.2 }), // 멀쩡한 배에 부딪쳤을 때: 그 배가 깎이는 몫 · 서로 밀리는 세기 · 화면에 나타난 지 grace초까지는 다치지 않는다
  sink: 10, // 금이 간 배가 떠 있는 시간. 지나면 반만 남기고 가라앉는다
  drift: 24, // 금이 간 배가 화면 아래로 흘러내리는 빠르기
  motes: Object.freeze({ wait: 0.32, reach: 430, speed: 330, item: 250 }), // 빛은 이만큼 뒤에 배로 날아온다. item = 주먹밥 · 자석 같은 물건이 끌려오는 거리
  light: 0.36, // 얻는 빛에 곱한다: 레벨은 다른 마을과 비슷하게 오른다
  arms: 5.4, // 고른 무기의 피해에 곱한다. 바다의 배는 단단하고 띄엄띄엄 와서, 뭍의 세기 그대로면 함포와 충파에 묻힌다
  craft: Object.freeze({ weaver: 1.35 }), // 캐릭터에 따라 arms에 더 곱한다
  heal: Object.freeze([330, 430, 530, 610, 630]), // 몇 사람을 태울 때마다 하트 하나(1~5단계). v0.37 태우는 사람이 절반 넘게 늘어 두 배로 올렸다(전에는 160 · 170 · 235 · 265 · 270)
  swim: Object.freeze({ reach: 130, speed: 210, gap: 0.09 }), // 물에 뜬 사람: 이 안에 오면 배로 온다
  lost: 640, // 창 가운데에서 이만큼 아래로 처진 것은 거둔다
  ahead: 620, // 새로 나오는 자리(창 가운데에서 위로)
  open: Object.freeze({ x: 238, y: 392, down: 474 }), // 창 안으로 이만큼 들어와야 무기가 닿는다: 멀리 가는 무기가 화면 밖에서 줄 선 배를 다 부숴 바다가 비었다
  shotCap: 90,
  shotDown: -4, // 피오의 탄환이 포탄을 맞혔다고 보는 여유(두 몸의 반지름에 더한다. 스치기만 해서는 안 떨어진다)
});

// 진화한 무기에 맞은 배를 들이받아 부수면 그 무기의 속성이 둘레의 배로 터져 나간다(traits.smashElement).
// hit · pool = 벌레 한 마리의 체력을 1로 셈: 배와 함께 단단해지므로 언제나 비슷한 수의 배에 금을 낸다
export const VOYAGE_SPARK = Object.freeze({
  thunder: Object.freeze({ jumps: 4, reach: 240, hit: 4.2 }), // 배에서 배로 벼락이 튄다
  flame: Object.freeze({ r: 128, hit: 3.4 }), // 불바다가 되고 둘레의 배에 옮겨붙는다
  frost: Object.freeze({ r: 148, hit: 2.2, freeze: 1.8, shatter: 1.5 }), // 둘레의 배가 통째로 언다(쏘지도 움직이지도 못한다)
  venom: Object.freeze({ r: 92, pool: 9, life: 3.2 }), // 독구름이 남는다
  gust: Object.freeze({ r: 205, hit: 2, push: 420 }), // 돌풍이 배를 밀어내고 날아오던 포탄을 쓸어 낸다
  blast: Object.freeze({ r: 126, hit: 4.4, delay: 0.24 }), // 한 박자 뒤 또 터진다
});

// 내 배 네 단계. need = 태운 사람 수. 자리 숫자는 render/voyageShipArt.js의 선체와 같다(back 고물 · bow 뱃머리 · half 반폭)
export const VOYAGE_SHIPS = Object.freeze([
  Object.freeze({ id: 'skiff', name: '나룻배', need: 0, back: 44, bow: 48, half: 19, speed: 1.05, hearts: 0, guns: Object.freeze([]) }),
  Object.freeze({ id: 'sail', name: '돛단배', need: 18, back: 58, bow: 64, half: 25, speed: 1, hearts: 1, guns: Object.freeze([[20, 0]]) }),
  Object.freeze({ id: 'panok', name: '판옥선', need: 130, back: 74, bow: 82, half: 33, speed: 0.96, hearts: 1, guns: Object.freeze([[31, -52], [36, 20], [33, 44]]) }),
  Object.freeze({ id: 'turtle', name: '거북선', need: 500, back: 84, bow: 90, half: 40, speed: 0.94, hearts: 2, guns: Object.freeze([[34, -52], [40, -26], [40, 0], [38, 26], [32, 50]]) }),
]);

// 내 대포(양 뱃전에 하나씩 짝으로 단다). damage = 벌레 한 마리의 체력을 1로 셈
export const VOYAGE_GUN = Object.freeze({ every: 2.6, reach: 330, speed: 520, damage: 0.5, r: 9, life: 0.8, splash: 34 });

// 바다에서만 나오는 적(kind = ENEMIES 이름). hp = 벌레 한 마리의 체력을 1로 셈(나올 때 곱한다)
// hull = 배의 자리 [고물, 뱃머리, 반폭]. crack = 이만큼 남으면 금이 간다 · crush = 내 배가 이 단계(3 = 거북선)면 멀쩡해도 들이받아 부순다 · people = 갇힌 사람 · light = 부쉈을 때의 빛
export const VOYAGE_FOES = Object.freeze({
  raft: Object.freeze({ hp: 10, units: 2.6, speed: 46, radius: 21, hull: Object.freeze([17, 17, 21]), soft: true, people: 0, light: 3 }),
  sloop: Object.freeze({ hp: 10, units: 12, speed: 150, radius: 26, hull: Object.freeze([48, 56, 21]), crack: 0.42, crush: 3, people: 2, light: 9, turn: 2.3, keep: Object.freeze([150, 235]), fire: Object.freeze({ every: 3.1, first: 1.3, aim: 0.55, speed: 180 }) }),
  powder: Object.freeze({ hp: 10, units: 7, speed: 40, radius: 26, hull: Object.freeze([42, 44, 22]), powder: true, people: 0, light: 6, turn: 1.4, boom: Object.freeze({ r: 140, hurt: 11, fuse: 0.55 }) }),
  galley: Object.freeze({ hp: 10, units: 38, speed: 62, radius: 41, hull: Object.freeze([72, 82, 35]), crack: 0.36, people: 7, light: 26, turn: 1.1, fire: Object.freeze({ every: 4.4, first: 1.8, aim: 0.85, speed: 138, balls: 3 }) }),
  flagship: Object.freeze({ hp: 10, units: 150, speed: 54, radius: 56, hull: Object.freeze([104, 108, 50]), crack: 0.3, people: 14, light: 80, turn: 0.8, fire: Object.freeze({ every: 3.6, first: 2.2, aim: 0.9, speed: 142, balls: 5 }) }),
  shark: Object.freeze({ hp: 10, units: 5, speed: 96, radius: 17, people: 0, light: 4, charge: Object.freeze({ aim: 0.95, speed: 470, time: 0.95, rest: 1.7, near: 330 }) }),
  puffer: Object.freeze({ hp: 10, units: 2.2, speed: 14, radius: 15, people: 0, light: 3, boom: Object.freeze({ r: 74, hurt: 9, fuse: 0.6 }) }),
  battery: Object.freeze({ hp: 10, units: 17, speed: 0, radius: 30, people: 0, light: 14, fire: Object.freeze({ every: 3.3, first: 1.2, aim: 1.15, r: 52 }) }),
  // 보스의 몸 가운데 물에 박힌 곳(voyageBoss.js). 무기는 겨누지 않고 뱃머리만 닿는다
  claw: Object.freeze({ hp: 10, units: 1, speed: 0, radius: 44, people: 0, light: 10 }),
  arm: Object.freeze({ hp: 10, units: 1, speed: 0, radius: 30, hull: Object.freeze([150, 190, 24]), people: 0, light: 8 }),
});
// config.ENEMIES가 받는 모양(spawnEnemy가 읽는 칸만)
export const VOYAGE_ENEMIES = Object.freeze({ ...Object.fromEntries(Object.entries(VOYAGE_FOES).map(([id, f]) => [id, Object.freeze({ hp: f.hp, speed: f.speed, radius: f.radius })])), imugi: Object.freeze({ hp: 25000, speed: 54, radius: 84 }) });

// ── 구간 ── 한 막 = 구간 둘과 보스. 구간마다 하는 일이 다르다. 갈림길에서 고르지 않은 바다는 이번 판에 나오지 않는다
// threat = 화면에 두는 배의 세기([시각, 값]. 뗏목 0.3 · 쪽배 1 · 화약선 0.5 · 상어 0.8 · 포대 1 · 큰 배 3 · 기함 8), fry = 작은 떼의 수
// groups = [부르는 법, 무게, 세기, 처음 나오는 때], 저절로 채운다: 빨리 치우면 빨리 온다. beats = 정해진 때의 장면
const voyLegSpec = spec => Object.freeze({ dur: 70, ...spec, threat: Object.freeze(spec.threat.map(Object.freeze)), fry: Object.freeze(spec.fry.map(Object.freeze)), groups: Object.freeze(spec.groups.map(Object.freeze)), beats: Object.freeze(spec.beats.map(Object.freeze)) });
export const VOYAGE_LEGS = Object.freeze({
  fleet: voyLegSpec({ name: '해적 선단', sign: '', dur: 74, threat: [[0, 0.4], [6, 1.2], [20, 2.4], [40, 3.6], [62, 5]], fry: [[0, 8], [20, 14], [50, 20]],
    groups: [['sloop', 4, 1, 0], ['pair', 3, 2, 18], ['pass', 2, 3, 34], ['powder', 1, 1, 40]],
    beats: [[0.3, 'prey'], [1.4, 'rafts', 3], [7, 'swim', 3], [13, 'cargo', 'heal'], [21, 'swim', 4], [30, 'galley'], [38, 'rafts', 4], [47, 'cargo', 'magnet'], [52, 'swim', 5], [60, 'galley']] }),
  reef: voyLegSpec({ name: '암초 해협', sign: 'reef', threat: [[0, 1], [15, 2.4], [40, 3.6], [60, 4.6]], fry: [[0, 10], [40, 18]],
    groups: [['sloop', 3, 1, 0], ['pair', 2, 2, 16], ['powder', 1.6, 1, 8]],
    beats: [[4, 'battery'], [14, 'swim', 5], [20, 'battery'], [24, 'cargo', 'pouch'], [33, 'battery'], [40, 'swim', 6], [46, 'battery'], [52, 'cargo', 'heal'], [57, 'galley']] }),
  graves: voyLegSpec({ name: '난파선 무덤', sign: 'graves', threat: [[0, 0.8], [15, 2.2], [40, 3.4], [60, 4.4]], fry: [[0, 8], [40, 14]],
    groups: [['shark', 4, 1.6, 0], ['sloop', 2, 1, 14], ['pair', 1, 2, 34]],
    beats: [[1, 'mines', 5], [6, 'wreck', 'pouch'], [15, 'wreck', 'chest'], [22, 'mines', 6], [28, 'swim', 5], [35, 'wreck', 'heal'], [42, 'mines', 7], [48, 'wreck', 'bomb'], [55, 'swim', 6]] }),
  fog: voyLegSpec({ name: '안개 바다', sign: 'fog', threat: [[0, 1.4], [20, 3], [45, 4.6], [62, 6]], fry: [[0, 10], [40, 16]],
    groups: [['ghost', 4, 1.2, 0], ['ghosts', 2, 3, 18]],
    beats: [[3, 'swim', 5], [14, 'cargo', 'heal'], [22, 'ghostgalley'], [34, 'swim', 7], [42, 'cargo', 'pouch'], [48, 'ghostgalley'], [58, 'swim', 6]] }),
  glow: voyLegSpec({ name: '해파리 바다', sign: 'glow', threat: [[0, 1], [20, 2.4], [45, 3.8], [62, 5]], fry: [[0, 20], [40, 34]],
    groups: [['sloop', 3, 1, 0], ['pair', 2, 2, 14], ['shark', 2, 1.6, 20]],
    beats: [[1, 'jellies', 9], [12, 'cargo', 'magnet'], [18, 'swim', 6], [22, 'jellies', 12], [36, 'galley'], [40, 'jellies', 13], [50, 'swim', 7], [56, 'galley']] }),
  whirl: voyLegSpec({ name: '소용돌이 바다', sign: 'whirl', threat: [[0, 1.6], [20, 3.4], [45, 5], [62, 6.4]], fry: [[0, 14], [40, 24]],
    groups: [['pair', 3, 2, 0], ['pass', 2, 3, 12], ['powder', 1, 1, 6], ['shark', 1, 1.6, 20]],
    beats: [[2, 'whirl'], [10, 'swim', 6], [19, 'whirl'], [26, 'flagship'], [38, 'whirl'], [44, 'cargo', 'heal'], [50, 'swim', 8], [55, 'whirl']] }),
  storm: voyLegSpec({ name: '폭풍 바다', sign: 'storm', threat: [[0, 2], [20, 3.8], [45, 5.6], [62, 7]], fry: [[0, 12], [40, 20]],
    groups: [['pair', 3, 2, 0], ['pass', 3, 3, 10], ['powder', 0.8, 1, 6]],
    beats: [[2, 'swim', 6], [9, 'wave'], [12, 'cargo', 'heal'], [20, 'galley'], [26, 'wave'], [32, 'galley'], [36, 'swim', 8], [43, 'wave'], [46, 'cargo', 'pouch'], [52, 'galley'], [58, 'wave']] }),
  armada: voyLegSpec({ name: '해적 대함대', sign: 'armada', dur: 78, threat: [[0, 3], [20, 5.5], [45, 8], [66, 9.5]], fry: [[0, 12], [40, 22]],
    groups: [['pair', 3, 2, 0], ['pass', 3, 3, 0], ['powder', 1, 1, 0], ['squad', 2, 4, 20]],
    beats: [[1, 'rafts', 5], [8, 'galley'], [16, 'swim', 8], [22, 'galley'], [28, 'cargo', 'heal'], [34, 'flagship'], [50, 'galley'], [54, 'swim', 8], [62, 'cargo', 'bomb']] }),
});
// 막마다의 길. 둘이 적힌 칸이 갈림길이다
export const VOYAGE_ROUTE = Object.freeze([
  Object.freeze({ act: 1, legs: Object.freeze(['fleet', Object.freeze(['reef', 'graves'])]), boss: 'kingCrab' }),
  Object.freeze({ act: 2, legs: Object.freeze([Object.freeze(['fog', 'glow']), 'whirl']), boss: 'kingOcto' }),
  Object.freeze({ act: 3, legs: Object.freeze([Object.freeze(['storm', 'reef']), 'armada']), boss: 'imugi' }),
]);
// 랭크의 만점(mission.computeRank): 태운 사람 · 들이받아 부순 배 · 한 번에 이어 부순 배 · 이만큼 하트를 잃으면 0점. 봇이 깬 판의 위쪽 넷에 하나쯤에 둔다(봇의 가운데는 A)
export const VOYAGE_RANK = Object.freeze({ saved: 1500, rams: 800, chain: 70, hurt: 30 });
// 태운 사람 한 명당 엽전(meta.js). 바다에서는 과수원의 네 배쯤 되는 사람을 태운다
export const VOYAGE_PAY = 0.22;
// 막과 단계에 따라 화면에 두는 배의 세기를 곱한다
// 단계 배율(difficulty.deepScale이 STAGE_STEPS 대신 읽는다). 내 대포와 장비는 적의 체력에 맞춰 함께 오르므로, 과수원만큼 곱하면 고른 무기만 뒤처진다
const voyScale = (hp, boss, speed) => Object.freeze({ enemyHp: hp, mothHp: hp, bossHp: boss, enemySpeed: speed, mothRate: 1 });
export const VOYAGE_SCALE = Object.freeze([voyScale(3.3, 2.6, 1), voyScale(4.7, 3.9, 1.05), voyScale(6.8, 5.7, 1.13), voyScale(9.8, 9, 1.19), voyScale(13.5, 11.6, 1.2)]);
// 바다에서 레벨이 오르는 빛의 문턱(누적). 뭍은 벌레가 두 배로 나오는 만큼 뒤로 갈수록 값이 오르지만(kit.js KIT_LIGHT_STEPS), 바다의 빛은 부순 배만큼만 뜬다
export const VOYAGE_LEVELS = Object.freeze((() => {
  const steps = [20, 34, 52, 72, 94, 116, 138];
  const out = [];
  for (let i = 0, sum = 0; i < 60; i++) {
    sum += steps[i] ?? 138 + 22 * (i - steps.length + 1); // v0.37 배가 늘어 빛도 절반쯤 더 뜬다: 레벨은 전처럼 오르게(전에는 112에서 14씩)
    out.push(sum);
  }
  return out;
})());
// 시각을 따라 단단해지는 몫(뭍의 KIT_NIGHT 자리). 바다의 배는 떼의 벌레가 아니라서 따로 둔다: 고른 무기가 자라는 만큼 오른다
const voyRows = rows => Object.freeze(rows.map(row => Object.freeze(row)));
const VOYAGE_HULL_GROW = voyRows([[0, 1], [90, 1], [200, 1.6], [330, 2.6], [440, 3.4], [540, 4.2]]);
export const VOYAGE_GROW = Object.freeze({ enemyHp: VOYAGE_HULL_GROW, mothHp: VOYAGE_HULL_GROW, bossHp: voyRows([[0, 1.2], [180, 1.7], [390, 2.2], [500, 3.1]]) });
//   rage = 보스가 화나기까지의 시간(VOYAGE_BOSS enrage)에 곱하는 몫. 뒤 단계일수록 빨리 화가 나고, 5단계는 처음부터 화나 있다
//   pace = 적의 배가 달리고 쏘고 포탄이 날아오는 빠르기(단계마다). 배의 체력만 올리면 오래 두들길 뿐 위험하지 않아서, 단계는 이것으로 먼저 올린다
export const VOYAGE_PRESS = Object.freeze({ acts: Object.freeze([1, 1.12, 1.22]), steps: Object.freeze([1.1, 1.2, 1.27, 1.4, 1.22]), pace: Object.freeze([1, 1.14, 1.21, 1.27, 1.2]), rage: Object.freeze([1, 0.8, 0.45, 0.3, 0]), calm: 3.2 });

// 바다가 붐비는 정도(막마다). 진화한 무기는 배를 순식간에 치워서, 예전의 수로는 3막에도 화면에 두세 척뿐이었다(봇 6판).
//   ships = 화면에 두는 배의 세기(VOYAGE_LEGS threat)에 곱한다 · every = 다음 무리를 부르기까지(초) · twice = 빈자리가 이보다 크면 두 무리를 함께 부른다
//   few = 화면에 이보다 적게 남으면 기다리지 않고 바로 부른다(빨리 치우면 빨리 온다)
//   hull = 배의 단단함(VOYAGE_FOES units)에 곱한다
//   fry · fryEvery · fryHp = 작은 떼의 수 · 사이 · 체력(시각을 따라 무르게: 한 번 휘두르면 떼가 쓸려 나간다)
//   ahead = 클수록 북쪽에서 온다. 1막에는 거의 앞에서, 뒤로 갈수록 옆과 뒤에서도 치고 들어온다
//   gunners = 한꺼번에 겨누는 쪽배의 수 · volley = 쪽배가 한 번에 쏘는 포탄의 수(큰 배는 broad만큼 더 쏜다). 달려드는 배는 포탄을 튕겨 내므로(voyage.voyParry) 빗발쳐도 뚫고 갈 길이 있다
export const VOYAGE_CROWD = Object.freeze({
  // v0.37 배와 작은 떼를 절반쯤 더: 봇 여섯 판의 화면 안 적이 1막 뒤쪽 9~12, 2·3막 7~9(가운데값)로, 치우고 나면 두세 척뿐인 때가 잦았다
  ships: Object.freeze([1.5, 1.85, 2]), every: Object.freeze([1, 0.7, 0.6]), twice: 3, few: 3,
  hull: Object.freeze([1, 1.2, 1.4]),
  fry: Object.freeze([2.1, 2.9, 3.3]), fryEvery: Object.freeze([0.45, 0.9]), fryHp: voyRows([[0, 1], [200, 0.8], [330, 0.5], [440, 0.35]]),
  ahead: Object.freeze([2, 1.2, 1]), gunners: Object.freeze([3, 4, 6]), volley: Object.freeze([1, 2, 3]), broad: Object.freeze([0, 1, 2]),
});

// ── 보스 ── 창은 멈추고 물만 흐른다. y = 창 가운데에서 위로(큰 몸이 화면 위쪽을 채운다), size = 그림 배율, touch = 닿으면 다치는 몸의 반지름
// ram = 물에 박혀 금빛으로 빛나는 집게 · 다리 · 머리를 들이받았을 때 깎이는 몫(최대 체력에 곱한다). 안 들이받아도 이길 수 있다
// soak = 1초에 이 몫보다 많이 들어오는 피해는 크게 줄인다(순식간에 녹지 않게. damage.soakBoss). deck = 차례로 쓰는 공격, deck2 = 반쯤 다친 뒤
export const VOYAGE_BOSS = Object.freeze({
  // v0.37 soak 0.022 · 0.019 · 0.017 → 0.019 · 0.0165 · 0.0132: 각성한 무기 앞에서 세 보스가 28 · 33 · 41초에 끝났다(봇 36판). 마지막 보스는 1분은 버텨야 마지막답다
  kingCrab: Object.freeze({ hp: 14000, soak: 0.019, radius: 92, size: 1.72, y: -200, sway: 118, touch: 96, enter: 2.2, gap: 0.95, ram: 0.06, enrage: 46,
    deck: Object.freeze(['slam', 'barrels', 'slam', 'sweep', 'surge', 'slam', 'dash']), deck2: Object.freeze(['dash', 'slam', 'barrels', 'sweep', 'slam', 'surge']),
    slam: Object.freeze({ warn: 0.98, again: 0.72, r: 82, reach: 440, stuck: 1.5, lead: 0.3 }),
    sweep: Object.freeze({ warn: 1.05, again: 0.8, half: 0.7, r: 372 }),
    barrels: Object.freeze({ warn: 1.0, n: 5, every: 0.17, r: 50 }),
    surge: Object.freeze({ warn: 0.85, speed: 196, step: 46, hole: 118, gap: 0.62 }),
    dash: Object.freeze({ sink: 0.6, warn: 1.1, half: 78, run: 0.95, back: 0.7 }) }),
  kingOcto: Object.freeze({ hp: 160000, soak: 0.0165, radius: 96, size: 1.7, y: -204, sway: 70, touch: 98, enter: 2.2, gap: 0.85, ram: 0.03, enrage: 50,
    deck: Object.freeze(['slap', 'pillars', 'slap', 'ink', 'slap', 'spin']), deck2: Object.freeze(['spin', 'slap', 'pillars', 'slap', 'ink', 'slap', 'pillars']),
    slap: Object.freeze({ warn: 1.12, n: 2, len: 470, half: 27, stay: 1.7, apart: 158 }),
    pillars: Object.freeze({ warn: 0.86, n: 5, every: 0.36, r: 47 }),
    ink: Object.freeze({ dur: 3.4, squids: 4 }),
    spin: Object.freeze({ sink: 0.6, warn: 1.25, r: 128, arms: 3, len: 330, half: 23, from: 74, turn: 0.62, time: 5.2, back: 0.8 }) }),
  imugi: Object.freeze({ hp: 300000, soak: 0.0132, radius: 84, size: 1.62, y: -206, sway: 96, touch: 86, enter: 2.6, gap: 0.8, ram: 0.045, enrage: 62,
    deck: Object.freeze(['pass', 'spit', 'thunder', 'coil', 'spit', 'beams']), deck2: Object.freeze(['pass', 'beams', 'thunder', 'coil', 'pass', 'spit', 'surge']),
    pass: Object.freeze({ sink: 0.55, warn: 1.1, again: 0.95, from: 460, len: 960, half: 54, run: 1.05, tail: 520, stun: 2.3 }),
    spit: Object.freeze({ warn: 0.9, gap: 0.55, waves: 3, n: 5, spread: 0.24, speed: 214 }),
    thunder: Object.freeze({ warn: 0.95, gap: 0.62, waves: 4, n: 4, r: 50, near: 150 }),
    coil: Object.freeze({ warn: 1.15, r0: 300, r1: 104, speed: -62, band: 62, gap: 0.62, turn: 0.5, dizzy: 1.9 }),
    beams: Object.freeze({ warn: 1.05, half: 21, len: 960, from: 1.2, to: 0.2, time: 2.5 }),
    surge: Object.freeze({ warn: 0.85, speed: 216, step: 46, hole: 122, gap: 0.6 }) }),
});

// ── 물과 하늘(voyageWater.js) ── 위험은 해적선에도 똑같이 걸린다: 소용돌이 · 벼락 · 별은 배에 금을 낸다
export const VOYAGE_WATER = Object.freeze({
  // 소용돌이: 가장자리에서 pull, 가운데로 갈수록 pullIn까지 끌린다. eye 안에 들면 하트를 잃고 튕겨 나온다. 해적선은 foeEye 안에서 금이 간다
  whirl: Object.freeze({ pull: 34, pullIn: 128, spin: 30, spinIn: 92, eye: 34, spit: 520, safe: 1.2, foe: 1.35, foeEye: 56, fryEye: 40 }),
  // 폭풍 바다의 벼락: 하나는 내 배에, 나머지는 해적선이나 그 둘레에. 맞은 배는 금이 간다
  storm: Object.freeze({ first: 3, gap: Object.freeze([4.2, 5.8]), n: 3, r: 50, warn: 1.05, apart: 0.14, spread: 190, hitR: 96, hit: 9 }),
  // 돌풍: 2단계의 규칙이자 폭풍 바다의 날씨. 좌우로 번갈아 분다. ship · foe · fry = 미는 빠르기
  wind: Object.freeze({ first: 14, stormFirst: 6, gap: Object.freeze([7, 11]), stormGap: Object.freeze([5, 8]), warn: 1.5, dur: 5.5, ship: 96, foe: 46, fry: 92, boss: 0.6, reef: 0.45 }), // boss · reef = 보스와 싸울 때 · 암초 사이에서는 약하게
  // 별똥별: 3단계의 규칙. 떨어진 자리의 배는 금이 간다
  star: Object.freeze({ first: 12, gap: Object.freeze([6.5, 9.5]), warn: 1.4, r: 58, near: 100, far: 235, n: Object.freeze([2, 3, 4]), hitR: 104, hit: 9, light: 2 }),
});

// ── 배에 다는 장비 ── 배가 커질 때마다, 막 보스를 잡을 때마다 셋 가운데 하나를 고른다. 규칙은 voyageParts.js, 이름과 글은 embers.js SHIP_PARTS
// 단 것은 배의 모습에 그대로 보인다(render/voyageShipArt.js vsFit). hit = 벌레 한 마리의 체력을 1로 셈
export const SHIP_GEAR = Object.freeze({
  cannon: Object.freeze({ every: 3.4, first: 0.8, reach: 520, speed: 560, r: 19, life: 1.3, hit: 6.5, boss: 1.5, splash: 60 }), // 천자총통: 꿰뚫는 큰 포탄
  rockets: Object.freeze({ every: 5, first: 1.2, n: 12, gap: 0.05, speed: 410, turn: 6.5, life: 2.4, r: 44, hit: 0.85, boss: 1.6 }), // 신기전: 적을 찾아가는 로켓 화살
  thorns: Object.freeze({ every: 8, hit: 0.72 }), // 철갑 가시: 멀쩡한 배를 들이받아도 다치지 않는다(그 배는 체력의 hit만큼 깎인다)
  dragon: Object.freeze({ reach: 190, half: 0.44, tick: 0.2, hit: 0.5, boss: 1.1 }), // 용머리: 뱃머리 앞의 부채꼴이 탄다
  harpoon: Object.freeze({ every: 4.2, first: 1, reach: 340, pull: 0.6, near: 86, hit: 0.75, big: 0.3 }), // 작살: 배 하나를 끌어온다
  drum: Object.freeze({ time: 4, base: 0.22, per: 0.09, max: 0.75 }), // 전투북: 배를 부술 때마다 모든 무기가 빨라진다
  bombs: Object.freeze({ n: 3, r: 84, hit: 4.5, out: Object.freeze([70, 150]), reach: 260, fuse: 0.55 }), // 비격진천뢰
  plates: Object.freeze({ hearts: 2, every: 2.6, reach: 26 }), // 방패판: 하트 둘, 날아오는 포탄을 한 발씩 막는다
  sails: Object.freeze({ speed: 1.2, reach: 1.45 }), // 쌍돛
});
