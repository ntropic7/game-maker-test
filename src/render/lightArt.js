// v0.31 빛과 불의 결(설계 docs/design/afterlight-v031-impact.md §2). 우리 공격을 그리는 바탕 조각을 여기서 굽는다.
// 전에는 우리 이펙트도 먹선을 두른 색 덩어리라 몹 · 소품과 같은 "물건 스티커"로 보였다(오너 테스트 #10 "공격 같지도 않고 정신 사납다").
// 이제 먹선은 몸이 있는 것(몹 · 보스 · 건물)만 갖고, 우리 공격은 하얀 심에서 색으로 번지는 빛이다.
// 불길 · 연기는 점마다 결을 셈해 구운 그림이다(한 번만 셈하고, 색은 표로 입힌다). 판에서는 drawImage만 한다.
import { TAU, clamp } from '../core/math.js';

const LI_N = 64; // 결 표 한 변(되풀이된다)
const liTable = (() => {
  const out = new Float32Array(LI_N * LI_N);
  let s = 20261226;
  for (let i = 0; i < out.length; i++) {
    s = (s * 16807 + 11) % 2147483647;
    out[i] = (s % 100000) / 100000;
  }
  return out;
})();
// 부드러운 결 0~1
function liNoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const x0 = ((xi % LI_N) + LI_N) % LI_N;
  const y0 = (((yi % LI_N) + LI_N) % LI_N) * LI_N;
  const x1 = (x0 + 1) % LI_N;
  const y1 = (y0 + LI_N) % (LI_N * LI_N);
  const a = liTable[y0 + x0] + (liTable[y0 + x1] - liTable[y0 + x0]) * u;
  const b = liTable[y1 + x0] + (liTable[y1 + x1] - liTable[y1 + x0]) * u;
  return a + (b - a) * v;
}
// 축을 돌려 겹친다: 그대로 겹치면 바둑판 결이 보인다
export const liFbm = (x, y) => liNoise(x, y) * 0.56 + liNoise(x * 1.52 + y * 1.38 + 7.3, y * 1.52 - x * 1.38 + 1.9) * 0.3 + liNoise(x * 3.9 - y * 1.6 + 3.1, y * 3.9 + x * 1.6 + 9.7) * 0.14;
export const liStep = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

export function liParse(color) {
  if (color[0] === '#') {
    const v = parseInt(color.length === 4 ? color.slice(1).replace(/./g, '$&$&') : color.slice(1, 7), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }
  const m = color.match(/[\d.]+/g);
  return m ? m.slice(0, 3).map(Number) : [255, 210, 120];
}
export const liRgba = (color, a) => { const [r, g, b] = liParse(color); return `rgba(${r},${g},${b},${a})`; };
export function liCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  return canvas;
}

