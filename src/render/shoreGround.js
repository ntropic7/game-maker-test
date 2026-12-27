// v0.33 갯마을의 땅(설계 docs/design/afterlight-v033-road-and-bosses.md §5). 과수원과 한눈에 달라야 한다: 풀밭 대신 달빛 도는 갯벌, 길 대신 돌 둑길, 마당 대신 모래섬.
// 밝고 따뜻한 땅(모래 · 풀)은 물이 들어도 마르는 곳, 어둡고 찬 땅(진흙)은 물이 드는 곳이다. 색만 보고 어디로 뛸지 알 수 있게 이 둘을 섞지 않는다.
// 땅의 높이와 섬의 생김새는 규칙과 같은 표를 읽는다(core/shoreMap.js · core/tideField.js): 그림의 물가와 규칙의 물가가 어긋나지 않는다.
// 붓은 과수원과 같다(groundArt.js gd…). 움직이는 물은 shoreFx.js가 이 위에 그린다.
import { TAU } from '../core/math.js';
import { createRng } from '../core/rng.js';
import { SHORE_CREEKS, SHORE_ISLES, SHORE_ROADS } from '../core/shoreMap.js';
import { landEdge, tideHeight, towardLand } from '../core/tideField.js';
import { gdPalette, gdPebble, gdPlaza, gdRibbon, gdRing, gdSlab, gdTrace, gdTuft } from './groundArt.js';
import { createWaterPath } from './waterPath.js';

const SG_CALM = Object.freeze({
  mud: '#6d6170', mudLight: '#7c6f7a', mudDark: '#584d60', wet: '#454a66', slick: '#34456a', pool: '#4a6f94', poolLight: '#a9d2e6',
  sand: '#bfa684', sandLight: '#d8c19a', sandDark: '#9a8472', bank: '#6e5b62', bankDark: '#3b3044', damp: '#83726f',
  grass: '#5d8a66', patch: '#6f9c6e', dusk: '#4b7459', deep: '#3e634f', blade: '#93bb7c', bladeLow: '#3f6650',
  rim: '#8a7664', road: '#a08d78', roadLight: '#b8a58b', roadDark: '#7f6d60',
  stone: Object.freeze(['#8b8fa4', '#989bae', '#7d8198', '#85869a']), stoneLight: '#c9cedd', stoneDark: '#50526c', grout: '#4b4a62',
  salt: '#e6edf2', weed: '#4d6a54', weedDark: '#34493f', glass: '#8a5b78', glassLight: '#a9779a', shell: '#e4dce0',
});
// 단계마다 같은 갯벌이 다른 밤으로 보이게 색마다 이 빛으로 물들인다: [물들일 색, 섞는 몫]. 모래는 덜 물들여 뭍이 언제나 갯벌보다 밝다
const SG_TINT = Object.freeze({
  wind: { mud: ['#8a7330', 0.42], land: ['#c2a03c', 0.36], pool: ['#7f8a58', 0.4] },
  star: { mud: ['#4038b0', 0.42], land: ['#8076e0', 0.36], pool: ['#5a4ee0', 0.4] },
  dim: { mud: ['#262c34', 0.52], land: ['#5c646e', 0.52], pool: ['#2c3640', 0.55] },
  moon: { mud: ['#5a1c3c', 0.44], land: ['#8e5068', 0.42], pool: ['#6a2c50', 0.46] },
});
const SG_MUD = new Set(['mud', 'mudLight', 'mudDark', 'wet', 'slick', 'bankDark', 'weed', 'weedDark', 'glass', 'glassLight', 'damp']);
const SG_POOL = new Set(['pool', 'poolLight']);

