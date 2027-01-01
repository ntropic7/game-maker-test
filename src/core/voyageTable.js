// v0.38 갯마을의 숫자표(설계 docs/design/afterlight-v038-turtle.md). config.js가 읽어 NIGHTS.shore와 ENEMIES에 넣는다.
// 오너 테스트 #14 "새벽빛구조대의 등대를지키는거가 공통된거라고 생각됐는데 이건 전혀다른느낌 … 배가 제멋대로 움직여 … 등대의 ㄷ자도 안보여서".
// 비석을 지던 돌거북이 과수원의 그 등대를 업고 밤바다를 건넌다. 나는 작은 배로 그 둘레를 돌며 등대 불빛을 돌려 적을 태우고,
// 바다에 빠진 사람을 건져 등대에 올린다. 맡기기 · 대폭발 · 무기 · 카드는 과수원과 같은 규칙을 쓴다.

const voyRows = rows => Object.freeze(rows.map(row => Object.freeze(row)));

// 좌표는 거북과 함께 간다: 등대는 home에 서 있고 바다가 흘러온다(voyage.flowX · flowY). 그래서 엄지를 떼면 배도 화면의 그 자리에 선다
// v0.39 오너 테스트 #15 "배타는맵범위가 너무 작아": 갈 수 있는 자리가 네 배 넘게 넓어지고(room), 멀리 나가면 창이 물러나 등대와 배를 함께 담고(fit),
// 거북이 내 배를 따라 헤엄쳐(steer) 옆으로도 앞으로도 바다가 끝없이 이어진다
export const VOYAGE = Object.freeze({
  width: 2800,
  height: 3400,
  home: Object.freeze({ x: 1400, y: 1900 }),
  scroll: 62, // 바다가 남쪽으로 흘러오는 빠르기(초당)
  zoom: 0.86, // 거북 곁에서 보는 배율. 멀리 나가면 물러난다(voyageHelm.seaZoom)
  view: Object.freeze({ w: 239, h: 482 }), // zoom일 때 화면의 반: 코어는 폰 크기를 모르므로 세로 폰에서 보이는 만큼으로 셈한다. 지금 보이는 만큼은 voyage.view
  fit: Object.freeze({ x: 95, lead: 36, hud: 130, ahead: 130, base: 90, tower: 140, min: 0.5 }), // 멀리 나가면 등대와 배가 함께 들게 물러난다: 배 앞(ahead)과 등대의 아래(base) · 키(tower) · 옆(x)에 비워 두는 만큼, hud = 위쪽 줄들이 가리는 높이(본보기 폰의 css px). lead = 배가 나가는 쪽을 이만큼 더 보여 준다
  room: Object.freeze({ side: 620, up: 1000, down: 700 }), // 등대에서 배가 갈 수 있는 끝
  duel: Object.freeze({ side: 300, up: 480, down: 345 }), // 보스와 싸우는 동안의 끝: 등대를 쥔 보스 곁에서 싸운다(밖에 있던 배는 제 발로 들어온다)
  steer: Object.freeze({ side: 76, from: 130, full: 520, up: 0.72, upFrom: 260, upFull: 900, down: 0.6, downFrom: 200, downFull: 640 }), // 거북이 내 배를 따라 비스듬히 헤엄친다: 옆으로 side까지, 앞에 있으면 빨리(up), 뒤에 있으면 천천히(down)
  rest: Object.freeze({ x: 62, y: 168 }), // 떠날 때 배의 자리(등대에서)
  // 배: 엄지가 미는 만큼만, 미는 쪽으로만 간다. 바람 · 물살 · 부딪침은 배를 옮기지 못한다
  boat: Object.freeze({ speed: 236, sharp: 17, stop: 15, r: 19, turn: 11 }),
  cam: Object.freeze({ x: 0.46, y: 0.32, rate: 5.2, boss: -92, bossY: 0.2, low: 384, ease: 3 }), // 창 가운데 = 등대에서 배 쪽으로 이만큼(멀리 나가면 반). ease = 창이 물러나는 빠르기. boss = 보스가 있으면 위로(키 큰 이무기는 VOYAGE_BOSS.imugi.cam), bossY = 그때 위아래로는 덜 따라간다. low = 배는 창 가운데에서 이보다 아래로 벗어나지 않는다(짧은 폰은 반이 453이다)
  shell: Object.freeze({ rx: 92, ry: 78, dy: -10 }), // 등딱지(배가 못 들어가고, 적이 올라붙는 자리). dy = 등대 밑동에서 등딱지 가운데까지
  dock: 134, // 배가 등대에서 이만큼 안에 들면 사람을 올린다(과수원 등대 원의 자리)
  berth: Object.freeze({ x: -44, y: 148, turn: 0.9 }), // 새벽에 배가 와서 서는 자리(등대에서)와 뱃머리
  hp: 60, // 등대 체력(훈련 beacon과 거북이 자란 몫을 더한다)
  mend: 0.45, // 사람 한 명을 올릴 때 고쳐지는 등대 체력
  healMin: Object.freeze([7, 10, 12, 14, 0]), // 단계마다 이만큼 태우고 와야 하트가 찬다(0 = 안 찬다). 바다에는 사람이 여럿씩 모여 있어 과수원보다 많다
  latchCap: 3.2, // 등딱지에 붙은 것들이 1초에 깎는 등대 체력의 한도(몇 마리가 붙든)
  tow: Object.freeze({ head: 52, gap: 23 }), // 줄에 매단 함지박: 배에서 첫 함지박까지 · 함지박 사이
  lost: Object.freeze({ x: 1250, up: 1800, down: 1040 }), // 등대에서 이만큼 벗어난 것은 거둔다
  ahead: 560, // 떠내려오는 것이 처음 놓이는 자리(등대에서 거북이 가는 쪽으로). 그 자리가 창 안이면 창 밖까지 더 간다
  light: 0.75, // 얻는 빛에 곱한다
  motes: Object.freeze({ wait: 0.55, speed: 250, gain: 420, near: 26, item: 150 }), // 쓰러진 적의 빛은 등대로 돌아간다. item = 주먹밥 · 자석을 배가 끌어당기는 거리
  goldK: voyRows([[0, 12], [60, 18], [180, 28], [330, 40], [540, 54]]), // 대폭발에 드는 적의 수(시각마다)
  shotCap: 90,
});