// ── 불길 9장: 뜨거움(heat)과 진하기(alpha)를 한 번만 셈해 두고 색마다 표로 입힌다 ──
export const LI_FIRE = Object.freeze({ side: 176, r: 74.46, count: 9 });
let liFireMaps = null;
function liFireMap() {
  if (liFireMaps) return liFireMaps;
  const { side, r, count } = LI_FIRE;
  liFireMaps = [];
  for (let i = 0; i < count; i++) {
    const heat = new Uint8Array(side * side);
    const alpha = new Uint8Array(side * side);
    const u = i / (count - 1);
    const grow = 1 - (1 - u) ** 2.8;
    const outer = 0.7 + 0.36 * grow;
    const hole = -0.25 + 1.12 * u ** 0.85; // 가운데가 비어 가는 만큼(바깥 끝을 1로 본다)
    const tear = 0.2 + 0.46 * u ** 1.15; // 늦을수록 결을 따라 찢어진다
    const late = liStep(0.05, 0.5, u);
    for (let py = 0; py < side; py++) for (let px = 0; px < side; px++) {
      const x = (px + 0.5 - side / 2) / r;
      const y = (py + 0.5 - side / 2) / r;
      const d = Math.sqrt(x * x + y * y);
      if (d > 1.18 || d < 0.0001) continue;
      const dx = x / d;
      const dy = y / d;
      const lobe = liFbm(dx * 1.7 + x * 0.7 + 11, dy * 1.7 + y * 0.7 + 5);
      const t = d / (outer * (0.72 + 0.56 * lobe));
      const m = liFbm(x * 2.9 - dx * u * 2.1 + 2.3, y * 2.9 - dy * u * 2.1 + 8.1);
      const shell = 1 - liStep(0.78, 1.02, t + (m - 0.5) * 0.3);
      const open = liStep(hole - 0.26, hole + 0.2, t + (m - 0.5) * 0.55);
      let dens = shell * (1 - Math.min(1, u * 3) * (1 - open));
      dens *= liStep(tear - 0.12, tear + 0.1, m + 0.06 * (1 - u));
      if (dens <= 0.004) continue;
      const young = 1.16 - t * 0.98 + (m - 0.5) * 0.5;
      const old = 0.6 - u * 0.24 + (m - 0.5) * 1.5;
      const hot = (young + (old - young) * late) * (0.55 + 0.45 * dens);
      heat[py * side + px] = Math.round(clamp(hot, 0.02, 1) * 255);
      alpha[py * side + px] = Math.round(clamp(dens * 1.3, 0, 1) * (1 - u * 0.2) * 255);
    }
    liFireMaps.push({ heat, alpha });
  }
  return liFireMaps;
}
// 뜨거움 → 색 표. P = 다섯 색(테 · 진한 · 바탕 · 밝은 · 심지)
function liRamp(P) {
  const stops = [[0, P[1], 0.35], [0.2, P[1], 0.8], [0.42, P[2], 0.98], [0.62, P[3], 1], [0.82, P[4], 1], [1, '#ffffff', 1]].map(([at, c, a]) => [at, liParse(c), a]);
  const out = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const k = i / 255;
    let j = 0;
    while (j < stops.length - 2 && k > stops[j + 1][0]) j++;
    const [a0, c0, o0] = stops[j];
    const [a1, c1, o1] = stops[j + 1];
    const q = clamp((k - a0) / (a1 - a0), 0, 1);
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(c0[c] + (c1[c] - c0[c]) * q);
    out[i * 4 + 3] = Math.round((o0 + (o1 - o0) * q) * 255);
  }
  return out;
}
export function liFireFrames(P) {
  const { side } = LI_FIRE;
  const ramp = liRamp(P);
  return liFireMap().map(({ heat, alpha }) => {
    const canvas = liCanvas(side, side);
    const g = canvas.getContext('2d');
    const image = g.createImageData(side, side);
    const { data } = image;
    for (let i = 0; i < heat.length; i++) {
      if (!alpha[i]) continue;
      const h = heat[i] * 4;
      data[i * 4] = ramp[h];
      data[i * 4 + 1] = ramp[h + 1];
      data[i * 4 + 2] = ramp[h + 2];
      data[i * 4 + 3] = (alpha[i] * ramp[h + 3]) >> 8;
    }
    g.putImageData(image, 0, 0);
    return canvas;
  });
}

// ── 연기 6장: 부드러운 덩어리. 왼쪽 위에서 달빛을 받는다 ──
export const LI_SMOKE = 80;
let liSmokeMaps = null;
export function liSmokeFrames(light, dark) {
  const side = LI_SMOKE;
  if (!liSmokeMaps) {
    liSmokeMaps = [];
    for (let i = 0; i < 6; i++) {
      const u = i / 5;
      const map = new Float32Array(side * side * 2);
      for (let py = 0; py < side; py++) for (let px = 0; px < side; px++) {
        const x = (px + 0.5 - side / 2) / 34;
        const y = (py + 0.5 - side / 2) / 34;
        const d = Math.hypot(x, y);
        if (d > 1.16) continue;
        const n = liFbm(x * 1.7 + 4 + u * 0.5, y * 1.7 + 2 - u * 0.6);
        const body = 1 - liStep(0.46 + (n - 0.5) * 0.9, 0.96 + (n - 0.5) * 0.6, d);
        const at = (py * side + px) * 2;
        map[at] = body * liStep(u * 0.86 - 0.3, u * 0.86 + 0.18, n);
        map[at + 1] = clamp(0.62 - (x + y * 1.3) * 0.34 + (n - 0.5) * 0.7, 0, 1);
      }
      liSmokeMaps.push(map);
    }
  }
  const a = liParse(dark);
  const b = liParse(light);
  return liSmokeMaps.map(map => {
    const canvas = liCanvas(side, side);
    const g = canvas.getContext('2d');
    const image = g.createImageData(side, side);
    for (let i = 0; i < side * side; i++) {
      const dens = map[i * 2];
      if (dens <= 0.004) continue;
      const lit = map[i * 2 + 1];
      for (let c = 0; c < 3; c++) image.data[i * 4 + c] = a[c] + (b[c] - a[c]) * lit;
      image.data[i * 4 + 3] = Math.min(255, dens * 215);
    }
    g.putImageData(image, 0, 0);
    return canvas;
  });
}

