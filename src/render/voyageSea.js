// v0.35 항해하는 바다의 물과 바위. 배가 나아가는 느낌은 물이 만든다: 큰 너울 · 물결 · 반짝임을 세 장의 이음 무늬로 구워 두고
// 저마다 다른 빠르기로 흘린다(가까운 물결이 더 빨리 지나간다). 구간마다 물빛이 다르고, 넘어갈 때는 1.6초 동안 섞인다.
// 무늬는 가장자리가 이어진다. 매 프레임 하는 일은 그림 몇 장을 붙이는 것뿐이다.
import { TAU, clamp } from '../core/math.js';

export const SEA_TILE = 480; // 무늬 한 장이 덮는 바다의 크기
const SEA_PX = 1.35;
// 물빛: deep 깊은 골 · mid 바탕 · lite 너울의 등 · crest 물결 · foam 거품 · glint 달빛
export const SEA_TONES = Object.freeze({
  fleet: Object.freeze({ deep: '#154468', mid: '#1d5f88', lite: '#2f83a8', crest: '#8fd0de', foam: '#effbfc', glint: '#fff0c4' }),
  reef: Object.freeze({ deep: '#125c68', mid: '#1c8486', lite: '#44b0a2', crest: '#aeeed8', foam: '#f6fff9', glint: '#fff6cc' }),
  graves: Object.freeze({ deep: '#27483f', mid: '#386356', lite: '#558670', crest: '#b1d6b2', foam: '#eaf6e2', glint: '#e6f2c0' }),
  fog: Object.freeze({ deep: '#3b5268', mid: '#516d86', lite: '#7391a8', crest: '#c2d6e0', foam: '#f3f8fa', glint: '#ffffff' }),
  glow: Object.freeze({ deep: '#132658', mid: '#1c387f', lite: '#2d53ac', crest: '#62e6f4', foam: '#d2fcff', glint: '#8ffcff' }),
  whirl: Object.freeze({ deep: '#0f3f5e', mid: '#165878', lite: '#257c95', crest: '#80d8d6', foam: '#ecfdf8', glint: '#dffcf0' }),
  storm: Object.freeze({ deep: '#24344c', mid: '#344a66', lite: '#4d6782', crest: '#a5bacc', foam: '#f2f6f9', glint: '#dfe9f2' }),
  armada: Object.freeze({ deep: '#3a2856', mid: '#54346c', lite: '#814a7c', crest: '#ffb08a', foam: '#fff0e2', glint: '#ffd08a' }),
  dawn: Object.freeze({ deep: '#2f7fb4', mid: '#4aa4cf', lite: '#84cfe4', crest: '#dff6f4', foam: '#ffffff', glint: '#fff2c4' }),
});

export const SEA_DRIFT = 46; // 새벽에 물이 흐르는 빠르기(초당)

const seaRand = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
const seaCanvas = (size, px) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.round(size * px);
  const g = canvas.getContext('2d');
  g.scale(canvas.width / size, canvas.height / size);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  return { canvas, g };
};
// 이음새 없이: 가장자리에 걸친 것은 반대쪽에도 그린다
function seaWrap(x, y, r, draw) {
  for (const ox of [-SEA_TILE, 0, SEA_TILE]) for (const oy of [-SEA_TILE, 0, SEA_TILE]) {
    if (x + ox > -r && x + ox < SEA_TILE + r && y + oy > -r && y + oy < SEA_TILE + r) draw(x + ox, y + oy);
  }
}
// 초승달 물결 하나: 양 끝이 가늘고 가운데가 두툼하다. up = 등이 솟은 만큼
function seaCrest(g, x, y, l, h, fat, tilt = 0) {
  g.beginPath();
  g.moveTo(x - l, y + tilt * l);
  g.bezierCurveTo(x - l * 0.45, y - h + tilt * l * 0.4, x + l * 0.35, y - h - tilt * l * 0.4, x + l, y - tilt * l);
  g.bezierCurveTo(x + l * 0.3, y - h + fat - tilt * l * 0.4, x - l * 0.4, y - h + fat + tilt * l * 0.4, x - l, y + tilt * l);
  g.closePath();
}

