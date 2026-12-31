// v0.28 새 무기 열 가지와 속성 여섯의 그림 조각(움직임은 core/tools.js · elements.js, 판 안에 놓는 일은 toolFx.js, 카드 속 작은 그림은 ui/kitDemo.js).
// 진화한 무기는 같은 조각에 속성 색 빛과 그 속성의 조각(번개 · 불꽃 · 눈 · 방울 · 바람 · 별)이 붙는다: 멀리서도 무엇과 합쳤는지 보여야 한다.
// 적의 공격 예고는 빨강이라 여기서는 빨강을 쓰지 않는다. 이 파일은 상태를 바꾸지 않는다.
import { TAU } from '../core/math.js';
import { eaBake, eaPut, eaGlow, eaFlame } from './emberArt.js';
import { KIT_ELEMENT_BY_ID, fusedEl, isAwake } from '../core/kit.js';
import { vxAwake } from './vfxArt.js';
import { penDot, penFigure, penLine, penOnly, penPart } from './pen.js';

export const taColor = el => (el ? KIT_ELEMENT_BY_ID[el].color : null);
// 진화한 무기의 빛. 각성하면 속이 금빛으로 바뀐다(vfxArt.js). 진화하지 않았으면 null
export function taTint(state, weapon) {
  const el = fusedEl(state, weapon);
  return el && isAwake(state, weapon) ? vxAwake(taColor(el)) : taColor(el);
}

// ── 속성 조각 하나(지름 약 2s) ──
export function taFleck(g, el, x, y, s, t, seed = 0, alpha = 1) {
  if (alpha <= 0.03 || s <= 0.4) return;
  if (el === 'flame') {
    eaFlame(g, x, y + s, s * 2.5, t, seed, alpha);
    return;
  }
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (el === 'thunder') {
    // 마디마다 모양이 바뀌는 번개 한 가닥
    const step = Math.floor(t * 14 + seed * 3);
    const j = i => Math.sin(step * 12.9 + i * 78.2 + seed * 5) * s * 0.55;
    g.rotate(seed * 1.7);
    g.beginPath();
    g.moveTo(-s, j(1));
    g.lineTo(-s * 0.35, j(2));
    g.lineTo(s * 0.3, j(3));
    g.lineTo(s, j(4));
    g.strokeStyle = '#ffd42a';
    g.lineWidth = Math.max(1.4, s * 0.5);
    g.stroke();
    g.strokeStyle = '#fffde8';
    g.lineWidth = Math.max(0.7, s * 0.2);
    g.stroke();
  } else if (el === 'frost') {
    g.rotate(t * 0.8 + seed);
    g.strokeStyle = '#4aa6dc';
    g.lineWidth = Math.max(1.3, s * 0.46);
    for (let pass = 0; pass < 2; pass++) {
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        g.moveTo(Math.cos(a) * s, Math.sin(a) * s);
        g.lineTo(-Math.cos(a) * s, -Math.sin(a) * s);
      }
      g.stroke();
      g.strokeStyle = '#f4fdff';
      g.lineWidth = Math.max(0.7, s * 0.2);
    }
  } else if (el === 'venom') {
    const r = s * (0.72 + 0.16 * Math.sin(t * 7 + seed * 4));
    g.fillStyle = 'rgba(150,224,60,0.88)';
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fill();
    g.strokeStyle = '#3c6a12';
    g.lineWidth = Math.max(0.8, s * 0.18);
    g.stroke();
    g.fillStyle = 'rgba(250,255,220,0.95)';
    g.beginPath();
    g.arc(-r * 0.32, -r * 0.36, r * 0.24, 0, TAU);
    g.fill();
  } else if (el === 'gust') {
    g.rotate(seed * 2.1 + t * 5);
    g.strokeStyle = 'rgba(214,255,240,0.95)';
    g.lineWidth = Math.max(1, s * 0.26);
    g.beginPath();
    g.arc(0, 0, s * 0.9, 0.2, 2.6);
    g.moveTo(s * 0.1, 0);
    g.arc(0, 0, s * 0.45, 3.4, 5.6);
    g.stroke();
  } else {
    // 폭발: 반짝이는 네 갈래 별
    const r = s * (0.8 + 0.35 * Math.sin(t * 11 + seed * 6));
    g.rotate(seed + t * 1.5);
    g.fillStyle = '#ff8ad6';
    for (let pass = 0; pass < 2; pass++) {
      const q = pass ? r * 0.56 : r * 1.15;
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const d = i % 2 ? q * 0.36 : q;
        if (i) g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        else g.moveTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      g.closePath();
      g.fill();
      g.fillStyle = '#fffafd';
    }
  }
  g.restore();
}

