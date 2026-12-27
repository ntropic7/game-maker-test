// 불씨 과수원 맵: 사물(나무 · 집 · 밭 · 울타리)을 놓을 자리를 정하고, 땅은 groundArt.js로 캔버스 하나에 미리 칠해 둔다.
// 고정 시드라 매 판 같은 마을이다(장소의 누적감). 사물은 모두 그림일 뿐이라 부딪히지 않는다.
// v0.29: 나무를 맵 전체에 흩뿌리던 것을 네 모퉁이의 과수원 줄로 모았다. 싸움이 가장 잦은 등대 둘레와 길은 비워 몹이 나무에 가리지 않게 한다.
// v0.31(오너 테스트 #10 "맵은 좀더 크게하면 좋을것같고"): 1000×1400 → 1600×2200. 크기만 늘리면 어디나 같은 풀밭이라, 구역마다 눈에 띄는 것을
// 하나씩 세우고(placeArt.js: 당산나무 · 장터 · 정자 · 우물 · 풍차 · 짚단 밭 · 과수원 · 돌담) 큰길 넷에서 모퉁이로 가는 샛길 넷을 냈다.
// 땅 칠하기는 여러 조각으로 나눠(paint) 시작 화면이 떠 있는 동안 조금씩 한다: 페이지가 뜨는 순간에 몰아 하지 않는다.
// 다 칠한 땅은 바둑판 조각으로 잘라 두고 화면에 걸친 조각만 그린다(tiles.js).
import { BOSS, WORLD, ZONES } from '../core/config.js';
import { createRng } from '../core/rng.js';
import { dist, clamp } from '../core/math.js';
import { gdCurve, gdPaintOrchard } from './groundArt.js';
import { stepLook } from './stepLook.js';
import { buildOutskirts } from './outskirts.js';
import { tileCut, tileDraw } from './tiles.js';

const GROUND_SCALE = 1.4; // 땅 캔버스 해상도(월드 1단위당 픽셀). 폰 화면(1.5~2배)보다 조금 낮지만 붓질이 큰 풀밭이라 티가 나지 않는다
const PLAZA_R = 122; // 등대 돌바닥 반지름
const GROUND_MARGIN = 72; // 맵 밖으로 더 칠하는 폭(테두리 숲이 서는 자리). 그 너머는 outskirts.js의 숲

// 구역마다 서 있는 것(사람들이 모이는 자리 = ZONES[i].far 바로 뒤나 옆). 숫자는 손으로 잡은 자리다
const LANDMARKS = Object.freeze([
  { kind: 'elder', x: 886, y: 214 },
  { kind: 'stall', x: 1348, y: 866, variant: 0 }, { kind: 'stall', x: 1430, y: 802, variant: 1 }, { kind: 'stall', x: 1522, y: 808, variant: 0 }, { kind: 'wagon', x: 1336, y: 958 }, { kind: 'crates', x: 1500, y: 1056 },
  { kind: 'pavilion', x: 672, y: 1906 },
  { kind: 'well', x: 172, y: 1226 }, { kind: 'crates', x: 62, y: 1292 },
  { kind: 'windmill', x: 1452, y: 272 }, { kind: 'hay', x: 1536, y: 322, variant: 1 },
  { kind: 'hay', x: 1352, y: 1838, variant: 0 }, { kind: 'hay', x: 1494, y: 1822, variant: 0 }, { kind: 'hay', x: 1540, y: 1902, variant: 1 }, { kind: 'hay', x: 1342, y: 1956, variant: 1 }, { kind: 'wagon', x: 1330, y: 1772 },
  { kind: 'wagon', x: 96, y: 1838 }, { kind: 'crates', x: 252, y: 1846 },
]);
// 큰길가의 집(등대 둘레 네 집 말고): 마을이 등대 앞마당에서 끝나지 않게
const FAR_HOUSES = Object.freeze([{ x: 640, y: 420, variant: 2 }, { x: 1060, y: 414, variant: 3 }, { x: 960, y: 1800, variant: 1 }, { x: 236, y: 1016, variant: 0 }]);
// 밀밭과 배추밭: 풍차 옆 · 짚단 밭 · 정자 건너
const FAR_FIELDS = Object.freeze([{ x: 1230, y: 176, w: 150, h: 112, kind: 1 }, { x: 1216, y: 2010, w: 170, h: 96, kind: 1 }, { x: 900, y: 1900, w: 130, h: 78, kind: 0 }, { x: 90, y: 1376, w: 130, h: 78, kind: 3 }]);