// ── 충격 고리: 바깥 앞줄이 하얗고 안으로 색이 번지며 사라진다(줄을 겹치면 과녁처럼 보였다) ──
export function liRing(g, x, y, r, w, P, alpha) {
  if (alpha <= 0.02 || r <= 0.5) return;
  const far = r + Math.max(1.4, w * 0.22);
  const near = Math.max(0, r - w * 2);
  const grad = g.createRadialGradient(x, y, near, x, y, far);
  const edge = clamp((r - w * 0.16 - near) / (far - near), 0.05, 0.98);
  grad.addColorStop(0, liRgba(P[2], 0));
  grad.addColorStop(edge * 0.55, liRgba(P[2], 0.16));
  grad.addColorStop(edge * 0.86, liRgba(P[2], 0.6));
  grad.addColorStop(edge, liRgba(P[4], 1));
  grad.addColorStop(Math.min(0.995, edge + (1 - edge) * 0.5), '#ffffff');
  grad.addColorStop(1, liRgba(P[4], 0));
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha;
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, far, 0, TAU);
  if (near > 0.5) g.arc(x, y, near, TAU, 0, true);
  g.fill();
  g.globalAlpha = base;
}
// ── 휘두른 자국: a0(꼬리) → a1(머리). 꼬리는 가늘고 옅게, 머리는 굵고 하얗게 ──
export function liArc(g, x, y, r, a0, a1, w, P, alpha) {
  const n = 16;
  const turn = a1 >= a0 ? 1 : -1;
  const span = Math.min(TAU - 0.05, Math.abs(a1 - a0));
  const base = g.globalAlpha;
  const path = (from, inner, outer) => {
    g.beginPath();
    for (let i = 0; i <= n; i++) { const u = from + ((1 - from) * i) / n; const a = a0 + (a1 - a0) * u; const d = r + outer * w * u; if (i) g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); else g.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    for (let i = n; i >= 0; i--) { const u = from + ((1 - from) * i) / n; const a = a0 + (a1 - a0) * u; const d = r - inner * w * u; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    g.closePath();
    g.fill();
  };
  if (g.createConicGradient) {
    // 원뿔 결은 한 방향으로만 돈다: 거꾸로 휘두르면 표도 거꾸로 적는다
    const fan = (list) => {
      const grad = g.createConicGradient(turn > 0 ? a0 : a1, x, y);
      const k = span / TAU;
      for (const [u, color] of turn > 0 ? list : list.map(([at, c]) => [1 - at, c]).reverse()) grad.addColorStop(clamp(u * k, 0, 1), color);
      return grad;
    };
    g.globalAlpha = base * alpha;
    g.fillStyle = fan([[0, liRgba(P[2], 0)], [0.5, liRgba(P[2], 0.34)], [1, liRgba(P[2], 0.95)]]);
    path(0, 0.5, 0.5);
    g.fillStyle = fan([[0, liRgba(P[4], 0)], [0.3, liRgba(P[4], 0)], [0.8, liRgba(P[4], 0.9)], [1, '#ffffff']]);
    path(0.2, -0.08, 0.5);
  } else {
    g.fillStyle = P[2];
    for (let i = 0; i < 4; i++) { g.globalAlpha = base * alpha * 0.27; path(i * 0.2, 0.5, 0.5); }
    g.globalAlpha = base * alpha;
    g.fillStyle = P[4];
    path(0.34, -0.12, 0.5);
  }
  g.globalAlpha = base;
}

// ── 빛 덩이 한 점 ──
export function liDisc(g, x, y, r, stops) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}
// 양 끝이 뾰족하고 가운데가 굵은 빛살(가운데 = 원점)
export function liNeedle(g, len, w, color, a = 0) {
  g.save();
  g.rotate(a);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-len, 0);
  g.quadraticCurveTo(-len * 0.16, -w * 0.32, 0, -w);
  g.quadraticCurveTo(len * 0.16, -w * 0.32, len, 0);
  g.quadraticCurveTo(len * 0.16, w * 0.32, 0, w);
  g.quadraticCurveTo(-len * 0.16, w * 0.32, -len, 0);
  g.fill();
  g.restore();
}
// 한쪽 끝만 뾰족한 불티(오른쪽이 머리, 원점 = 머리)
export function liTail(g, len, w, head, tail) {
  const grad = g.createLinearGradient(-len, 0, w, 0);
  grad.addColorStop(0, liRgba(tail, 0));
  grad.addColorStop(0.55, liRgba(tail, 0.75));
  grad.addColorStop(1, head);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(-len, 0);
  g.quadraticCurveTo(-len * 0.3, -w * 0.9, 0, -w);
  g.arc(0, 0, w, -Math.PI / 2, Math.PI / 2);
  g.quadraticCurveTo(-len * 0.3, w * 0.9, -len, 0);
  g.fill();
}

