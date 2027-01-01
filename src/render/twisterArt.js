// v0.39 회오리바람(과수원 2단계, 움직임은 core/twister.js): 흙먼지를 감아올린 깔때기.
// 우리 것(바람 속성의 하얀 회오리)과 갈리게 흙빛이고 먹선을 둘렀다. 밑동에는 붉은 테(붉은색 = 닿으면 아프다)를 stepFx.js가 깐다.
// 여덟 장을 구워 돌린다: 들쭉날쭉한 깔때기를 바람 줄기 넷이 감아 오르고, 꼭대기는 흩어져 사라진다.
import { TAU } from '../core/math.js';
import { PEN_INK } from './pen.js';

export const TW_ART = Object.freeze({ w: 168, h: 216, ox: 84, oy: 190, frames: 8 });
const TW_PX = 2;
let twCache = null;

// 높이 t(0 밑동 → 1 꼭대기)에서 깔때기의 가운데 x · y · 반지름. 허리가 바람에 휘고 위로 갈수록 크게 흔들린다
function twRing(t, ph) {
  return { x: Math.sin(ph + t * 3.4) * (2 + 13 * t) + 6 * t, y: -4 - t * 164, r: (8 + 54 * t ** 1.5) * (1 + 0.05 * Math.sin(ph * 2 + t * 13)) };
}
const TW_FLAT = 0.27;
// 깔때기의 겉모양: 왼쪽으로 올라가 오른쪽으로 내려온다. 가장자리는 바람에 찢긴 듯 들쭉날쭉하다
function twShape(g, ph, grow) {
  const n = 22;
  g.beginPath();
  for (const side of [-1, 1]) for (let i = 0; i <= n; i++) {
    const t = side < 0 ? i / n : 1 - i / n;
    const ring = twRing(t, ph);
    const tear = (Math.sin(t * 31 + ph * 2 + side) * 0.5 + Math.sin(t * 17 - ph * 3)) * (1 + 3.4 * t);
    g.lineTo(ring.x + side * (ring.r + tear * 0.7 + grow), ring.y);
  }
  g.closePath();
}
// 몸을 감아 오르는 바람 한 줄기: 앞쪽으로 도는 데만 보인다. 마디마다 겹치면 얼룩지므로 비치지 않는 색으로 긋는다
function twRibbon(g, ph, off, turns, width, color) {
  g.strokeStyle = color;
  let last = null;
  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    const ring = twRing(t, ph);
    const a = ph + off - t * turns;
    const front = Math.sin(a);
    const at = { x: ring.x + Math.cos(a) * ring.r * 0.97, y: ring.y + front * ring.r * TW_FLAT };
    if (last && front > -0.2) {
      g.lineWidth = width * (0.4 + 0.95 * t) * Math.min(1, (front + 0.2) * 2.6);
      g.beginPath();
      g.moveTo(last.x, last.y);
      g.lineTo(at.x, at.y);
      g.stroke();
    }
    last = at;
  }
}
function twPaint(g, f) {
  const ph = (f / TW_ART.frames) * TAU;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  twShape(g, ph, 2.6);
  g.fillStyle = PEN_INK;
  g.fill();
  const body = g.createLinearGradient(0, 0, 0, -172);
  body.addColorStop(0, '#6d5138');
  body.addColorStop(0.5, '#8a6c4c');
  body.addColorStop(1, '#a98f6a');
  twShape(g, ph, 0);
  g.fillStyle = body;
  g.fill();
  g.save();
  twShape(g, ph, 0);
  g.clip();
  for (let k = 0; k < 4; k++) twRibbon(g, ph, k * 1.571 + 0.42, 15, 5.6, '#5a412d');
  for (let k = 0; k < 4; k++) twRibbon(g, ph, k * 1.571, 15, 4.8, '#cdb287');
  for (let k = 0; k < 4; k++) twRibbon(g, ph, k * 1.571 - 0.15, 15, 1.9, '#fff3d8');
  // 둥근 몸: 오른쪽은 그늘, 왼쪽은 빛
  const round = g.createLinearGradient(-58, 0, 66, 0);
  round.addColorStop(0, 'rgba(255,238,200,0.22)');
  round.addColorStop(0.42, 'rgba(255,238,200,0)');
  round.addColorStop(1, 'rgba(34,18,24,0.46)');
  g.fillStyle = round;
  g.fillRect(-90, -190, 190, 200);
  g.restore();
  // 몸 밖으로 풀려 나가는 바람
  for (const [off, from, to, w] of [[0.6, 0.6, 0.98, 2.8], [3.1, 0.7, 1, 2.4], [4.9, 0.38, 0.8, 2.2]]) {
    g.strokeStyle = '#efe0bd';
    let last = null;
    for (let i = 0; i <= 30; i++) {
      const q = i / 30;
      const ring = twRing(from + (to - from) * q, ph);
      const a = ph * 2 + off + q * 3.2;
      const at = { x: ring.x + Math.cos(a) * (ring.r + 7 + 7 * q), y: ring.y + Math.sin(a) * (ring.r + 7) * TW_FLAT };
      if (last && Math.sin(a) > -0.5) {
        g.lineWidth = w * Math.sin(q * Math.PI);
        g.beginPath(); g.moveTo(last.x, last.y); g.lineTo(at.x, at.y); g.stroke();
      }
      last = at;
    }
  }
  // 꼭대기는 먼지가 되어 흩어진다
  const fade = g.createLinearGradient(0, -96, 0, -172);
  fade.addColorStop(0, 'rgba(0,0,0,0.94)');
  fade.addColorStop(0.5, 'rgba(0,0,0,0.62)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = fade;
  g.fillRect(-TW_ART.ox, -TW_ART.oy, TW_ART.w, TW_ART.h);
  g.globalCompositeOperation = 'source-over';
  // 휩쓸린 잎과 잔가지
  [['#e0a04a', 0.26, 0.4], ['#8fae4e', 0.5, 2.5], ['#d57f3e', 0.7, 4.4], ['#6b4a2c', 0.84, 1.3], ['#b9cf6a', 0.95, 3.4], ['#6b4a2c', 0.4, 5.4]].forEach(([color, t, off], k) => {
    const ring = twRing(t, ph);
    const a = ph * (k % 2 ? 1 : 2) + off;
    if (Math.sin(a) < -0.2) return;
    g.save();
    g.translate(ring.x + Math.cos(a) * (ring.r + 6), ring.y + Math.sin(a) * ring.r * TW_FLAT + 3);
    g.rotate(a * 1.5);
    g.fillStyle = color;
    g.strokeStyle = PEN_INK;
    g.lineWidth = 1.8;
    g.beginPath();
    if (k === 3 || k === 5) g.rect(-7, -1.3, 14, 2.6);
    else { g.moveTo(-6.4, 0); g.quadraticCurveTo(0, -5.4, 6.4, 0); g.quadraticCurveTo(0, 5.4, -6.4, 0); }
    g.stroke();
    g.fill();
    g.restore();
  });
  // 밑동에서 피어오르는 흙먼지
  const dust = [[-30, -3, 10, 0], [-17, 1, 12, 1.4], [18, 1, 12.5, 2.3], [31, -3, 10, 3.9], [0, 4, 13, 5.1]];
  for (const pass of [0, 1, 2]) for (const [dx, dy, r, k] of dust) {
    const puff = 1 + 0.2 * Math.sin(ph + k);
    const x = dx * (1 + 0.12 * Math.cos(ph + k));
    g.globalAlpha = pass ? 0.92 : 0.8;
    g.fillStyle = pass === 0 ? PEN_INK : pass === 1 ? '#a88d68' : 'rgba(246,230,198,0.5)';
    g.beginPath();
    if (pass < 2) g.ellipse(x, dy, r * puff + (pass ? 0 : 2), r * 0.66 * puff + (pass ? 0 : 2), 0, 0, TAU);
    else g.ellipse(x - r * 0.24, dy - r * 0.24, r * 0.56 * puff, r * 0.32 * puff, 0, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
}
export function twFrames() {
  if (twCache) return twCache;
  twCache = Array.from({ length: TW_ART.frames }, (_, f) => {
    const canvas = document.createElement('canvas');
    canvas.width = TW_ART.w * TW_PX;
    canvas.height = TW_ART.h * TW_PX;
    const g = canvas.getContext('2d');
    g.scale(TW_PX, TW_PX);
    g.translate(TW_ART.ox, TW_ART.oy);
    twPaint(g, f);
    return canvas;
  });
  return twCache;
}