// 등대 불빛: 언제나 내 배가 있는 쪽을 비춘다. half = 등대에서 u만큼 떨어진 곳의 반폭 = half + u × tan
//   burn = 1초에 주는 피해(작은 물고기 한 마리의 체력을 1로 셈), tough = 덩치 큰 적에게는 깨무는 벌레 한 마리의 체력을 1로 셈
//   slow = 빛 속에서 느려지는 몫 · turn = 1초에 도는 각도의 끝
export const VOYAGE_BEAM = Object.freeze({
  from: 56, tick: 0.12, turn: 7.5, ease: 16,
  reach: Object.freeze([350, 430, 510, 600]), half: Object.freeze([24, 28, 32, 37]), tan: Object.freeze([0.1, 0.125, 0.15, 0.18]),
  burn: Object.freeze([3.2, 3.9, 4.7, 5.8]), tough: Object.freeze([0.2, 0.24, 0.29, 0.35]), boss: 0.4,
  slow: 0.5, big: 0.72, // big = 덩치 큰 적은 덜 느려진다
  glare: 0.3, // 겨누던 상어와 문어는 불빛을 이만큼 쬐면 눈이 부셔 물러난다
  spin: 0.85, // 사람을 올릴 때 빛이 한 바퀴 도는 시간
  flare: Object.freeze({ time: 2.6, burn: 1.9, half: 1.35 }), // 대폭발 뒤 잠깐 굵고 뜨겁다
});

// 돌거북이 자라는 네 단계. need = 등대에 올린 사람 수. hp = 그 단계에서 등대 체력에 더해지는 몫(누적)
export const VOYAGE_STAGES = Object.freeze([
  Object.freeze({ id: 'stone', name: '돌거북', need: 0, hp: 0, heal: 0 }),
  Object.freeze({ id: 'village', name: '거북 마을', need: 24, hp: 10, heal: 1 }),
  Object.freeze({ id: 'fort', name: '거북 성', need: 95, hp: 20, heal: 1 }),
  Object.freeze({ id: 'iron', name: '철갑 거북', need: 200, hp: 35, heal: 1 }),
]);

export const SEA_HOME = VOYAGE.home; // 등대(돌거북)가 있는 자리
export const SEA_SHELL = VOYAGE.shell; // 등딱지의 반폭 · 반높이