// ───────── 속성 ─────────
// 꺾인 번개(점들을 차례로 잇는다). k = 0~1(사라지는 정도)
export function taZap(g, points, k, seed, wide = 1) {
  if (points.length < 2 || k >= 1) return;
  const fade = (1 - k) ** 0.8;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  let n = seed;
  const rnd = () => {
    n = (n * 16807 + 11) % 2147483647;
    return (n % 1000) / 1000 - 0.5;
  };
  for (let i = 0; i < points.length - 1; i++) {
    const p = points[i];
    const q = points[i + 1];
    const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const steps = Math.max(2, Math.round(d / 17));
    g.moveTo(p.x, p.y);
    for (let j = 1; j <= steps; j++) {
      const m = j / steps;
      const off = j === steps ? 0 : rnd() * 19;
      g.lineTo(p.x + (q.x - p.x) * m - ((q.y - p.y) / d) * off, p.y + (q.y - p.y) * m + ((q.x - p.x) / d) * off);
    }
  }
  g.globalAlpha *= fade;
  // 어두운 테 → 진한 노랑 → 밝은 심(더하기 합성을 쓰지 않아 여러 가닥이 겹쳐도 가닥이 남는다)
  for (const [w, color] of [[7.4, 'rgba(98,44,10,0.55)'], [4.8, '#ffc928'], [2, '#fffbd8']]) {
    g.strokeStyle = color;
    g.lineWidth = w * wide;
    g.stroke();
  }
  g.restore();
}
// 독 웅덩이 · 독 구름(kind 'pool' | 'cloud')
// v0.30: 속까지 초록으로 채우면 풀밭이나 덤불처럼 보였다. 속은 어둡고 테가 빛나는 웅덩이, 구름은 감기는 결만 남긴다
const taPoolSprite = cloud => eaBake(cloud ? 'ta-cloud' : 'ta-pool', 128, 128, 1.6, c => {
  if (cloud) {
    const body = c.createRadialGradient(0, 0, 6, 0, 0, 50);
    body.addColorStop(0, 'rgba(206,255,96,0.34)');
    body.addColorStop(0.7, 'rgba(168,240,60,0.2)');
    body.addColorStop(1, 'rgba(168,240,60,0)');
    c.fillStyle = body;
    c.fillRect(-52, -52, 104, 104);
    for (const [r, from, span, w, color] of [[15, 0.4, 3.4, 5, 'rgba(238,255,170,0.85)'], [27, 2.6, 2.8, 5, 'rgba(214,255,110,0.75)'], [39, 5, 2.4, 5, 'rgba(196,250,90,0.62)'], [40, 1.6, 1.7, 4, 'rgba(196,250,90,0.5)']]) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(0, 0, r, from, from + span);
      c.arc(Math.cos(from) * w, Math.sin(from) * w, r - w * 0.5, from + span, from, true);
      c.fill();
    }
    return;
  }
  const goo = (k, dy = 0) => {
    c.beginPath();
    for (let i = 0; i <= 44; i++) {
      const a = (i / 44) * TAU;
      const d = (50 + Math.sin(a * 5) * 4.4 + Math.sin(a * 3 + 1) * 3.6) * k;
      if (i) c.lineTo(Math.cos(a) * d, Math.sin(a) * d * 0.72 + dy);
      else c.moveTo(Math.cos(a) * d, Math.sin(a) * d * 0.72 + dy);
    }
    c.closePath();
  };
  c.fillStyle = 'rgba(196,255,90,0.2)';
  goo(1.12);
  c.fill();
  c.fillStyle = '#d4ff6e';
  goo(1);
  c.fill();
  c.fillStyle = '#2f5d14';
  goo(0.9, 1.4);
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = '#4f8f1e';
  goo(0.88, 7);
  c.fill();
  c.fillStyle = 'rgba(200,255,110,0.35)';
  c.beginPath();
  c.ellipse(-12, 14, 26, 7, -0.1, 0, TAU);
  c.fill();
  c.restore();
});
export function taPool(g, x, y, r, t, seed, cloud, alpha) {
  if (alpha <= 0.02) return;
  const s = (r / (cloud ? 44 : 50)) * (1 + 0.04 * Math.sin(t * 3 + seed));
  g.save();
  g.globalAlpha *= alpha;
  if (cloud) {
    // 두 겹이 반대로 돈다 + 떠오르는 방울 셋
    eaPut(g, taPoolSprite(true), x, y, 128 * s, 128 * s, t * 0.7 + seed);
    eaPut(g, taPoolSprite(true), x, y, 88 * s, 88 * s, -t * 1.1 + seed);
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.55 + i / 3 + seed * 0.37) % 1;
      taFleck(g, 'venom', x + Math.sin(seed + i * 2.1 + t) * r * 0.5, y + r * (0.4 - k * 0.9), 4 + (i % 2) * 1.6, t, seed + i, Math.sin(k * Math.PI));
    }
  } else {
    eaPut(g, taPoolSprite(false), x, y, 128 * s, 128 * s, 0, seed % 2 === 1);
    // 거품 넷이 차례로 부풀었다 터진다
    const was = g.globalAlpha;
    for (let i = 0; i < 4; i++) {
      const k = (t * 0.8 + i * 0.27 + seed * 0.41) % 1;
      const bx = x + Math.sin(seed * 1.7 + i * 2.3) * r * 0.62;
      const by = y + Math.cos(seed * 2.1 + i * 1.9) * r * 0.36;
      const q = r * 0.13 * (0.4 + 0.9 * k);
      g.globalAlpha = was * (k > 0.86 ? (1 - k) / 0.14 : 0.95);
      g.fillStyle = '#d4ff6e';
      g.beginPath(); g.arc(bx, by, q, 0, TAU); g.fill();
      g.fillStyle = '#6fae2a';
      g.beginPath(); g.arc(bx, by + q * 0.1, q * 0.74, 0, TAU); g.fill();
      g.fillStyle = '#f6ffd6';
      g.beginPath(); g.arc(bx - q * 0.3, by - q * 0.34, q * 0.24, 0, TAU); g.fill();
    }
  }
  g.restore();
}
// 불구덩이: 바닥 불빛 + 불꽃 혀
export function taFire(g, x, y, r, t, seed, alpha) {
  if (alpha <= 0.02) return;
  eaGlow(g, '#ff7a2a', x, y, r * 1.25, 0.62 * alpha);
  const n = Math.max(5, Math.round(r / 8));
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + seed;
    const d = r * 0.78 * Math.sqrt((i + 0.5) / n);
    eaFlame(g, x + Math.cos(a) * d, y + 5 + Math.sin(a) * d * 0.72, 19 + r * 0.16 + (i % 3) * 5, t, seed + i, 0.95 * alpha);
  }
}
// 회오리: 바닥이 좁고 위가 넓은 바람 기둥
export function taWhirl(g, x, y, r, t, alpha = 1, seed = 0) {
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  // 끄는 범위: 안으로 감기는 옅은 줄기 셋
  g.globalAlpha *= alpha;
  g.strokeStyle = 'rgba(200,255,236,0.34)';
  g.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    for (let j = 0; j <= 14; j++) {
      const q = j / 14;
      const a = t * 4 + seed + (i / 3) * TAU + q * 2.5;
      const d = r * (1 - q * 0.82);
      if (j) g.lineTo(Math.cos(a) * d, Math.sin(a) * d * 0.7);
      else g.moveTo(Math.cos(a) * d, Math.sin(a) * d * 0.7);
    }
    g.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const k = i / 7;
    const w = 9 + k * r * 0.34;
    const sway = Math.sin(t * 5 + k * 3 + seed) * 5 * k;
    const a = t * 13 + i * 1.3;
    g.globalAlpha = alpha * (0.95 - k * 0.45);
    g.strokeStyle = 'rgba(70,132,120,0.8)';
    g.lineWidth = 6.4;
    g.beginPath();
    g.ellipse(sway, 5 - k * r * 0.72, w, w * 0.34, 0, a, a + 4.3);
    g.stroke();
    g.strokeStyle = '#ecfff8';
    g.lineWidth = 3.4;
    g.stroke();
  }
  g.restore();
}
// 폭죽(던져진 것): 종이로 감은 화약통
const taCracker = () => eaBake('ta-cracker', 32, 42, 3, c => penFigure(c, () => {
  penLine(c, '#ffe6a0', 2.4, p => { p.moveTo(0, -11); p.quadraticCurveTo(2, -18, 6, -18); });
  penPart(c, '#ff6fc2', p => p.roundRect(-8.4, -12, 16.8, 27, 4), {
    shade: '#b03488', light: '#ffc9ea', sx: 4, sy: 2, line: 0.9,
    inside: g => { g.fillStyle = '#fff0b0'; g.fillRect(-10, -5.4, 20, 4.4); g.fillRect(-10, 5.4, 20, 4.4); g.fillStyle = 'rgba(120,40,90,0.32)'; g.fillRect(4, -14, 6, 32); },
  });
  penOnly(() => { penDot(c, '#ff9a3c', 6.6, -18.4, 3.2); penDot(c, '#fff6c0', 6.2, -18.8, 1.6); });
}, 2.1));
export function taBomb(g, x, y, t, s = 1) {
  eaGlow(g, '#ff9de0', x, y, 19 * s, 0.7);
  eaPut(g, taCracker(), x, y, 21 * s, 28 * s, t * 12);
}
// 얼음 조각이 터져 나가는 별(어는 순간)
const taShard = (g, a, d, len, w) => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  g.moveTo(c * (d + len), s * (d + len));
  g.lineTo(c * (d + len * 0.36) - s * w, s * (d + len * 0.36) + c * w);
  g.lineTo(c * d, s * d);
  g.lineTo(c * (d + len * 0.36) + s * w, s * (d + len * 0.36) - c * w);
  g.closePath();
};
function taIceShards(g, n, turn, d, len, w, alpha) {
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha;
  g.beginPath();
  for (let i = 0; i < n; i++) taShard(g, turn + (i / n) * TAU, d, len * (i % 2 ? 0.7 : 1), w);
  g.strokeStyle = '#1f5478';
  g.lineWidth = 2.4;
  g.lineJoin = 'round';
  g.stroke();
  g.fillStyle = '#8fdcff';
  g.fill();
  g.beginPath();
  for (let i = 0; i < n; i++) taShard(g, turn + (i / n) * TAU - 0.02, d + len * 0.1, len * (i % 2 ? 0.7 : 1) * 0.66, w * 0.42);
  g.fillStyle = '#f2fdff';
  g.fill();
  g.globalAlpha = base;
}
export function taIceStar(g, x, y, r, k) {
  if (k >= 1) return;
  const e = 1 - (1 - k) ** 3;
  g.save();
  g.translate(x, y);
  taIceShards(g, 6, 0.3, r * (0.16 + 0.62 * e), r * 0.62 * (1 - k * 0.5), 3.4 * (1 - k * 0.6), Math.min(1, (1 - k) * 2));
  g.restore();
}
