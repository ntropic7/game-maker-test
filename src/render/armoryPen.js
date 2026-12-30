// v0.36 무기고의 붓: 쇠붙이 색 셋과 먹선 · 빛 줄 · 보석을 긋는 함수. 함께 쓰는 무기(armoryArt.js)와 전용 무기(armoryHero.js)가 같은 붓을 쓴다.
import { TAU } from '../core/math.js';
import { liRgba } from './lightArt.js';

// 쇠붙이 색: ink 먹선 · lo 그늘 · mid 몸 · hi 빛 · top 날 끝 · trim 장식 셋
export const AR_METAL = Object.freeze([
  Object.freeze({ ink: '#0c1022', lo: '#252e4c', mid: '#5b6c96', hi: '#a9bbe2', top: '#f3f8ff', trim: Object.freeze(['#5a3412', '#b87a2c', '#f2cf84']) }),
  Object.freeze({ ink: '#08172c', lo: '#235083', mid: '#66a6e4', hi: '#c2e8ff', top: '#ffffff', trim: Object.freeze(['#1f4a78', '#7fd2ff', '#ffffff']) }),
  Object.freeze({ ink: '#120818', lo: '#1a1226', mid: '#3b2a52', hi: '#8a6cb4', top: '#ffe9a8', trim: Object.freeze(['#7a3f08', '#ffb52c', '#fff3b8']) }),
]);

// ── 붓 ──
export function arLin(g, x0, y0, x1, y1, ...stops) {
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((color, i) => grad.addColorStop(stops.length < 2 ? 0 : i / (stops.length - 1), color));
  return grad;
}
export function arRad(g, x, y, r, ...stops) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach((color, i) => grad.addColorStop(stops.length < 2 ? 0 : i / (stops.length - 1), color));
  return grad;
}
// 먹선을 두른 몸
export function arBody(g, draw, fill, ink, line = 4.5) {
  g.beginPath();
  draw(g);
  if (line > 0) {
    g.strokeStyle = ink;
    g.lineWidth = line * 2;
    g.stroke();
  }
  g.fillStyle = fill;
  g.fill();
}
export const arPoly = (...pts) => p => { for (let i = 0; i < pts.length; i += 2) p[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]); p.closePath(); };
export const arDot = (x, y, r) => p => { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); };
export const arOval = (x, y, rx, ry, a = 0) => p => p.ellipse(x, y, rx, ry, a, 0, TAU);
export function arLine(g, color, width, ...pts) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]);
  g.stroke();
}
// 안쪽에만 칠한다
export function arInside(g, draw, paint) {
  g.save();
  g.beginPath();
  draw(g);
  g.clip();
  paint(g);
  g.restore();
}
// 빛나는 보석 · 심지
export function arGem(g, x, y, r, E) {
  arBody(g, arDot(x, y, r), arRad(g, x - r * 0.2, y - r * 0.25, r * 1.1, '#ffffff', E[3], E[2], E[1]), E[0], 2.4);
}
// 빛 줄(홈에 흐르는 힘)
export function arGlowLine(g, E, width, ...pts) {
  arLine(g, liRgba(E[2], 0.5), width * 2.6, ...pts);
  arLine(g, E[3], width * 1.3, ...pts);
  arLine(g, '#ffffff', width * 0.6, ...pts);
}
