// v0.33 갯마을 땅의 높이와 물(물때의 흐름은 tide.js, 자리 표는 shoreMap.js).
// 높이: 섬 1 이상 · 둑길 0.74~0.96(썰물의 길, 밀물에는 잠긴다) · 갯벌은 뭍에서 멀수록 낮아 0까지 · 갯골은 더 낮다. 물 높이(state.tide.level)보다 낮은 곳이 잠긴다.
// 칸(TIDE.cell)마다 미리 셈해 두고 사이는 이어 읽는다. 물때가 없는 밤(state.tide 없음)은 모든 함수가 "마른 땅"이다.
// player.js · enemies.js · line.js가 읽으므로 이 파일은 config · math · shoreMap만 읽는다(순환 금지)
import { TIDE } from './config.js';
import { clamp, distToSegment } from './math.js';
import { SHORE_CREEKS, SHORE_ISLES, SHORE_ROADS } from './shoreMap.js';

const TF_PAD = 120; // 맵 밖으로 더 셈하는 폭(그림이 테두리까지 읽는다)
let tideGrid = null;

// 섬 가장자리까지의 거리(안쪽은 음수). 섬마다 다르게 울퉁불퉁하다
export function isleEdge(isle, x, y) {
  const dx = x - isle.x;
  const dy = y - isle.y;
  const q = Math.hypot(dx / isle.rx, dy / isle.ry);
  if (q < 1e-6) return -Math.min(isle.rx, isle.ry);
  const a = Math.atan2(dy / isle.ry, dx / isle.rx);
  const w = 1 + 0.055 * Math.sin(a * 3 + isle.seed) + 0.035 * Math.sin(a * 5 - isle.seed * 2) + 0.018 * Math.sin(a * 9 + isle.seed * 3);
  return Math.hypot(dx, dy) * (1 - w / q);
}
function lineDist(points, x, y) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) best = Math.min(best, distToSegment(x, y, points[i - 1].x, points[i - 1].y, points[i].x, points[i].y));
  return best;
}
// 가장 가까운 뭍의 가장자리까지(뭍 안은 음수)
export function landEdge(x, y) {
  let best = Infinity;
  for (const isle of SHORE_ISLES) best = Math.min(best, isleEdge(isle, x, y));
  for (const road of SHORE_ROADS) best = Math.min(best, lineDist(road.points, x, y) - road.half - 3 * Math.sin(x * 0.045 + y * 0.06));
  return best;
}

function buildGrid() {
  const { cell } = TIDE;
  const cols = Math.ceil((1600 + TF_PAD * 2) / cell) + 1;
  const rows = Math.ceil((2200 + TF_PAD * 2) / cell) + 1;
  const h = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = i * cell - TF_PAD;
      const y = j * cell - TF_PAD;
      const d = landEdge(x, y);
      if (d <= 0) {
        // v0.34 둑길은 밀물에 잠긴다(섬과 섬 사이는 배로 건넌다). 섬은 그대로 마른 땅
        let isleD = Infinity;
        for (const isle of SHORE_ISLES) isleD = Math.min(isleD, isleEdge(isle, x, y));
        h[j * cols + i] = isleD <= 0 ? 1 + Math.min(1, -isleD / 60) : Math.max(0.74, 0.96 - isleD / 90);
        continue;
      }
      // 갯벌은 뭍에서 멀어질수록 낮아지고, 자잘한 물결 무늬만큼 고르지 않다
      const bumps = 0.045 * Math.sin(x * 0.031 + y * 0.012) + 0.035 * Math.sin(y * 0.043 - x * 0.021);
      let creek = 0;
      for (const run of SHORE_CREEKS) creek = Math.max(creek, clamp(1 - lineDist(run.points, x, y) / (run.half * 2.4), 0, 1));
      const slope = 1 - d / TIDE.reach + bumps * clamp(d / 60, 0, 1);
      h[j * cols + i] = clamp(slope - 0.5 * creek * creek * (3 - 2 * creek) * clamp(d / 40, 0, 1), 0.02, 0.995);
    }
  }
  // 갯벌만 두 번 고르게 편다: 갯골의 끝과 물가가 모나지 않게. 뭍(1 이상)은 그대로 두어 섬 가장자리가 물러나지 않는다
  for (let pass = 0; pass < 2; pass++) {
    const old = h.slice();
    for (let j = 1; j < rows - 1; j++) {
      for (let i = 1; i < cols - 1; i++) {
        const k = j * cols + i;
        if (old[k] >= 0.995) continue;
        let sum = 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) sum += Math.min(1, old[k + b * cols + a]);
        h[k] = clamp(sum / 9, 0.02, 0.995);
      }
    }
  }
  return { cols, rows, cell, pad: TF_PAD, h };
}
export const tideMap = () => tideGrid || (tideGrid = buildGrid());

export function tideHeight(x, y) {
  const grid = tideMap();
  const u = clamp((x + grid.pad) / grid.cell, 0, grid.cols - 1.001);
  const v = clamp((y + grid.pad) / grid.cell, 0, grid.rows - 1.001);
  const i = Math.floor(u);
  const j = Math.floor(v);
  const fu = u - i;
  const fv = v - j;
  const at = j * grid.cols + i;
  const top = grid.h[at] + (grid.h[at + 1] - grid.h[at]) * fu;
  const low = grid.h[at + grid.cols] + (grid.h[at + grid.cols + 1] - grid.h[at + grid.cols]) * fu;
  return top + (low - top) * fv;
}
export const onLand = (x, y) => tideHeight(x, y) >= 1;

// 뭍이 있는 쪽(높아지는 쪽)의 단위 방향. 뭍 위에서는 { 0, 0 }
export function towardLand(x, y, out = {}) {
  const e = TIDE.cell;
  const gx = tideHeight(x + e, y) - tideHeight(x - e, y);
  const gy = tideHeight(x, y + e) - tideHeight(x, y - e);
  const d = Math.hypot(gx, gy);
  out.x = d > 1e-5 ? gx / d : 0;
  out.y = d > 1e-5 ? gy / d : 0;
  return out;
}
// 가장 가까운 뭍 한 점(봇 · 떠밀리는 사람). 뭍 위면 그 자리
export function nearestLand(x, y, inside = 14, out = {}) {
  let best = Infinity;
  out.x = x;
  out.y = y;
  if (landEdge(x, y) <= -inside) return out;
  const look = (px, py) => {
    const d = Math.hypot(px - x, py - y);
    if (d < best) { best = d; out.x = px; out.y = py; }
  };
  for (const isle of SHORE_ISLES) {
    const dx = x - isle.x;
    const dy = y - isle.y;
    const d = Math.hypot(dx, dy) || 1;
    const edge = isleEdge(isle, x, y) + inside;
    if (edge <= 0) continue;
    look(x - (dx / d) * Math.min(edge, d), y - (dy / d) * Math.min(edge, d));
  }
  for (const road of SHORE_ROADS) {
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1];
      const b = road.points[i];
      const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
      const t = clamp(((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / l2, 0, 1);
      look(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
    }
  }
  return out;
}

// 지금 깊은 물인가. 예고 동안 갯골에 차오르는 물과 물가의 발목 물(TIDE.shallow)은 걷는 데 지장이 없다
export function wetAt(state, x, y) {
  const { tide } = state;
  return Boolean(tide) && tide.level > TIDE.warnLevel && tideHeight(x, y) < tide.level - TIDE.shallow;
}
// 걸음 배율: 물속이면 ×TIDE.player
export function tideSlowAt(state, x, y) {
  return state.tide && wetAt(state, x, y) ? TIDE.player : 1;
}