// ── 바다의 적(kind = ENEMIES 이름) ── units = 깨무는 벌레(toughUnit) 한 마리의 체력을 1로 셈(나올 때 곱한다)
//   speed = 빠르기 · bite = 등대를 한 번 무는 피해 · every = 무는 사이(초) · light = 쓰러뜨렸을 때의 빛 · cost = 화면에 두는 적의 세기로 셈한 값
//   soft = 몸에 닿아도 다치지 않는다
export const VOYAGE_FOES = Object.freeze({
  crab: Object.freeze({ units: 1.1, speed: 50, radius: 17, bite: 1.1, every: 1.1, light: 4, cost: 1 }), // 돌게: 등딱지로 기어올라 등대 문을 두드린다
  star: Object.freeze({ units: 0.45, speed: 66, radius: 13, light: 3, cost: 0.5, soft: true, cling: 7 }), // 불가사리: 등대 꼭대기에 들러붙어 불빛을 가린다
  shark: Object.freeze({ units: 1.15, speed: 104, radius: 18, bite: 4, light: 5, cost: 1, charge: Object.freeze({ aim: 0.95, home: 1.5, speed: 480, time: 1, rest: 2, near: 300 }) }), // 상어: 빨간 길을 보이고 달려든다. home = 등대를 겨누는 시간(불빛을 돌려 댈 틈)
  puffer: Object.freeze({ units: 0.5, speed: 22, radius: 15, bite: 4, light: 3, cost: 0.4, soft: true, boom: Object.freeze({ r: 78, hurt: 1.5, fuse: 0.65 }) }), // 복어: 떠내려오다 터진다
  jelly: Object.freeze({ units: 0.55, speed: 0, radius: 17, light: 3, cost: 0.2, soft: true, zap: Object.freeze({ r: 62, warn: 0.9, every: 3.4 }) }), // 해파리: 빨간 고리가 번쩍일 때 닿으면 다친다
  octo: Object.freeze({ units: 0.95, speed: 62, radius: 17, light: 5, cost: 1, keep: Object.freeze([215, 285]), spit: Object.freeze({ every: 3.4, first: 1.2, aim: 0.8, speed: 165, bite: 2.2, fan: Object.freeze([-0.3, 0, 0.3]) }) }), // 문어: 멀리서 먹물을 뱉는다
  eel: Object.freeze({ units: 0.6, speed: 128, radius: 13, bite: 1.3, every: 0.9, light: 4, cost: 0.7 }), // 바다뱀: 굽이치며 빠르게 와서 등대를 감는다
  hermit: Object.freeze({ units: 5.5, speed: 27, radius: 32, bite: 5, every: 1.5, light: 16, cost: 3 }), // 소라게: 느리고 단단하다. 등딱지에 닿으면 들이받는다
  angler: Object.freeze({ units: 15, speed: 30, radius: 40, bite: 5, every: 1.6, light: 60, cost: 5, lure: 250, belly: 4 }), // 초롱아귀(우두머리): 가짜 등불로 떠 있는 사람을 꾄다
  // v0.39 단계의 새 적(voyageNight.js)
  marlin: Object.freeze({ units: 0.5, speed: 430, radius: 14, bite: 0.6, light: 3, cost: 0.2, // 청새치: 빨간 길을 보이고 줄지어 뛰어 지나간다. 길에 등대가 있으면 들이받는다
    lane: Object.freeze({ n: Object.freeze([4, 6, 8]), side: 22, gap: 0.13, me: 0.75, warn: 1.25, again: 0.95, rest: 0.8, passes: 3, leap: 150 }) }), // n = 막마다의 마릿수 · me = 나를 겨누는 몫 · passes = 지나가는 횟수
  nova: Object.freeze({ units: 1.5, speed: 24, radius: 19, bite: 5, light: 9, cost: 1, soft: true, boom: Object.freeze({ r: 92, fuse: 0.75, hurt: 1.8 }), call: Object.freeze({ every: 4.2, warn: 1.25, r: 50 }) }), // 별복어: 떨어진 별을 먹은 물고기. 내 머리 위로 별을 부르고, 등대에 닿으면 터진다
  lurker: Object.freeze({ units: 1.2, speed: 60, radius: 19, bite: 2, every: 1.1, light: 6, cost: 0.9, snap: Object.freeze({ near: 76, warn: 0.62, r: 46, light: 0.35, daze: 1.2 }) }), // 꼬마아귀: 물에 빠진 사람인 척한다. near 안에 들면 문다. light = 불빛을 이만큼 쬐면 들킨다
  // 보스의 몸 가운데 물 위로 나온 곳(voyageBoss.js)
  claw: Object.freeze({ units: 1, speed: 0, radius: 40, light: 10, soft: true }),
  arm: Object.freeze({ units: 1, speed: 0, radius: 26, light: 8, soft: true }),
});
// config.ENEMIES가 받는 모양(spawnEnemy가 읽는 칸만). 체력은 voyage.voySpawn이 units로 다시 매긴다
export const VOYAGE_ENEMIES = Object.freeze({ ...Object.fromEntries(Object.entries(VOYAGE_FOES).map(([id, f]) => [id, Object.freeze({ hp: 40, speed: f.speed, radius: f.radius })])), imugi: Object.freeze({ hp: 25000, speed: 54, radius: 84 }) });

