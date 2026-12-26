// 안개 나루(v0.13) 맵 그림과 장면 연출. 새 아트 세트가 아니라 "재채색 + 선·사각형"으로 만든다(자산 규율).
// - 땅(오프스크린 한 장): 젖은 청록 들판, 강 띠와 무른 기슭, 부두 광장, 길, 남쪽 밭. 단계별로 나눠 구울 수 있다(타이틀·결과 화면 유휴 프레임).
// - 강 위(매 프레임, 인물 아래): 흐르는 물결 2겹 → 미리 구운 안개 띠 3개 → 돌다리 판 → 배다리(나룻배 4척·판자·밧줄)
//   적·주민·예고는 모두 그 위에 그리므로 안개가 판을 가리지 않는다.
// - 조명 위: 물빛 반짝임, 새벽의 건넛마을 창 그림자와 금빛 배다리
// - 사건: 배다리 풀림/다시 묶임(crossingClosed/Opened), 땅 적 서성임("?" 숨, enemyStalled)
import { NIGHTS, FERRY_ZONES, HERON } from '../core/config.js';
import { createRng } from '../core/rng.js';
import { TAU, dist, clamp, lerp, easeOutCubic } from '../core/math.js';
import { glowSprite } from './particles.js';
import { isOnScreen } from './camera.js';
import { OK_NIGHT, buildOutskirts } from './outskirts.js';

const FY = NIGHTS.ferry;
const FY_W = FY.world.width;
const FY_H = FY.world.height;
const FY_LH = FY.world.lighthouse;
const FY_TOP = Math.min(...FY.terrain.water.map(rect => rect.y));
const FY_BOTTOM = Math.max(...FY.terrain.water.map(rect => rect.y + rect.h));
const FY_MID = (FY_TOP + FY_BOTTOM) / 2;
const FY_STONE = FY.terrain.crossings.find(item => item.ground) || FY.terrain.crossings[0];
const FY_PONT = FY.terrain.crossings.find(item => !item.ground) || FY.terrain.crossings[1];
const FY_STONE_CX = FY_STONE.x + FY_STONE.w / 2;
const FY_PONT_CX = FY_PONT.x + FY_PONT.w / 2;
const FY_NEST = HERON.nest;
const FY_SCALE = 1.5; // 땅 캔버스 해상도(과수원과 같다)
const FY_INK = '#140f1f';
const FY_FOG = '169,196,204'; // 안개 #a9c4cc
const FY_WALK = 20; // 배다리 판자 길 반폭(돌다리 80보다 좁은 40 = "가벼운 사람 길")
const FY_BOATS = [0, 1, 2, 3].map(i => FY_TOP + 16 + i * ((FY_BOTTOM - FY_TOP - 32) / 3));
const FY_BOAT_DRIFT = [-36, 30, -26, 42]; // 풀렸을 때 배마다 떠내려간 거리(+는 하류=동쪽)
const FY_BOAT_TURN = [-0.2, 0.14, 0.22, -0.12];
const FY_PLANKS = 20;

// 강 기슭 선: 충돌 띠 안쪽 0.5~8 사이에서만 굽이친다(설계: 강둑 굴곡은 띠 안쪽 ±8만).
function fyTopEdge(x) { return FY_TOP + clamp(4 + 2.6 * Math.sin(x * 0.021) + 1.4 * Math.sin(x * 0.057 + 1), 0.5, 8); }
function fyBottomEdge(x) { return FY_BOTTOM - clamp(4 + 2.6 * Math.sin(x * 0.017 + 2) + 1.4 * Math.sin(x * 0.049), 0.5, 8); }

// 길: [출발, 굽이, 도착]
const FY_PATHS = [
  [{ x: FY_STONE_CX, y: FY_TOP - 10 }, { x: 494, y: 420 }, { x: 480, y: 150 }],
  [{ x: FY_STONE_CX - 8, y: FY_TOP - 30 }, { x: 300, y: 520 }, { x: 86, y: 330 }],
  [{ x: FY_STONE_CX + 10, y: FY_TOP - 22 }, { x: 690, y: 552 }, { x: FY_PONT_CX, y: FY_TOP - 10 }],
  [{ x: FY_PONT_CX, y: FY_TOP - 14 }, { x: 870, y: 470 }, { x: 930, y: 310 }],
  [{ x: FY_PONT_CX, y: FY_BOTTOM + 12 }, { x: 760, y: 812 }, { x: 640, y: 846 }],
  [{ x: FY_LH.x, y: FY_LH.y + 40 }, { x: 540, y: 1090 }, { x: 470, y: 1330 }],
];

function fyPathPoint(path, t) {
  const [a, m, b] = path;
  return { x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * m.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * m.y + t * t * b.y };
}

function fyCanvas(w, h, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w * scale));
  canvas.height = Math.max(1, Math.ceil(h * scale));
  const c = canvas.getContext('2d');
  c.scale(scale, scale);
  return { canvas, c };
}