function bakeSwell(tone) {
  const C = SEA_TONES[tone];
  const { canvas, g } = seaCanvas(SEA_TILE, SEA_PX);
  g.fillStyle = C.mid;
  g.fillRect(0, 0, SEA_TILE, SEA_TILE);
  // 깊은 골과 밝은 등이 얼룩진다
  for (let i = 0; i < 26; i++) {
    const x = seaRand(i, 1) * SEA_TILE;
    const y = seaRand(i, 2) * SEA_TILE;
    const r = 50 + seaRand(i, 3) * 90;
    seaWrap(x, y, r * 1.6, (px, py) => {
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, r);
      const color = i % 5 < 3 ? C.deep : C.lite;
      grad.addColorStop(0, color);
      grad.addColorStop(1, `${color}00`);
      g.save();
      g.translate(px, py);
      g.scale(1.6, 0.72);
      g.globalAlpha = i % 5 < 3 ? 0.62 : 0.34;
      g.fillStyle = grad;
      g.fillRect(-r, -r, r * 2, r * 2);
      g.restore();
    });
  }
  // 큰 너울: 넓은 초승달의 앞은 그늘, 등은 밝다
  for (let i = 0; i < 17; i++) {
    const x = seaRand(i, 11) * SEA_TILE;
    const y = ((i + seaRand(i, 12) * 0.9) / 17) * SEA_TILE;
    const l = 58 + seaRand(i, 13) * 74;
    const h = 11 + seaRand(i, 14) * 12;
    const tilt = (seaRand(i, 15) - 0.5) * 0.18;
    seaWrap(x, y, l + 20, (px, py) => {
      g.globalAlpha = 0.5;
      g.fillStyle = C.deep;
      seaCrest(g, px, py + h * 0.62, l * 1.04, h, h * 1.15, tilt);
      g.fill();
      g.globalAlpha = 0.42;
      g.fillStyle = C.lite;
      seaCrest(g, px, py, l, h, h * 0.72, tilt);
      g.fill();
      g.globalAlpha = 0.3;
      g.fillStyle = C.crest;
      seaCrest(g, px, py - 0.6, l * 0.86, h, h * 0.24, tilt);
      g.fill();
    });
  }
  return canvas;
}
function bakeRipples(tone, n, seed) {
  const C = SEA_TONES[tone];
  const { canvas, g } = seaCanvas(SEA_TILE, SEA_PX);
  for (let i = 0; i < n; i++) {
    const x = seaRand(i, seed + 1) * SEA_TILE;
    const y = ((i + seaRand(i, seed + 2)) / n) * SEA_TILE;
    const l = 9 + seaRand(i, seed + 3) ** 2 * 26;
    const h = 3 + l * 0.16;
    const tilt = (seaRand(i, seed + 4) - 0.5) * 0.24;
    const a = 0.35 + seaRand(i, seed + 5) * 0.5;
    seaWrap(x, y, l + 6, (px, py) => {
      g.globalAlpha = a * 0.5;
      g.fillStyle = C.deep;
      seaCrest(g, px, py + h * 0.75, l, h, h * 0.8, tilt);
      g.fill();
      g.globalAlpha = a;
      g.fillStyle = C.crest;
      seaCrest(g, px, py, l, h, h * 0.42, tilt);
      g.fill();
      if (i % 4 === 0) { // 부서지는 마루
        g.globalAlpha = a * 0.9;
        g.fillStyle = C.foam;
        seaCrest(g, px + l * 0.1, py - h * 0.12, l * 0.5, h * 0.8, h * 0.4, tilt);
        g.fill();
        for (let k = 0; k < 3; k++) {
          g.beginPath();
          g.arc(px + (seaRand(i, 60 + k) - 0.5) * l * 1.1, py + 2.4 + seaRand(i, 70 + k) * 3, 0.7 + seaRand(i, 80 + k) * 0.9, 0, TAU);
          g.fill();
        }
      }
    });
  }
  return canvas;
}
function bakeGlints(tone) {
  const C = SEA_TONES[tone];
  const { canvas, g } = seaCanvas(SEA_TILE, SEA_PX);
  g.fillStyle = C.glint;
  for (let i = 0; i < 46; i++) {
    const x = seaRand(i, 31) * SEA_TILE;
    const y = seaRand(i, 32) * SEA_TILE;
    const l = 2.4 + seaRand(i, 33) * 7;
    g.globalAlpha = 0.35 + seaRand(i, 34) * 0.65;
    seaWrap(x, y, 14, (px, py) => {
      g.beginPath();
      g.moveTo(px - l, py);
      g.quadraticCurveTo(px, py - 1.5, px + l, py);
      g.quadraticCurveTo(px, py + 1.5, px - l, py);
      g.fill();
      if (i % 6 === 0) { // 별처럼 반짝이는 것
        g.beginPath();
        for (let q = 0; q < 8; q++) { const a = (q / 8) * TAU; const r = q % 2 ? 0.8 : 4.4; g.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r * 0.9); }
        g.closePath();
        g.fill();
      }
    });
  }
  return canvas;
}

