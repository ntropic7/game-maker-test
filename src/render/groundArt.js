// v0.29 땅 그림(설계 docs/art/afterlight-v029-art-direction.md §4): 과수원 마을의 풀밭 · 길 · 밭 · 등대 광장.
// 전 땅은 거의 검은 바탕에 흐린 얼룩을 겹친 것이라 어디를 봐도 같은 검정이었고, 몸 색이 묻혀 눈만 떠다녔다.
// 이제 달빛 도는 청록 풀밭에 경계가 또렷한 풀 얼룩 · 넓은 길 · 돌바닥을 깔아 "어디쯤인지"가 읽히게 한다.
// 다만 움직이지 않는 땅은 언제나 조용해야 한다: 밝기 차는 작게, 주울 것으로 보이는 금빛 · 주황 점은 두지 않는다.
// 한 번만 그려 두는 캔버스라 무거워도 되지만(시작할 때 한 번), 놓는 자리는 world.js가 정하고 여기는 칠하기만 한다.
import { TAU } from '../core/math.js';
import { createRng } from '../core/rng.js';

const GD_CALM = Object.freeze({
  grass: '#3a7270', patch: '#468379', dusk: '#306066', deep: '#28525b',
  blade: '#5c9c86', bladeLow: '#2b5a60',
  rim: '#2a5059', road: '#7a7586', roadLight: '#8d8696', roadDark: '#625e72',
  stone: Object.freeze(['#8089a2', '#8d95ac', '#747d98', '#7b8199']), stoneLight: '#b9c3d8', stoneDark: '#4c5470', grout: '#434c68',
  soil: '#4d4558', ridge: '#6d5f6c', ridgeLight: '#8b7a84',
});
let GD = GD_CALM; // 지금 칠하는 땅의 색 묶음(v0.32 단계마다 다르다: stepLook.js)
// v0.33 다른 마을의 땅(shoreGround.js)도 같은 붓을 쓴다: 색 묶음을 바꾸고 칠한 뒤, 돌려받은 옛 묶음으로 되돌린다
export function gdPalette(colors) {
  const keep = GD;
  GD = colors ? { ...GD_CALM, ...colors } : GD_CALM;
  return keep;
}

