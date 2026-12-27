// v0.33 갯마을 맵: 사물을 놓을 자리를 정하고 땅(shoreGround.js)을 캔버스에 미리 칠해 둔다. 땅 모양은 규칙과 같은 표(core/shoreMap.js)다.
// 섬마다 서 있는 것이 다르다: 등대 섬 · 당집 섬 · 소금밭 · 배 대는 섬 · 해송 언덕 · 갈매기 바위 · 그물 모래톱 · 조개 무지 · 돌살 섬.
// 갯벌에는 낮은 것만 둔다(말뚝 · 갯바위 · 얹힌 배): 싸움과 물마루가 가리지 않게. 바깥은 끝없는 바다라 테두리 숲이 없다(물은 shoreFx.js가 그린다).
// world.js와 같은 약속: { props, houses, paths, ready(until), dress(단계), drop(), drawGround(target, camera) }
import { WORLD } from '../core/config.js';
import { createRng } from '../core/rng.js';
import { SHORE_LANTERNS, SHORE_ROADS, SHORE_SHELLS, SHORE_ZONES } from '../core/shoreMap.js';
import { landEdge } from '../core/tideField.js';
import { sgPaint } from './shoreGround.js';
import { tileCut, tileDraw } from './tiles.js';

const SW_SCALE = 1.4; // world.js GROUND_SCALE과 같다
const SW_MARGIN = 72;
const SW_PLAZA = 116;
// 맵 밖 바다의 바닥색(물이 그 위를 덮는다): 단계마다
export const SW_SEA = Object.freeze({ calm: '#16324f', wind: '#25362f', star: '#1b1c55', dim: '#0c141b', moon: '#2a1430' });