// ── 구간 ── 한 막 = 바다 둘과 보스. 바다마다 적이 오는 법이 다르다. 갈림길에서 고르지 않은 바다는 이번 판에 나오지 않는다
// fry = 화면에 두는 작은 물고기의 수([시각, 값]) · threat = 센 적의 세기(VOYAGE_FOES cost의 합) · turn = 떼가 몰려오는 쪽이 바뀌는 사이(초) · fronts = 한꺼번에 몰려오는 쪽의 수
// groups = [부르는 법, 무게, 세기, 처음 나오는 때], 저절로 채운다: 빨리 치우면 빨리 온다. beats = 정해진 때의 장면
const voyLegSpec = spec => Object.freeze({ dur: 64, turn: 11, fronts: 1, ...spec, threat: voyRows(spec.threat), fry: voyRows(spec.fry), groups: voyRows(spec.groups), beats: voyRows(spec.beats) });
export const VOYAGE_LEGS = Object.freeze({
  shoal: voyLegSpec({ name: '앞바다', sign: '', dur: 66, turn: 13, threat: [[0, 0], [16, 0.6], [30, 1.6], [66, 3]], fry: [[0, 6], [6, 14], [24, 24], [66, 36]],
    groups: [['stars', 2, 1, 15], ['shark', 2, 1, 32], ['crabs', 2, 2, 40]],
    beats: [[0.2, 'swim', 3, 'near'], [7, 'swim', 3], [15, 'stars', 2], [18, 'swim', 4], [26, 'ring', 20], [31, 'swim', 3], [34, 'shark'], [40, 'cargo', 'heal'], [44, 'swim', 5], [52, 'ring', 28], [57, 'swim', 4]] }),
  reef: voyLegSpec({ name: '암초 해협', sign: 'reef', turn: 10, threat: [[0, 1], [15, 2.4], [40, 4], [62, 5]], fry: [[0, 18], [20, 31], [62, 47]],
    groups: [['crabs', 4, 2, 0], ['stars', 2, 1.5, 8], ['octos', 1.4, 2, 24], ['shark', 1, 1, 30]],
    beats: [[1, 'swim', 4], [9, 'swim', 4], [14, 'cargo', 'pouch'], [20, 'crabs', 4], [24, 'swim', 5], [32, 'ring', 30], [37, 'swim', 5], [44, 'cargo', 'heal'], [48, 'crabs', 5], [52, 'swim', 6]] }),
  graves: voyLegSpec({ name: '난파선 무덤', sign: 'graves', turn: 11, threat: [[0, 1], [15, 2.2], [40, 3.8], [62, 5]], fry: [[0, 16], [20, 30], [62, 43]],
    groups: [['puffers', 3, 1.2, 0], ['hermit', 2, 3, 12], ['shark', 2, 1, 20], ['crabs', 1, 2, 26]],
    beats: [[1, 'wreck', 5], [8, 'puffers', 5], [13, 'cargo', 'chest'], [18, 'wreck', 6], [26, 'hermit'], [30, 'swim', 4], [35, 'wreck', 7], [41, 'ring', 30], [46, 'cargo', 'heal'], [50, 'puffers', 7], [53, 'wreck', 6]] }),
  fog: voyLegSpec({ name: '안개 바다', sign: 'fog', turn: 9, fronts: 2, threat: [[0, 1.6], [20, 3.4], [45, 5], [62, 6.4]], fry: [[0, 24], [20, 40], [62, 57]],
    groups: [['eels', 4, 2.1, 0], ['octos', 2, 2, 12], ['stars', 1.4, 1.5, 6], ['sharks', 1.4, 2, 26]],
    beats: [[1, 'swim', 5], [8, 'angler'], [12, 'swim', 5], [20, 'cargo', 'heal'], [24, 'ring', 40], [30, 'swim', 6], [38, 'angler'], [42, 'swim', 6], [48, 'cargo', 'pouch'], [52, 'ring', 46], [56, 'swim', 5]] }),
  glow: voyLegSpec({ name: '해파리 바다', sign: 'glow', turn: 10, fronts: 2, threat: [[0, 1.4], [20, 3], [45, 4.6], [62, 6]], fry: [[0, 26], [20, 47], [62, 68]],
    groups: [['octos', 2, 2, 8], ['sharks', 2, 2, 18], ['eels', 2, 2.1, 0], ['stars', 1, 1.5, 6]],
    beats: [[0.5, 'jellies', 9], [3, 'swim', 5], [14, 'jellies', 11], [18, 'swim', 6], [23, 'cargo', 'bomb'], [28, 'ring', 46], [33, 'jellies', 12], [37, 'swim', 6], [44, 'cargo', 'heal'], [48, 'jellies', 13], [53, 'swim', 7]] }),
  whirl: voyLegSpec({ name: '소용돌이 바다', sign: 'whirl', turn: 9, fronts: 2, threat: [[0, 1.8], [20, 3.4], [45, 4.8], [62, 5.8]], fry: [[0, 30], [20, 49], [62, 68]],
    groups: [['sharks', 2.4, 2, 0], ['crabs', 2.4, 2, 8], ['eels', 2, 2.1, 12], ['hermit', 1.4, 3, 20], ['octos', 1.6, 2, 16]],
    beats: [[1, 'whirl'], [3, 'swim', 6], [14, 'whirl'], [16, 'swim', 6], [24, 'cargo', 'heal'], [28, 'ring', 50], [33, 'whirl'], [35, 'swim', 7], [44, 'cargo', 'bomb'], [47, 'whirl'], [50, 'swim', 7], [55, 'ring', 54]] }),
  storm: voyLegSpec({ name: '폭풍 바다', sign: 'storm', turn: 8, fronts: 2, threat: [[0, 2.4], [20, 4.6], [45, 6.6], [62, 8]], fry: [[0, 35], [20, 57], [62, 78]],
    groups: [['eels', 3, 2.1, 0], ['sharks', 3, 2, 0], ['octos', 2, 2, 10], ['hermit', 1.6, 3, 14], ['stars', 1.2, 1.5, 6]],
    beats: [[1, 'swim', 6], [10, 'swim', 6], [15, 'cargo', 'heal'], [22, 'ring', 56], [28, 'swim', 7], [36, 'angler'], [40, 'swim', 7], [46, 'cargo', 'pouch'], [50, 'ring', 62], [55, 'swim', 7]] }),
  abyss: voyLegSpec({ name: '검은 바다', sign: 'abyss', dur: 72, turn: 7.5, fronts: 3, threat: [[0, 3], [20, 5.6], [45, 8], [66, 9.6]], fry: [[0, 39], [20, 65], [66, 91]],
    groups: [['eels', 3, 2.1, 0], ['sharks', 3, 2, 0], ['hermit', 2, 3, 6], ['octos', 2, 2, 0], ['crabs', 2, 2, 0], ['stars', 1.4, 1.5, 0]],
    beats: [[1, 'swim', 7], [6, 'angler'], [12, 'ring', 60], [18, 'swim', 7], [24, 'cargo', 'heal'], [30, 'hermit'], [33, 'swim', 8], [40, 'ring', 70], [44, 'angler'], [48, 'swim', 8], [54, 'cargo', 'bomb'], [60, 'ring', 76], [64, 'swim', 8]] }),
});
// v0.39 먼바다: 거북이 가는 길에서 멀리 떨어진 데에는 사람이 많이 모여 있고, 그 곁을 지키는 것도 있다. 등대를 오래 비우는 대신 크게 얻는다
//   every = 하나와 하나 사이(초) · side = 거북이 갈 길에서 벗어난 만큼 · kinds = [무엇, 무게]
//   isle 섬(모닥불을 피우고 기다린다) · wreck 난파선 · raft 뗏목 여럿 · crate 떠내려온 짐
export const VOYAGE_FAR = Object.freeze({
  first: 9, every: Object.freeze([8, 11]), side: Object.freeze([400, 820]),
  kinds: voyRows([['isle', 3], ['wreck', 2.4], ['raft', 2], ['crate', 1.6]]),
  n: voyRows([[0, 5], [180, 6], [360, 7]]), // 모여 있는 사람의 수
  guard: voyRows([[0, 1], [150, 2], [330, 3]]), // 곁을 지키는 것의 수(막마다 는다)
});
// 막마다의 길. 둘이 적힌 칸이 갈림길이다
export const VOYAGE_ROUTE = Object.freeze([
  Object.freeze({ act: 1, legs: Object.freeze(['shoal', Object.freeze(['reef', 'graves'])]), boss: 'kingCrab' }),
  Object.freeze({ act: 2, legs: Object.freeze([Object.freeze(['fog', 'glow']), 'whirl']), boss: 'kingOcto' }),
  Object.freeze({ act: 3, legs: Object.freeze([Object.freeze(['storm', 'reef']), 'abyss']), boss: 'imugi' }),
]);