export function sgMix(a, b, k) {
  const n = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map(i => Math.round(n(a, i) + (n(b, i) - n(a, i)) * k).toString(16).padStart(2, '0')).join('')}`;
}
export function sgColors(step) {
  const tint = SG_TINT[step];
  if (!tint) return SG_CALM;
  const mix = (key, color) => { const [to, k] = SG_MUD.has(key) ? tint.mud : SG_POOL.has(key) ? tint.pool : tint.land; return sgMix(color, to, k); };
  return Object.fromEntries(Object.entries(SG_CALM).map(([key, color]) => [key, Array.isArray(color) ? color.map(c => mix(key, c)) : mix(key, color)]));
}

// 섬의 테두리(규칙 isleEdge와 같은 울퉁불퉁함). grow만큼 밖으로 넓힌다. rough = 풀밭 가장자리처럼 더 들쭉날쭉하게
export function sgIsle(isle, grow = 0, rough = 0, n = 76) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const w = 1 + 0.055 * Math.sin(a * 3 + isle.seed) + 0.035 * Math.sin(a * 5 - isle.seed * 2) + 0.018 * Math.sin(a * 9 + isle.seed * 3);
    const g = grow + (rough ? rough * (Math.sin(a * 7 + isle.seed * 5) * 0.6 + Math.sin(a * 13 - isle.seed * 3) * 0.5) : 0);
    const k = w + g / Math.min(isle.rx, isle.ry);
    pts.push([isle.x + Math.cos(a) * isle.rx * k, isle.y + Math.sin(a) * isle.ry * k]);
  }
  return pts;
}
const sgLine = (ctx, points) => { ctx.beginPath(); points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); };
function sgAlong(points, step, visit) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    for (let s = 0; s < d; s += step) visit(a.x + ((b.x - a.x) * s) / d, a.y + ((b.y - a.y) * s) / d, (b.x - a.x) / d, (b.y - a.y) / d);
  }
}

// 갯벌의 물결 자국: 물가와 나란한 잔주름 몇 줄
function sgRipple(ctx, rng, C, x, y, out) {
  towardLand(x, y, out);
  if (!out.x && !out.y) return;
  const [tx, ty] = [-out.y, out.x];
  const n = rng.int(2, 5);
  const len = rng.range(12, 34);
  const bow = rng.range(-5, 5);
  for (let i = 0; i < n; i++) {
    const s = (i - n / 2) * rng.range(4.6, 6.4);
    const px = x + out.x * s;
    const py = y + out.y * s;
    const l = len * rng.range(0.6, 1);
    for (const [color, dy, w, a] of [[C.mudDark, 1.3, 1.9, 0.5], [C.mudLight, 0, 1.3, 0.62]]) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = a;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(px - tx * l, py - ty * l + dy);
      ctx.quadraticCurveTo(px + out.x * bow, py + out.y * bow + dy, px + tx * l, py + ty * l + dy);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
// 물이 덜 빠진 웅덩이: 어두운 테, 하늘빛 물, 왼쪽 위 달빛 한 줄
function sgPuddle(ctx, rng, C, x, y, r) {
  const pts = gdRing(rng, x, y, r, r * 0.46, 11, 0.16);
  ctx.fillStyle = C.mudDark;
  gdTrace(ctx, gdRing(rng, x, y + 1, r + 3.4, r * 0.46 + 2.6, 11, 0.12));
  ctx.fill();
  ctx.fillStyle = C.pool;
  gdTrace(ctx, pts);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = C.poolLight;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.ellipse(x - r * 0.24, y - r * 0.2, r * 0.5, r * 0.09, 0, 0, TAU);
  ctx.ellipse(x + r * 0.2, y + r * 0.08, r * 0.28, r * 0.05, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}
function sgWeed(ctx, rng, C, x, y, s) {
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a = rng.range(0, TAU);
    const l = s * rng.range(0.6, 1.1);
    ctx.strokeStyle = i % 3 ? C.weedDark : C.weed;
    ctx.lineWidth = rng.range(1.8, 3.4);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a + 0.5) * l * 0.6, y + Math.sin(a + 0.5) * l * 0.34, x + Math.cos(a) * l, y + Math.sin(a) * l * 0.55);
    ctx.stroke();
  }
}
// 칠면초: 갯벌 가장자리를 물들이는 풀. 빨강은 몹의 공격 색이라 자줏빛으로 눌렀다
function sgGlasswort(ctx, rng, C, x, y) {
  for (let i = 0; i < 4; i++) {
    const px = x + rng.range(-7, 7);
    const py = y + rng.range(-3, 3);
    const h = rng.range(3.6, 6.6);
    ctx.strokeStyle = i % 2 ? C.glass : C.glassLight;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + rng.range(-1, 1), py - h);
    ctx.moveTo(px, py - h * 0.45);
    ctx.lineTo(px + rng.range(-3, 3), py - h * 0.85);
    ctx.stroke();
  }
}
function sgShell(ctx, rng, C, x, y, r) {
  const a = rng.range(0, TAU);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = 'rgba(30,24,44,0.45)';
  ctx.beginPath();
  ctx.ellipse(0.5, 0.9, r, r * 0.8, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = C.shell;
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, r * 0.7);
  ctx.quadraticCurveTo(-r * 1.2, -r * 0.3, 0, -r * 0.8);
  ctx.quadraticCurveTo(r * 1.2, -r * 0.3, r * 0.3, r * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,100,124,0.6)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (const k of [-0.5, 0, 0.5]) { ctx.moveTo(0, r * 0.6); ctx.lineTo(k * r * 1.2, -r * 0.5); }
  ctx.stroke();
  ctx.restore();
}
// 염전: 흙둑으로 나눈 네모 물판. 달이 비치고 가장자리에 소금이 앉았다
function sgSaltPans(ctx, rng, C, x, y, cols, rows, w, h) {
  const gap = 9;
  ctx.fillStyle = C.bank;
  gdTrace(ctx, gdRing(rng, x + (cols * (w + gap)) / 2, y + (rows * (h + gap)) / 2 + 4, (cols * (w + gap)) / 2 + 18, (rows * (h + gap)) / 2 + 16, 30, 0.02));
  ctx.fill();
  ctx.fillStyle = C.sandDark;
  gdTrace(ctx, gdRing(rng, x + (cols * (w + gap)) / 2, y + (rows * (h + gap)) / 2, (cols * (w + gap)) / 2 + 18, (rows * (h + gap)) / 2 + 15, 30, 0.02));
  ctx.fill();
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const px = x + gap / 2 + i * (w + gap);
    const py = y + gap / 2 + j * (h + gap);
    ctx.fillStyle = C.bankDark;
    ctx.fillRect(px - 1.6, py - 1.8, w + 3.2, h + 3.2);
    const g = ctx.createLinearGradient(px, py, px + w * 0.6, py + h);
    g.addColorStop(0, C.poolLight);
    g.addColorStop(0.3, C.pool);
    g.addColorStop(1, (i + j) % 2 ? C.slick : C.pool);
    ctx.fillStyle = g;
    ctx.fillRect(px, py, w, h);
    ctx.fillStyle = C.salt;
    ctx.globalAlpha = 0.8;
    for (let n = 0; n < 9; n++) { const side = n % 2; ctx.beginPath(); ctx.ellipse(side ? px + w - rng.range(0, 4) : px + rng.range(2, w - 2), side ? py + rng.range(2, h) : py + h - rng.range(0, 3), rng.range(2, 5.6), rng.range(1, 2.2), 0, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 0.34;
    ctx.fillRect(px + 5, py + 5, w * 0.34, 1.6);
    ctx.fillRect(px + 9, py + 9, w * 0.2, 1.2);
    ctx.globalAlpha = 1;
  }
}
// 배 대는 널다리: 갯벌로 뻗은 나무 다리
function sgJetty(ctx, rng, C, ax, ay, bx, by, half) {
  const d = Math.hypot(bx - ax, by - ay);
  const [ux, uy] = [(bx - ax) / d, (by - ay) / d];
  const quad = (s0, s1, h, dy) => { ctx.beginPath(); for (const [s, k] of [[s0, 1], [s1, 1], [s1, -1], [s0, -1]]) ctx.lineTo(ax + ux * s - uy * h * k, ay + uy * s + ux * h * k + dy); ctx.closePath(); };
  ctx.fillStyle = 'rgba(20,16,34,0.5)';
  quad(0, d + 3, half + 2, 9);
  ctx.fill();
  for (let s = 0; s < d; s += 24) for (const k of [-1, 1]) { ctx.fillStyle = '#4a3530'; ctx.fillRect(ax + ux * s - uy * half * k - 2, ay + uy * s + ux * half * k, 4, 13); }
  for (let s = 0; s < d; s += 7.4) {
    ctx.fillStyle = rng.pick(['#8a6448', '#9a7254', '#7c5940', '#93694a']);
    quad(s, s + 6.4, half + rng.range(-1.4, 1.4), rng.range(-0.6, 0.6));
    ctx.fill();
    ctx.fillStyle = 'rgba(226,190,146,0.5)';
    quad(s, s + 1.4, half - 1, 0);
    ctx.fill();
  }
}

// 땅 전체. plan: { width, height, margin, lh, step, look, props, paths(섬 안의 흙길), weirs(돌살 [점…]), pans, jetties, plazaR }. yield마다 쉰다(world.js와 같다)
export function* sgPaint(ctx, plan) {
  const { width, height, margin, lh, step, props, paths, weirs, pans, jetties, plazaR } = plan;
  const C = sgColors(step);
  const keep = gdPalette(C);
  const rng = createRng(330133);
  const out = { x: 0, y: 0 };
  const full = [-margin, -margin, width + margin * 2, height + margin * 2];
  const dry = (x, y, pad) => landEdge(x, y) < pad;
  const mud = (pad, tries = 8) => {
    for (let i = 0; i < tries; i++) {
      const x = rng.range(-30, width + 30);
      const y = rng.range(-30, height + 30);
      if (!dry(x, y, pad)) return [x, y];
    }
    return null;
  };
  try {
    ctx.fillStyle = C.mud;
    ctx.fillRect(...full);
    // 넓은 진흙 얼룩
    for (const [count, color, lo, hi] of [[70, C.mudDark, 50, 130], [80, C.mudLight, 40, 110], [90, C.mudDark, 14, 40], [90, C.mudLight, 12, 34]]) {
      for (let i = 0; i < count; i++) {
        if (i % 14 === 13) yield;
        const r = rng.range(lo, hi);
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = color;
        gdTrace(ctx, gdRing(rng, rng.range(-40, width + 40), rng.range(-40, height + 40), r, r * rng.range(0.4, 0.62), 13, 0.18));
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    // 낮은 곳일수록 젖어 어둡고 푸르다: 물이 드는 차례가 땅에 이미 그려져 있다
    const bands = createWaterPath();
    bands.frame(-margin - 20, -margin - 20, width + margin + 20, height + margin + 20);
    for (const [level, color, alpha] of [[0.72, C.mudDark, 0.34], [0.46, C.wet, 0.4], [0.25, C.wet, 0.55], [0.13, C.slick, 0.62]]) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fill(bands.trace(level), 'evenodd');
      yield;
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = 'round';
    for (let i = 0; i < 1500; i++) {
      if (i % 120 === 119) yield;
      const at = mud(16, 2);
      if (at) sgRipple(ctx, rng, C, at[0], at[1], out);
    }
    for (let i = 0; i < 130; i++) {
      if (i % 40 === 39) yield;
      const at = mud(30);
      if (at && tideHeight(at[0], at[1]) < 0.86) sgPuddle(ctx, rng, C, at[0], at[1], rng.range(9, 30));
    }
    // 게 구멍과 둘레의 흙 알갱이
    for (let i = 0; i < 420; i++) {
      if (i % 140 === 139) yield;
      const at = mud(14, 3);
      if (!at) continue;
      const s = rng.range(1.4, 2.6);
      ctx.fillStyle = C.mudLight;
      for (let k = 0; k < 6; k++) { const a = rng.range(0, TAU); const d = s * rng.range(1.7, 3); ctx.beginPath(); ctx.arc(at[0] + Math.cos(a) * d, at[1] + Math.sin(a) * d * 0.6, rng.range(0.6, 1.1), 0, TAU); ctx.fill(); }
      ctx.fillStyle = C.bankDark;
      ctx.beginPath();
      ctx.ellipse(at[0], at[1], s, s * 0.66, 0, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < 90; i++) { const at = mud(20); if (at) sgWeed(ctx, rng, C, at[0], at[1], rng.range(8, 18)); }
    yield;
    for (let i = 0; i < 230; i++) { const at = mud(6, 4); if (at) sgShell(ctx, rng, C, at[0], at[1], rng.range(1.7, 3.4)); }
    for (let i = 0; i < 150; i++) { const at = mud(6, 4); const s = rng.range(1.6, 4.2); if (at) gdPebble(ctx, at[0], at[1], s, s * 0.66, rng.pick(C.stone)); }
    // 칠면초 밭: 섬 가까이 무리 지어
    for (let i = 0; i < 74; i++) {
      if (i % 20 === 19) yield;
      const at = mud(14, 12);
      if (!at || dry(at[0], at[1], 14) || !dry(at[0], at[1], 78)) continue;
      const w = rng.range(18, 52);
      for (let k = 0; k < w * 0.7; k++) {
        const x = at[0] + rng.range(-w, w);
        const y = at[1] + rng.range(-w, w) * 0.5;
        if (!dry(x, y, 9) && Math.hypot(x - at[0], (y - at[1]) * 2) < w) sgGlasswort(ctx, rng, C, x, y);
      }
    }
    // 돌살: 물이 빠질 때 고기가 갇히게 쌓은 낮은 돌담
    for (const weir of weirs) {
      yield;
      for (const [dy, r, dark] of [[6, 7.6, true], [0, 7, false], [-4.4, 5.4, false]]) {
        sgAlong(weir, dark ? 9 : 10.6, (x, y) => {
          if (dark) { ctx.fillStyle = 'rgba(24,18,40,0.5)'; ctx.beginPath(); ctx.ellipse(x, y + dy, r + 3, r * 0.7, 0, 0, TAU); ctx.fill(); } else gdPebble(ctx, x + rng.range(-2, 2), y + dy + rng.range(-1.6, 1.6), r * rng.range(0.8, 1.15), r * 0.72, rng.pick(C.stone));
        });
      }
    }
    yield;

    // ── 뭍: 젖은 테 → 둑의 옆면 → 모래 → 풀. 섬과 둑길을 한 겹씩 함께 칠해 이음매가 없다
    const lay = (color, grow, dy, wide) => {
      ctx.fillStyle = color;
      for (const isle of SHORE_ISLES) { gdTrace(ctx, sgIsle(isle, grow), 0, dy); ctx.fill(); }
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const road of SHORE_ROADS) { ctx.lineWidth = (road.half + wide) * 2; ctx.save(); ctx.translate(0, dy); sgLine(ctx, road.points); ctx.stroke(); ctx.restore(); }
    };
    ctx.globalAlpha = 0.4;
    lay(C.damp, 30, 4, 22);
    ctx.globalAlpha = 0.55;
    lay(C.damp, 17, 4, 12);
    ctx.globalAlpha = 1;
    lay(C.bankDark, 4, 9, 4);
    lay(C.bank, 2, 5, 2);
    yield;
    // 둑 옆면에 박힌 돌
    for (const road of SHORE_ROADS) sgAlong(road.points, 12, (x, y, dx, dy) => {
      for (const s of [-1, 1]) gdSlab(ctx, rng, x - dy * (road.half - 1) * s + rng.range(-2, 2), y + dx * (road.half - 1) * s + 3 + rng.range(-1.5, 1.5), rng.range(7.4, 10), rng.range(5.6, 7.4));
    });
    for (const isle of SHORE_ISLES) { ctx.fillStyle = C.sand; gdTrace(ctx, sgIsle(isle, 0)); ctx.fill(); }
    yield;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [color, inset, dy] of [[C.roadDark, 7, 0], [C.road, 9, -1.4], [C.roadLight, 20, -2]]) {
      ctx.strokeStyle = color;
      for (const road of SHORE_ROADS) { ctx.lineWidth = (road.half - inset) * 2; ctx.save(); ctx.translate(0, dy); sgLine(ctx, road.points); ctx.stroke(); ctx.restore(); }
    }
    for (const isle of SHORE_ISLES) {
      yield;
      sgIsleTop(ctx, rng, C, isle);
    }
    // 섬 안의 흙길
    paths.forEach((path, i) => { ctx.fillStyle = C.roadDark; gdRibbon(ctx, path, 24 * path.half + 3, 4, i * 1.7 + 1, 2); ctx.fill(); });
    paths.forEach((path, i) => { ctx.fillStyle = C.road; gdRibbon(ctx, path, 24 * path.half, 3.6, i * 1.7 + 1); ctx.fill(); });
    paths.forEach((path, i) => { ctx.fillStyle = C.roadLight; gdRibbon(ctx, path, 12 * path.half, 3.6 * path.half, i * 2.3 + 4, -1); ctx.fill(); });
    yield;
    for (const road of SHORE_ROADS) sgAlong(road.points, 17, (x, y, dx, dy) => { const s = rng.range(1.2, 2.8); const k = rng.range(-20, 20); gdPebble(ctx, x - dy * k, y + dx * k, s, s * 0.66, rng.pick(C.stone)); });
    for (const pan of pans) { sgSaltPans(ctx, rng, C, pan.x, pan.y, pan.cols, pan.rows, pan.w, pan.h); yield; }
    for (const j of jetties) sgJetty(ctx, rng, C, j.ax, j.ay, j.bx, j.by, j.half);
    gdPlaza(ctx, rng, lh.x, lh.y, plazaR);
    yield;
    sgShade(ctx, props);
    // 갯골 바닥의 물길 자국
    ctx.globalAlpha = 0.5;
    for (const run of SHORE_CREEKS) sgAlong(run.points, 26, (x, y, dx, dy) => {
      const k = rng.range(-run.half, run.half);
      ctx.strokeStyle = C.poolLight;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - dy * k, y + dx * k);
      ctx.lineTo(x - dy * k + dx * 17, y + dx * k + dy * 17);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    yield* sgStepMarks(ctx, plan, C, dry);
  } finally {
    gdPalette(keep);
  }
}

// 섬 위: 모래 결 → 풀밭 → 풀 포기. 바위섬과 조개섬은 풀이 거의 없다
const SG_TOP = Object.freeze({
  home: { grass: -34 }, north: { grass: -22 }, east: { grass: -30 }, south: { grass: -30 }, west: { grass: -16, pine: true },
  rock: { grass: 0, rocky: true }, nets: { grass: 0 }, shells: { grass: 0, shells: true }, stones: { grass: -34 },
});
function sgIsleTop(ctx, rng, C, isle) {
  const top = SG_TOP[isle.id] || SG_TOP.home;
  const inside = (pad) => {
    for (let i = 0; i < 10; i++) {
      const a = rng.range(0, TAU);
      const d = Math.sqrt(rng.next()) * 0.96;
      const x = isle.x + Math.cos(a) * (isle.rx + pad) * d;
      const y = isle.y + Math.sin(a) * (isle.ry + pad) * d;
      if (landEdge(x, y) < pad) return [x, y];
    }
    return null;
  };
  ctx.save();
  gdTrace(ctx, sgIsle(isle, 0));
  ctx.clip();
  // 물에 가까운 쪽은 젖은 모래, 안쪽은 마른 모래
  ctx.fillStyle = C.sandDark;
  ctx.globalAlpha = 0.5;
  gdTrace(ctx, sgIsle(isle, 8), 0, 0);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = top.rocky ? C.stone[2] : C.sand;
  gdTrace(ctx, sgIsle(isle, -7, 3));
  ctx.fill();
  ctx.fillStyle = top.rocky ? C.stone[0] : C.sandLight;
  gdTrace(ctx, sgIsle(isle, -20, 5), -4, -5);
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.globalAlpha = 1;
  // 모래 결
  ctx.lineCap = 'round';
  for (let i = 0; i < isle.rx * 0.5; i++) {
    const at = inside(-6);
    if (!at) continue;
    const l = rng.range(6, 18);
    ctx.strokeStyle = i % 2 ? C.sandDark : C.sandLight;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = rng.range(1, 2);
    ctx.beginPath();
    ctx.moveTo(at[0] - l, at[1]);
    ctx.quadraticCurveTo(at[0], at[1] - 3, at[0] + l, at[1] + 0.6);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (top.rocky) for (let i = 0; i < 46; i++) { const at = inside(-8); if (at) { const r = rng.range(7, 22); gdSlab(ctx, rng, at[0], at[1], r, r * 0.62); } }
  if (top.shells) {
    for (let i = 0; i < 520; i++) { const at = inside(-4); if (at) sgShell(ctx, rng, C, at[0], at[1], rng.range(1.8, 4)); }
  }
  if (top.grass) {
    ctx.fillStyle = C.deep;
    gdTrace(ctx, sgIsle(isle, top.grass, 9), 0, 3);
    ctx.fill();
    ctx.fillStyle = C.grass;
    gdTrace(ctx, sgIsle(isle, top.grass, 9));
    ctx.fill();
    ctx.save();
    gdTrace(ctx, sgIsle(isle, top.grass, 9));
    ctx.clip();
    for (const [n, color, lo, hi] of [[7, C.dusk, 26, 56], [9, C.patch, 22, 52], [9, C.dusk, 8, 20], [12, C.patch, 8, 22]]) for (let i = 0; i < n; i++) {
      const at = inside(top.grass);
      if (!at) continue;
      const r = rng.range(lo, hi);
      ctx.fillStyle = color;
      gdTrace(ctx, gdRing(rng, at[0], at[1], r, r * 0.6, 12, 0.17));
      ctx.fill();
    }
    if (top.pine) for (let i = 0; i < 420; i++) { // 솔잎이 깔린 바닥
      const at = inside(top.grass);
      if (!at) continue;
      const a = rng.range(0, TAU);
      ctx.strokeStyle = i % 3 ? '#8d6f4c' : '#6a533f';
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(at[0], at[1]);
      ctx.lineTo(at[0] + Math.cos(a) * 6, at[1] + Math.sin(a) * 4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    for (let i = 0; i < isle.rx * 0.62; i++) { const at = inside(top.grass); if (at) gdTuft(ctx, at[0], at[1], rng.range(0.75, 1.15), i % 3 === 0, rng.range(-1.2, 1.2)); }
  }
  // 풀밭과 모래 사이의 키 큰 풀
  if (top.grass) for (let i = 0; i < 46; i++) {
    const a = rng.range(0, TAU);
    const pts = sgIsle({ ...isle }, top.grass + rng.range(-4, 6), 9, 76);
    const p = pts[Math.floor((a / TAU) * pts.length) % pts.length];
    gdTuft(ctx, p[0], p[1], rng.range(0.9, 1.4), i % 2 === 0, rng.range(-1.6, 1.6));
  }
  for (let i = 0; i < 20; i++) { const at = inside(-6); const s = rng.range(1.6, 3.6); if (at) gdPebble(ctx, at[0], at[1], s, s * 0.66, rng.pick(C.stone)); }
  if (!top.rocky) for (let i = 0; i < 16; i++) { const at = inside(-2); if (at) sgShell(ctx, rng, C, at[0], at[1], rng.range(1.6, 2.8)); }
  ctx.restore();
}

const SG_SHADE = Object.freeze({ fhouse: 60, boat: 46, mast: 58, seapine: 46, shrine: 52, crag: 58, mound: 44, rack: 34, netrack: 44, wheel: 34, saltpile: 26, cairn: 20, pavilion: 82 });
function sgShade(ctx, props) {
  for (const prop of props) {
    const r = SG_SHADE[prop.kind];
    if (!r) continue;
    const g = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r);
    g.addColorStop(0, 'rgba(18,14,38,0.5)');
    g.addColorStop(0.7, 'rgba(18,14,38,0.24)');
    g.addColorStop(1, 'rgba(18,14,38,0)');
    ctx.save();
    ctx.translate(prop.x + 12, prop.y - 1);
    ctx.scale(1, 0.38);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

// 단계마다 갯벌에 놓인 것(과수원 gdStepMarks의 짝): 쓸려 온 나뭇잎 · 별이 떨어진 구멍 · 마른 틈 · 붉게 갈라진 틈
function* sgStepMarks(ctx, { width, height, step }, C, dry) {
  if (!step || step === 'calm') return;
  const rng = createRng(330200 + step.charCodeAt(0) * 31);
  const spot = pad => { for (let i = 0; i < 10; i++) { const x = rng.range(20, width - 20); const y = rng.range(20, height - 20); if (!dry(x, y, pad)) return [x, y]; } return null; };
  ctx.lineCap = 'round';
  if (step === 'wind') {
    for (let i = 0; i < 520; i++) { // 바람에 쓸린 모래 줄
      if (i % 130 === 129) yield;
      const x = rng.range(0, width);
      const y = rng.range(0, height);
      const l = rng.range(18, 64);
      ctx.strokeStyle = i % 3 ? C.sandLight : C.mudDark;
      ctx.globalAlpha = i % 3 ? 0.3 : 0.42;
      ctx.lineWidth = rng.range(1.2, 3);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + l * 0.5, y - 6, x + l, y - 2);
      ctx.stroke();
    }
  } else if (step === 'star') {
    for (let i = 0; i < 42; i++) {
      if (i % 10 === 9) yield;
      const at = spot(34);
      if (!at) continue;
      const r = rng.range(16, 38);
      for (const [k, color, a] of [[1.3, C.mudLight, 0.9], [1.06, C.mudDark, 1], [0.88, '#241d56', 1]]) { ctx.globalAlpha = a; ctx.fillStyle = color; gdTrace(ctx, gdRing(rng, at[0], at[1], r * k, r * k * 0.6, 12, 0.08)); ctx.fill(); }
      const g = ctx.createRadialGradient(at[0], at[1], 0, at[0], at[1], r * 0.8);
      g.addColorStop(0, 'rgba(196,178,255,0.8)');
      g.addColorStop(1, 'rgba(110,86,230,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.save();
      ctx.translate(0, at[1] * 0.45);
      ctx.scale(1, 0.55);
      ctx.beginPath();
      ctx.arc(at[0], at[1], r * 0.8, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  } else {
    const glow = step === 'moon' ? '#a83a68' : null;
    for (let i = 0; i < 150; i++) { // 갈라진 진흙
      if (i % 40 === 39) yield;
      const at = spot(18);
      if (!at) continue;
      let [x, y] = at;
      const a = rng.range(0, TAU);
      const pts = [[x, y]];
      for (let k = 0; k < rng.int(3, 6); k++) { const b = a + rng.range(-0.9, 0.9); x += Math.cos(b) * 13; y += Math.sin(b) * 8; pts.push([x, y]); }
      for (const [color, w, dy, al] of [[C.bankDark, 4.6, 0, 0.9], ...(glow ? [[glow, 1.5, 0.6, 0.6]] : [[C.mudLight, 1, 2.8, 0.5]])]) {
        ctx.strokeStyle = color;
        ctx.globalAlpha = al;
        ctx.lineWidth = w;
        ctx.beginPath();
        pts.forEach(([px, py], k) => (k ? ctx.lineTo(px, py + dy) : ctx.moveTo(px, py + dy)));
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
}