export function gdRing(rng, x, y, rx, ry, n, rough) {
  const pts = [];
  const a0 = rng.range(0, TAU);
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU;
    const k = 1 + rng.range(-rough, rough);
    pts.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
  }
  return pts;
}
// 땅에 드리우는 사물 그늘의 반폭
const GD_SHADE = Object.freeze({ tree: 40, house: 66, windmill: 62, elder: 96, pavilion: 82, stall: 48, wagon: 44, well: 34, hay: 36 });
// 점들을 부드럽게 잇는 닫힌 모양
export function gdTrace(ctx, pts, dx = 0, dy = 0) {
  const n = pts.length;
  ctx.beginPath();
  ctx.moveTo((pts[n - 1][0] + pts[0][0]) / 2 + dx, (pts[n - 1][1] + pts[0][1]) / 2 + dy);
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    ctx.quadraticCurveTo(a[0] + dx, a[1] + dy, (a[0] + b[0]) / 2 + dx, (a[1] + b[1]) / 2 + dy);
  }
  ctx.closePath();
}
export function gdCurve(path, t) {
  const u = 1 - t;
  return { x: u * u * path.from.x + 2 * u * t * path.mid.x + t * t * path.to.x, y: u * u * path.from.y + 2 * u * t * path.mid.y + t * t * path.to.y };
}
// 길 한 줄기: 폭이 일렁이는 띠
export function gdRibbon(ctx, path, half, rough, phase, drop = 0) {
  const n = 64;
  const left = [];
  const right = [];
  for (let i = 0; i <= n; i++) {
    const p = gdCurve(path, i / n);
    const q = gdCurve(path, Math.min(1, i / n + 0.01));
    const b = gdCurve(path, Math.max(0, i / n - 0.01));
    const d = Math.hypot(q.x - b.x, q.y - b.y) || 1;
    const nx = -(q.y - b.y) / d;
    const ny = (q.x - b.x) / d;
    const wl = half + rough * (Math.sin(i * 0.9 + phase) * 0.6 + Math.sin(i * 0.37 + phase * 2) * 0.7);
    const wr = half + rough * (Math.sin(i * 0.8 + phase + 2) * 0.6 + Math.sin(i * 0.31 + phase * 3) * 0.7);
    left.push([p.x + nx * wl, p.y + ny * wl + drop]);
    right.push([p.x - nx * wr, p.y - ny * wr + drop]);
  }
  gdTrace(ctx, left.concat(right.reverse()));
}
export function gdTuft(ctx, x, y, s, light, lean) {
  ctx.fillStyle = GD.bladeLow;
  ctx.beginPath();
  ctx.ellipse(x + 1, y + 0.4, 5 * s, 1.7 * s, 0, 0, TAU);
  ctx.fill();
  for (const [dx, h, w, k] of [[-3, 5.4, 1.5, -2.4], [2.6, 5.8, 1.5, 2.2], [-0.2, 8, 1.7, 0.4]]) {
    ctx.fillStyle = dx < -1 || light ? GD.blade : GD.patch;
    ctx.beginPath();
    ctx.moveTo(x + (dx - w) * s, y);
    ctx.quadraticCurveTo(x + (dx - w * 0.4) * s, y - h * 0.6 * s, x + (dx + k + lean) * s, y - h * s);
    ctx.quadraticCurveTo(x + (dx + w) * s, y - h * 0.5 * s, x + (dx + w) * s, y);
    ctx.closePath();
    ctx.fill();
  }
}
export function gdFlower(ctx, x, y, r, color) {
  ctx.strokeStyle = GD.bladeLow;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 0.4, y + r * 2.6);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    ctx.moveTo(x + Math.cos(a) * r + r * 0.72, y + Math.sin(a) * r * 0.9);
    ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.9, r * 0.72, 0, TAU);
  }
  ctx.fill();
  ctx.fillStyle = 'rgba(60,64,96,0.75)';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.42, 0, TAU);
  ctx.fill();
}
export function gdPebble(ctx, x, y, rx, ry, base = GD.stone[0]) {
  ctx.fillStyle = 'rgba(24,40,52,0.5)';
  ctx.beginPath();
  ctx.ellipse(x + rx * 0.18, y + ry * 0.4, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = GD.stoneLight;
  ctx.beginPath();
  ctx.ellipse(x - rx * 0.26, y - ry * 0.32, rx * 0.5, ry * 0.36, 0, 0, TAU);
  ctx.fill();
}
// 디딤돌: 살짝 각진 납작 돌
export function gdSlab(ctx, rng, x, y, rx, ry) {
  const pts = gdRing(rng, x, y, rx, ry, 7, 0.12);
  ctx.fillStyle = 'rgba(22,40,52,0.55)';
  gdTrace(ctx, pts, 0.8, 1.8);
  ctx.fill();
  ctx.fillStyle = GD.stoneLight;
  gdTrace(ctx, pts);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = rng.pick(GD.stone);
  gdTrace(ctx, pts, 1, 1.2);
  ctx.fill();
  ctx.restore();
}

// 등대 광장: 고리마다 엇갈린 조약돌 바닥. 빛은 왼쪽 위에서 온다(돌마다 위쪽 모서리가 밝다)
export function gdPlaza(ctx, rng, x, y, R) {
  ctx.fillStyle = GD.rim;
  gdTrace(ctx, gdRing(rng, x, y + 2, R + 9, R + 9, 40, 0.018));
  ctx.fill();
  ctx.fillStyle = GD.grout;
  ctx.beginPath();
  ctx.arc(x, y, R + 3, 0, TAU);
  ctx.fill();
  const depth = 13.6;
  for (let ring = 0, r1 = R + 2; r1 > 24; ring++) {
    const curb = ring === 0;
    const d = curb ? 9 : depth;
    const r0 = r1 - d;
    const count = Math.max(6, Math.round((TAU * (r0 + r1) * 0.5) / (curb ? 27 : 18)));
    const shift = rng.range(0, TAU);
    for (let i = 0; i < count; i++) {
      const pad = 1.1 / ((r0 + r1) * 0.5);
      const a0 = shift + ((i + rng.range(-0.08, 0.08)) / count) * TAU + pad;
      const a1 = shift + ((i + 1) / count) * TAU - pad;
      const am = (a0 + a1) / 2;
      const facing = Math.cos(am) * -0.55 + Math.sin(am) * -0.84; // 바깥 모서리가 빛을 보는 정도
      const seg = () => { ctx.beginPath(); ctx.arc(x, y, r1 - 0.8, a0, a1); ctx.arc(x, y, r0 + 0.8, a1, a0, true); ctx.closePath(); };
      ctx.fillStyle = curb ? '#99a2b8' : rng.pick(GD.stone);
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineJoin = 'round';
      seg();
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = facing > 0 ? GD.stoneLight : GD.stoneDark;
      ctx.beginPath(); ctx.arc(x, y, r1 - 1.5, a0 + pad, a1 - pad); ctx.stroke();
      ctx.strokeStyle = facing > 0 ? GD.stoneDark : GD.stoneLight;
      ctx.beginPath(); ctx.arc(x, y, r0 + 1.5, a0 + pad, a1 - pad); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    r1 = r0;
  }
  // 돌 틈에 난 풀
  for (let i = 0; i < 26; i++) {
    const a = rng.range(0, TAU);
    const r = R + rng.range(-10, 8);
    gdTuft(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, rng.range(0.7, 1), i % 2 === 0, rng.range(-1, 1));
  }
}

// 밭: 이랑과 작물. kind 0 배추, 1 밀, 2 새싹, 3 순무
function gdField(ctx, rng, field) {
  const { x, y, w, h, kind } = field;
  const edge = gdRing(rng, x + w / 2, y + h / 2, 1, 1, 26, 0.05).map(([px, py]) => {
    const dx = px - (x + w / 2);
    const dy = py - (y + h / 2);
    const k = 1 / Math.max(Math.abs(dx) / (w / 2 + 9), Math.abs(dy) / (h / 2 + 8));
    return [x + w / 2 + dx * k, y + h / 2 + dy * k];
  });
  ctx.fillStyle = GD.rim;
  gdTrace(ctx, edge, 0, 2.5);
  ctx.fill();
  ctx.fillStyle = GD.soil;
  gdTrace(ctx, edge);
  ctx.fill();
  const rows = Math.floor(h / 17);
  for (let r = 0; r <= rows; r++) {
    const ry = y + 4 + r * ((h - 6) / rows);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#3c3548';
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(x + 2, ry + 1.6); ctx.quadraticCurveTo(x + w / 2, ry + 3.4, x + w - 2, ry + 1.6); ctx.stroke();
    ctx.strokeStyle = GD.ridge;
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(x + 2, ry); ctx.quadraticCurveTo(x + w / 2, ry + 1.8, x + w - 2, ry); ctx.stroke();
    ctx.strokeStyle = GD.ridgeLight;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 2, ry - 2.2); ctx.quadraticCurveTo(x + w / 2, ry - 0.4, x + w - 2, ry - 2.2); ctx.stroke();
    for (let px = x + 7 + (r % 2) * 5; px < x + w - 4; px += kind === 1 ? 8 : 14) {
      if (rng.next() < 0.12) continue;
      const jx = px + rng.range(-1.2, 1.2);
      const jy = ry - 1;
      if (kind === 0) {
        for (const [dx, dy, rr, c] of [[0, 0.8, 5, '#2f6358'], [-1.9, -0.6, 3.3, '#5d9d80'], [1.9, -0.4, 3.3, '#4d8b74'], [0, -1.8, 2.9, '#8cc49a']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(jx + dx, jy + dy, rr, rr * 0.8, 0, 0, TAU); ctx.fill(); }
      } else if (kind === 1) {
        for (const k of [-1.8, 0, 1.8]) { ctx.strokeStyle = k === 0 ? '#c3b487' : '#93885f'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(jx + k * 0.5, jy + 1); ctx.lineTo(jx + k, jy - 7); ctx.stroke(); ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(jx + k, jy - 7); ctx.lineTo(jx + k * 1.2, jy - 9.6); ctx.stroke(); }
      } else if (kind === 2) {
        for (const s of [-1, 1]) { ctx.fillStyle = s < 0 ? '#8cc49a' : '#5d9d80'; ctx.beginPath(); ctx.ellipse(jx + s * 2.2, jy - 2.6, 2.7, 1.4, s * -0.55, 0, TAU); ctx.fill(); }
      } else {
        ctx.fillStyle = '#c9b6cc'; ctx.beginPath(); ctx.ellipse(jx, jy + 0.6, 2.9, 2.3, 0, 0, TAU); ctx.fill();
        for (const k of [-2.4, 0, 2.4]) { ctx.fillStyle = k === 0 ? '#8cc49a' : '#4d8b74'; ctx.beginPath(); ctx.ellipse(jx + k * 0.7, jy - 3.6, 1.3, 3.2, k * 0.24, 0, TAU); ctx.fill(); }
      }
    }
  }
}

// 땅 전체. plan: { width, height, margin(맵 밖으로 더 칠하는 폭), lh, paths(half = 폭 배율), spots(길마다 미리 셈한 점), houses(디딤돌을 놓을 집), fields, props,
//   yards(샛길 끝의 흙마당 { x, y, rx, ry }), stoneR(돌등 고리 반지름), plazaR }. 넓은 땅이라 조각조각 칠한다: yield마다 부르는 쪽이 쉬었다 이어 간다(world.js ready)
export function* gdPaintOrchard(ctx, plan) {
  const look = plan.look || {};
  GD = look.ground || GD_CALM;
  const { width, height, margin, lh, paths, spots, houses, fields, props, yards, stoneR, plazaR } = plan;
  const rng = createRng(290129);
  const area = (width * height) / 1.4e6; // 옛 맵(1000×1400)의 몇 배인가: 얼룩 · 풀 · 꽃 수를 그만큼 늘린다
  const inYard = (x, y, pad) => yards.some(q => ((x - q.x) / (q.rx + pad)) ** 2 + ((y - q.y) / (q.ry + pad)) ** 2 < 1);
  const nearRoad = (x, y, pad) => inYard(x, y, pad - 27) || spots.some((list, i) => { const r = pad - (1 - paths[i].half) * 11; return list.some(p => Math.abs(p.x - x) < r && Math.abs(p.y - y) < r && Math.hypot(p.x - x, p.y - y) < r); });
  const inField = (x, y, pad) => fields.some(f => x > f.x - pad && x < f.x + f.w + pad && y > f.y - pad && y < f.y + f.h + pad);
  const inPlaza = (x, y, pad) => Math.hypot(x - lh.x, y - lh.y) < plazaR + pad;

  ctx.fillStyle = GD.grass;
  ctx.fillRect(-margin, -margin, width + margin * 2, height + margin * 2);
  // 넓은 풀 얼룩: 어두운 것부터. 오른쪽 아래에 한 겹 그늘을 남겨 떼를 입힌 듯 보이게 한다
  for (const [count, color, under, lo, hi] of [[26, GD.dusk, null, 60, 150], [30, GD.patch, GD.dusk, 46, 120], [22, GD.dusk, null, 22, 52], [30, GD.patch, GD.dusk, 16, 44]]) {
    for (let i = 0; i < count * area; i++) {
      if (i % 12 === 11) yield;
      const r = rng.range(lo, hi);
      const pts = gdRing(rng, rng.range(0, width), rng.range(0, height), r, r * rng.range(0.55, 0.78), 13, 0.17);
      if (under) { ctx.fillStyle = under; gdTrace(ctx, pts, 1.6, 3); ctx.fill(); }
      ctx.fillStyle = color;
      gdTrace(ctx, pts);
      ctx.fill();
    }
  }
  // 얼룩 가장자리의 잔 얼룩(딱 끊긴 경계를 풀답게)
  for (let i = 0; i < 260 * area; i++) {
    if (i % 90 === 89) yield;
    const r = rng.range(3, 9);
    ctx.fillStyle = rng.pick([GD.patch, GD.dusk, GD.grass]);
    gdTrace(ctx, gdRing(rng, rng.range(0, width), rng.range(0, height), r, r * 0.55, 7, 0.2));
    ctx.fill();
  }

  // 길: 풀 턱(어두운 테) → 흙 → 밝은 가운데 → 바퀴 자국 → 자갈. 샛길은 풀밭에서 뚝 끊기지 않고 흙마당에서 끝난다
  const yard = (color, grow, k, rough, dy) => { for (const q of yards) { ctx.fillStyle = color; gdTrace(ctx, gdRing(rng, q.x, q.y + dy, q.rx * k + grow, q.ry * k + grow, 15, rough)); ctx.fill(); } };
  yard(GD.rim, 6, 1, 0.045, 2.5);
  paths.forEach((path, i) => { ctx.fillStyle = GD.rim; gdRibbon(ctx, path, 27 * path.half + 4, 4.5, i * 1.7 + 1, 2.5); ctx.fill(); });
  yard(GD.road, 0, 1, 0.045, 0);
  paths.forEach((path, i) => { ctx.fillStyle = GD.road; gdRibbon(ctx, path, 27 * path.half, 4, i * 1.7 + 1); ctx.fill(); });
  yard(GD.roadLight, 0, 0.72, 0.08, -2);
  paths.forEach((path, i) => { ctx.fillStyle = GD.roadLight; gdRibbon(ctx, path, 15 * path.half, 4.4 * path.half, i * 2.3 + 4, -1); ctx.fill(); });
  yield;
  ctx.lineCap = 'round';
  for (const path of paths) {
    for (const side of path.half < 1 ? [-5, 5] : [-9, 8]) {
      ctx.strokeStyle = GD.roadDark;
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.5;
      ctx.setLineDash([26, 15, 9, 20]);
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const p = gdCurve(path, i / 48);
        const q = gdCurve(path, Math.min(1, i / 48 + 0.01));
        const b = gdCurve(path, Math.max(0, i / 48 - 0.01));
        const d = Math.hypot(q.x - b.x, q.y - b.y) || 1;
        const px = p.x - ((q.y - b.y) / d) * side;
        const py = p.y + ((q.x - b.x) / d) * side;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 40; i++) {
      const p = gdCurve(path, rng.next());
      const s = rng.range(1.2, 2.9);
      gdPebble(ctx, p.x + rng.range(-24, 24) * path.half, p.y + rng.range(-20, 20) * path.half, s, s * 0.66, rng.pick(GD.stone));
    }
    yield;
  }

  for (const field of fields) { gdField(ctx, rng, field); yield; }
  // 집 앞에서 광장까지 디딤돌
  for (const house of houses) {
    const sx = house.x;
    const sy = house.y + 12;
    const a = Math.atan2(sy - lh.y, sx - lh.x);
    const ex = lh.x + Math.cos(a) * (plazaR + 12);
    const ey = lh.y + Math.sin(a) * (plazaR + 12);
    const n = Math.round(Math.hypot(ex - sx, ey - sy) / 21);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const bow = Math.sin(t * Math.PI) * 16 * (house.x < lh.x ? 1 : -1);
      gdSlab(ctx, rng, sx + (ex - sx) * t + bow + (i % 2 ? 3.4 : -3.4), sy + (ey - sy) * t, rng.range(6.4, 8.4), rng.range(4.2, 5.6));
    }
  }
  // 보스 무대 둘레: 돌등이 서는 고리의 낡은 디딤돌
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    const r = stoneR + rng.range(-3, 3);
    const x = lh.x + Math.cos(a) * r;
    const y = lh.y + Math.sin(a) * r;
    if (!nearRoad(x, y, 26)) gdSlab(ctx, rng, x, y, rng.range(5.6, 7.8), rng.range(3.8, 5.2));
  }
  yield;
  gdPlaza(ctx, rng, lh.x, lh.y, plazaR);
  yield;

  // 사물 그늘(달은 왼쪽 위): 나무 · 집 밑이 떠 보이지 않게
  let shaded = 0;
  for (const prop of props) {
    const wide = GD_SHADE[prop.kind];
    const big = wide && prop.kind !== 'tree';
    if (!wide) continue;
    if (shaded++ % 60 === 59) yield;
    const r = wide;
    const g = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r);
    g.addColorStop(0, 'rgba(14,28,44,0.5)');
    g.addColorStop(0.7, 'rgba(14,28,44,0.26)');
    g.addColorStop(1, 'rgba(14,28,44,0)');
    ctx.save();
    ctx.translate(prop.x + (big ? 14 : 11), prop.y + (big ? -2 : 1));
    ctx.scale(1, big ? 0.36 : 0.42);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // 풀 포기는 무리 지어 난다(고르게 뿌리면 잡음으로 보인다)
  for (let i = 0; i < 120 * area; i++) {
    if (i % 24 === 23) yield;
    const cx = rng.range(20, width - 20);
    const cy = rng.range(30, height - 20);
    const n = rng.int(3, 7);
    for (let j = 0; j < n; j++) {
      const x = cx + rng.range(-26, 26);
      const y = cy + rng.range(-15, 15);
      if (nearRoad(x, y, 30) || inField(x, y, 10) || inPlaza(x, y, 8)) continue;
      gdTuft(ctx, x, y, rng.range(0.75, 1.15), j % 3 === 0, rng.range(-1.2, 1.2));
    }
  }
  // 길섶의 풀
  for (const path of paths) for (let i = 0; i < 64; i++) {
    if (i === 0) yield;
    const t = rng.next();
    const p = gdCurve(path, t);
    const q = gdCurve(path, Math.min(1, t + 0.01));
    const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const side = (rng.next() < 0.5 ? -1 : 1) * (rng.range(27, 35) - (1 - path.half) * 27);
    const x = p.x - ((q.y - p.y) / d) * side;
    const y = p.y + ((q.x - p.x) / d) * side;
    if (!inPlaza(x, y, 10)) gdTuft(ctx, x, y, rng.range(0.8, 1.2), i % 3 === 0, rng.range(-1, 1));
  }
  // 꽃무리: 흰 · 연보라 · 하늘. 금빛과 주황은 주울 것의 색이라 쓰지 않는다
  for (let i = 0; i < 34 * area; i++) {
    if (i % 20 === 19) yield;
    const cx = rng.range(40, width - 40);
    const cy = rng.range(60, height - 40);
    const color = rng.pick(GD_BLOOM[plan.step] || GD_BLOOM.calm);
    for (let j = 0; j < 6; j++) {
      const x = cx + rng.range(-15, 15);
      const y = cy + rng.range(-10, 10);
      if (nearRoad(x, y, 30) || inField(x, y, 8) || inPlaza(x, y, 6)) continue;
      gdFlower(ctx, x, y, rng.range(1.3, 2), color);
    }
  }
  for (let i = 0; i < 60 * area; i++) {
    const x = rng.range(20, width - 20);
    const y = rng.range(30, height - 20);
    if (nearRoad(x, y, 30) || inField(x, y, 10) || inPlaza(x, y, 6)) continue;
    const s = rng.range(1.6, 3.8);
    gdPebble(ctx, x, y, s, s * 0.66, rng.pick(GD.stone));
  }
  yield* gdStepMarks(ctx, plan, { nearRoad, inField, inPlaza });
  if (look.wash) {
    ctx.globalAlpha = look.wash[1];
    ctx.fillStyle = look.wash[0];
    ctx.fillRect(-margin, -margin, width + margin * 2, height + margin * 2);
    ctx.globalAlpha = 1;
  }
  // 숲 그늘: 네 가장자리가 어둡게 가라앉는다
  for (const [x0, y0, x1, y1] of [[0, -30, 0, 110], [0, height + 40, 0, height - 100], [-30, 0, 90, 0], [width + 30, 0, width - 90, 0]]) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(8,22,34,0.85)');
    g.addColorStop(0.45, 'rgba(8,22,34,0.4)');
    g.addColorStop(1, 'rgba(8,22,34,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-margin, -margin, width + margin * 2, height + margin * 2);
  }
}