// ── 떼 ── 작은 물고기는 불빛에 홀려 등대로 몰려든다. 모자라면 한 덩이씩 채운다(과수원의 떼와 같은 생각)
export const VOYAGE_FRY = Object.freeze({
  speed: 70, // 여기에 막의 빠르기(enemies.actSpeedScale)와 단계의 빠르기를 곱한다
  mine: 0.32, // 이 몫은 등대 대신 나를 쫓는다
  mineFar: 0.6, // 배가 멀리 나가 있으면 이만큼이 나를 쫓는다(v0.39)
  wide: 0.4, // 창이 물러나 바다가 넓게 보이면 수도 그만큼 는다: 넓어진 넓이의 이 몫만큼, 1.5배까지
  gather: 0.72, // 이 몫은 지금 몰려오는 쪽에서 온다(나머지는 아무 데서나)
  spread: 0.55, // 몰려오는 쪽의 좌우 폭(라디안)
  every: Object.freeze([0.22, 0.45]), // 덩이와 덩이 사이
  far: 0.2, // 아직 화면 밖에 있는 물고기는 이만큼만 센다
  orbit: Object.freeze({ share: 0.6, time: Object.freeze([2.4, 5]), pad: Object.freeze([38, 104]) }), // 이 몫은 등대 둘레를 맴돌다 달려든다(불빛에 홀려서)
  pack: voyRows([[0, 7], [40, 12], [110, 19], [220, 28], [330, 38], [440, 48]]),
  warn: 1.6, // 쪽이 바뀌기 이만큼 전에 물결이 먼저 인다(사건 voyFront)
  step: Object.freeze([1, 1.06, 1.12, 1.16, 1.2]),
  boss: Object.freeze([20, 32, 40]), // 보스와 싸우는 동안 화면에 두는 수(막마다)
  // 사람을 태우고 등대로 돌아가면 불빛을 본 물고기가 등대 둘레에서 함께 떠오른다(과수원의 떼가 집까지 따라오는 것과 같다. swarmRule.SWARM.home): 등대에 닿는 순간 함께 터진다
  home: Object.freeze({ line: 3, charge: 0.8, near: Object.freeze([150, 330]), toward: 0.4, every: 7, base: 6, per: 2.6, max: 46, grow: Object.freeze([0.8, 1.3]), rise: 0.42, ring: Object.freeze([64, 128]),
    hole: Object.freeze([1, 0.62]) }), // 배가 오는 쪽으로 비워 두는 폭의 반(라디안): 떠나자마자 → easeFor초 뒤. 첫 귀환에서 갑자기 부딪히지 않게
});
// 단계(1~5)마다 곱하는 몫. acts = 막마다 한꺼번에 떠 있을 수 있는 센 적의 세기 · rest = 세기 1을 부르고 다음을 부르기까지(초, 막마다): 정해진 빠르기로 오므로 빨리 잡을수록 바다가 한가해지고 못 잡으면 쌓인다 · tough = 센 적의 체력 · threat = 센 적의 세기 · pace = 적이 움직이고 쏘는 빠르기 · rage = 보스가 화나기까지의 시간 · hurt = 등대가 받는 피해(hurtAct = 막마다). 낮은 단계는 적이 적고 느려서 한 번 물릴 때 더 아프다: 등대를 돌보지 않으면 1단계도 진다
export const VOYAGE_PRESS = Object.freeze({ acts: Object.freeze([2, 3.1, 4.6]), rest: Object.freeze([1.1, 0.62, 0.46]), tough: Object.freeze([1.45, 1.6, 1.7, 1.8, 1.7]), threat: Object.freeze([1, 1.04, 1.07, 1.1, 1.1]), pace: Object.freeze([1.16, 1.18, 1.2, 1.22, 1.24]), rage: Object.freeze([1, 0.8, 0.45, 0.3, 0]), hurt: Object.freeze([2.4, 1.6, 1.42, 1.25, 1.05]), hurtAct: Object.freeze([0.8, 0.9, 1.1]), calm: 3.2,
  ease: Object.freeze([0.25, 0.4, 0.7, 0.82, 1]), easeFor: 80 }); // ease = 떠나자마자 등대가 받는 피해의 몫. easeFor초에 걸쳐 1이 된다(낮은 단계는 무엇을 하는 곳인지 살필 틈이 있다)