export function buildWorld() {
  const rng = createRng(20261224);
  const width = WORLD.width;
  const height = WORLD.height;
  const lh = WORLD.lighthouse;

  // 등대에서 네 방향 구역을 지나 마을 밖까지 이어지는 큰길, 큰길에서 모퉁이로 빠지는 샛길(휘는 점은 손으로 잡았다. half = 큰길의 몇 배 폭)
  const paths = [
    { from: lh, mid: { x: 800, y: 500 }, to: { x: 700, y: -GROUND_MARGIN - 20 }, half: 1 },
    { from: lh, mid: { x: 1200, y: 1130 }, to: { x: width + GROUND_MARGIN + 20, y: 880 }, half: 1 },
    { from: lh, mid: { x: 890, y: 1560 }, to: { x: 740, y: height + GROUND_MARGIN + 20 }, half: 1 },
    { from: lh, mid: { x: 420, y: 1060 }, to: { x: -GROUND_MARGIN - 20, y: 1180 }, half: 1 },
    { from: { x: 790, y: 700 }, mid: { x: 1180, y: 700 }, to: { x: 1404, y: 356 }, half: 0.66 },
    { from: { x: 1284, y: 1046 }, mid: { x: 1300, y: 1420 }, to: { x: 1428, y: 1876 }, half: 0.66 },
    { from: { x: 836, y: 1500 }, mid: { x: 560, y: 1560 }, to: { x: 172, y: 1880 }, half: 0.66 },
    { from: { x: 322, y: 1106 }, mid: { x: 340, y: 760 }, to: { x: 192, y: 352 }, half: 0.66 },
  ];
  const mains = paths.slice(0, 4);
  // 샛길이 닿는 흙마당: 풍차 앞 · 짚단 밭 · 과수원 · 돌담 안
  const yards = paths.slice(4).map(path => ({ x: path.to.x, y: path.to.y, rx: 76, ry: 50 }));
  // 길 위의 점을 한 번만 셈해 둔다(놓을 자리를 고를 때마다 곡선을 다시 풀지 않는다)
  const spots = paths.map(path => Array.from({ length: 33 }, (_, i) => gdCurve(path, i / 32)));
  const nearPath = (x, y, pad) => spots.some((list, i) => {
    const r = pad - (1 - paths[i].half) * 24;
    return list.some(p => Math.abs(p.x - x) < r && Math.abs(p.y - y) < r && dist(x, y, p.x, p.y) < r);
  });

  const props = [];
  // 마을 집: 등대 대각선 방향, 보스 무대(반경 320) 밖
  const houses = [];
  for (const angle of [-2.36, -0.78, 0.78, 2.36]) {
    const r = 395;
    houses.push({ kind: 'house', x: lh.x + Math.cos(angle) * r * 0.82, y: lh.y + Math.sin(angle) * r, variant: houses.length });
  }
  const near = houses.length;
  for (const item of FAR_HOUSES) houses.push({ kind: 'house', ...item });
  props.push(...houses);
  // 집마다 상자 · 통 더미
  for (const house of houses) props.push({ kind: 'crates', x: house.x + (house.x < lh.x ? 46 : -46), y: house.y + 6, variant: 0 });
  // 집 바깥쪽 텃밭(작물이 저마다 다르다)과 울타리
  const fields = houses.slice(0, near).map((house, i) => ({ x: house.x < lh.x ? lh.x - 438 : lh.x + 308, y: house.y - 44, w: 130, h: 78, kind: i }));
  fields.push(...FAR_FIELDS);
  for (const f of fields) {
    const n = Math.round(f.w / 43);
    for (let i = 0; i < n; i++) {
      props.push({ kind: 'fence', x: f.x + 24 + i * 41, y: f.y - 8, variant: 0 });
      if (i !== 1) props.push({ kind: 'fence', x: f.x + 24 + i * 41, y: f.y + f.h + 18, variant: 0 });
    }
  }
  props.push(...LANDMARKS.map(item => ({ variant: 0, ...item })));
  // 북서 과수원을 두른 돌담(샛길이 드는 자리는 비운다)
  for (const x of [36, 80, 124, 168, 306, 350, 394]) props.push({ kind: 'stonewall', x, y: 448, variant: x % 3 });
  // 큰길이 숲으로 나가는 자리마다 솟대 한 쌍
  for (const path of mains) {
    const p = gdCurve(path, 0.88);
    const q = gdCurve(path, 0.9);
    const d = dist(p.x, p.y, q.x, q.y) || 1;
    const [nx, ny] = [-(q.y - p.y) / d, (q.x - p.x) / d];
    for (const s of [-1, 1]) props.push({ kind: 'pole', x: clamp(p.x + nx * 46 * s, 34, width - 34), y: clamp(p.y + ny * 46 * s, 84, height - 30), variant: s < 0 ? 0 : 1 });
  }

  // 테두리 숲(맵 끝을 자연스럽게 막는다). 길이 나가는 자리는 비운다. 주인공은 맵 끝 20까지 가므로 나무는 그 바깥에 세워 몸을 가리지 않게 한다(그 너머는 outskirts.js)
  const edgeTree = (x, y, pine) => { if (!nearPath(x, y, 46)) props.push({ kind: 'tree', x, y, variant: rng.next() < pine ? 3 : rng.int(0, 2), edge: true }); };
  for (let x = -40; x < width + 60; x += 44) {
    edgeTree(x + rng.range(-8, 8), 28 + rng.range(-6, 6), 0.6);
    edgeTree(x + 22 + rng.range(-8, 8), -10 + rng.range(-5, 5), 0.85);
    edgeTree(x + rng.range(-8, 8), height + 52 + rng.range(-6, 6), 0.6);
    edgeTree(x + 22 + rng.range(-8, 8), height + 90 + rng.range(-5, 5), 0.85);
  }
  for (let y = 70; y < height + 40; y += 48) for (const s of [-1, 1]) {
    edgeTree((s < 0 ? -22 : width + 22) + rng.range(-6, 6), y + rng.range(-9, 9), 0.6);
    edgeTree((s < 0 ? -60 : width + 60) + rng.range(-5, 5), y + 24 + rng.range(-9, 9), 0.85);
  }

  // 큰 사물 둘레는 비운다: [가로, 세로] 반폭
  const wide = { house: [58, 40], windmill: [78, 60], elder: [92, 60], pavilion: [84, 52], stall: [48, 30], wagon: [48, 24], well: [36, 28], hay: [34, 24], stonewall: [30, 22] };
  const clearOf = (x, y, gap) => {
    if (dist(x, y, lh.x, lh.y) < PLAZA_R + 34 || nearPath(x, y, 44)) return false;
    for (const zone of ZONES) if (dist(x, y, zone.x, zone.y) < 74 || dist(x, y, zone.far.x, zone.far.y) < 62) return false;
    if (yards.some(q => Math.abs(x - q.x) < q.rx + 10 && y > q.y - q.ry - 12 && y < q.y + q.ry + 62)) return false; // 아래쪽은 나무 우듬지가 마당을 덮지 않을 만큼 더 비운다
    for (const f of fields) if (x > f.x - 30 && x < f.x + f.w + 30 && y > f.y - 20 && y < f.y + f.h + 34) return false;
    return props.every(prop => Math.abs(x - prop.x) > (wide[prop.kind] ? wide[prop.kind][0] : 0) + gap || Math.abs(y - prop.y) > (wide[prop.kind] ? wide[prop.kind][1] : 0) + gap * 0.7);
  };
  // 과수원 줄: 엇갈린 줄로 [왼쪽 끝, 한 줄의 그루 수, 줄마다 y]. 등대에 가까운 넷은 옛 마을 그대로, 뒤의 넷은 네 모퉁이. 빠진 자리 몇 군데에는 그루터기가 남는다
  for (const [x0, n, rows] of [
    [392, 4, [552, 622, 692]], [940, 3, [552, 622]], [392, 4, [1492, 1562, 1632, 1702]], [940, 3, [1492, 1562, 1632]],
    [60, 5, [130, 200, 270, 380]], [60, 6, [1650, 1720, 1790, 1960, 2030, 2100]], [1420, 2, [470, 540, 610, 680]], [1000, 4, [1980, 2050, 2120]],
  ]) {
    rows.forEach((y, row) => {
      for (let i = 0; i < n; i++) {
        const x = x0 + i * 88 + (row % 2) * 40 + rng.range(-8, 8);
        const ty = y + rng.range(-7, 7);
        const keep = rng.next();
        if (x > width - 44 || !clearOf(x, ty, 40)) continue;
        if (keep < 0.74) props.push({ kind: 'tree', x, y: ty, variant: (row + i) % 3 });
        else if (keep < 0.86) props.push({ kind: 'stump', x, y: ty, variant: 0 });
      }
    });
  }
  // 들판에 드문드문: 나무 몇 그루 · 바위 · 덤불 · 버섯
  for (const [kind, count, gap] of [['tree', 20, 70], ['rock', 48, 34], ['bush', 66, 34], ['mushroom', 32, 26]]) {
    let placed = 0;
    for (let i = 0; i < 900 && placed < count; i++) {
      const x = rng.range(56, width - 56);
      const y = rng.range(84, height - 50);
      if (kind === 'tree' && dist(x, y, lh.x, lh.y) < 250) continue;
      if (clearOf(x, y, gap)) { props.push({ kind, x, y, variant: rng.int(0, 2) }); placed++; }
    }
  }

  let ground = null;
  let outside = null;
  // 땅과 맵 밖 숲을 칠한다. 한 조각이 끝날 때마다 쉰다(yield): 부르는 쪽이 시간을 보며 이어 부른다
  let step = 'calm'; // 지금 칠한(또는 칠하는) 단계의 겉모습(v0.32 stepLook.js)
  function* paint() {
    const look = stepLook(step);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round((width + GROUND_MARGIN * 2) * GROUND_SCALE);
    canvas.height = Math.round((height + GROUND_MARGIN * 2) * GROUND_SCALE);
    const ctx = canvas.getContext('2d');
    ctx.scale(GROUND_SCALE, GROUND_SCALE);
    ctx.translate(GROUND_MARGIN, GROUND_MARGIN);
    yield* gdPaintOrchard(ctx, { width, height, margin: GROUND_MARGIN, lh, paths, spots, houses: houses.slice(0, near), fields, props, yards, stoneR: BOSS.lanternDistance, plazaR: PLAZA_R, look, step });
    // 길 네 갈래가 숲으로 사라지는 자리와 방향
    const exits = mains.map(path => {
      const a = gdCurve(path, 0.96);
      const b = gdCurve(path, 1);
      const d = dist(a.x, a.y, b.x, b.y) || 1;
      return { x: b.x, y: b.y, dx: (b.x - a.x) / d, dy: (b.y - a.y) / d };
    });
    outside = yield* buildOutskirts({ width, height, trees: [3, 3, 0, 3, 1, 3, 2], soil: '#12231d', seam: 8 - GROUND_MARGIN, exits, road: 'rgba(34,44,58,0.95)', wash: look.forest });
    ground = yield* tileCut(canvas, { left: -GROUND_MARGIN, top: -GROUND_MARGIN, scale: GROUND_SCALE });
  }
  let work = paint();
  let done = false;
  // 다른 단계의 땅으로 다시 칠한다(시작 화면에서 단계를 고를 때 · 판을 시작할 때). 같은 단계면 그대로 둔다
  function dress(id) {
    if (id === step) return;
    step = id;
    ground = null;
    outside = null;
    work = paint();
    done = false;
  }
  // 칠해 둔 땅을 버린다(다른 마을에 있는 동안: renderer.js worldOf). 다시 오면 처음부터 칠한다
  function drop() {
    if (!done && !ground && !outside) return; // 아직 칠하던 중이면 이어서 칠할 수 있게 둔다
    ground = null;
    outside = null;
    work = paint();
    done = false;
  }
  // until = 이 시각(performance.now)까지만 칠한다. 없으면 끝까지. 다 칠했으면 true
  function ready(until = Infinity) {
    while (!done) {
      done = Boolean(work.next().done);
      if (!done && performance.now() >= until) return false;
    }
    return true;
  }

  function drawGround(target, camera) {
    ready();
    tileDraw(target, ground, camera);
    outside.draw(target, camera);
  }
  return { props, houses, paths, ready, dress, drop, drawGround };
}