// ── v0.32 단계마다 땅에 놓인 것(단계 id → 그리기). 한눈에 다른 밤으로 보이게 하는 몫이고, 걷는 데는 아무 상관이 없다 ──
const GD_BLOOM = Object.freeze({
  calm: Object.freeze(['#d4dcea', '#b7a4d8', '#93b8dc', '#d3a5c4']),
  wind: Object.freeze(['#d8d3b4', '#c2b18a', '#b9bd8c']),
  star: Object.freeze(['#dcd4ff', '#a99cf0', '#8fb6f4', '#c79af0']),
  dim: Object.freeze(['#8d969e', '#79838c']),
  moon: Object.freeze(['#c99aae', '#a56a84', '#8d5a78']),
});
function* gdStepMarks(ctx, plan, { nearRoad, inField, inPlaza }) {
  const { width, height, step } = plan;
  if (!step || step === 'calm') return;
  const rng = createRng(320000 + step.length * 7919 + step.charCodeAt(0));
  const area = (width * height) / 1.4e6;
  const spot = (pad, wide = 0) => { // 길 · 밭 · 광장을 비킨 자리
    for (let i = 0; i < 12; i++) {
      const x = rng.range(50, width - 50);
      const y = rng.range(70, height - 50);
      if (!nearRoad(x, y, 27 + pad) && !inField(x, y, pad) && !inPlaza(x, y, pad + wide)) return [x, y];
    }
    return null;
  };
  if (step === 'wind') {
    // 바람에 한쪽으로 쓸린 풀 결: 길고 밝은 줄이 모두 같은 쪽으로 휜다
    ctx.lineCap = 'round';
    for (let i = 0; i < 190 * area; i++) {
      if (i % 60 === 59) yield;
      const at = spot(6);
      if (!at) continue;
      const [x, y] = at;
      const n = rng.int(3, 6);
      for (let j = 0; j < n; j++) {
        const px = x + rng.range(-34, 34);
        const py = y + rng.range(-16, 16);
        const len = rng.range(16, 40);
        ctx.strokeStyle = j % 2 ? GD.blade : GD.bladeLow;
        ctx.globalAlpha = j % 2 ? 0.5 : 0.6;
        ctx.lineWidth = rng.range(1.2, 2.4);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + len * 0.5, py - 5, px + len, py - 1);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // 쌓인 낙엽 무더기
    for (let i = 0; i < 74 * area; i++) {
      if (i % 20 === 19) yield;
      const x = rng.range(30, width - 30);
      const y = rng.range(40, height - 30);
      if (inPlaza(x, y, 4)) continue;
      const n = rng.int(7, 20);
      const w = rng.range(12, 36);
      for (let j = 0; j < n; j++) {
        const a = rng.range(0, TAU);
        const d = Math.sqrt(rng.next());
        gdLeaf(ctx, x + Math.cos(a) * d * w, y + Math.sin(a) * d * w * 0.5, rng.range(2.4, 4.2), rng.range(0, TAU), rng.pick(['#8a6238', '#a4783e', '#76512f', '#927f44', '#6f6a3a']));
      }
    }
    // 부러진 나뭇가지
    for (let i = 0; i < 12 * area; i++) {
      const at = spot(14);
      if (at) gdBranch(ctx, rng, at[0], at[1], rng.range(22, 40));
    }
  } else if (step === 'star') {
    for (let i = 0; i < 17 * area; i++) {
      if (i % 5 === 4) yield;
      const at = spot(30, 20);
      if (at) gdCrater(ctx, rng, at[0], at[1], rng.range(20, 44));
    }
    // 흩어진 별 부스러기
    for (let i = 0; i < 130 * area; i++) {
      if (i % 60 === 59) yield;
      const x = rng.range(20, width - 20);
      const y = rng.range(30, height - 20);
      if (inPlaza(x, y, 4)) continue;
      const s = rng.range(1.2, 2.6);
      ctx.fillStyle = rng.pick(['#b7adff', '#8fb2ff', '#d6c8ff']);
      ctx.globalAlpha = rng.range(0.45, 0.9);
      ctx.beginPath();
      ctx.moveTo(x, y - s * 1.7);
      ctx.lineTo(x + s * 0.6, y);
      ctx.lineTo(x, y + s * 1.7);
      ctx.lineTo(x - s * 0.6, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (step === 'dim') {
    for (let i = 0; i < 46 * area; i++) {
      if (i % 14 === 13) yield;
      const at = spot(8);
      if (at) gdCrack(ctx, rng, at[0], at[1], rng.range(26, 62), '#20282f', null);
    }
    // 잿더미
    for (let i = 0; i < 40 * area; i++) {
      const at = spot(8);
      if (!at) continue;
      const r = rng.range(10, 26);
      ctx.fillStyle = rng.pick(['#59646d', '#2f383f']);
      ctx.globalAlpha = 0.5;
      gdTrace(ctx, gdRing(rng, at[0], at[1], r, r * 0.5, 9, 0.24));
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (step === 'moon') {
    for (let i = 0; i < 40 * area; i++) {
      if (i % 12 === 11) yield;
      const at = spot(8);
      if (at) gdCrack(ctx, rng, at[0], at[1], rng.range(34, 86), '#24101c', '#a83a5c');
    }
    // 시든 덩굴
    ctx.lineCap = 'round';
    for (let i = 0; i < 70 * area; i++) {
      if (i % 30 === 29) yield;
      const at = spot(6);
      if (!at) continue;
      const [x, y] = at;
      const s = rng.range(10, 24);
      ctx.strokeStyle = rng.pick(['#2f1826', '#7a4a60']);
      ctx.lineWidth = rng.range(1.6, 3);
      ctx.beginPath();
      ctx.moveTo(x - s, y);
      ctx.bezierCurveTo(x - s * 0.4, y - s * 0.7, x + s * 0.2, y + s * 0.5, x + s, y - s * 0.24);
      ctx.moveTo(x, y - 1);
      ctx.quadraticCurveTo(x + s * 0.2, y - s * 0.6, x + s * 0.5, y - s * 0.7);
      ctx.stroke();
    }
  }
  yield;
}
function gdLeaf(ctx, x, y, s, a, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-s, 0);
  ctx.quadraticCurveTo(0, -s * 0.9, s, 0);
  ctx.quadraticCurveTo(0, s * 0.9, -s, 0);
  ctx.fill();
  ctx.restore();
}
function gdBranch(ctx, rng, x, y, s) {
  const dir = rng.next() < 0.5 ? -1 : 1;
  for (const [color, dy, w] of [['rgba(20,20,16,0.4)', 3, 5], ['#5f4a34', 0, 4.6], ['#84694a', -1.2, 1.6]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - s * dir, y + dy);
    ctx.quadraticCurveTo(x, y - 4 + dy, x + s * dir, y + 3 + dy);
    ctx.moveTo(x - s * 0.1 * dir, y - 1 + dy);
    ctx.lineTo(x + s * 0.4 * dir, y - s * 0.4 + dy);
    ctx.moveTo(x + s * 0.3 * dir, y + dy);
    ctx.lineTo(x + s * 0.7 * dir, y + s * 0.3 + dy);
    ctx.stroke();
  }
}
// 별이 떨어진 구덩이: 솟은 흙 턱 → 어두운 속 → 바닥에 남은 옅은 보랏빛
function gdCrater(ctx, rng, x, y, r) {
  const ry = r * 0.62;
  ctx.fillStyle = 'rgba(16,14,44,0.4)';
  gdTrace(ctx, gdRing(rng, x + 2, y + 5, r * 1.34, ry * 1.4, 13, 0.1));
  ctx.fill();
  ctx.fillStyle = GD.roadLight;
  gdTrace(ctx, gdRing(rng, x, y, r * 1.22, ry * 1.26, 13, 0.1));
  ctx.fill();
  ctx.fillStyle = GD.roadDark;
  gdTrace(ctx, gdRing(rng, x, y + 1, r * 1.04, ry * 1.04, 13, 0.06));
  ctx.fill();
  ctx.fillStyle = '#221f48';
  gdTrace(ctx, gdRing(rng, x, y + 2, r * 0.9, ry * 0.86, 13, 0.05));
  ctx.fill();
  const g = ctx.createRadialGradient(x, y + ry * 0.24, 0, x, y + ry * 0.24, r * 0.8);
  g.addColorStop(0, 'rgba(190,170,255,0.8)');
  g.addColorStop(0.4, 'rgba(130,104,232,0.45)');
  g.addColorStop(1, 'rgba(90,70,200,0)');
  ctx.save();
  ctx.translate(0, (y + ry * 0.24) * 0.45);
  ctx.scale(1, 0.55);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y + ry * 0.24, r * 0.8, 0, TAU);
  ctx.fill();
  ctx.restore();
  // 둘레로 튄 금
  ctx.strokeStyle = 'rgba(30,26,66,0.7)';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + rng.range(-0.3, 0.3);
    const k = rng.range(1.5, 1.95);
    ctx.moveTo(x + Math.cos(a) * r * 1.24, y + Math.sin(a) * ry * 1.28);
    ctx.lineTo(x + Math.cos(a + 0.12) * r * k, y + Math.sin(a + 0.12) * ry * k);
  }
  ctx.stroke();
}
// 갈라진 땅: 꺾이며 가는 틈. glow가 있으면 틈 속이 비친다
function gdCrack(ctx, rng, x, y, s, color, glow) {
  const a = rng.range(0, Math.PI);
  const pts = [[x, y]];
  let px = x;
  let py = y;
  const n = Math.max(3, Math.round(s / 13));
  for (let i = 0; i < n; i++) {
    const b = a + rng.range(-0.8, 0.8);
    px += Math.cos(b) * 13;
    py += Math.sin(b) * 13 * 0.62;
    pts.push([px, py]);
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const line = (c, w, dy) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    pts.forEach(([qx, qy], i) => (i ? ctx.lineTo(qx, qy + dy) : ctx.moveTo(qx, qy + dy)));
    const mid = pts[pts.length >> 1];
    ctx.moveTo(mid[0], mid[1] + dy);
    ctx.lineTo(mid[0] + Math.cos(a + 1.2) * s * 0.28, mid[1] + Math.sin(a + 1.2) * s * 0.18 + dy);
    ctx.stroke();
  };
  line(color, 5.4, 0);
  if (glow) { ctx.globalAlpha = 0.6; line(glow, 1.7, 0.6); ctx.globalAlpha = 1; }
  else { ctx.globalAlpha = 0.35; line(GD.blade, 1.1, 3.2); ctx.globalAlpha = 1; }
}

// 작은 그림의 땅(캐릭터 설명 그림): 판 안과 같은 풀밭 한 조각. w×h는 월드 단위
export function gdPaintScene(ctx, w, h, seed = 7) {
  const rng = createRng(seed);
  const keep = GD; // 마을 땅을 칠하는 도중(yield 사이)에 불릴 수 있다: 색 묶음을 돌려놓는다
  GD = GD_CALM;
  ctx.fillStyle = GD.grass;
  ctx.fillRect(0, 0, w, h);
  for (const [count, color, under, lo, hi] of [[4, GD.dusk, null, 44, 70], [5, GD.patch, GD.dusk, 34, 60], [5, GD.dusk, null, 12, 26], [8, GD.patch, GD.dusk, 9, 22]]) {
    for (let i = 0; i < count; i++) {
      const r = rng.range(lo, hi);
      const pts = gdRing(rng, rng.range(0, w), rng.range(0, h), r, r * rng.range(0.5, 0.7), 13, 0.17);
      if (under) { ctx.fillStyle = under; gdTrace(ctx, pts, 1.4, 2.6); ctx.fill(); }
      ctx.fillStyle = color;
      gdTrace(ctx, pts);
      ctx.fill();
    }
  }
  const spots = Math.round((w * h) / 1500);
  for (let i = 0; i < spots; i++) {
    const x = rng.range(4, w - 4);
    const y = rng.range(8, h - 2);
    const kind = rng.range(0, 1);
    if (kind < 0.72) gdTuft(ctx, x, y, rng.range(0.7, 1.05), rng.range(0, 1) < 0.5, rng.range(-1, 1));
    else if (kind < 0.86) gdPebble(ctx, x, y, rng.range(1.8, 3.4), rng.range(1.3, 2.2), rng.pick(GD.stone));
    else gdFlower(ctx, x, y - 4, 1.3, rng.pick(['#c9d6ff', '#e8d3ff', '#ffffff']));
  }
  GD = keep;
}