// ── 땅 굽기: 단계마다 yield해 타이틀 유휴 프레임에 나눠 구울 수 있다 ──
export function* ferryWorldSteps() {
  const rng = createRng(20261201);
  const width = FY_W;
  const height = FY_H;
  const lh = FY_LH;
  const { canvas, c: ctx } = fyCanvas(width, height, FY_SCALE);

  // 1) 바탕: 젖은 청록 들판에 물기 어린 얼룩
  ctx.fillStyle = '#112b2e';
  ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 130; i++) {
    const x = rng.range(0, width);
    const y = rng.range(0, height);
    const r = rng.range(40, 140);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rng.pick(['rgba(34,72,74,0.35)', 'rgba(18,42,52,0.4)', 'rgba(44,80,72,0.25)', 'rgba(14,30,44,0.35)']));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    if (i === 64) yield 0.5; // 큰 캔버스 첫 채우기가 무거워 반으로 나눈다
  }
  for (let i = 0; i < 46; i++) {
    const x = rng.range(0, width);
    const y = rng.range(0, height);
    const r = rng.range(18, 46);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rng.pick(['rgba(56,56,44,0.45)', 'rgba(42,78,64,0.45)', 'rgba(26,60,66,0.5)']));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.7, rng.range(0, 3), 0, TAU);
    ctx.fill();
  }
  yield 1;

  // 2) 갈대밭 바닥(북동), 남쪽 밭이랑(물 고인 고랑), 웅덩이
  for (let i = 0; i < 26; i++) {
    const a = rng.range(0, TAU);
    const r = rng.range(0, 170);
    const x = 880 + Math.cos(a) * r;
    const y = 340 + Math.sin(a) * r * 0.9;
    const rr = rng.range(24, 52);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, 'rgba(60,72,44,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  for (const [ox, oy, rows] of [[640, 1168, 6], [196, 1132, 6]]) {
    for (let r = 0; r < rows; r++) {
      const y = oy + r * 16;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(54,50,38,0.55)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(ox, y);
      ctx.quadraticCurveTo(ox + 70, y + rng.range(-4, 4), ox + 150, y + rng.range(-3, 3));
      ctx.stroke();
      ctx.strokeStyle = 'rgba(90,140,150,0.32)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  const puddles = [];
  for (let i = 0; i < 400 && puddles.length < 34; i++) {
    const x = rng.range(30, width - 30);
    const y = rng.range(40, height - 30);
    if (y > FY_TOP - 40 && y < FY_BOTTOM + 40) continue;
    if (dist(x, y, lh.x, lh.y) < 150) continue;
    const rx = rng.range(7, 20);
    puddles.push({ x, y, rx });
    ctx.fillStyle = 'rgba(64,112,126,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, rx * 0.45, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(170,210,220,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, rx * 0.45, 0, Math.PI * 1.05, Math.PI * 1.7);
    ctx.stroke();
  }
  yield 2;

  // 3) 길과 자갈
  for (const [w, color] of [[44, 'rgba(48,56,52,0.55)'], [32, 'rgba(70,74,64,0.55)'], [16, 'rgba(94,96,82,0.32)']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    for (const [a, m, b] of FY_PATHS) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(m.x, m.y, b.x, b.y);
      ctx.stroke();
    }
  }
  for (const path of FY_PATHS) {
    for (let i = 0; i < 60; i++) {
      const p = fyPathPoint(path, rng.next());
      ctx.fillStyle = rng.pick(['#56605a', '#6a6e62', '#464e48']);
      ctx.beginPath();
      ctx.ellipse(p.x + rng.range(-13, 13), p.y + rng.range(-13, 13), rng.range(1.2, 2.8), rng.range(0.8, 1.8), rng.range(0, 3), 0, TAU);
      ctx.fill();
    }
  }
  yield 3;

  // 4) 강: 무른 기슭(진흙·자갈) → 물(가장자리 얕은 빛, 가운데 깊은 띠) → 물가 거품 선
  for (const [edge, side] of [[fyTopEdge, -1], [fyBottomEdge, 1]]) {
    ctx.fillStyle = 'rgba(40,46,40,0.92)';
    ctx.beginPath();
    for (let x = 0; x <= width; x += 10) {
      const y = edge(x) + side * (11 + 3 * Math.sin(x * 0.09 + side));
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let x = width; x >= 0; x -= 10) ctx.lineTo(x, edge(x) - side * 3);
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 120; i++) {
      const x = rng.range(0, width);
      const y = edge(x) + side * rng.range(1, 10);
      ctx.fillStyle = rng.pick(['#4a5452', '#5a6462', '#3e4844', '#6a6e64']);
      ctx.beginPath();
      ctx.ellipse(x, y, rng.range(1.4, 3.6), rng.range(1, 2.2), rng.range(0, 3), 0, TAU);
      ctx.fill();
    }
  }
  const water = () => {
    ctx.beginPath();
    for (let x = 0; x <= width; x += 8) {
      if (x === 0) ctx.moveTo(x, fyTopEdge(x));
      else ctx.lineTo(x, fyTopEdge(x));
    }
    for (let x = width; x >= 0; x -= 8) ctx.lineTo(x, fyBottomEdge(x));
    ctx.closePath();
  };
  water();
  ctx.fillStyle = '#0f2a36';
  ctx.fill();
  ctx.save();
  water();
  ctx.clip();
  const deep = ctx.createLinearGradient(0, FY_TOP, 0, FY_BOTTOM);
  deep.addColorStop(0, 'rgba(47,93,107,0.45)');
  deep.addColorStop(0.18, 'rgba(15,42,54,0)');
  deep.addColorStop(0.5, 'rgba(4,16,24,0.42)');
  deep.addColorStop(0.82, 'rgba(15,42,54,0)');
  deep.addColorStop(1, 'rgba(47,93,107,0.45)');
  ctx.fillStyle = deep;
  ctx.fillRect(0, FY_TOP, width, FY_BOTTOM - FY_TOP);
  // 잔잔한 반사 결(정지)
  for (let i = 0; i < 60; i++) {
    const x = rng.range(0, width);
    const y = rng.range(FY_TOP + 14, FY_BOTTOM - 14);
    ctx.strokeStyle = `rgba(47,93,107,${rng.range(0.2, 0.45).toFixed(2)})`;
    ctx.lineWidth = rng.range(0.8, 1.6);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng.range(20, 60), y + rng.range(-0.6, 0.6));
    ctx.stroke();
  }
  // 다리 그늘(돌다리 양옆, 배다리 아래)
  ctx.fillStyle = 'rgba(2,8,12,0.4)';
  ctx.fillRect(FY_STONE.x - 10, FY_TOP, 10, FY_BOTTOM - FY_TOP);
  ctx.fillRect(FY_STONE.x + FY_STONE.w, FY_TOP, 12, FY_BOTTOM - FY_TOP);
  ctx.restore();
  // 물가 거품 선: 기슭이 "막힌 경계"로 읽히게 밝게 둘러 친다.
  for (const edge of [fyTopEdge, fyBottomEdge]) {
    ctx.beginPath();
    for (let x = 0; x <= width; x += 8) {
      if (x === 0) ctx.moveTo(x, edge(x));
      else ctx.lineTo(x, edge(x));
    }
    ctx.strokeStyle = 'rgba(16,26,24,0.7)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(184,222,228,0.42)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  yield 4;

  // 5) 부두 광장(등대 둘레 돌바닥)과 물가 돌 축대
  const plaza = ctx.createRadialGradient(lh.x, lh.y, 10, lh.x, lh.y, 132);
  plaza.addColorStop(0, '#556064');
  plaza.addColorStop(0.75, '#434d52');
  plaza.addColorStop(1, 'rgba(58,66,70,0)');
  ctx.fillStyle = plaza;
  ctx.beginPath();
  ctx.arc(lh.x, lh.y, 132, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(26,32,36,0.45)';
  ctx.lineWidth = 1.2;
  for (let ring = 1; ring <= 4; ring++) {
    const r = ring * 24;
    const count = 8 + ring * 6;
    ctx.beginPath();
    ctx.arc(lh.x, lh.y, r, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + ring * 0.3;
      ctx.beginPath();
      ctx.moveTo(lh.x + Math.cos(a) * (r - 24), lh.y + Math.sin(a) * (r - 24));
      ctx.lineTo(lh.x + Math.cos(a) * r, lh.y + Math.sin(a) * r);
      ctx.stroke();
    }
  }
  // 돌다리 남쪽 끝과 광장 사이: 박힌 돌 몇 줄(큰길이 다리로 이어진다)
  for (let y = FY_BOTTOM + 10; y < FY_BOTTOM + 34; y += 8) {
    for (let x = FY_STONE.x + 6; x < FY_STONE.x + FY_STONE.w - 4; x += 12) {
      ctx.fillStyle = rng.pick(['rgba(96,104,108,0.75)', 'rgba(84,92,98,0.75)', 'rgba(108,114,118,0.7)']);
      ctx.beginPath();
      ctx.ellipse(x + ((y / 8) % 2) * 6, y, 5, 3, 0, 0, TAU);
      ctx.fill();
    }
  }
  // 축대: 광장 앞 물가를 따라 큰 돌을 쌓았다(부두).
  for (let x = FY_STONE.x + FY_STONE.w + 4; x < 712; x += 15) {
    const y = fyBottomEdge(x) + 1;
    ctx.fillStyle = (x / 15) % 2 < 1 ? '#5d666c' : '#535c62';
    ctx.strokeStyle = 'rgba(18,22,26,0.8)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(x, y, 14, 9, 1.6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(200,226,232,0.16)';
    ctx.fillRect(x + 1.5, y + 1, 11, 1.3);
  }
  yield 5;

  // 6) 풀잎·물꽃·낙엽(강과 광장, 다리 위는 비운다)
  const skip = (x, y) => (y > FY_TOP - 12 && y < FY_BOTTOM + 12) || dist(x, y, lh.x, lh.y) < 126;
  for (let i = 0; i < 2300; i++) {
    if (i === 1150) yield 5.5;
    const x = rng.range(0, width);
    const y = rng.range(0, height);
    if (skip(x, y)) continue;
    const kind = rng.next();
    if (kind < 0.84) {
      ctx.strokeStyle = rng.pick(['#2a5050', '#346058', '#234646', '#3c6c62']);
      ctx.lineWidth = 1;
      ctx.beginPath();
      const h = rng.range(3, 7);
      ctx.moveTo(x, y);
      ctx.lineTo(x + rng.range(-2, 2), y - h);
      ctx.moveTo(x + 1.5, y);
      ctx.lineTo(x + 1.5 + rng.range(-2, 2), y - h * 0.8);
      ctx.stroke();
    } else if (kind < 0.93) {
      ctx.fillStyle = rng.pick(['#9ec8f0', '#e8f0f4', '#c8b8e8', '#b8e0d8']);
      ctx.beginPath();
      ctx.arc(x, y, rng.range(1, 1.8), 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = rng.pick(['#5a5a3a', '#6a5a3a', '#4a4a30']);
      ctx.beginPath();
      ctx.ellipse(x, y, 2.2, 1.2, rng.range(0, 3), 0, TAU);
      ctx.fill();
    }
  }
  yield 6;

  // 7) 소품 배치(깊이 정렬 대상)
  const props = [];
  const houses = [];
  const pathDots = [];
  for (const path of FY_PATHS) for (let t = 0; t <= 1.0001; t += 0.05) pathDots.push(fyPathPoint(path, t));
  const nearPath = (x, y, pad) => {
    const r = 32 + pad;
    const r2 = r * r;
    for (const p of pathDots) {
      const dx = x - p.x;
      const dy = y - p.y;
      if (dx * dx + dy * dy < r2) return true;
    }
    return false;
  };
  const nearBridge = (x, y, pad) => FY.terrain.crossings.some(item => x > item.x - pad && x < item.x + item.w + pad && y > item.y - pad - 16 && y < item.y + item.h + pad + 8);
  const clearOf = (x, y, pad, gap = 26) => {
    if (y > FY_TOP - 26 && y < FY_BOTTOM + 30) return false;
    if (dist(x, y, lh.x, lh.y) < 150 + pad) return false;
    for (const zone of FERRY_ZONES) {
      if (dist(x, y, zone.x, zone.y) < 70 + pad || dist(x, y, zone.far.x, zone.far.y) < 60 + pad) return false;
    }
    if (dist(x, y, FY_NEST.x, FY_NEST.y) < 64 + pad) return false;
    if (nearPath(x, y, pad) || nearBridge(x, y, 30 + pad)) return false;
    return props.every(prop => dist(x, y, prop.x, prop.y) > (prop.kind === 'tree' || prop.kind === 'fhouse' ? Math.max(44, gap) : gap));
  };
  // 가장자리 숲(강이 닿는 좌우 끝은 비운다). 주인공이 갈 수 있는 끝보다 바깥이라 몸을 가리지 않는다
  for (let x = 20; x < width; x += 46) {
    for (const y of [26, height + 50]) props.push({ kind: 'tree', x: x + rng.range(-10, 10), y: y + rng.range(-6, 6), variant: rng.next() < 0.65 ? 7 : rng.int(4, 6), edge: true });
  }
  for (let y = 70; y < height + 40; y += 50) {
    if (y > FY_TOP - 50 && y < FY_BOTTOM + 50) continue;
    for (const x of [-20, width + 20]) props.push({ kind: 'tree', x: x + rng.range(-6, 6), y: y + rng.range(-10, 10), variant: rng.next() < 0.65 ? 7 : rng.int(4, 6), edge: true });
  }
  // 건넛마을 기둥 집(과수원 집 재채색): 강에 가까운 집부터 창이 켜진다.
  for (const [x, y] of [[340, 476], [646, 470], [744, 520], [356, 336], [624, 322], [372, 200], [604, 204]]) {
    if (!clearOf(x, y, 8, 70)) continue;
    const house = { kind: 'fhouse', x, y, variant: houses.length % 4, order: 0 };
    houses.push(house);
    props.push(house);
  }
  houses.slice().sort((a, b) => b.y - a.y || a.x - b.x).forEach((house, i) => { house.order = i; });
  for (const house of houses) {
    const cx = house.x + (house.x < 490 ? -46 : 46);
    if (clearOf(cx, house.y + 6, -20, 20)) props.push({ kind: 'crates', x: cx, y: house.y + 6, variant: 0 });
  }
  // 버드나무: 북서 숲과 남쪽 들
  for (let i = 0; i < 500 && props.filter(p => p.kind === 'tree' && !p.edge).length < 12; i++) {
    const x = rng.range(50, 360);
    const y = rng.range(150, FY_TOP - 40);
    if (clearOf(x, y, 12)) props.push({ kind: 'tree', x, y, variant: rng.int(4, 6) });
  }
  for (let i = 0; i < 500 && props.filter(p => p.kind === 'tree' && !p.edge).length < 22; i++) {
    const x = rng.range(60, width - 60);
    const y = rng.range(FY_BOTTOM + 60, height - 70);
    if (clearOf(x, y, 12)) props.push({ kind: 'tree', x, y, variant: rng.int(4, 6) });
  }
  yield 6.5;
  // 갈대밭(북동, 둥지 둘레)
  for (let i = 0; i < 600 && props.filter(p => p.kind === 'reeds').length < 30; i++) {
    const a = rng.range(0, TAU);
    const r = rng.range(20, 190);
    const x = clamp(880 + Math.cos(a) * r, 640, width - 30);
    const y = clamp(330 + Math.sin(a) * r, 120, FY_TOP - 30);
    if (clearOf(x, y, -18, 22)) props.push({ kind: 'reeds', x, y, variant: rng.int(0, 2) });
  }
  // 물가 갈대: 다리 입구·부두는 비운다(경계선 위에 서서 "물이 막는다"를 받쳐 준다).
  for (let i = 0; i < 400 && props.filter(p => p.kind === 'reeds' && p.bank).length < 26; i++) {
    const north = rng.next() < 0.5;
    const x = rng.range(20, width - 20);
    const y = north ? FY_TOP - rng.range(4, 12) : FY_BOTTOM + rng.range(8, 16);
    if (nearBridge(x, y, 46)) continue;
    if (!north && x > FY_STONE.x - 40 && x < 724) continue;
    if (FERRY_ZONES.some(zone => dist(x, y, zone.x, zone.y) < 80)) continue;
    if (props.some(prop => prop.kind === 'reeds' && dist(x, y, prop.x, prop.y) < 30)) continue;
    props.push({ kind: 'reeds', x, y, variant: rng.int(0, 2), bank: true });
  }
  for (const [kind, count, variants] of [['rock', 18, [10, 12]], ['bush', 22, [10, 12]]]) {
    let placed = 0;
    for (let i = 0; i < 500 && placed < count; i++) {
      const x = rng.range(60, width - 60);
      const y = rng.range(80, height - 60);
      if (clearOf(x, y, 0)) { props.push({ kind, x, y, variant: rng.int(variants[0], variants[1]) }); placed++; }
    }
  }
  for (const zone of [FERRY_ZONES[0], FERRY_ZONES[3]]) {
    for (let i = 0; i < 2; i++) {
      const a = rng.range(0, TAU);
      const x = zone.x + Math.cos(a) * 80;
      const y = zone.y + Math.sin(a) * 62;
      if (x > 40 && x < width - 40 && y > 60 && y < height - 40 && (y < FY_TOP - 30 || y > FY_BOTTOM + 30)) props.push({ kind: 'fence', x, y, variant: 0 });
    }
  }
  // 물가 소품: 다리 등불, 배다리 말뚝, 부두 말뚝, 그물 건조대, 엎어 둔 배 두 척, 해오라기 둥지
  props.push({ kind: 'lamp', x: FY_STONE.x - 7, y: FY_STONE.y + 4, variant: 0, lit: 1, light: true });
  props.push({ kind: 'lamp', x: FY_STONE.x + FY_STONE.w + 7, y: FY_STONE.y + FY_STONE.h - 2, variant: 0, lit: 1, light: true });
  props.push({ kind: 'lamp', x: FY_PONT_CX - FY_WALK - 7, y: FY_TOP - 8, variant: 1, lit: 1, light: true, pontoon: 'north' });
  props.push({ kind: 'lamp', x: FY_PONT_CX + FY_WALK + 7, y: FY_BOTTOM + 12, variant: 1, lit: 1, light: true, pontoon: 'south' });
  props.push({ kind: 'post', x: FY_PONT_CX + FY_WALK + 6, y: FY_TOP - 6, variant: 0 });
  props.push({ kind: 'post', x: FY_PONT_CX - FY_WALK - 6, y: FY_BOTTOM + 10, variant: 0 });
  for (const x of [600, 648, 694]) props.push({ kind: 'post', x, y: FY_BOTTOM + 12, variant: 0 });
  props.push({ kind: 'netRack', x: 686, y: 790, variant: 0 });
  props.push({ kind: 'boatUp', x: 392, y: 796, variant: 0 });
  props.push({ kind: 'boatUp', x: 772, y: 900, variant: 1 });
  props.push({ kind: 'nest', x: FY_NEST.x, y: FY_NEST.y, variant: 0 });
  // 가장자리 그늘
  const edgeShade = ctx.createLinearGradient(0, 0, 0, height);
  edgeShade.addColorStop(0, 'rgba(4,10,14,0.6)');
  edgeShade.addColorStop(0.06, 'rgba(4,10,14,0)');
  edgeShade.addColorStop(0.94, 'rgba(4,10,14,0)');
  edgeShade.addColorStop(1, 'rgba(4,10,14,0.6)');
  ctx.fillStyle = edgeShade;
  ctx.fillRect(0, 0, width, height);
  yield 7;

  // 8) 매 프레임 그릴 조각들을 미리 굽는다: 물결 타일, 안개 띠 3장, 돌다리 판, 배다리 판자 길, 물빛·"?" 숨
  const ripple = fyBakeRipples(rng);
  const fogTiles = [0, 1, 2].map(i => fyBakeFog(rng, i));
  const deck = fyBakeStoneDeck(rng);
  const walk = fyBakePlanks(rng);
  yield 8;

  // 9) 맵 밖의 숲(강은 비워 두고 drawFarRiver가 잇는다)
  const outside = yield* buildOutskirts({ width, height, trees: [7, 7, 4, 7, 5, 7, 6], soil: '#0c1c20', seam: 0, water: [FY_TOP, FY_BOTTOM] });
  yield 9;

  function drawGround(target, camera) {
    const halfW = camera.viewW / 2 + 40;
    const halfH = camera.viewH / 2 + 40;
    const sx = clamp(camera.x - halfW, 0, width);
    const sy = clamp(camera.y - halfH, 0, height);
    const ex = clamp(camera.x + halfW, 0, width);
    const ey = clamp(camera.y + halfH, 0, height);
    if (ex > sx && ey > sy) target.drawImage(canvas, sx * FY_SCALE, sy * FY_SCALE, (ex - sx) * FY_SCALE, (ey - sy) * FY_SCALE, sx, sy, ex - sx, ey - sy);
    outside.draw(target, camera);
  }
  return { id: 'ferry', canvas, scale: FY_SCALE, props, houses, paths: FY_PATHS, puddles, drawGround, ripple, fogTiles, deck, walk };
}

export function buildFerryWorld() {
  const steps = ferryWorldSteps();
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

// 흐르는 물결 타일(가로로 이어 붙인다). 위·아래 끝은 투명하게 풀어 기슭을 넘지 않는다.
function fyBakeRipples(rng) {
  const w = 300;
  const h = FY_BOTTOM - FY_TOP;
  const scale = 1.5;
  const { canvas, c } = fyCanvas(w, h, scale);
  c.lineCap = 'round';
  for (let i = 0; i < 64; i++) {
    const x = rng.range(-20, w);
    const y = rng.range(12, h - 12);
    const len = rng.range(14, 38);
    const light = rng.next() < 0.3;
    c.strokeStyle = light ? 'rgba(96,150,164,0.5)' : 'rgba(47,93,107,0.85)';
    c.lineWidth = light ? 1 : rng.range(1.1, 1.8);
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + len * 0.25, y - 2, x + len * 0.5, y);
    c.quadraticCurveTo(x + len * 0.75, y + 2, x + len, y);
    c.stroke();
    // 타일 이음매에서 끊기지 않게 넘친 부분을 반대편에 한 번 더 그린다.
    if (x + len > w) {
      c.beginPath();
      c.moveTo(x - w, y);
      c.quadraticCurveTo(x - w + len * 0.25, y - 2, x - w + len * 0.5, y);
      c.quadraticCurveTo(x - w + len * 0.75, y + 2, x - w + len, y);
      c.stroke();
    }
  }
  c.globalCompositeOperation = 'destination-in';
  const fade = c.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(0.14, 'rgba(0,0,0,1)');
  fade.addColorStop(0.86, 'rgba(0,0,0,1)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = fade;
  c.fillRect(0, 0, w, h);
  return { canvas, w, h };
}

// 안개 띠: 옆으로 길쭉한 부드러운 덩어리를 겹쳐 굽는다(저해상도 — 흐릿해야 안개답다).
function fyBakeFog(rng, index) {
  const w = 760;
  const h = 120;
  const scale = 0.4;
  const { canvas, c } = fyCanvas(w, h, scale);
  const count = 46 + index * 6;
  for (let i = 0; i < count; i++) {
    const x = rng.range(50, w - 50);
    const y = h / 2 + rng.range(-16, 16);
    const r = rng.range(24, 58);
    const a = 0.85 * Math.sin((x / w) * Math.PI) * rng.range(0.55, 1);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(${FY_FOG},${a.toFixed(3)})`);
    g.addColorStop(1, `rgba(${FY_FOG},0)`);
    c.save();
    c.translate(x, y);
    c.scale(1.9, 0.52);
    c.fillStyle = g;
    c.fillRect(-r, -r, r * 2, r * 2);
    c.restore();
  }
  return { canvas, w, h };
}

// 돌다리 판: 판석·이음매·가운데 닳은 길·양옆 난간과 기둥(남쪽 면이 보인다). 등불 기둥은 깊이 정렬 소품이다.
function fyBakeStoneDeck(rng) {
  const pad = 8;
  const x0 = FY_STONE.x - pad;
  const y0 = FY_STONE.y - pad;
  const w = FY_STONE.w + pad * 2;
  const h = FY_STONE.h + pad * 2;
  const scale = 2;
  const { canvas, c } = fyCanvas(w, h, scale);
  c.translate(-x0, -y0);
  const L = FY_STONE.x;
  const R = FY_STONE.x + FY_STONE.w;
  const T = FY_STONE.y;
  const B = FY_STONE.y + FY_STONE.h;
  // 양 끝은 기슭 쪽으로 살짝 넓어지는 경사로
  c.fillStyle = '#5c646c';
  c.beginPath();
  c.moveTo(L - 6, T - 4); c.lineTo(R + 6, T - 4); c.lineTo(R, T + 14); c.lineTo(R, B - 14); c.lineTo(R + 6, B + 4); c.lineTo(L - 6, B + 4); c.lineTo(L, B - 14); c.lineTo(L, T + 14);
  c.closePath();
  c.fill();
  c.strokeStyle = 'rgba(14,18,22,0.85)';
  c.lineWidth = 2;
  c.stroke();
  // 판석
  for (let y = T; y < B; y += 12) {
    const offset = ((y - T) / 12) % 2 ? 9 : 0;
    for (let x = L + 9 - offset; x < R - 9; x += 18) {
      c.fillStyle = rng.pick(['#6f7781', '#69717b', '#757d86', '#6a737c']);
      c.fillRect(x, y + 0.6, 17.2, 10.8);
    }
  }
  c.strokeStyle = 'rgba(40,46,52,0.55)';
  c.lineWidth = 0.9;
  for (let y = T; y <= B; y += 12) {
    c.beginPath();
    c.moveTo(L + 9, y); c.lineTo(R - 9, y);
    c.stroke();
  }
  // 가운데 닳은 길(밝게)과 이끼·물기
  c.fillStyle = 'rgba(160,170,176,0.16)';
  c.fillRect(FY_STONE_CX - 14, T, 28, FY_STONE.h);
  for (let i = 0; i < 16; i++) {
    c.fillStyle = rng.next() < 0.5 ? 'rgba(74,106,74,0.45)' : 'rgba(180,214,224,0.12)';
    c.beginPath();
    c.ellipse(rng.range(L + 10, R - 10), rng.range(T + 4, B - 4), rng.range(2, 5), rng.range(1, 2.4), 0, 0, TAU);
    c.fill();
  }
  // 난간: 양옆 낮은 돌담(윗면 밝게) + 기둥
  for (const x of [L, R - 9]) {
    c.fillStyle = '#4e565e';
    c.fillRect(x, T - 2, 9, FY_STONE.h + 4);
    c.fillStyle = '#8a929b';
    c.fillRect(x + 0.8, T - 2, 7.4, FY_STONE.h + 2);
    c.strokeStyle = 'rgba(14,18,22,0.8)';
    c.lineWidth = 1.2;
    c.strokeRect(x, T - 2, 9, FY_STONE.h + 4);
    for (let y = T + 2; y < B; y += 38) {
      c.fillStyle = '#5e666e';
      c.fillRect(x - 1, y + 7, 11, 4.5);
      c.fillStyle = '#9aa2aa';
      c.fillRect(x - 1, y, 11, 7);
      c.strokeRect(x - 1, y, 11, 11.5);
    }
  }
  return { canvas, x: x0, y: y0, w, h };
}

// 배다리 판자 길(열려 있을 때 한 장으로 그린다). 풀릴 때·다시 묶일 때는 판자를 한 장씩 따로 그린다.
function fyBakePlanks(rng) {
  const w = FY_WALK * 2 + 4;
  const y0 = FY_TOP - 14;
  const h = FY_BOTTOM - FY_TOP + 28;
  const scale = 2;
  const { canvas, c } = fyCanvas(w, h, scale);
  const step = h / FY_PLANKS;
  const tones = [];
  for (let i = 0; i < FY_PLANKS; i++) {
    const tone = rng.pick(['#8a6a46', '#7c5e3e', '#946f4a', '#82643f']);
    tones.push(tone);
    const y = i * step + 0.8;
    c.fillStyle = 'rgba(10,8,6,0.85)';
    c.fillRect(1, y - 0.4, w - 2, step - 0.6);
    c.fillStyle = tone;
    c.fillRect(2, y, w - 4, step - 2);
    c.fillStyle = 'rgba(255,236,200,0.14)';
    c.fillRect(2, y, w - 4, 1);
    c.fillStyle = 'rgba(30,20,10,0.5)';
    c.fillRect(5, y + step * 0.45, 1.4, 1.4);
    c.fillRect(w - 7, y + step * 0.45, 1.4, 1.4);
  }
  return { canvas, w, h, y0, step, tones };
}

// "?" 숨(땅 적이 배다리 앞에서 머뭇거림): 흰 숨 구름 + 경로로 그린 물음표(글꼴에 기대지 않는다)
let fyPuff = null;
export function ferryPuffSprite() {
  if (fyPuff) return fyPuff;
  const { canvas, c } = fyCanvas(26, 26, 2);
  const blobs = [[10, 13, 6.2], [16, 12, 6.4], [13, 8, 6.2]];
  c.fillStyle = FY_INK;
  for (const [x, y, r] of blobs) { c.beginPath(); c.arc(x, y, r + 1.3, 0, TAU); c.fill(); }
  c.beginPath(); c.arc(6, 21.4, 2.3, 0, TAU); c.fill();
  c.fillStyle = '#f4f8fa';
  for (const [x, y, r] of blobs) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  c.beginPath(); c.arc(6, 21.4, 1.3, 0, TAU); c.fill();
  c.strokeStyle = '#2a2234';
  c.lineWidth = 2.1;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(13, 8.8, 2.6, Math.PI * 1.05, Math.PI * 2.3);
  c.quadraticCurveTo(13, 11.6, 13, 13.2);
  c.stroke();
  c.fillStyle = '#2a2234';
  c.beginPath();
  c.arc(13, 16.4, 1.25, 0, TAU);
  c.fill();
  fyPuff = canvas;
  return canvas;
}

// 물빛 반짝임(가로로 납작한 빛). 조명 위에 가산으로 그린다.
let fyGlint = null;
function fyGlintSprite() {
  if (fyGlint) return fyGlint;
  const { canvas, c } = fyCanvas(32, 10, 1);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, 'rgba(232,248,255,1)');
  g.addColorStop(0.4, 'rgba(200,236,248,0.5)');
  g.addColorStop(1, 'rgba(200,236,248,0)');
  c.translate(16, 5);
  c.scale(16, 5);
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  fyGlint = canvas;
  return canvas;
}

// 새벽 창 그림자(물에 비친 따뜻한 세로 빛)
let fyStreak = null;
function fyStreakSprite() {
  if (fyStreak) return fyStreak;
  const { canvas, c } = fyCanvas(12, 64, 2);
  const g = c.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(255,207,122,0.95)');
  g.addColorStop(0.5, 'rgba(255,190,100,0.35)');
  g.addColorStop(1, 'rgba(255,180,90,0)');
  c.fillStyle = g;
  for (let y = 0; y < 64; y += 5) {
    const wob = Math.sin(y * 0.7) * 1.6;
    c.fillRect(3 + wob, y, 6 - Math.abs(wob) * 0.5, 3.2);
  }
  fyStreak = canvas;
  return canvas;
}

export function createFerryFx({ ctx, camera, particles, sprites, world }) {
  let clock = 0;
  // 배다리: k = 1 묶임(열림) ~ 0 풀림. 사건에 맞춰 부드럽게 오간다(빨리 감기에도 상태를 따라간다).
  const pont = { k: 1, target: 1, floating: [], lastShown: FY_PLANKS, stand: 0, jolt: 0, ripple: 0 };
  let fogBoost = 0;
  let dawnT = -1; // 새벽 시작 뒤 초(-1이면 밤)
  let dawnBase = 0;
  let dawnGain = 0;
  let goldAt = -1; // 해오라기가 등불을 내려놓은 새벽 시각
  const glints = [];
  {
    const rng = createRng(4471);
    for (let i = 0; i < 400 && glints.length < 46; i++) {
      const x = rng.range(10, FY_W - 10);
      if (FY.terrain.crossings.some(item => x > item.x - 24 && x < item.x + item.w + 24)) continue;
      glints.push({ x, y: rng.range(FY_TOP + 18, FY_BOTTOM - 18), ph: rng.range(0, TAU), sp: rng.range(0.8, 1.8), w: rng.range(7, 13) });
    }
  }
  const lamps = world.props.filter(prop => prop.light);
  // 강가에서 멈칫한 나방(코어는 조용히 멈춘다): 기슭 물결 하나로 "물이 막았다"를 보여 준다(물음표는 땅 적만).
  const mothStalled = new WeakSet();

  function reset() {
    pont.k = 1;
    pont.target = 1;
    pont.floating.length = 0;
    pont.lastShown = FY_PLANKS;
    pont.stand = 0;
    pont.jolt = 0;
    pont.ripple = 0;
    fogBoost = 0;
    dawnT = -1;
    goldAt = -1;
  }

  function pontoonOpen(state) {
    const item = state && state.terrain ? state.terrain.crossings.find(c => c.id === FY_PONT.id) : null;
    return item ? item.open : true;
  }

  function splashAt(x, y, scale = 1) {
    particles.spawn({ kind: 'ring', x, y, size: 4 * scale, endSize: 26 * scale, life: 0.55, color: '#bfe8f2', width: 2 });
    particles.burst(x, y - 2, Math.round(7 * scale), { kind: 'dot', color: '#d8f2fa', speed: 90 * scale, life: 0.5, size: 1.6, gravity: 260, additive: false, alpha: 0.9 });
  }

  function handle(event, state) {
    switch (event.type) {
      case 'crossingClosed':
        if (event.id !== FY_PONT.id) return false;
        pont.target = 0;
        // 판자가 튀어 오르며 물에 떨어지고, 매듭이 풀린 밧줄이 늘어진다.
        for (let i = 0; i < 4; i++) splashAt(FY_PONT_CX + (i - 1.5) * 12, FY_BOATS[i] + 4, 1.2);
        particles.burst(FY_PONT_CX, FY_MID - 10, 14, { kind: 'shard', color: '#8a6a46', speed: 160, life: 0.9, size: 3.2, gravity: 300, spin: 9, additive: false });
        for (let i = 0; i < 3; i++) pont.floating.push({ x: FY_PONT_CX + (i - 1) * 10, y: FY_BOATS[i + 1] - 6, rot: (i - 1) * 0.4, vr: (i - 1) * 0.12 + 0.05, vx: 10 + i * 4, life: 0 });
        return true;
      case 'crossingOpened':
        if (event.id !== FY_PONT.id) return false;
        pont.target = 1;
        particles.spawn({ kind: 'ring', x: FY_PONT_CX, y: FY_MID, size: 20, endSize: 90, life: 0.6, color: '#ffe08a', width: 3 });
        return true;
      case 'pontoonSway': {
        // 배다리에 오래 서 있으면 출렁여 기슭으로 밀려난다: 배가 크게 흔들리고 발밑에 물이 튄다.
        pont.jolt = 1;
        pont.stand = 0;
        splashAt(event.x, event.y + 2, 1.1);
        particles.burst(event.x, event.y - 4, 5, { kind: 'dot', color: '#e8d0a0', speed: 70, life: 0.4, size: 1.5, gravity: 200, additive: false });
        return true;
      }
      case 'enemyStalled': {
        // 땅 적이 배다리 앞 기슭에서 멈칫: 머리 위 "?" 숨 + 물가에 발끝 잔물결
        const head = event.kind === 'lump' ? 70 : event.kind === 'moth' ? 48 : 38;
        particles.spawn({ kind: 'image', image: ferryPuffSprite(), x: event.x + 10, y: event.y - head - 8, vy: -12, drag: 1.2, size: 17, endSize: 19, life: 1.4, additive: false });
        const bankY = event.y < FY_MID ? fyTopEdge(event.x) + 3 : fyBottomEdge(event.x) - 3;
        particles.spawn({ kind: 'ring', x: event.x, y: bankY, size: 3, endSize: 20, life: 0.6, color: '#9fd8e8', width: 1.6 });
        return true;
      }
      default:
        return false;
    }
  }

  function update(dt, state) {
    clock += dt;
    const open = pontoonOpen(state);
    pont.target = open ? 1 : 0;
    const before = pont.k;
    // 풀릴 때 1.1초, 다시 묶일 때 1.3초
    pont.k = pont.target > pont.k ? Math.min(1, pont.k + dt / 1.3) : Math.max(0, pont.k - dt / 1.1);
    if (pont.target === 1 && before < 1) {
      // 판자가 남쪽부터 한 장씩 "턱" 놓인다(먼지·작은 금빛)
      const shown = Math.floor(easeOutCubic(pont.k) * FY_PLANKS);
      if (shown > pont.lastShown && isOnScreen(camera, FY_PONT_CX, FY_MID, 120)) {
        const y = world.walk.y0 + (FY_PLANKS - shown + 0.5) * world.walk.step;
        particles.burst(FY_PONT_CX, y, 3, { kind: 'dot', color: '#e8d0a0', speed: 50, life: 0.35, size: 1.4, gravity: 60, additive: false });
      }
      pont.lastShown = shown;
    } else if (pont.target === 0) {
      pont.lastShown = 0;
    }
    for (let i = pont.floating.length - 1; i >= 0; i--) {
      const f = pont.floating[i];
      f.life += dt;
      f.x += f.vx * dt;
      f.rot += f.vr * dt;
      if (f.life > 9) pont.floating.splice(i, 1);
    }
    // 안개 짙어짐(연출만): 풀린 배다리 동안 +0.15, 보스 예고~등장 +0.12
    const event = state.event;
    const fogEvent = event && event.id === 'fogBridge' && (event.stage === 'active' || event.stage === 'announce');
    const bossSoon = !state.boss && state.t >= state.night.timeline.bossWarning - 0.5;
    const target = fogEvent ? 0.15 : bossSoon ? 0.12 : 0;
    fogBoost += (target - fogBoost) * Math.min(1, dt * 1.5);
    if (dawnT >= 0) dawnT += dt;
    // 배다리 위에 멈춰 선 피오: 1초 안에 밀려나므로 미리 배가 점점 크게 출렁이고 발밑에 잔물결이 인다(예고).
    const pl = state.player;
    const onDeck = pont.k > 0.9 && pl.x > FY_PONT.x && pl.x < FY_PONT.x + FY_PONT.w && pl.y > FY_TOP && pl.y < FY_BOTTOM;
    pont.stand = onDeck && !pl.moving && state.phase === 'playing' ? pont.stand + dt : Math.max(0, pont.stand - dt * 3);
    pont.jolt = Math.max(0, pont.jolt - dt * 1.6);
    if (pont.stand > 0.25) {
      pont.ripple -= dt;
      if (pont.ripple <= 0) {
        pont.ripple = 0.3;
        particles.spawn({ kind: 'ring', x: pl.x + (Math.random() - 0.5) * 30, y: pl.y + 6, size: 4, endSize: 22 + pont.stand * 10, life: 0.5, color: '#9fd8e8', width: 1.6 });
      }
    }
    for (const enemy of state.enemies) {
      if (enemy.kind !== 'moth') continue;
      if (!(enemy.stallT > 0)) { mothStalled.delete(enemy); continue; }
      if (mothStalled.has(enemy) || !isOnScreen(camera, enemy.x, enemy.y, 20)) continue;
      mothStalled.add(enemy);
      const bankY = enemy.y < FY_MID ? fyTopEdge(enemy.x) + 3 : fyBottomEdge(enemy.x) - 3;
      particles.spawn({ kind: 'ring', x: enemy.x, y: bankY, size: 2, endSize: 13, life: 0.45, color: '#7fc8d8', width: 1.3 });
    }
  }

  function riverVisible(pad = 60) {
    return Math.abs(camera.y - FY_MID) < camera.viewH / 2 + (FY_BOTTOM - FY_TOP) / 2 + pad;
  }

  // ── 인물 아래: 물결 → 안개 → 돌다리 → 배다리 ──
  function drawUnder(state) {
    if (!riverVisible()) return;
    const left = camera.x - camera.viewW / 2 - 20;
    const right = camera.x + camera.viewW / 2 + 20;
    if (left < 0) drawFarRiver(-1);
    if (right > FY_W) drawFarRiver(1);
    const tile = world.ripple;
    for (const [speed, alpha, phase] of [[9, 0.6, 0], [-5, 0.38, 137]]) {
      const off = ((((clock * speed + phase) % tile.w) + tile.w) % tile.w);
      ctx.globalAlpha = alpha;
      for (let x = Math.floor((left - off) / tile.w) * tile.w + off; x < right; x += tile.w) {
        ctx.drawImage(tile.canvas, x, FY_TOP, tile.w, tile.h);
      }
    }
    ctx.globalAlpha = 1;
    if (left < -40) drawFarNight(-1);
    if (right > FY_W + 40) drawFarNight(1);
    drawFog(state, left, right);
    const deck = world.deck;
    if (deck.x + deck.w > left && deck.x < right) ctx.drawImage(deck.canvas, deck.x, deck.y, deck.w, deck.h);
    if (FY_PONT_CX + 70 > left && FY_PONT_CX - 70 < right) drawPontoon();
  }

  // 맵 밖으로 이어지는 강(side −1 서쪽 · 1 동쪽): 땅 캔버스는 맵 안만 담으므로 단순하게 채우고, 멀어질수록 밤에 잠긴다
  function drawFarRiver(side) {
    const x0 = side < 0 ? 0 : FY_W;
    const far = x0 + side * 372; // outskirts.js가 칠한 끝
    const x = Math.min(x0, far);
    const w = Math.abs(far - x0);
    const t0 = fyTopEdge(x0);
    const b0 = fyBottomEdge(x0);
    ctx.fillStyle = 'rgba(40,46,40,0.92)';
    ctx.fillRect(x, t0 - 12, w, 12);
    ctx.fillRect(x, b0, w, 12);
    ctx.fillStyle = '#0f2a36';
    ctx.fillRect(x, t0, w, b0 - t0);
    ctx.fillStyle = 'rgba(4,16,24,0.42)';
    ctx.fillRect(x, FY_TOP + 30, w, FY_BOTTOM - FY_TOP - 60);
    ctx.fillStyle = 'rgba(184,222,228,0.42)';
    ctx.fillRect(x, t0 - 0.6, w, 1.3);
    ctx.fillRect(x, b0 - 0.6, w, 1.3);
  }
  // 물결까지 그린 뒤에 덮는 밤(강 끝이 잘려 보이지 않게)
  function drawFarNight(side) {
    const x0 = side < 0 ? 0 : FY_W;
    const fade = ctx.createLinearGradient(x0 + side * 40, 0, x0 + side * 330, 0);
    fade.addColorStop(0, 'rgba(11,22,32,0)');
    fade.addColorStop(1, OK_NIGHT);
    ctx.fillStyle = fade;
    ctx.fillRect(side < 0 ? x0 - 420 : x0 + 40, FY_TOP - 14, 380, FY_BOTTOM - FY_TOP + 28);
  }

  function drawFog(state, left, right) {
    // 새벽: 안개가 동쪽부터 걷힌다(띠를 서쪽으로 밀며 동쪽 끝부터 지운다).
    const clear = dawnT >= 0 ? clamp(dawnT / 1.0, 0, 1) : 0;
    if (clear >= 1) return;
    const clearX = lerp(FY_W + 120, -320, easeOutCubic(clear));
    const shift = -clear * 240;
    if (clear > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, FY_TOP - 80, Math.max(0, clearX - left), FY_BOTTOM - FY_TOP + 160);
      ctx.clip();
    }
    const bands = FY_FOG_BANDS;
    for (let i = 0; i < bands.length; i++) {
      const band = bands[i];
      const tile = world.fogTiles[band.tile];
      const period = FY_W + tile.w;
      const base = ((((clock * band.speed + band.phase) % period) + period) % period) - tile.w;
      ctx.globalAlpha = Math.min(0.75, band.alpha + fogBoost) * (1 - clear * 0.6);
      for (const x0 of [base, base - period / 2, base + period / 2]) {
        const x = x0 + shift;
        if (x + tile.w < left || x > right) continue;
        ctx.drawImage(tile.canvas, x, band.y - tile.h / 2, tile.w, tile.h);
      }
    }
    ctx.globalAlpha = 1;
    if (clear > 0) ctx.restore();
  }

  function drawPontoon() {
    const k = easeOutCubic(pont.k);
    const drift = 1 - k;
    // 출렁임: 서 있는 시간(예고) + 밀려날 때의 큰 흔들림(jolt)
    const sway = Math.min(1, pont.stand / 1.0) * 2.4 + pont.jolt * 4;
    // 배 4척(물결에 흔들림). 풀리면 하류로 벌어지고 비틀린다.
    const pos = PONT_POS;
    for (let i = 0; i < 4; i++) {
      const bob = Math.sin(clock * 1.6 + i * 1.3) * 1.1 + Math.sin(clock * 11 + i * 2.1) * sway;
      const dx = FY_BOAT_DRIFT[i] * drift + Math.sin(clock * 0.6 + i * 2) * 3 * drift;
      const rot = FY_BOAT_TURN[i] * drift + Math.sin(clock * 1.1 + i) * 0.012;
      const x = FY_PONT_CX + dx;
      const y = FY_BOATS[i] + bob;
      pos[i].x = x;
      pos[i].y = y;
      ctx.fillStyle = 'rgba(3,12,18,0.42)';
      ctx.beginPath();
      ctx.ellipse(x + 2, FY_BOATS[i] + 6, 52, 9, rot, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      sprites.draw(ctx, 'pboat', 0, 0, { variant: i });
      ctx.restore();
    }
    const walk = world.walk;
    if (pont.k >= 0.999) {
      const bob = Math.sin(clock * 1.6 + 2) * 0.6 + Math.sin(clock * 11 + 1) * sway * 0.6;
      const tilt = Math.sin(clock * 9) * sway * 0.006;
      if (tilt !== 0) {
        ctx.save();
        ctx.translate(FY_PONT_CX, FY_MID);
        ctx.rotate(tilt);
        ctx.drawImage(walk.canvas, -walk.w / 2, walk.y0 - FY_MID + bob, walk.w, walk.h);
        ctx.restore();
      } else {
        ctx.drawImage(walk.canvas, FY_PONT_CX - walk.w / 2, walk.y0 + bob, walk.w, walk.h);
      }
    } else {
      // 판자를 한 장씩: 묶일 때는 남쪽부터 차례로 놓이고, 풀리면 모두 사라진다.
      const shown = pont.target === 1 ? Math.floor(k * FY_PLANKS) : 0;
      for (let j = FY_PLANKS - shown; j < FY_PLANKS; j++) {
        const y = walk.y0 + j * walk.step;
        ctx.fillStyle = 'rgba(10,8,6,0.85)';
        ctx.fillRect(FY_PONT_CX - walk.w / 2 + 1, y, walk.w - 2, walk.step - 0.6);
        ctx.fillStyle = walk.tones[j];
        ctx.fillRect(FY_PONT_CX - walk.w / 2 + 2, y + 0.4, walk.w - 4, walk.step - 2);
      }
    }
    for (const f of pont.floating) {
      const a = clamp(1 - f.life / 9, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(f.x, f.y + Math.sin(clock * 2 + f.rot) * 1.2);
      ctx.rotate(f.rot);
      ctx.fillStyle = 'rgba(10,8,6,0.85)';
      ctx.fillRect(-21, -4, 42, 8);
      ctx.fillStyle = '#7c5e3e';
      ctx.fillRect(-20, -3, 40, 6);
      ctx.restore();
    }
    // 밧줄: 묶였을 때는 배 가장자리를 따라 팽팽히, 풀리면 기슭 말뚝에서 물로 늘어진다.
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const side of [-1, 1]) {
      const x = FY_PONT_CX + side * (FY_WALK + 6);
      ctx.beginPath();
      if (k > 0.5) {
        const sag = 3 + drift * 10;
        ctx.moveTo(x, FY_TOP - 14);
        let py = FY_TOP - 14;
        let px = x;
        for (let i = 0; i < 4; i++) {
          const bx = pos[i].x + side * (FY_WALK + 6) * (0.6 + 0.4 * k);
          const by = pos[i].y;
          ctx.quadraticCurveTo((px + bx) / 2, (py + by) / 2 + sag, bx, by);
          px = bx;
          py = by;
        }
        ctx.quadraticCurveTo((px + x) / 2, (py + FY_BOTTOM + 12) / 2 + sag, x, FY_BOTTOM + 12);
      } else {
        // 말뚝에서 물속으로 늘어진 두 가닥(살랑임)
        const sway = Math.sin(clock * 1.8 + side) * 4;
        ctx.moveTo(x, FY_TOP - 14);
        ctx.quadraticCurveTo(x + side * 4 + sway, FY_TOP + 6, x + side * 10 + sway, FY_TOP + 22);
        ctx.moveTo(x, FY_BOTTOM + 12);
        ctx.quadraticCurveTo(x + side * 4 - sway, FY_BOTTOM - 8, x + side * 12 - sway, FY_BOTTOM - 22);
      }
      ctx.strokeStyle = FY_INK;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.strokeStyle = '#c8a060';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
  }

  // ── 조명 위: 물빛 반짝임, 새벽 창 그림자, 금빛 배다리 ──
  function drawOverDark(state, night) {
    if (!riverVisible(20)) return;
    ctx.globalCompositeOperation = 'screen';
    if (night > 0.05) {
      const glint = fyGlintSprite();
      for (const g of glints) {
        if (!isOnScreen(camera, g.x, g.y, 10)) continue;
        const s = Math.sin(clock * g.sp + g.ph);
        if (s <= 0.2) continue;
        ctx.globalAlpha = s * s * 0.85 * night;
        const drift = Math.sin(clock * 0.5 + g.ph) * 4;
        ctx.drawImage(glint, g.x + drift - g.w / 2, g.y - 2, g.w, 4);
      }
    }
    if (dawnT >= 0) {
      // 건넛마을 창이 물에 비친다(켜진 창이 있는 집만).
      const streak = fyStreakSprite();
      for (const house of world.houses) {
        const lit = houseLit(house, state);
        if (lit <= 0 || !isOnScreen(camera, house.x, FY_TOP + 30, 60)) continue;
        const shimmer = 0.7 + 0.3 * Math.sin(clock * 3 + house.x);
        ctx.globalAlpha = Math.min(1, lit / 2) * 0.34 * shimmer;
        ctx.drawImage(streak, house.x - 14, fyTopEdge(house.x) + 2, 8, 46);
        ctx.drawImage(streak, house.x + 6, fyTopEdge(house.x) + 4, 7, 40);
      }
      if (goldAt >= 0) {
        // 해오라기가 내려놓은 등불로 배다리 판자 길이 금빛으로 켜진다.
        const k = clamp((dawnT - goldAt) / 0.5, 0, 1);
        const pulse = 0.85 + 0.15 * Math.sin(clock * 4);
        ctx.globalAlpha = k * 0.55 * pulse;
        const gold = glowSprite('#ffc94a', 64);
        for (let i = 0; i < 5; i++) {
          const y = FY_TOP - 6 + i * ((FY_BOTTOM - FY_TOP + 12) / 4);
          ctx.drawImage(gold, FY_PONT_CX - 34, y - 26, 68, 52);
        }
        ctx.globalAlpha = k * pulse;
        ctx.drawImage(glowSprite('#fff0c0', 64), FY_PONT_CX + FY_WALK + 7 - 22, FY_BOTTOM + 12 - 60, 44, 44);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function addLights(lighting, state) {
    for (const lamp of lamps) {
      if (!isOnScreen(camera, lamp.x, lamp.y - 40, 90)) continue;
      const flick = lamp.pontoon && state.t < 6 ? 0.7 + 0.3 * Math.sin(clock * 7 + lamp.x) : 1;
      lighting.add(lamp.x + (lamp.variant ? 10 : 0), lamp.y - 46, 66, 0.9 * flick, '#ffcf7a', 0.22 * flick);
    }
    if (isOnScreen(camera, FY_NEST.x, FY_NEST.y - 30, 110)) {
      const pulse = 0.85 + 0.15 * Math.sin(clock * 2.3);
      lighting.add(FY_NEST.x, FY_NEST.y - 34, 96, 0.85 * pulse, '#ffcf7a', 0.24 * pulse);
    }
    // 안개가 달빛을 머금는다: 흐르는 띠를 따라 어둠을 조금씩 걷는다(구멍만, 가산 빛 없음 → 가볍다).
    // 안개를 인물 위에 덮지 않고도(적·예고가 늘 위) 강 위 안개 띠가 보이게 하는 방법이다.
    if (riverVisible(0) && dawnT < 0) {
      const left = camera.x - camera.viewW / 2 - 90;
      const right = camera.x + camera.viewW / 2 + 90;
      for (const band of FY_FOG_BANDS) {
        const tile = world.fogTiles[band.tile];
        const period = FY_W + tile.w;
        const base = ((((clock * band.speed + band.phase) % period) + period) % period) - tile.w;
        const lift = Math.min(1, (0.55 + fogBoost * 2) * (band.alpha / 0.45));
        for (const x0 of [base, base - period / 2, base + period / 2]) {
          if (x0 + tile.w < left || x0 > right) continue;
          // 안개 띠 모양 그대로 어둠을 걷는다(띠가 짙은 곳일수록 더 밝다).
          lighting.addShape(tile.canvas, x0, band.y - tile.h / 2, tile.w, tile.h, lift);
        }
      }
    }
    if (goldAt >= 0 && dawnT >= goldAt) lighting.add(FY_PONT_CX, FY_MID, 170, 1, '#ffc94a', 0.24);
  }

  // 건넛마을 창: 밤에는 저장된 수(base)만큼, 새벽에는 이번 판 몫이 1.4~2.6초에 하나씩 켜진다.
  function houseLit(house, state) {
    let lit = dawnBase;
    if (dawnT >= 0) lit = dawnBase + Math.round(dawnGain * clamp((dawnT - 1.4) / 1.2, 0, 1));
    const H = world.houses.length || 1;
    if (lit <= house.order) return 0;
    return Math.min(4, Math.floor((lit - house.order - 1) / H) + 1);
  }

  return {
    reset,
    handle,
    update,
    drawUnder,
    drawOverDark,
    addLights,
    houseLit,
    // 밤마다 저장된 창 수(없으면 0). 렌더 옵션에서 받는다.
    setWindows(base) { dawnBase = Math.max(0, Math.min(12, base | 0)); },
    // 새벽 시작: 이번 판에 구한 수만큼 창이 더 켜진다(6명당 1칸, 판당 최대 4).
    startDawn(state) {
      if (dawnT >= 0) return;
      dawnT = 0;
      dawnGain = Math.max(1, Math.min(4, Math.floor((state.stats?.banked || 0) / 6)));
      if (dawnBase + dawnGain > 12) dawnGain = Math.max(0, 12 - dawnBase);
    },
    dawnTime: () => dawnT,
    // 해오라기가 배다리 등불에 등불을 내려놓은 순간(heronArt가 알린다)
    lanternDropped() { if (goldAt < 0 && dawnT >= 0) goldAt = dawnT; },
    pontoonLamp: () => ({ x: FY_PONT_CX + FY_WALK + 7 + 10, y: FY_BOTTOM + 12 - 40 }),
    pontoonK: () => pont.k,
  };
}

const PONT_POS = [0, 1, 2, 3].map(() => ({ x: 0, y: 0 }));
// 안개 띠 3개: 강 위쪽·가운데·아래쪽, 서로 다른 속도로 흐른다.
const FY_FOG_BANDS = [
  { y: FY_TOP + 20, speed: 7, phase: 0, alpha: 0.42, tile: 0 },
  { y: FY_MID + 4, speed: -5, phase: 520, alpha: 0.5, tile: 1 },
  { y: FY_BOTTOM - 18, speed: 9, phase: 960, alpha: 0.4, tile: 2 },
];

export const FERRY_GEOM = { top: FY_TOP, bottom: FY_BOTTOM, mid: FY_MID, pontoonX: FY_PONT_CX, stoneX: FY_STONE_CX, walk: FY_WALK, nest: FY_NEST, topEdge: fyTopEdge, bottomEdge: fyBottomEdge };