const SW_PROPS = Object.freeze([
  // 등대 섬
  // 집은 섬 가장자리 물가에 기둥을 박고 선다: 밀물 때 싸울 섬 안쪽을 가리지 않는다
  { kind: 'fhouse', x: 566, y: 1000, variant: 0 }, { kind: 'fhouse', x: 1034, y: 966, variant: 1 }, { kind: 'fhouse', x: 566, y: 1240, variant: 2 }, { kind: 'fhouse', x: 1080, y: 1162, variant: 3 }, { kind: 'fhouse', x: 942, y: 1320, variant: 0 },
  { kind: 'jars', x: 622, y: 1066 }, { kind: 'rack', x: 920, y: 936 }, { kind: 'boat', x: 1012, y: 1226, variant: 2 }, { kind: 'pots', x: 622, y: 1180 }, { kind: 'crates', x: 690, y: 938 },
  { kind: 'boat', x: 680, y: 1330, variant: 1 }, { kind: 'boat', x: 1130, y: 1230, variant: 0 },
  // 당집 섬
  { kind: 'shrine', x: 752, y: 400 }, { kind: 'cairn', x: 608, y: 476, variant: 0 }, { kind: 'cairn', x: 636, y: 494, variant: 1 }, { kind: 'cairn', x: 918, y: 494, variant: 0 }, { kind: 'cairn', x: 892, y: 512, variant: 1 },
  { kind: 'seapine', x: 838, y: 386, variant: 1 }, { kind: 'seapine', x: 664, y: 374, variant: 0 }, { kind: 'seapine', x: 590, y: 430, variant: 2 }, { kind: 'pole', x: 716, y: 566, variant: 0 }, { kind: 'pole', x: 806, y: 570, variant: 1 },
  // 소금밭
  { kind: 'wheel', x: 1462, y: 1016 }, { kind: 'saltpile', x: 1290, y: 966, variant: 0 }, { kind: 'saltpile', x: 1316, y: 982, variant: 1 }, { kind: 'saltpile', x: 1486, y: 966, variant: 1 }, { kind: 'fhouse', x: 1468, y: 1118, variant: 1 }, { kind: 'wagon', x: 1408, y: 1146 },
  // 배 대는 섬
  { kind: 'mast', x: 968, y: 1950 }, { kind: 'boat', x: 772, y: 1946, variant: 0 }, { kind: 'fhouse', x: 1022, y: 1714, variant: 3 }, { kind: 'fhouse', x: 692, y: 1752, variant: 0 }, { kind: 'rack', x: 760, y: 1700 }, { kind: 'jars', x: 948, y: 1692 }, { kind: 'pots', x: 916, y: 1856 }, { kind: 'crates', x: 798, y: 1858 },
  // 해송 언덕
  { kind: 'seapine', x: 118, y: 1076, variant: 0 }, { kind: 'seapine', x: 196, y: 1052, variant: 1 }, { kind: 'seapine', x: 296, y: 1086, variant: 2 }, { kind: 'seapine', x: 104, y: 1196, variant: 2 }, { kind: 'seapine', x: 138, y: 1306, variant: 1 }, { kind: 'seapine', x: 236, y: 1326, variant: 0 }, { kind: 'seapine', x: 320, y: 1270, variant: 2 }, { kind: 'cairn', x: 334, y: 1130, variant: 1 },
  // 갈매기 바위 · 그물 모래톱 · 조개 무지 · 돌살 섬
  { kind: 'crag', x: 1384, y: 352, variant: 0 }, { kind: 'crag', x: 1320, y: 392, variant: 1 }, { kind: 'crag', x: 1444, y: 414, variant: 1 },
  { kind: 'netrack', x: 1338, y: 1660 }, { kind: 'netrack', x: 1416, y: 1704 }, { kind: 'boat', x: 1330, y: 1752, variant: 2 }, { kind: 'pots', x: 1454, y: 1656 },
  { kind: 'mound', x: 262, y: 1820, variant: 0 }, { kind: 'mound', x: 196, y: 1862, variant: 1 }, { kind: 'mound', x: 334, y: 1872, variant: 1 }, { kind: 'jars', x: 316, y: 1806 },
  { kind: 'fhouse', x: 216, y: 508, variant: 2 }, { kind: 'cairn', x: 292, y: 560, variant: 0 }, { kind: 'cairn', x: 150, y: 566, variant: 1 }, { kind: 'rack', x: 224, y: 596 },
  // 갯벌에 얹힌 배와 그물 말뚝
  { kind: 'boat', x: 1010, y: 604, variant: 1 }, { kind: 'boat', x: 360, y: 960, variant: 0 }, { kind: 'boat', x: 1420, y: 1310, variant: 1 }, { kind: 'boat', x: 600, y: 1716, variant: 1 }, { kind: 'mast', x: 1250, y: 214 },
  { kind: 'stake', x: 990, y: 1410, variant: 1 }, { kind: 'stake', x: 1052, y: 1424, variant: 1 }, { kind: 'stake', x: 1114, y: 1446, variant: 1 }, { kind: 'stake', x: 404, y: 300, variant: 1 }, { kind: 'stake', x: 342, y: 288, variant: 1 }, { kind: 'stake', x: 280, y: 284, variant: 1 }, { kind: 'stake', x: 330, y: 2040, variant: 1 }, { kind: 'stake', x: 392, y: 2052, variant: 1 },
]);
const SW_PATHS = Object.freeze([
  // 둑길이 섬에 닿는 자리에서 광장 · 마당까지. 둑길 위에서 시작해 이음매가 없다
  { from: { x: 779, y: 868 }, mid: { x: 800, y: 936 }, to: { x: 800, y: 1010 }, half: 1.02 },
  { from: { x: 1076, y: 1036 }, mid: { x: 1000, y: 1070 }, to: { x: 890, y: 1094 }, half: 1.02 },
  { from: { x: 848, y: 1308 }, mid: { x: 820, y: 1252 }, to: { x: 802, y: 1190 }, half: 1.02 },
  { from: { x: 522, y: 1146 }, mid: { x: 600, y: 1112 }, to: { x: 712, y: 1102 }, half: 1.02 },
  { from: { x: 753, y: 622 }, mid: { x: 772, y: 510 }, to: { x: 752, y: 412 }, half: 0.94 },
  { from: { x: 1216, y: 1014 }, mid: { x: 1330, y: 1040 }, to: { x: 1470, y: 1062 }, half: 0.94 },
  { from: { x: 882, y: 1590 }, mid: { x: 838, y: 1740 }, to: { x: 878, y: 1868 }, half: 0.94 },
  { from: { x: 392, y: 1172 }, mid: { x: 260, y: 1190 }, to: { x: 160, y: 1130 }, half: 0.94 },
]);
// 새벽에 사람들이 돌아오는 길(renderer dawnRoad): 등대에서 북쪽 둑길로
const SW_ROADS = Object.freeze([{ from: WORLD.lighthouse, mid: { x: 744, y: 766 }, to: { x: 756, y: 470 }, half: 1 }]);
const SW_WEIRS = Object.freeze([
  [{ x: 372, y: 470 }, { x: 420, y: 530 }, { x: 424, y: 604 }, { x: 382, y: 668 }, { x: 306, y: 704 }, { x: 226, y: 706 }],
  [{ x: 1110, y: 2080 }, { x: 1190, y: 2112 }, { x: 1280, y: 2104 }, { x: 1356, y: 2060 }],
]);
const SW_PANS = Object.freeze([{ x: 1326, y: 878, cols: 3, rows: 2, w: 38, h: 26 }]);
const SW_JETTIES = Object.freeze([{ ax: 876, ay: 1866, bx: 884, by: 1992, half: 15 }]);

