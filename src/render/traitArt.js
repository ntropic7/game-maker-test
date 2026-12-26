// v0.33 속성 특기의 그림 조각(움직임 core/traits.js, 판 안에 놓는 일은 traitFx.js). 상태 없이 그린다.
// 벼락 · 불바다 · 얼음 기둥 · 독구름 · 두 번째 폭발의 심지. 회오리는 toolArt.js의 바람을 그대로 쓴다.
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { eaBake, eaFlame, eaGlow } from './emberArt.js';
import { penFigure, penOnly, penPart } from './pen.js';
import { taFleck, taPool } from './toolArt.js';
import { vxLightning, vxPalette, vxPuffFrames } from './vfxArt.js';

// 벼락 한 줄기: 하늘에서 (x, y)로. t = 떨어진 뒤 흐른 초, seed마다 꺾임이 다르다
export const TR_BOLT = 0.26;
export function trBolt(g, x, y, t, seed) {
  if (t < 0 || t >= TR_BOLT) return;
  const k = t / TR_BOLT;
  const lean = ((seed % 7) - 3) * 14;
  const was = g.globalAlpha;
  g.globalAlpha = was * (1 - k) ** 0.7;
  // 두 번 번쩍인다: 결이 한 번 바뀐다
  vxLightning(g, x + lean, y - 330, x, y, 3.4, 13 * (1 - k * 0.5), seed + (t > 0.09 ? 41 : 0), vxPalette('#ffe95c'), 2);
  g.globalAlpha = was;
}

// ── 얼음 기둥: 큰 결정 하나에 작은 결정 둘이 기대어 선다 ──
const trShardSide = (c, x, y, w, h, lean) => penPart(c, '#7fd2f7', p => {
  p.moveTo(x - w, y);
  p.lineTo(x - w * 0.82 + lean * 0.7, y - h * 0.72);
  p.lineTo(x + lean, y - h);
  p.lineTo(x + w * 0.86 + lean * 0.7, y - h * 0.64);
  p.lineTo(x + w, y);
  p.quadraticCurveTo(x, y + w * 0.5, x - w, y);
  p.closePath();
}, {
  shade: '#3b86bd', light: '#eafaff', sx: w * 0.62, sy: 1, lx: w * 0.34, ly: 1.4, line: 0.9, ink: 'rgba(22,62,96,0.85)',
  inside: g => {
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x - w * 0.1 + lean * 0.8, y - h * 0.86);
    g.lineTo(x - w * 0.22, y - h * 0.24);
    g.stroke();
  },
});
const trPillarSprite = kind => eaBake(`tr-pillar${kind}`, 84, 104, 2.4, c => {
  c.translate(0, 40);
  if (kind) c.scale(-1, 1);
  penFigure(c, () => {
    trShardSide(c, -14, 1, 9, 36, -9);
    trShardSide(c, 13, 2, 10, 45, 8);
    trShardSide(c, -1, 5, 13.5, 74, 2);
    penOnly(() => {
      c.fillStyle = 'rgba(236,251,255,0.94)';
      for (const [x, y, rx, ry] of [[-15, 6, 13, 5], [2, 9, 16, 6], [17, 6, 11, 4.4]]) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); }
    });
  }, 1.9);
});
// (x, y) = 바닥 가운데, r = 막는 반지름. t = 솟은 뒤 흐른 초, left = 깨지기까지 남은 초
export function trPillar(g, x, y, r, t, left, seed) {
  if (t < 0) return;
  const rise = t < 0.16 ? easeOutCubic(t / 0.16) * 1.14 : 1 + 0.14 * Math.exp(-(t - 0.16) * 16);
  const shake = left < 0.34 ? Math.sin(left * 90) * 1.7 : 0;
  const s = (r / 25) * (0.9 + (seed % 3) * 0.08);
  const h = 104 * s * rise;
  g.drawImage(trPillarSprite(seed % 2), x - 42 * s + shake, y - h * 0.885 + 2, 84 * s, h);
  // 깨지기 직전: 흰 금이 간다
  if (left < 0.34) {
    const was = g.globalAlpha;
    g.globalAlpha = was * (1 - left / 0.34);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(x - 5 * s, y - 58 * s);
    g.lineTo(x + 3 * s, y - 40 * s);
    g.lineTo(x - 4 * s, y - 24 * s);
    g.lineTo(x + 4 * s, y - 6 * s);
    g.stroke();
    g.globalAlpha = was;
  }
}