// 결과의 별점에서 구출 만점이 되는 사람 수(mission.computeRank)
export const VOYAGE_RANK = Object.freeze({ saved: 190 });

// ── 보스 ── 보스도 등대를 노린다. x · y = 등대에서 본 자리(위쪽), size = 그림 배율, touch = 닿으면 다치는 몸의 반지름
// soak = 1초에 이 몫보다 많이 들어오는 피해는 크게 줄인다(순식간에 녹지 않게. damage.soakBoss). deck = 차례로 쓰는 공격, deck2 = 반쯤 다친 뒤
// 등대를 치는 공격(grip · wrap · lunge)은 힘을 모으는 동안 weak만큼(최대 체력의 몫) 맞으면 끊긴다: 끊기면 stun초 휘청인다
export const VOYAGE_BOSS = Object.freeze({
  kingCrab: Object.freeze({ hp: 6700, soak: 0.0285, radius: 92, size: 1.62, y: -312, cam: -150, sway: 96, touch: 92, enter: 2.2, gap: 0.95, enrage: 46,
    deck: Object.freeze(['slam', 'grip', 'barrels', 'slam', 'sweep', 'grip', 'surge', 'slam', 'dash']), deck2: Object.freeze(['grip', 'slam', 'barrels', 'dash', 'grip', 'sweep', 'slam', 'surge']),
    grip: Object.freeze({ warn: 1.7, weak: 0.045, hold: 2.6, bite: 3, stun: 2.4 }),
    slam: Object.freeze({ warn: 0.98, again: 0.72, r: 78, reach: 520, stuck: 0.9, lead: 0.3 }),
    sweep: Object.freeze({ warn: 1.05, again: 0.8, half: 0.62, r: 420 }),
    barrels: Object.freeze({ warn: 1.0, n: 5, every: 0.17, r: 48 }),
    surge: Object.freeze({ warn: 0.85, speed: 196, step: 46, hole: 118, gap: 0.62 }),
    dash: Object.freeze({ sink: 0.6, warn: 1.1, half: 74, run: 0.95, back: 0.7 }) }),
  kingOcto: Object.freeze({ hp: 37500, soak: 0.027, radius: 96, size: 1.6, y: -318, cam: -172, sway: 64, touch: 94, enter: 2.2, gap: 0.85, enrage: 50,
    deck: Object.freeze(['slap', 'wrap', 'pillars', 'slap', 'ink', 'wrap', 'slap', 'spin']), deck2: Object.freeze(['wrap', 'spin', 'slap', 'pillars', 'wrap', 'ink', 'slap', 'pillars']),
    wrap: Object.freeze({ warn: 1.2, n: 3, weak: 0.016, hold: 6, bite: 0.8, stun: 2.2 }),
    slap: Object.freeze({ warn: 1.12, n: 2, len: 520, half: 26, stay: 1.1, apart: 158 }),
    pillars: Object.freeze({ warn: 0.86, n: 5, every: 0.36, r: 46 }),
    ink: Object.freeze({ dur: 3.4, squids: 4 }),
    spin: Object.freeze({ sink: 0.6, warn: 1.25, r: 210, arms: 3, len: 250, half: 22, from: 0, turn: 0.62, time: 5.2, back: 0.8 }) }),
  imugi: Object.freeze({ hp: 62000, soak: 0.0205, radius: 84, size: 1.4, y: -268, cam: -206, sway: 90, touch: 82, enter: 2.6, gap: 0.8, enrage: 62,
    deck: Object.freeze(['lunge', 'pass', 'spit', 'lunge', 'thunder', 'coil', 'spit', 'beams']), deck2: Object.freeze(['lunge', 'pass', 'beams', 'lunge', 'thunder', 'coil', 'pass', 'spit', 'surge']),
    lunge: Object.freeze({ warn: 1.9, again: 1.4, weak: 0.04, bite: 11, stun: 2.8 }),
    pass: Object.freeze({ sink: 0.55, warn: 1.1, again: 0.95, from: 480, len: 1000, half: 52, run: 1.05, tail: 520, stun: 1 }),
    spit: Object.freeze({ warn: 0.9, gap: 0.55, waves: 3, n: 5, spread: 0.24, speed: 214 }),
    thunder: Object.freeze({ warn: 0.95, gap: 0.62, waves: 4, n: 4, r: 48, near: 150 }),
    coil: Object.freeze({ warn: 1.15, r0: 330, r1: 150, speed: -56, band: 56, gap: 0.62, turn: 0.5, dizzy: 1.4 }),
    beams: Object.freeze({ warn: 1.05, half: 20, len: 960, from: 1.2, to: 0.2, time: 2.5 }),
    surge: Object.freeze({ warn: 0.85, speed: 216, step: 46, hole: 122, gap: 0.6 }) }),
});

