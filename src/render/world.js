// 불씨 과수원 맵: 사물(나무 · 집 · 밭 · 울타리)을 놓을 자리를 정하고, 땅은 groundArt.js로 캔버스 하나에 미리 칠해 둔다.
// 고정 시드라 매 판 같은 마을이다(장소의 누적감). 사물은 모두 그림일 뿐이라 부딪히지 않는다.
// v0.29: 나무를 맵 전체에 흩뿌리던 것을 네 모퉁이의 과수원 줄로 모았다. 싸움이 가장 잦은 등대 둘레와 길은 비워 몹이 나무에 가리지 않게 한다.
import { BOSS, WORLD, ZONES } from '../core/config.js';
import { createRng } from '../core/rng.js';
import { dist, clamp } from '../core/math.js';
import { gdCurve, gdPaintOrchard } from './groundArt.js';
import { buildOutskirts } from './outskirts.js';

const GROUND_SCALE = 1.5; // 땅 캔버스 해상도(월드 1단위당 픽셀). 폰 화면(1.5배)에서 1:1에 가깝다.
const PLAZA_R = 122; // 등대 돌바닥 반지름
const GROUND_MARGIN = 72; // 맵 밖으로 더 칠하는 폭(테두리 숲이 서는 자리). 그 너머는 outskirts.js의 숲