// ── 독구름: 감기는 결 두 겹에 노란 초록 연기가 가장자리로 부푼다. 속까지 초록으로 채우면 덤불처럼 보인다 ──
export function trCloud(g, x, y, r, t, seed, alpha) {
  if (alpha <= 0.02) return;
  const frames = vxPuffFrames('#d6ff4a');
  const was = g.globalAlpha;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + t * 0.55 + seed;
    const d = r * (0.62 + 0.08 * Math.sin(t * 2.1 + i * 2));
    const size = r * (0.8 + 0.16 * Math.sin(t * 2.6 + i * 1.4));
    g.globalAlpha = was * alpha * 0.66;
    g.drawImage(frames[i % 3], x + Math.cos(a) * d - size / 2, y - 6 + Math.sin(a) * d * 0.74 - size / 2, size, size);
  }
  g.globalAlpha = was;
  taPool(g, x, y - 6, r * 1.02, t * 1.5, seed, true, alpha);
}

// ── 불바다: 바닥이 달아오르고 불꽃이 빽빽하게 솟는다. 가장자리일수록 낮다 ──
const trEmbers = () => eaBake('tr-embers', 200, 150, 1.4, c => {
  c.scale(1, 0.74);
  const heat = c.createRadialGradient(0, 0, 8, 0, 0, 98);
  for (const [at, color] of [[0, 'rgba(255,214,110,0.95)'], [0.4, 'rgba(255,138,40,0.85)'], [0.78, 'rgba(206,64,18,0.6)'], [1, 'rgba(120,26,10,0)']]) heat.addColorStop(at, color);
  c.fillStyle = heat;
  c.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU;
    const d = 90 + Math.sin(a * 5) * 5 + Math.sin(a * 8 + 1) * 4;
    c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d);
  }
  c.fill();
});
export function trFireBed(g, x, y, r, t, seed, alpha) {
  if (alpha <= 0.02) return;
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha * (0.74 + 0.1 * Math.sin(t * 9 + seed));
  const s = r / 90;
  g.drawImage(trEmbers(), x - 100 * s, y - 75 * s, 200 * s, 150 * s);
  g.globalAlpha = was;
}
export function trFlames(g, x, y, r, t, seed, alpha) {
  if (alpha <= 0.02) return;
  eaGlow(g, '#ff7a2a', x, y - 8, r * 1.2, 0.5 * alpha);
  const n = 15;
  const list = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + seed;
    const u = Math.sqrt((i + 0.5) / n);
    list.push([x + Math.cos(a) * r * 0.82 * u, y + 6 + Math.sin(a) * r * 0.58 * u, (44 - 17 * u + (i % 3) * 5) * (r / 74), i]);
  }
  list.sort((p, q) => p[1] - q[1]);
  for (const [px, py, h, i] of list) eaFlame(g, px, py, h * (0.86 + 0.14 * Math.sin(t * 7 + i * 1.9)), t, seed + i, 0.96 * alpha);
}

// ── 두 번째 폭발의 심지: 별 조각이 가운데로 빨려 들며 밝아진다(k 0 → 1이면 터진다) ──
export function trFuse(g, x, y, r, k, t, seed) {
  const e = clamp(k, 0, 1);
  eaGlow(g, '#ff9de0', x, y, r * (0.3 + 0.4 * e), 0.35 + 0.65 * e);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + seed + e * 2.4;
    const d = r * (0.86 - 0.74 * e * e);
    taFleck(g, 'blast', x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 5 + 4 * e, t, i, 0.55 + 0.45 * e);
  }
}
