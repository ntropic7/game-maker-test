// 붓질(v0.30): 몹 그림을 다 그린 뒤 한 번, 몸 조각마다 둥근 명암과 붓 자국을 입힌다.
// 사람은 칠한 그림인데 몹은 색을 평평하게 채운 그림이라 한 화면에서 따로 놀았다(오너 테스트 #9 "몹 디자인들도 한번씩 봐주고").
// 먹선과 빛나는 곳(눈 · 이빨 · 용암 금)은 건드리지 않아 또렷함은 그대로다. 굽는 때에만 돌고 판에서는 쓰지 않는다.
const BR_TILE = 128;
let brTile = null;
// 같은 쪽으로 누운 붓 자국 결(-1~1)
function brGrain() {
  if (brTile) return brTile;
  const n = BR_TILE;
  brTile = new Float32Array(n * n);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 230; i++) {
    const a = -0.75 + (rnd() - 0.5) * 0.8;
    const long = 7 + rnd() * 17;
    const wide = 1.2 + rnd() * 2.6;
    const tone = (rnd() < 0.5 ? -1 : 1) * (0.35 + rnd() * 0.65);
    const x0 = rnd() * n;
    const y0 = rnd() * n;
    const c = Math.cos(a);
    const s = Math.sin(a);
    for (let t = 0; t <= long; t += 0.7) {
      const w = wide * Math.sin((t / long) * Math.PI) ** 0.6;
      for (let u = -w; u <= w; u += 0.7) {
        const x = (Math.round(x0 + c * t - s * u) + n * 4) % n;
        const y = (Math.round(y0 + s * t + c * u) + n * 4) % n;
        const k = y * n + x;
        brTile[k] += (tone - brTile[k]) * 0.34;
      }
    }
  }
  return brTile;
}

// 셈에 쓰는 칸(몸마다 새로 만들지 않고 되쓴다)
let brFar = new Float32Array(0); // 먹선 · 빈 곳까지의 거리
let brTone = new Float32Array(0); // 명암(-면 그늘, +면 빛)
let brTemp = new Float32Array(0);

// 그림(RGBA)의 명암 지도를 brTone에 채운다. s = 판 1단위가 몇 칸인가, foot = 발밑 높이(칸), size = 붓 크기
function brMap(d, w, h, s, foot, size) {
  const n = w * h;
  if (brFar.length < n) {
    brFar = new Float32Array(n);
    brTone = new Float32Array(n);
    brTemp = new Float32Array(n);
  } else {
    brFar.fill(0, 0, n);
    brTone.fill(0, 0, n);
  }
  const far = brFar;
  const tone = brTone;
  const temp = brTemp;
  // 몸이 있는 칸: 조각마다 가운데가 도톰하고 가장자리로 갈수록 기운다. 먹선은 0으로 남아 조각을 가른다
  let x0 = w;
  let x1 = 0;
  let y0 = h;
  let y1 = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1, i = y * w + 1, p = i * 4; x < w - 1; x++, i++, p += 4) {
      if (d[p + 3] < 201 || d[p] * 0.3 + d[p + 1] * 0.59 + d[p + 2] * 0.11 < 38) continue;
      far[i] = 999;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  const D = 1.414;
  for (let y = y0; y <= y1; y++) {
    for (let i = y * w + x0, end = y * w + x1; i <= end; i++) {
      if (far[i] === 0) continue;
      const a = far[i - 1] < far[i - w] ? far[i - 1] : far[i - w];
      const b = far[i - w - 1] < far[i - w + 1] ? far[i - w - 1] : far[i - w + 1];
      const v = a + 1 < b + D ? a + 1 : b + D;
      if (v < far[i]) far[i] = v;
    }
  }
  for (let y = y1; y >= y0; y--) {
    for (let i = y * w + x1, end = y * w + x0; i >= end; i--) {
      if (far[i] === 0) continue;
      const a = far[i + 1] < far[i + w] ? far[i + 1] : far[i + w];
      const b = far[i + w + 1] < far[i + w - 1] ? far[i + w + 1] : far[i + w - 1];
      const v = a + 1 < b + D ? a + 1 : b + D;
      if (v < far[i]) far[i] = v;
    }
  }
  // 고르게 두 번: 거리 값의 계단이 빗살 무늬로 비치지 않게
  for (let k = 0; k < 2; k++) {
    for (let y = y0; y <= y1; y++) {
      for (let i = y * w + x0, end = y * w + x1; i <= end; i++) temp[i] = (far[i - 1] + far[i] * 2 + far[i + 1]) * 0.25;
    }
    for (let y = y0 + 1; y < y1; y++) {
      for (let i = y * w + x0, end = y * w + x1; i <= end; i++) far[i] = (temp[i - w] + temp[i] * 2 + temp[i + w]) * 0.25;
    }
  }
  const grain = brGrain();
  const near = 1 / (6.5 * size * s); // 가장자리 명암이 닿는 깊이
  const tall = 1 / Math.max(1, foot - y0);
  const step = 2.1 / (s * size); // 결의 크기는 판 단위로 같다
  for (let y = y0; y <= y1; y++) {
    const down = (y - y0) * tall;
    const base = 0.13 - 0.31 * (down < 1 ? down : 1);
    const ty = (((y * step) | 0) % BR_TILE) * BR_TILE;
    for (let x = x0, i = y * w + x0, p = i * 4; x <= x1; x++, i++, p += 4) {
      if (far[i] === 0) continue;
      const edge = 1 - far[i] * near;
      const bevel = (far[i - 1] - far[i + 1]) * 0.275 + (far[i - w] - far[i + w]) * 0.415; // 왼쪽 위에서 빛이 든다
      const k = bevel * (0.18 + (edge > 0 ? 0.32 * edge : 0)) + base + grain[ty + (((x * step) | 0) % BR_TILE)] * 0.13;
      const r = d[p];
      const g = d[p + 1];
      const b = d[p + 2];
      tone[i] = (r > 232 || g > 232 || b > 232) && r * 0.3 + g * 0.59 + b * 0.11 > 128 ? k * 0.22 : k; // 빛나는 곳은 거의 그대로
    }
  }
}