// ── 다올의 실(thread.js) ── 바다의 적은 나를 쫓지 않고 등대로 가므로 지나온 길을 밟는 일이 드물다. 그래서 실이 더 오래 남고(life) 더 굵다(width).
// 보스는 몸이 커서 배가 곁에 붙지 못한다. 몸에서 boss 안으로 지나간 실도 닿은 것으로 친다(그림의 집게와 다리는 몸의 반지름보다 훨씬 넓다)
export const VOYAGE_SILK = Object.freeze({ life: 1.6, width: 1.6, boss: 76 });

// ── 물과 하늘(voyageWater.js) ──
export const VOYAGE_WATER = Object.freeze({
  // 소용돌이: 떠 있는 사람과 적을 빨아들인다. 내 배는 끌려가지 않지만 한가운데(eye)에 들면 다친다
  whirl: Object.freeze({ r: 170, pull: 30, pullIn: 96, spin: 34, spinIn: 100, eye: 38, foe: 1.1, person: 0.5, kill: 30 }),
  storm: Object.freeze({ first: 3, gap: Object.freeze([4.2, 5.8]), n: 3, r: 50, warn: 1.05, apart: 0.14, spread: 190, hitR: 92, hit: 1.6 }),
  // 돌풍: 폭풍 바다의 날씨. 내 배는 밀리지 않는다. 적이 바람을 타고 빨라지고(foe) 등대 불빛이 가늘어진다(beam)
  wind: Object.freeze({ first: 6, gap: Object.freeze([5, 8]), warn: 1.5, dur: 5.5, foe: 1.45, beam: 0.7 }),
  // 별똥별: 3단계의 규칙. 떨어진 자리의 적도 다친다
  star: Object.freeze({ first: 5, gap: Object.freeze([5.2, 7.6]), warn: 1.4, r: 56, near: 100, far: 235, n: Object.freeze([2, 3, 4]), hitR: 100, hit: 1.6, light: 2 }),
  dim: Object.freeze({ leak: 0.055, beam: 0.85 }), // 깜깜한 밤: 등대 체력이 조금씩 샌다
});