export function buildWorld() {
  const rng = createRng(20261224);
  const width = WORLD.width;
  const height = WORLD.height;
  const lh = WORLD.lighthouse;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((width + GROUND_MARGIN * 2) * GROUND_SCALE);
  canvas.height = Math.round((height + GROUND_MARGIN * 2) * GROUND_SCALE);
  const ctx = canvas.getContext('2d');
  ctx.scale(GROUND_SCALE, GROUND_SCALE);
  ctx.translate(GROUND_MARGIN, GROUND_MARGIN);

  // 등대에서 네 구역을 지나 마을 밖까지 이어지는 길(휘는 점은 손으로 잡았다)
  const [north, east, south, west] = ZONES;
  const paths = [
    { from: lh, mid: { x: 430, y: 420 }, to: { x: north.far.x + 10, y: -GROUND_MARGIN - 20 } },
    { from: lh, mid: { x: 720, y: 760 }, to: { x: width + GROUND_MARGIN + 20, y: east.far.y - 40 } },
    { from: lh, mid: { x: 590, y: 980 }, to: { x: south.far.x - 10, y: height + GROUND_MARGIN + 20 } },
    { from: lh, mid: { x: 290, y: 640 }, to: { x: -GROUND_MARGIN - 20, y: west.far.y + 50 } },
  ];
  const nearPath = (x, y, pad) => paths.some(path => {
    for (let t = 0; t <= 1; t += 0.04) {
      const p = gdCurve(path, t);
      if (dist(x, y, p.x, p.y) < pad) return true;
    }
    return false;
  });

  const props = [];
  // 마을 집: 등대 대각선 방향, 보스 무대(반경 320) 밖
  const houses = [];
  for (const angle of [-2.36, -0.78, 0.78, 2.36]) {
    const r = 395;
    houses.push({ kind: 'house', x: lh.x + Math.cos(angle) * r * 0.82, y: lh.y + Math.sin(angle) * r, variant: houses.length });
  }
  props.push(...houses);
  // 집마다 상자 · 통 더미
  for (const house of houses) props.push({ kind: 'crates', x: house.x + (house.x < lh.x ? 46 : -46), y: house.y + 6, variant: 0 });
  // 집 바깥쪽 텃밭(작물이 저마다 다르다)과 울타리
  const fields = houses.map((house, i) => ({ x: house.x < lh.x ? 62 : width - 192, y: house.y - 44, w: 130, h: 78, kind: i }));
  for (const f of fields) for (let i = 0; i < 3; i++) {
    props.push({ kind: 'fence', x: f.x + 24 + i * 41, y: f.y - 8, variant: 0 });
    if (i !== 1) props.push({ kind: 'fence', x: f.x + 24 + i * 41, y: f.y + f.h + 18, variant: 0 });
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

  const clearOf = (x, y, gap) => {
    if (dist(x, y, lh.x, lh.y) < PLAZA_R + 34 || nearPath(x, y, 44)) return false;
    for (const zone of ZONES) if (dist(x, y, zone.x, zone.y) < 74 || dist(x, y, zone.far.x, zone.far.y) < 62) return false;
    for (const f of fields) if (x > f.x - 30 && x < f.x + f.w + 30 && y > f.y - 20 && y < f.y + f.h + 34) return false;
    return props.every(prop => Math.abs(x - prop.x) > (prop.kind === 'house' ? 58 : 0) + gap || Math.abs(y - prop.y) > (prop.kind === 'house' ? 40 : 0) + gap * 0.7);
  };
  // 과수원 줄: 모퉁이마다 엇갈린 줄로. 빠진 자리 몇 군데에는 그루터기가 남는다
  for (const [x0, rows] of [[92, [152, 222, 292]], [640, [152, 222, 292]], [92, [1092, 1162, 1232, 1302]], [640, [1092, 1162, 1232, 1302]]]) {
    rows.forEach((y, row) => {
      for (let i = 0; i < 4; i++) {
        const x = x0 + i * 88 + (row % 2) * 40 + rng.range(-8, 8);
        const ty = y + rng.range(-7, 7);
        const keep = rng.next();
        if (x > width - 64 || !clearOf(x, ty, 40)) continue;
        if (keep < 0.7) props.push({ kind: 'tree', x, y: ty, variant: (row + i) % 3 });
        else if (keep < 0.84) props.push({ kind: 'stump', x, y: ty, variant: 0 });
      }
    });
  }
  // 들판에 드문드문: 나무 몇 그루 · 바위 · 덤불 · 버섯
  for (const [kind, count, gap] of [['tree', 7, 70], ['rock', 22, 34], ['bush', 30, 34], ['mushroom', 14, 26]]) {
    let placed = 0;
    for (let i = 0; i < 500 && placed < count; i++) {
      const x = rng.range(56, width - 56);
      const y = rng.range(84, height - 50);
      if (kind === 'tree' && dist(x, y, lh.x, lh.y) < 250) continue;
      if (clearOf(x, y, gap)) { props.push({ kind, x, y, variant: rng.int(0, 2) }); placed++; }
    }
  }

  gdPaintOrchard(ctx, { width, height, margin: GROUND_MARGIN, lh, paths, houses, fields, props, stoneR: BOSS.lanternDistance, plazaR: PLAZA_R });

  // 길 네 갈래가 숲으로 사라지는 자리와 방향
  const exits = paths.map(path => {
    const a = gdCurve(path, 0.96);
    const b = gdCurve(path, 1);
    const d = dist(a.x, a.y, b.x, b.y) || 1;
    return { x: b.x, y: b.y, dx: (b.x - a.x) / d, dy: (b.y - a.y) / d };
  });
  const outside = buildOutskirts({ width, height, trees: [3, 3, 0, 3, 1, 3, 2], soil: '#12231d', seam: 8 - GROUND_MARGIN, exits, road: 'rgba(34,44,58,0.95)' });

  // 화면에 보이는 땅 부분만 잘라 그린다.
  function drawGround(target, camera) {
    const halfW = camera.viewW / 2 + 40;
    const halfH = camera.viewH / 2 + 40;
    const sx = clamp(camera.x - halfW, -GROUND_MARGIN, width + GROUND_MARGIN);
    const sy = clamp(camera.y - halfH, -GROUND_MARGIN, height + GROUND_MARGIN);
    const ex = clamp(camera.x + halfW, -GROUND_MARGIN, width + GROUND_MARGIN);
    const ey = clamp(camera.y + halfH, -GROUND_MARGIN, height + GROUND_MARGIN);
    if (ex > sx && ey > sy) target.drawImage(canvas, (sx + GROUND_MARGIN) * GROUND_SCALE, (sy + GROUND_MARGIN) * GROUND_SCALE, (ex - sx) * GROUND_SCALE, (ey - sy) * GROUND_SCALE, sx, sy, ex - sx, ey - sy);
    outside.draw(target, camera);
  }
  return { canvas, scale: GROUND_SCALE, props, houses, paths, drawGround };
}