// 몹 한 장(작은 그림): 픽셀을 바로 고친다. g = 다 그린 캔버스의 붓, scale = 판 1단위가 몇 픽셀인가, foot = 발밑 높이(픽셀)
export function brushMob(g, scale, foot, size = 1) {
  const w = g.canvas.width;
  const h = g.canvas.height;
  const image = g.getImageData(0, 0, w, h);
  const d = image.data;
  brMap(d, w, h, scale, foot, size);
  const tone = brTone;
  for (let i = 0, p = 0, n = w * h; i < n; i++, p += 4) {
    const k = tone[i];
    if (k === 0) continue;
    if (k < 0) {
      // 그늘은 보라 쪽으로 식는다
      d[p] *= 1 + k * 1.06;
      d[p + 1] *= 1 + k * 1.12;
      d[p + 2] *= 1 + k * 0.72;
    } else {
      // 빛은 노란 쪽으로 데운다. 제 색이 바래지 않게 곱하기를 섞는다(255를 넘으면 캔버스가 자른다)
      d[p] = d[p] * (1 + k * 0.62) + 74 * k;
      d[p + 1] = d[p + 1] * (1 + k * 0.6) + 62 * k;
      d[p + 2] = d[p + 2] * (1 + k * 0.48) + 34 * k;
    }
  }
  g.putImageData(image, 0, 0);
}
// 붓질을 마친 그림을 보통 캔버스로 옮긴다: 픽셀을 읽으려고 만든 캔버스는 GPU 밖에 있어 매 프레임 찍기에 느릴 수 있다
export function brushKeep(canvas) {
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  out.getContext('2d').drawImage(canvas, 0, 0);
  return out;
}

// 큰 그림(보스 한 조각은 60만 픽셀): 작게 한 번 더 그려(paint) 명암을 셈하고, 그늘은 곱하고 빛은 더해 키워 얹는다
export function brushPart(g, paint, scale, size) {
  const W = g.canvas.width;
  const H = g.canvas.height;
  const k = Math.min(1, 1.3 / scale);
  const small = document.createElement('canvas');
  const w = small.width = Math.ceil(W * k);
  const h = small.height = Math.ceil(H * k);
  const c = small.getContext('2d', { willReadFrequently: true });
  c.scale(k, k);
  paint(c);
  const image = c.getImageData(0, 0, w, h);
  const d = image.data;
  brMap(d, w, h, scale * k, h, size);
  const lit = c.createImageData(w, h);
  const l = lit.data;
  for (let i = 0, p = 0, n = w * h; i < n; i++, p += 4) {
    const t = brTone[i];
    // 세기는 투명도에만 싣는다(색까지 바꾸면 키울 때 외곽 밖으로 흰 실금이 샌다)
    d[p] = 31;
    d[p + 1] = 18;
    d[p + 2] = 102;
    d[p + 3] = t < 0 ? -306 * t : 0;
    if (t > 0) {
      l[p] = 255;
      l[p + 1] = 214;
      l[p + 2] = 135;
      l[p + 3] = 128 * t;
    }
  }
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingQuality = 'high';
  c.putImageData(image, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.drawImage(small, 0, 0, W, H);
  const other = document.createElement('canvas');
  other.width = w;
  other.height = h;
  other.getContext('2d').putImageData(lit, 0, 0);
  g.globalCompositeOperation = 'lighter';
  g.drawImage(other, 0, 0, W, H);
  g.restore();
}