// ── 단계의 밤(voyageNight.js) ── v0.39 오너 테스트 #15 "몰랐는데 내가2단계더라? 1단계 2단계 차이도 거의 없는것같고" · "단계별차이도 명확해야하고"
// 단계마다 바다의 빛깔 · 날씨 · 피하는 법 · 새 적이 모두 다르다. rules = 그 밤에 도는 규칙(wave 큰 파도 · star 별똥별 · dark 어둠). 붉은 달은 막마다 다르다
//   calls = 그 밤의 적이 오는 때 [누구, 처음(초), 사이(초)]. 구간의 적에 더해서 온다
export const VOYAGE_NIGHT = Object.freeze({
  rules: Object.freeze({ calm: Object.freeze([]), wind: Object.freeze(['wave']), star: Object.freeze(['star']), dim: Object.freeze(['dark']),
    moon: voyRows([['wave', 'dark'], ['star', 'dark'], ['wave', 'star', 'dark']]) }),
  calls: Object.freeze({ calm: Object.freeze([]), wind: voyRows([['marlins', 20, [13, 18]]]), star: Object.freeze([]), dim: voyRows([['lurkers', 11, [8, 11]]]), moon: voyRows([['marlins', 16, [14, 19]], ['lurkers', 24, [14, 19]]]) }),
  bossCalls: 1.5, // 보스와 싸우는 동안에는 이만큼 뜸하게
  // 큰 파도: 거북이 가는 쪽(위)에서 와서 바다를 휩쓸고 지나간다. hole = 빈틈의 반폭(막마다) · lee = 거북 뒤의 숨을 자리의 반폭(등대 옆) · leeLong = 그 자리가 뒤로 뻗은 길이
  //   near = 내 배에서 가장 가까운 빈틈까지 · apart = 빈틈과 빈틈 사이 · off = 빈틈은 등대에서 이만큼 벗어난 데에만 난다 · carry = 물고기를 실어 나르는 거리
  wave: Object.freeze({ first: 9, gap: Object.freeze([11, 15]), bossGap: Object.freeze([16, 21]), warn: 1.7, speed: Object.freeze([208, 222, 236]), thick: 15, hole: Object.freeze([72, 62, 54]), off: 140, near: Object.freeze([60, 210]), apart: Object.freeze([330, 430]), lee: 100, leeLong: 400, carry: 540 }),
  // 떨어진 별: 물에 떠 있다. 주우면 r 안의 적이 다친다. arm초가 지나면 pull 안의 물고기가 와서 먹고 별복어가 된다(novas = 함께 살아 있는 수, 막마다)
  piece: Object.freeze({ life: 11, max: 7, reach: 38, r: 140, hit: 1.8, light: 6, arm: 1.5, pull: 230, eat: 16, novas: Object.freeze([2, 3, 4]) }),
  lurkers: Object.freeze([1, 2, 2]), // 꼬마아귀가 한 번에 떠내려오는 수(막마다). 떠 있는 사람들 사이에 섞인다
});

// ── 거북에 다는 장비 ── 거북이 자랄 때마다, 막 보스를 잡을 때마다 셋 가운데 하나를 고른다. 규칙은 voyageParts.js, 이름과 글은 embers.js SHIP_PARTS
// 단 것은 거북의 모습에 그대로 보인다(render/turtleArt.js). hit = 깨무는 벌레 한 마리의 체력을 1로 셈
export const SHIP_GEAR = Object.freeze({
  cannon: Object.freeze({ every: 3, first: 0.8, reach: 520, speed: 560, r: 18, life: 1.2, hit: 1.1, boss: 0.8 }), // 천자총통: 가장 큰 적을 꿰뚫는 포탄
  rockets: Object.freeze({ every: 5, first: 1.2, n: 12, gap: 0.05, speed: 410, turn: 6.5, life: 2.4, r: 46, hit: 0.24, boss: 0.8 }), // 신기전: 적을 찾아가는 로켓 화살
  thorns: Object.freeze({ every: 1.3, hit: 0.5, reach: 34 }), // 철갑 가시: 등딱지에 붙은 적을 찌른다
  dragon: Object.freeze({ reach: 215, half: 0.42, tick: 0.2, hit: 0.13, boss: 0.7, turn: 3.2 }), // 용머리: 거북이 가까운 적에게 불을 뿜는다
  net: Object.freeze({ reach: 105, slots: 4 }), // 구명줄: 떠 있는 사람이 멀리서도 줄에 붙고, 네 명 더 데려온다
  drum: Object.freeze({ time: 7, rate: 0.45 }), // 북: 사람을 올리면 모든 무기가 빨라진다
  bombs: Object.freeze({ n: 7, r: 88, hit: 1.1, out: Object.freeze([150, 300]), reach: 460, fuse: 0.6 }), // 비격진천뢰: 등대가 터질 때 사방으로 날아간다
  plates: Object.freeze({ hp: 25, guard: 0.35 }), // 방패판: 등대 체력이 늘고 덜 깎인다
  sails: Object.freeze({ speed: 1.18, hearts: 1 }), // 쌍돛: 내 배가 빨라지고 하트가 는다
  mirror: Object.freeze({ reach: 0.72, burn: 0.75 }), // 뒷거울: 반대쪽에도 불빛이 나간다
  lens: Object.freeze({ half: 1.55, burn: 1.15 }), // 큰 유리: 불빛이 훨씬 굵어진다
});