// ── 빛으로 된 몸: 모양 하나를 받아 하얀 속 → 색 가장자리 → 바깥 번짐으로 굽는다 ──
// paint(g) = 흰색으로 모양을 칠한다(구멍은 뚫린 채). rim = 가장자리 색이 스며드는 폭, glow = 바깥 번짐 폭(그림 단위)
const liBodies = new Map();
export function liBody(key, w, h, px, P, paint, { rim = 7, glow = 9, core = '#ffffff', veil = 0 } = {}) {
  let out = liBodies.get(key);
  if (out) return out;
  const W = Math.ceil(w * px);
  const H = Math.ceil(h * px);
  const layer = draw => {
    const canvas = liCanvas(W, H);
    const g = canvas.getContext('2d');
    g.lineJoin = 'round';
    g.lineCap = 'round';
    draw(g);
    return canvas;
  };
  const shape = layer(g => {
    g.scale(px, px);
    g.translate(w / 2, h / 2);
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#ffffff';
    paint(g);
  });
  // 모양의 바깥(그림자를 안으로 드리우는 데 쓴다)
  const around = layer(g => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'destination-out';
    g.drawImage(shape, 0, 0);
  });
  const far = W + H + 200;
  const inner = layer(g => {
    g.drawImage(shape, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = core;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-atop';
    // 가장자리에서 안으로: 진한 색을 넓게, 바탕 색을 좁게
    for (const [color, blur, times] of [[P[3], rim * 1.5, 2], [P[2], rim * 0.8, 2]]) {
      g.shadowColor = color;
      g.shadowBlur = blur * px;
      g.shadowOffsetX = far;
      for (let i = 0; i < times; i++) g.drawImage(around, -far, 0);
    }
  });
  out = layer(g => {
    if (glow > 0) {
      g.shadowColor = P[2];
      g.shadowBlur = glow * px;
      g.shadowOffsetX = far;
      g.drawImage(shape, -far, 0);
      g.globalAlpha = 0.6;
      g.shadowBlur = glow * 0.4 * px;
      g.drawImage(shape, -far, 0);
      g.globalAlpha = 1;
      g.shadowColor = 'transparent';
      g.shadowOffsetX = 0;
    }
    if (veil > 0) { // 속을 비치게: 큰 모양이 아래의 몹을 덮지 않는다
      g.globalAlpha = 1 - veil;
      g.drawImage(inner, 0, 0);
      g.globalAlpha = 1;
    } else g.drawImage(inner, 0, 0);
  });
  liBodies.set(key, out);
  return out;
}
// 구운 빛 몸 놓기(x, y = 가운데)
export function liPut(g, canvas, x, y, w, h, a = 0, flip = false) {
  if (!a && !flip) { g.drawImage(canvas, x - w / 2, y - h / 2, w, h); return; }
  g.save();
  g.translate(x, y);
  if (a) g.rotate(a);
  if (flip) g.scale(-1, 1);
  g.drawImage(canvas, -w / 2, -h / 2, w, h);
  g.restore();
}
