// v0.33 갯마을의 땅 모양(자리만 적은 표). 설계 docs/design/afterlight-v033-road-and-bosses.md §4 · §5
// 높이와 물은 tideField.js가 셈하고, 그림은 render/shoreWorld.js가 같은 표를 읽어 그린다: 그림에 보이는 물가와 규칙의 물가가 어긋나지 않게.
// 섬 다섯(둑길로 이어진 마을)과 외딴 섬 넷(물이 들면 둘러싸인다). 어디에 서 있어도 뛰어서 2초 안에 닿는 뭍이 있다.
const isle = (id, x, y, rx, ry, seed) => Object.freeze({ id, x, y, rx, ry, seed });
const road = (half, ...points) => Object.freeze({ half, points: Object.freeze(points.map(([x, y]) => Object.freeze({ x, y }))) });

export const SHORE_ISLES = Object.freeze([
  isle('home', 800, 1088, 262, 208, 1.3), // 등대
  isle('north', 752, 462, 212, 138, 0.4), // 당집 · 돌탑
  isle('east', 1392, 1010, 158, 176, 2.6), // 염전
  isle('south', 868, 1752, 232, 142, 3.9), // 배 대는 곳
  isle('west', 214, 1176, 158, 170, 5.2), // 해송 언덕
  isle('rock', 1376, 372, 126, 98, 1.9), // 갈매기 바위
  isle('nets', 1372, 1690, 128, 98, 4.6), // 그물 말리는 모래톱
  isle('shells', 262, 1842, 134, 100, 0.9), // 조개 무지
  isle('stones', 222, 528, 128, 102, 3.1), // 돌살 지키는 섬
]);
export const SHORE_ROADS = Object.freeze([
  road(34, [796, 930], [744, 766], [758, 560]),
  road(34, [1010, 1064], [1130, 1012], [1270, 1016]),
  road(34, [826, 1262], [906, 1430], [872, 1650]),
  road(34, [580, 1120], [470, 1168], [336, 1172]),
]);
// 갯골: 물이 먼저 드는 낮은 골. 썰물에도 바닥에 물이 조금 남아 있다(걷는 데는 지장 없다)
export const SHORE_CREEKS = Object.freeze([
  road(30, [-60, 836], [150, 800], [352, 862], [520, 806], [598, 668], [508, 520], [540, 290], [452, 120], [470, -60]),
  road(30, [1660, 676], [1460, 640], [1290, 712], [1120, 800], [1010, 700], [1052, 520], [1120, 330], [1070, 130], [1110, -60]),
  road(30, [-60, 1500], [170, 1478], [380, 1420], [560, 1470], [618, 1620], [520, 1820], [560, 2010], [520, 2260]),
  road(30, [1660, 1370], [1450, 1352], [1240, 1318], [1090, 1420], [1130, 1580], [1190, 1780], [1130, 1990], [1180, 2260]),
]);
// 진주조개: 갯벌에만 있다. 물이 빠질 때마다 다시 입을 다문다
export const SHORE_SHELLS = Object.freeze([
  [590, 330], [1010, 262], [1180, 520], [470, 690], [1236, 812], [96, 916], [520, 1330], [1180, 1236], [100, 1610], [690, 1540], [1130, 1700], [470, 1730], [1500, 1470], [620, 2010], [1300, 2010],
].map(([x, y]) => Object.freeze({ x, y })));
// 사람들이 모이는 자리: 넷은 섬 위, 넷은 갯벌. far = 더 먼 자리(CLUSTER.farChance)
export const SHORE_ZONES = Object.freeze([
  { id: 'north', x: 790, y: 520, far: { x: 660, y: 420 }, place: 'shrine' },
  { id: 'east', x: 1370, y: 1060, far: { x: 1452, y: 924 }, place: 'salt' },
  { id: 'south', x: 850, y: 1730, far: { x: 980, y: 1792 }, place: 'dock' },
  { id: 'west', x: 250, y: 1220, far: { x: 150, y: 1090 }, place: 'pines' },
  { id: 'northeast', x: 1160, y: 640, far: { x: 1520, y: 560 }, place: 'rock' },
  { id: 'southeast', x: 1240, y: 1500, far: { x: 1520, y: 1560 }, place: 'nets' },
  { id: 'southwest', x: 470, y: 1560, far: { x: 90, y: 1700 }, place: 'shells' },
  { id: 'northwest', x: 430, y: 610, far: { x: 90, y: 690 }, place: 'stones' },
].map(zone => Object.freeze({ ...zone, far: Object.freeze(zone.far) })));
// 뭍의 등롱(과수원의 꺼진 등롱과 같다): 섬 다섯
export const SHORE_LANTERNS = Object.freeze([
  { x: 640, y: 1010 }, { x: 890, y: 420 }, { x: 1330, y: 1110 }, { x: 740, y: 1790 }, { x: 170, y: 1240 },
].map(Object.freeze));