export function buildShoreWorld() {
  const { width, height, lighthouse: lh } = WORLD;
  const rng = createRng(20270103);
  const props = SW_PROPS.map(item => ({ variant: 0, ...item }));
  const houses = props.filter(prop => prop.kind === 'fhouse');
  // 비워 둘 자리: 사람이 모이는 곳 · 조개 · 등롱 · 둑길 · 이미 놓은 것
  const wide = { fhouse: 54, boat: 48, mast: 60, seapine: 34, shrine: 50, crag: 48, mound: 40, rack: 34, netrack: 46, wheel: 38, saltpile: 26, stake: 26 };
  const nearRoad = (x, y, pad) => SHORE_ROADS.some(road => road.points.some((p, i) => {
    if (!i) return false;
    const q = road.points[i - 1];
    const l2 = (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
    const t = Math.max(0, Math.min(1, ((x - q.x) * (p.x - q.x) + (y - q.y) * (p.y - q.y)) / l2));
    return Math.hypot(x - q.x - (p.x - q.x) * t, y - q.y - (p.y - q.y) * t) < road.half + pad;
  }));
  const clear = (x, y, gap) => {
    if (Math.hypot(x - lh.x, y - lh.y) < SW_PLAZA + 26 || nearRoad(x, y, 10)) return false;
    for (const zone of SHORE_ZONES) if (Math.hypot(x - zone.x, y - zone.y) < 60 || Math.hypot(x - zone.far.x, y - zone.far.y) < 50) return false;
    for (const spot of [...SHORE_SHELLS, ...SHORE_LANTERNS]) if (Math.hypot(x - spot.x, y - spot.y) < 34) return false;
    return props.every(prop => Math.hypot(x - prop.x, (y - prop.y) * 1.3) > (wide[prop.kind] || 16) + gap);
  };
  const scatter = (kind, count, gap, ok, variants = 3) => {
    let placed = 0;
    for (let i = 0; i < count * 40 && placed < count; i++) {
      const x = rng.range(24, width - 24);
      const y = rng.range(40, height - 24);
      if (!ok(landEdge(x, y)) || !clear(x, y, gap)) continue;
      props.push({ kind, x, y, variant: rng.int(0, variants - 1) });
      placed++;
    }
  };
  scatter('reeds', 64, 10, d => d > -20 && d < 5);
  scatter('tiderock', 46, 30, d => d > 14);
  scatter('stake', 22, 46, d => d > 40, 1);
  scatter('bush', 18, 22, d => d < -30);
  scatter('pots', 6, 60, d => d > 24 && d < 90, 1);

  let step = 'calm';
  let ground = null;
  function* paint() {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round((width + SW_MARGIN * 2) * SW_SCALE);
    canvas.height = Math.round((height + SW_MARGIN * 2) * SW_SCALE);
    const ctx = canvas.getContext('2d');
    ctx.scale(SW_SCALE, SW_SCALE);
    ctx.translate(SW_MARGIN, SW_MARGIN);
    yield* sgPaint(ctx, { width, height, margin: SW_MARGIN, lh, step, props, paths: SW_PATHS, weirs: SW_WEIRS, pans: SW_PANS, jetties: SW_JETTIES, plazaR: SW_PLAZA });
    // 가장자리는 바닷물 아래로 가라앉는다
    const sea = SW_SEA[step] || SW_SEA.calm;
    for (const [x0, y0, x1, y1] of [[0, -SW_MARGIN, 0, 8], [0, height + SW_MARGIN, 0, height - 8], [-SW_MARGIN, 0, 8, 0], [width + SW_MARGIN, 0, width - 8, 0]]) {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, sea);
      g.addColorStop(0.3, sea);
      g.addColorStop(1, `${sea}00`);
      ctx.fillStyle = g;
      ctx.fillRect(-SW_MARGIN, -SW_MARGIN, width + SW_MARGIN * 2, height + SW_MARGIN * 2);
    }
    ground = yield* tileCut(canvas, { left: -SW_MARGIN, top: -SW_MARGIN, scale: SW_SCALE });
  }
  let work = paint();
  let done = false;
  function drop() {
    if (!done && !ground) return; // 칠하던 중이면 이어서 칠한다
    ground = null;
    work = paint();
    done = false;
  }
  function dress(id) {
    if (id === step) return;
    step = id;
    ground = null;
    work = paint();
    done = false;
  }
  function ready(until = Infinity) {
    while (!done) {
      done = Boolean(work.next().done);
      if (!done && performance.now() >= until) return false;
    }
    return true;
  }
  // 맵 밖 바다: 멀수록 밤에 잠긴다
  function drawSea(target, camera) {
    const halfW = camera.viewW / 2 + 40;
    const halfH = camera.viewH / 2 + 40;
    const [l, t, r, b] = [camera.x - halfW, camera.y - halfH, camera.x + halfW, camera.y + halfH];
    if (l > -SW_MARGIN && t > -SW_MARGIN && r < width + SW_MARGIN && b < height + SW_MARGIN) return;
    target.fillStyle = SW_SEA[step] || SW_SEA.calm;
    target.fillRect(l, t, r - l, b - t);
  }
  function drawGround(target, camera) {
    ready();
    drawSea(target, camera);
    tileDraw(target, ground, camera);
  }
  return { props, houses, paths: SW_ROADS, ready, dress, drop, drawGround };
}
