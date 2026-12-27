// v0.33 물이 덮은 자리의 모양: 땅 높이(core/tideField.js)가 level보다 낮은 곳의 테두리를 이어 Path2D 하나로 만든다.
// 칸마다 네모를 칠하면 이음매가 비치고 물가가 계단처럼 보인다. 테두리를 따라 한 줄로 이은 뒤 칸 사이를 부드럽게 휘어 잇는다.
// 창(보이는 자리 + 여유) 둘레 한 줄은 언제나 마른 땅으로 친다: 테두리가 모두 닫혀 짝수-홀수 칠하기(evenodd)로 섬이 뚫린다.
import { TIDE, WORLD } from '../core/config.js';
import { clamp } from '../core/math.js';
import { tideHeight } from '../core/tideField.js';

// 그림의 땅 높이: 맵 밖은 바다다. 가장자리에서 10~50 나가면 완전히 잠긴다
export function wpHeight(x, y) {
  const out = Math.max(-x, x - WORLD.width, -y, y - WORLD.height);
  const h = tideHeight(clamp(x, -110, WORLD.width + 110), clamp(y, -110, WORLD.height + 110));
  return out > 10 ? h - clamp((out - 10) / 40, 0, 1) * 2.2 : h;
}

export function createWaterPath() {
  let cols = 0;
  let rows = 0;
  let x0 = 0;
  let y0 = 0;
  let high = new Float32Array(0); // 창 안 격자점의 땅 높이(카메라가 창을 벗어날 때만 다시 읽는다)
  let val = new Float32Array(0);
  let linkA = new Int32Array(0);
  let linkB = new Int32Array(0);
  const cell = TIDE.cell;

  // 창을 (left, top) ~ (right, bottom)이 들어가게 잡는다. 자리가 바뀌었으면 true
  function frame(left, top, right, bottom) {
    const nx = (Math.floor(left / cell) - 2) * cell;
    const ny = (Math.floor(top / cell) - 2) * cell;
    const nc = Math.ceil((right - nx) / cell) + 3;
    const nr = Math.ceil((bottom - ny) / cell) + 3;
    if (nx === x0 && ny === y0 && nc === cols && nr === rows) return false;
    x0 = nx;
    y0 = ny;
    cols = nc;
    rows = nr;
    const n = cols * rows;
    if (high.length < n) {
      high = new Float32Array(n);
      val = new Float32Array(n);
      linkA = new Int32Array(n * 2);
      linkB = new Int32Array(n * 2);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) high[j * cols + i] = wpHeight(x0 + i * cell, y0 + j * cell);
    return true;
  }

  const link = (a, b) => {
    if (linkA[a] < 0) linkA[a] = b; else linkB[a] = b;
    if (linkA[b] < 0) linkA[b] = a; else linkB[b] = a;
  };
  const at = { x: 0, y: 0 };
  function point(edge) {
    const n = cols * rows;
    const down = edge >= n;
    const k = down ? edge - n : edge;
    const i = k % cols;
    const j = (k - i) / cols;
    const a = val[k];
    const b = val[down ? k + cols : k + 1];
    const t = a / (a - b);
    at.x = x0 + (i + (down ? 0 : t)) * cell;
    at.y = y0 + (j + (down ? t : 0)) * cell;
    return at;
  }

  // level보다 낮은 자리의 모양. sink가 있으면 테두리 점을 [x, y, …]로 담는다(물보라 · 거품이 읽는다)
  function trace(level, sink = null) {
    const path = new Path2D();
    const n = cols * rows;
    if (sink) sink.length = 0;
    let any = false;
    for (let k = 0; k < n; k++) {
      const v = high[k] - level;
      val[k] = v === 0 ? 1e-6 : v;
      if (val[k] < 0) any = true;
    }
    if (!any) return path;
    for (let i = 0; i < cols; i++) val[i] = val[(rows - 1) * cols + i] = 1;
    for (let j = 0; j < rows; j++) val[j * cols] = val[j * cols + cols - 1] = 1;
    linkA.fill(-1, 0, n * 2);
    linkB.fill(-1, 0, n * 2);
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const k = j * cols + i;
        const a = val[k] < 0;
        const b = val[k + 1] < 0;
        const c = val[k + cols + 1] < 0;
        const d = val[k + cols] < 0;
        if (a === b && b === c && c === d) continue;
        const top = k;
        const low = k + cols;
        const left = n + k;
        const right = n + k + 1;
        if (a === c && b === d) { // 마주 보는 두 귀만 젖었다: 가운데 높이로 이어질지 갈라질지 정한다
          const mid = val[k] + val[k + 1] + val[k + cols] + val[k + cols + 1] < 0;
          if (mid === a) { link(top, right); link(left, low); } else { link(top, left); link(right, low); }
          continue;
        }
        let first = -1;
        for (const [edge, cut] of [[top, a !== b], [right, b !== c], [low, d !== c], [left, a !== d]]) {
          if (!cut) continue;
          if (first < 0) first = edge; else link(first, edge);
        }
      }
    }
    for (let start = 0; start < n * 2; start++) {
      if (linkA[start] < 0) continue;
      let edge = start;
      let from = -1;
      let p = point(edge);
      let px = p.x;
      let py = p.y;
      const sx = px;
      const sy = py;
      let begun = false;
      let mx0 = 0;
      let my0 = 0;
      for (;;) {
        const next = linkA[edge] !== from ? linkA[edge] : linkB[edge];
        linkA[edge] = -1;
        if (sink) sink.push(px, py);
        const last = next < 0 || next === start || linkA[next] < 0;
        const q = last ? null : point(next);
        const qx = q ? q.x : sx;
        const qy = q ? q.y : sy;
        const mx = (px + qx) / 2;
        const my = (py + qy) / 2;
        if (begun) path.quadraticCurveTo(px, py, mx, my);
        else {
          path.moveTo(mx, my);
          mx0 = mx;
          my0 = my;
          begun = true;
        }
        if (last) break;
        from = edge;
        edge = next;
        px = qx;
        py = qy;
      }
      path.quadraticCurveTo(sx, sy, mx0, my0);
      path.closePath();
    }
    return path;
  }
  return { frame, trace };
}