const seaTiles = new Map();
const SEA_LAYERS = Object.freeze({ swell: bakeSwell, fine: tone => bakeRipples(tone, 74, 40), wide: tone => bakeRipples(tone, 34, 140), glint: bakeGlints });
function seaTile(tone, layer) {
  const key = `${tone}|${layer}`;
  let tile = seaTiles.get(key);
  if (!tile) {
    tile = SEA_LAYERS[layer](tone);
    seaTiles.set(key, tile);
  }
  return tile;
}
// 이 구간에 쓸 무늬를 한 장 굽는다. 다 구웠으면 false
export function seaWarm(tone) {
  for (const layer of Object.keys(SEA_LAYERS)) if (!seaTiles.has(`${tone}|${layer}`)) { seaTile(tone, layer); return true; }
  return false;
}
// 지난 구간의 물은 놓아 준다(한 물빛에 7MB)
export function seaDrop(keep) {
  for (const [key, canvas] of seaTiles) if (!keep.includes(key.split('|')[0])) { canvas.width = canvas.height = 0; seaTiles.delete(key); }
}

export function createSea() {
  // 무늬를 창에 깐다. size = 한 장이 덮는 크기, (ox, oy) = 물에 붙은 자리의 어긋남
  function lay(ctx, camera, tile, size, ox, oy, alpha, blend = 'source-over') {
    if (alpha <= 0.004) return;
    const left = camera.x - camera.viewW / 2 - 8;
    const top = camera.y - camera.viewH / 2 - 8;
    const right = left + camera.viewW + 16;
    const bottom = top + camera.viewH + 16;
    const x0 = Math.floor((left - ox) / size) * size + ox;
    const y0 = Math.floor((top - oy) / size) * size + oy;
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = blend;
    for (let y = y0; y < bottom; y += size) for (let x = x0; x < right; x += size) ctx.drawImage(tile, x, y, size + 0.6, size + 0.6);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  // flow = 창이 멈춘 동안 물이 흘러온 거리. heave = 물결의 세기(폭풍 1.6)
  function draw(ctx, camera, { tone, from = null, mix = 1, flow = 0, clock = 0, heave = 1 }) {
    const pass = (name, a) => {
      lay(ctx, camera, seaTile(name, 'swell'), SEA_TILE, Math.sin(clock * 0.23) * 10, flow, a);
      lay(ctx, camera, seaTile(name, 'wide'), SEA_TILE * 1.3, Math.sin(clock * 0.5) * 16 * heave, flow + clock * 9 * heave, a * Math.min(1, 0.6 * heave));
      lay(ctx, camera, seaTile(name, 'fine'), SEA_TILE, 90 + Math.sin(clock * 0.8 + 2) * 9, flow + clock * 17 * heave + Math.sin(clock * 1.3) * 3, a * 0.85);
      const twinkle = 0.45 + 0.3 * Math.sin(clock * 2.1);
      lay(ctx, camera, seaTile(name, 'glint'), SEA_TILE * 0.9, Math.sin(clock * 0.7) * 6, flow + clock * 6, a * twinkle, 'screen');
      lay(ctx, camera, seaTile(name, 'glint'), SEA_TILE * 1.15, 130 - Math.sin(clock * 0.6) * 8, 210 + flow + clock * 12, a * (0.9 - twinkle), 'screen');
    };
    if (from && mix < 1) pass(from, 1);
    pass(tone, from ? clamp(mix, 0, 1) : 1);
  }
  return { draw };
}

// ── 바위 ── 바닷물에 깎인 검은 바위. 뒤쪽 거품은 바위에 가리고 앞쪽 거품만 밑동을 덮는다
const seaRocks = new Map();
function seaFoamLine(g, foot, k, from, to, color, width, alpha, dash) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.globalAlpha = alpha;
  if (dash) g.setLineDash(dash);
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = from + ((to - from) * i) / 40;
    const [x, y] = seaFootAt(foot, a, k);
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 1;
}
// 밑동 둘레의 한 점(각도 → 꼭짓점 사이를 둥글게 잇는다)
function seaFootAt(foot, a, k) {
  const n = foot.length;
  const q = ((((a - foot.turn) / TAU) % 1) + 1) % 1 * n;
  const i = Math.floor(q);
  const f = q - i;
  const e = f * f * (3 - 2 * f);
  const [x0, y0] = foot[i % n];
  const [x1, y1] = foot[(i + 1) % n];
  return [(x0 + (x1 - x0) * e) * k, (y0 + (y1 - y0) * e) * k + 2];
}
// 봉우리의 짜임 다섯: 뾰족한 바위산 · 낮은 너럭바위 · 솔이 선 섬 · 두 뿔 · 부러진 돛대가 박힌 바위. 줄지어 놓아도 같은 나무처럼 보이지 않게
const seaPeaks = (kind, fort) => (fort ? [{ x: 0, y: 0, w: 47, h: 26, flat: 0.82 }] : [
  [{ x: -9, y: -13, w: 27, h: 60, flat: 0.16 }, { x: 19, y: -5, w: 23, h: 37, flat: 0.22 }, { x: -22, y: 1, w: 24, h: 26, flat: 0.3 }, { x: 6, y: 11, w: 30, h: 19, flat: 0.42 }],
  [{ x: 15, y: -9, w: 29, h: 26, flat: 0.46 }, { x: -19, y: -3, w: 27, h: 19, flat: 0.52 }, { x: 3, y: 11, w: 31, h: 13, flat: 0.6 }],
  [{ x: 2, y: -2, w: 43, h: 27, flat: 0.74, green: true }, { x: -24, y: 11, w: 19, h: 12, flat: 0.5 }, { x: 22, y: 13, w: 17, h: 9, flat: 0.55 }],
  [{ x: -19, y: -7, w: 23, h: 52, flat: 0.12 }, { x: 19, y: -3, w: 24, h: 40, flat: 0.15 }, { x: 0, y: 10, w: 31, h: 16, flat: 0.45 }],
  [{ x: -14, y: -8, w: 28, h: 22, flat: 0.42 }, { x: 20, y: 0, w: 22, h: 30, flat: 0.26 }, { x: -2, y: 12, w: 28, h: 12, flat: 0.55 }],
][kind]);
// 솔 한 그루: 둥글게 뭉친 잎 세 덩이와 휜 줄기
function seaPine(g, x, y, s) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.lineCap = 'round';
  for (const [w, color] of [[5.4, '#140f20'], [2.8, '#7a4a30']]) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-4, -12, 3, -24); g.stroke();
  }
  const tufts = [[-9, -21, 10, 6.4], [9, -27, 11, 7], [0, -36, 10.5, 7]];
  for (const [a, b, rx, ry] of tufts) { g.fillStyle = '#140f20'; g.beginPath(); g.ellipse(a, b, rx + 1.9, ry + 1.9, 0, 0, TAU); g.fill(); }
  for (const [a, b, rx, ry] of tufts) {
    g.fillStyle = '#2f6b57'; g.beginPath(); g.ellipse(a, b, rx, ry, 0, 0, TAU); g.fill();
    g.fillStyle = '#5fa57a'; g.beginPath(); g.ellipse(a - 2, b - 1.9, rx * 0.66, ry * 0.5, -0.1, 0, TAU); g.fill();
  }
  g.restore();
}
// 바위에 박힌 부러진 돛대와 찢긴 천
function seaStuckMast(g, x, y) {
  g.save();
  g.translate(x, y);
  g.rotate(0.34);
  g.lineCap = 'round';
  for (const [w, color] of [[8, '#140f20'], [4.8, '#8a5a3a']]) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath(); g.moveTo(0, 6); g.lineTo(0, -46); g.moveTo(-15, -30); g.lineTo(15, -33); g.stroke();
  }
  g.beginPath(); g.moveTo(-14, -30); g.quadraticCurveTo(-8, -14, -15, -6); g.lineTo(-7, -11); g.lineTo(-2, -3); g.quadraticCurveTo(2, -14, 14, -32); g.closePath();
  g.fillStyle = '#c9b79a'; g.strokeStyle = '#140f20'; g.lineWidth = 2.6; g.stroke(); g.fill();
  g.restore();
}
// layer: 'foot' 물속 밑동과 둘레의 거품(모든 바위의 밑동을 먼저 깔아 한 섬으로 이어진다) · 'top' 봉우리와 앞쪽 거품
export function seaRock(seed, tone = 'fleet', fort = false, layer = 'top') {
  const kind = seed % 5;
  const key = `${kind}|${tone}|${fort ? 1 : 0}|${layer}`;
  let canvas = seaRocks.get(key);
  if (canvas) return canvas;
  const made = seaCanvas(160, 2);
  canvas = made.canvas;
  const { g } = made;
  g.translate(80, 100);
  const C = SEA_TONES[tone] || SEA_TONES.fleet;
  const n = 11;
  const foot = [];
  foot.turn = kind * 0.7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + foot.turn;
    const r = 50 * (0.84 + seaRand(i + kind * 17, 3) * 0.26);
    foot.push([Math.cos(a) * r, Math.sin(a) * r * 0.72]);
  }
  const poly = pts => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  if (layer === 'foot') {
    g.save();
    g.translate(0, 8);
    g.scale(1.24, 1.24);
    poly(foot);
    g.fillStyle = C.deep;
    g.globalAlpha = 0.62;
    g.fill();
    g.restore();
    seaFoamLine(g, foot, 1.08, 0, TAU, C.foam, 7, 0.34);
    seaFoamLine(g, foot, 1.05, 0, TAU, C.foam, 3, 0.95);
    seaFoamLine(g, foot, 1.22, 0.3, TAU - 0.2, C.foam, 1.8, 0.6, [17, 10, 6, 13]);
    seaRocks.set(key, canvas);
    return canvas;
  }
  g.lineJoin = 'round';
  // 봉우리들: 뒤에서 앞으로 겹쳐 쌓는다. 저마다 왼쪽은 달빛, 오른쪽은 그늘
  const peaks = seaPeaks(kind, fort);
  const line = '#140f20';
  peaks.forEach((p, m) => {
    const q = 9;
    const base = [];
    const top = [];
    for (let i = 0; i < q; i++) {
      const a = (i / q) * TAU + m * 1.3 + kind;
      const r = p.w * (0.86 + seaRand(i + m * 13, kind + 3) * 0.24);
      base.push([p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.62]);
      const t = p.flat * (0.8 + seaRand(i + m * 7, kind + 5) * 0.4);
      top.push([p.x + Math.cos(a) * r * t + (fort ? 0 : (seaRand(m, kind + 40) - 0.5) * 9), p.y + Math.sin(a) * r * 0.62 * t - p.h * (0.93 + seaRand(i + m, kind + 8) * 0.12)]);
    }
    // 테두리는 몸보다 한 겹 넓게 먼저
    g.strokeStyle = line;
    g.fillStyle = line;
    g.lineWidth = 4.6;
    for (let i = 0; i < q; i++) { const j = (i + 1) % q; poly([base[i], base[j], top[j], top[i]]); g.fill(); g.stroke(); }
    poly(top);
    g.fill();
    g.stroke();
    const faces = Array.from({ length: q }, (_, i) => ({ i, j: (i + 1) % q })).sort((f, h) => (base[f.i][1] + base[f.j][1]) - (base[h.i][1] + base[h.j][1]));
    for (const { i, j } of faces) {
      const nx = (base[i][0] + base[j][0]) / 2 - p.x;
      const ny = (base[i][1] + base[j][1]) / 2 - p.y;
      const lit = clamp(0.52 - (nx / p.w) * 0.62 - (ny / p.w) * 0.2, 0, 1);
      const face = lit > 0.74 ? '#9d98ab' : lit > 0.48 ? '#757087' : lit > 0.24 ? '#524c66' : '#3a354c';
      poly([base[i], base[j], top[j], top[i]]);
      g.fillStyle = face;
      g.fill();
      g.strokeStyle = face;
      g.lineWidth = 0.8;
      g.stroke();
      // 결: 면을 따라 내려오는 금
      g.strokeStyle = 'rgba(20,14,32,0.4)';
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(...top[i]);
      g.lineTo(base[i][0], base[i][1]);
      g.stroke();
      const c = 0.35 + seaRand(i + m * 5, kind + 50) * 0.3;
      g.beginPath();
      g.moveTo(top[i][0] + (base[i][0] - top[i][0]) * c, top[i][1] + (base[i][1] - top[i][1]) * c);
      g.lineTo(top[j][0] + (base[j][0] - top[j][0]) * (c + 0.12), top[j][1] + (base[j][1] - top[j][1]) * (c + 0.12));
      g.globalAlpha = 0.6;
      g.stroke();
      g.globalAlpha = 1;
    }
    poly(top);
    g.fillStyle = '#c9c4d0';
    g.fill();
    g.strokeStyle = 'rgba(20,14,32,0.45)';
    g.lineWidth = 1.2;
    g.stroke();
    if (fort || p.green) {
      g.save();
      g.clip();
      for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#8fa873' : '#7a9364'; g.beginPath(); g.ellipse(p.x - 40 + seaRand(i, 21) * 80, p.y - p.h - 16 + seaRand(i, 22) * 34, 7 + seaRand(i, 23) * 7, 4, 0, 0, TAU); g.fill(); }
      g.restore();
    }
  });
  if (!fort && kind === 2) { seaPine(g, -13, -30, 0.86); seaPine(g, 17, -29, 1.06); seaPine(g, 2, -21, 0.72); }
  if (!fort && kind === 4) seaStuckMast(g, -12, -20);
  // 젖은 밑단과 앞쪽 거품: 물이 바위를 핥는다
  g.save();
  g.globalCompositeOperation = 'source-atop';
  const wet = g.createLinearGradient(0, 8, 0, 34);
  wet.addColorStop(0, 'rgba(14,16,34,0)');
  wet.addColorStop(1, 'rgba(14,16,34,0.42)');
  g.fillStyle = wet;
  g.fillRect(-80, 8, 160, 40);
  g.restore();
  g.fillStyle = C.foam;
  for (let i = 0; i < 26; i++) {
    const a = 0.12 + (i / 25) * (Math.PI - 0.24);
    const [x, y] = seaFootAt(foot, a, 0.99 + seaRand(i, kind + 60) * 0.05);
    g.globalAlpha = 0.85;
    g.beginPath();
    g.ellipse(x, y - 1.5, 3.2 + seaRand(i, kind + 61) * 3.4, 1.9 + seaRand(i, kind + 62) * 2, 0, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
  seaRocks.set(key, canvas);
  return canvas;
}
// 바위 한 덩이를 (x, y)에. r = 몸 반지름(그림은 반지름 50짜리). 밑동(drawSeaRockFoot)을 모두 깐 다음 봉우리를 그린다
export function drawSeaRockFoot(ctx, x, y, r, seed, tone, clock, fort = false) {
  const k = r / 50;
  const breath = 1 + Math.sin(clock * 1.6 + seed) * 0.022;
  ctx.drawImage(seaRock(seed, tone, fort, 'foot'), x - 80 * k * breath, y - 100 * k, 160 * k * breath, 160 * k);
}
export function drawSeaRock(ctx, x, y, r, seed, tone, fort = false) {
  const k = r / 50;
  ctx.drawImage(seaRock(seed, tone, fort, 'top'), x - 80 * k, y - 100 * k, 160 * k, 160 * k);
}

// ── 소용돌이 ── 두 겹의 나선을 서로 다른 빠르기로 돌린다
let seaWhirlArt = null;
function seaWhirl() {
  if (seaWhirlArt) return seaWhirlArt;
  const out = [];
  for (const [arms, wide, color, alpha] of [[5, 15, '#0a2a44', 0.75], [4, 5.5, '#e2fbf6', 0.85]]) {
    const { canvas, g } = seaCanvas(360, 1.5);
    g.translate(180, 180);
    for (let a = 0; a < arms; a++) {
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const q = i / 40;
        const r = 172 * (1 - q) ** 1.15 + 5;
        const at = (a / arms) * TAU + q * 5.2;
        pts.push([Math.cos(at) * r, Math.sin(at) * r, q]);
      }
      g.strokeStyle = color;
      for (let i = 1; i < pts.length; i++) {
        const { 2: q } = pts[i];
        g.globalAlpha = alpha * Math.min(1, q * 5) * (color[1] === 'e' && (i + a * 3) % 9 === 0 ? 0.3 : 1);
        g.lineWidth = wide * (0.35 + 0.65 * Math.sin(Math.min(1, q * 1.25) * Math.PI));
        g.beginPath();
        g.moveTo(pts[i - 1][0], pts[i - 1][1]);
        g.lineTo(pts[i][0], pts[i][1]);
        g.stroke();
      }
    }
    out.push(canvas);
  }
  const { canvas, g } = seaCanvas(360, 0.8);
  const grad = g.createRadialGradient(180, 180, 6, 180, 180, 172);
  grad.addColorStop(0, 'rgba(2,8,20,0.96)');
  grad.addColorStop(0.2, 'rgba(4,18,36,0.86)');
  grad.addColorStop(0.62, 'rgba(8,38,62,0.5)');
  grad.addColorStop(1, 'rgba(10,46,72,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 360, 360);
  out.push(canvas);
  seaWhirlArt = out;
  return out;
}
export function drawSeaWhirl(ctx, x, y, r, clock, alpha = 1) {
  const [dark, light, pit] = seaWhirl();
  const k = r / 172;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k * 0.8);
  ctx.globalAlpha = alpha;
  ctx.drawImage(pit, -180, -180, 360, 360);
  ctx.rotate(-clock * 1.5);
  ctx.drawImage(dark, -180, -180, 360, 360);
  ctx.rotate(-clock * 0.7);
  ctx.drawImage(light, -180, -180, 360, 360);
  ctx.restore();
}

