// v0.34 갯마을의 시간표(숫자만). 과수원 표를 베끼지 않는다: 이 마을의 시계는 물때다. 설계 docs/design/afterlight-v034-boat-village.md §3
//   밀물  배를 몬다. 날치 떼를 들이받고, 물에 뜬 사람을 건지고, 등대 섬 물가에 배를 대어 내려 준다
//   썰물  갯벌에 내려 걷는다. 조개를 열고, 구멍에서 나온 돌게 떼와 싸운다
// 시각은 막의 명목 시각이다(director.beatAt: 막이 실제로 시작한 때로 옮겨 읽는다). 물도 막이 시작한 때부터 센다(tide.tideWant).
//
//          1막(0)                      2막(220)                     3막(440)
//   밀물     0~30   날치               220~268 떠내려온 배           440~500 습격, 날치 떼와 해파리, 대장
//   썰물    35~57   대장               273~295 대장                  505~528 게 행렬
//   밀물    64~101  날치 떼, 대장      302~339 습격, 날치 떼, 대장   535~    이무기(물마루와 함께)
//   썰물   106~128  게 행렬            344~366 게 행렬
//   밀물   135~172  습격, 해파리 밭    373~    왕문어(물마루와 함께)
//   썰물   177~     왕집게(물이 빠지며)
// 막 보스는 제 물때를 붙잡는다: 왕집게는 갯벌에서 걸어서, 왕문어와 이무기는 배 위에서 싸운다. 반쯤 다치면 물이 한 번씩 뒤집힌다(TIDE.fight).
const table = value => Object.freeze(value.map(row => (Array.isArray(row) ? Object.freeze(row) : row)));

// 막마다 물이 돌아서는 때(막이 시작한 뒤 초). 막은 밀물로 시작하고, 하나씩 지날 때마다 빠지고(ebb) 들고(warn)를 번갈아 한다
export const SHORE_TURNS = Object.freeze({ 1: table([30, 57, 101, 128, 172]), 2: table([48, 75, 119, 146]), 3: table([60, 88]) });

export const SHORE_BEATS = Object.freeze({
  // 불가사리(빛갉이 자리): 밀물에는 물속을 기어와 느리고, 배로 들이받을 수 있다
  gnawers: Object.freeze({ from: 106, every: table([25, 30]), counts: table([2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 6, 7, 8, 8, 8, 8]), spread: 34, avoidPlayer: 260, stopBeforeBoss: 15, siegeFrom: 440 }),
  // 가시조개(밤송이 자리): 갯벌에만 있다. 물이 들면 바닥에 잠겨 쉰다
  burrs: Object.freeze({ from: 38, every: 5, maxAlive: table([[38, 1], [106, 2], [273, 3], [505, 4]]), mud: true }),
  apples: null,
  // 갈매기(부엉이 자리): 밀물마다 온다. 배에 탄 사람도 노린다
  owls: Object.freeze({ from: 140, every: 36, pairFrom: 330 }),
  // 주꾸미(밤거미 자리): 물에서는 헤엄친다. 먹물은 물 위에도 뜬다
  spiders: Object.freeze({ from: 222, every: 10, maxAlive: table([[222, 1], [302, 2], [373, 3], [450, 4]]) }),
  // 해파리(도깨비불 자리): 물이 찬 동안에만 산다
  wisps: Object.freeze({ from: 64, every: 2.4, maxAlive: table([[64, 2], [135, 3], [220, 4], [302, 5], [440, 6]]), tide: true }),
  // 갯가재(멧돼지 자리)
  boars: Object.freeze({ from: 452, every: table([11, 15]), herd: table([3, 4]), spread: 40, avoidPlayer: 300, out: 540, maxAlive: 12 }),
  // 대장 다섯: 썰물과 밀물에 번갈아 나온다. sea = 물 위에서 나오면 이 모습이다
  own: true,
  elites: table([
    Object.freeze({ at: 41, kinds: table(['moth']) }),
    Object.freeze({ at: 86, kinds: table(['moth']) }),
    Object.freeze({ at: 277, kinds: table(['burr', 'moth']) }),
    Object.freeze({ at: 324, kinds: table(['moth']) }),
    Object.freeze({ at: 486, kinds: table(['boar']) }),
  ]),
  // 떼(core/shorePacks.js). school: 날치 떼 packs무리가 한쪽에서 나란히 온다 · march: 게 행렬. lanes줄이 번갈아 반대쪽으로 지나간다 · bloom: 해파리 밭
  waves: table([
    Object.freeze({ at: 70, kind: 'school', packs: 3, each: 10, dur: 10 }),
    Object.freeze({ at: 109, kind: 'march', lanes: 5, dur: 11 }),
    Object.freeze({ at: 148, kind: 'bloom', count: 16, dur: 18 }),
    Object.freeze({ at: 314, kind: 'school', packs: 4, each: 12, dur: 12 }),
    Object.freeze({ at: 347, kind: 'march', lanes: 7, dur: 12 }),
    Object.freeze({ at: 464, kind: 'storm', packs: 3, each: 12, count: 14, dur: 16 }),
    Object.freeze({ at: 508, kind: 'march', lanes: 7, dur: 12 }),
  ]),
  waveWarning: 5,
  midbosses: table([
    Object.freeze({ kind: 'kingCrab', warning: 168, at: 178 }),
    Object.freeze({ kind: 'kingOcto', warning: 362, at: 372 }),
  ]),
  midboss: Object.freeze({ warning: 168, at: 178 }),
});

// 진행표에서 과수원과 다른 것(config SHORE_TIMELINE이 나머지를 잇는다)
export const SHORE_TIMES = Object.freeze({
  firstBiter: 36, lumpsFrom: 108,
  waves: table(SHORE_BEATS.waves.map(wave => wave.at)),
  bossWarning: 525, bossArrive: 535,
  event: Object.freeze({ announceAt: 220, startAt: 234, endAt: 266, act: 2 }), // act: 그 막이 시작한 때부터 센다(과수원은 밤 시계 그대로)
  mothRate: table([[0, 1.0], [30, 1.3], [60, 1.9], [150, 2.5], [220, 3.0], [330, 3.8], [440, 4.7], [530, 5.6]]),
});

// 등대 습격(raid.js, 2단계부터)의 시각: 모두 밀물에 헤엄쳐 온다. 배로 막는다
export const SHORE_RAIDS = table([139, 304, 450]);