// ── 물자국 ── 배의 둘레와 뒤에 남는 거품 한 장(뱃머리가 위). 비스듬한 물결이 깃처럼 줄지어 벌어지고 가운데는 부글거린다
let seaWakeArt = null;
export function seaWake() {
  if (seaWakeArt) return seaWakeArt;
  const { canvas, g } = seaCanvas(260, 1.5);
  g.translate(130, 78);
  // 뒤로 흐려지는 밝은 물길: 부드러운 덩이를 겹쳐 가장자리가 보이지 않게 한다
  for (let i = 0; i < 15; i++) {
    const q = i / 14;
    const r = 17 + q * 27;
    const y = 30 + q * 128;
    const blob = g.createRadialGradient(0, y, 0, 0, y, r);
    blob.addColorStop(0, `rgba(236,252,252,${0.15 * (1 - q) ** 1.1})`);
    blob.addColorStop(1, 'rgba(236,252,252,0)');
    g.fillStyle = blob;
    g.fillRect(-r, y - r, r * 2, r * 2);
  }
  for (const side of [-1, 1]) {
    // 뱃머리에서 갈라져 배 옆을 감싸는 물마루
    for (const [w, a] of [[9, 0.24], [4.2, 0.9]]) {
      g.strokeStyle = '#f2fdfd';
      g.lineWidth = w;
      g.globalAlpha = a;
      g.beginPath();
      g.moveTo(side * 2, -54);
      g.bezierCurveTo(side * 16, -44, side * 23, -24, side * 27, 2);
      g.stroke();
    }
    // 깃 물결: 뒤로 갈수록 벌어지고 옅어진다
    for (let i = 0; i < 11; i++) {
      const q = i / 11;
      const x = side * (25 + q * 58);
      const y = -6 + q * 150;
      const l = 13 + q * 15;
      g.save();
      g.translate(x, y);
      g.rotate(side * (0.62 + q * 0.2));
      g.globalAlpha = 0.85 * (1 - q) ** 1.25;
      g.fillStyle = '#f2fdfd';
      g.beginPath();
      g.moveTo(-l, 0);
      g.quadraticCurveTo(0, -l * 0.34, l, 0);
      g.quadraticCurveTo(0, -l * 0.34 + 5.4 * (1 - q * 0.5), -l, 0);
      g.fill();
      g.restore();
    }
  }
  for (let i = 0; i < 84; i++) {
    const q = seaRand(i, 1) ** 1.2;
    g.globalAlpha = 0.72 * (1 - q) * (0.35 + seaRand(i, 5) * 0.65);
    g.fillStyle = '#f2fdfd';
    g.beginPath();
    g.ellipse((seaRand(i, 2) - 0.5) * (24 + q * 40), 38 + q * 126, 2 + seaRand(i, 3) * 5.4, 1.5 + seaRand(i, 4) * 3.6, 0, 0, TAU);
    g.fill();
  }
  seaWakeArt = canvas;
  return canvas;
}
// 배 밑에 깐다. half · long = 배의 반폭 · 반길이
export function drawSeaWake(ctx, x, y, turn, half, long, alpha) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.8);
  ctx.rotate(turn);
  ctx.scale(half / 21, long / 50);
  ctx.globalAlpha = alpha;
  ctx.drawImage(seaWake(), -130, -78, 260, 260);
  ctx.restore();
}
