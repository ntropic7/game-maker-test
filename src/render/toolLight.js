// v0.31 판에서 움직이는 내 무기의 모습(진화 전). 먹선을 두른 물건 그림(toolArt.js)은 카드 · 아이콘에만 쓰고, 판에서는 같은 윤곽을 빛으로 그린다.
// 오너 테스트 #10: "공격 같지도 않고 정신 사납다", "내 스킬인데 몹 같아서 계속 피하게 된다" → 하얀 속 + 금빛 테 = 언제나 내 공격.
// 떠다니는 소품(징 · 벌집 · 모기향 받침)은 없앴다. 가만히 있는 것이 움직이는 것과 섞이면 무엇을 봐야 할지 모른다.
// P = 색 다섯(vxPalette). 진화 전에는 언제나 'light'.
import { TAU, clamp } from '../core/math.js';
import { liBody, liCanvas, liDisc, liPut, liRgba, liRing, liTail } from './lightArt.js';
import { vxPalette } from './vfxArt.js';

export const LY_LIGHT = vxPalette('light');
const lySprites = new Map();
function lyBake(key, w, h, draw) {
  let canvas = lySprites.get(key);
  if (!canvas) {
    canvas = liCanvas(w, h);
    const g = canvas.getContext('2d');
    g.translate(w / 2, h / 2);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    draw(g);
    lySprites.set(key, canvas);
  }
  return canvas;
}
const lyGlow = color => lyBake(`glow|${color}`, 96, 96, g => liDisc(g, 0, 0, 48, [[0, liRgba(color, 0.9)], [0.35, liRgba(color, 0.42)], [1, liRgba(color, 0)]]));
// 옅은 빛 번짐
export function lyHalo(g, x, y, r, color, alpha) {
  if (alpha <= 0.02) return;
  const was = g.globalAlpha;
  g.globalAlpha = was * Math.min(1, alpha);
  g.drawImage(lyGlow(color), x - r, y - r, r * 2, r * 2);
  g.globalAlpha = was;
}

// ── 징 ── 밖으로 밀려 나가는 소리 벽: 앞줄이 하얗고 뒤로 옅게 끌린다
export function lyWave(g, x, y, r, max, P = LY_LIGHT, strong = 1) {
  const k = clamp(r / max, 0, 1);
  const alpha = Math.min(1, (1 - k) * 2.2) * strong;
  if (alpha <= 0.02) return;
  liRing(g, x, y, r, (26 - 10 * k) * Math.min(1, r / 40), P, alpha);
}

// ── 운석 ── 꼬리를 끌고 떨어지는 빛 별. a = 떨어지는 쪽
const lyStarBody = P => liBody(`ly-star|${P[2]}`, 72, 72, 1.9, P, c => {
  c.lineJoin = 'round';
  c.lineWidth = 7;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const q = -Math.PI / 2 + (i / 10) * TAU;
    const d = i % 2 ? 10 : 21;
    if (i) c.lineTo(Math.cos(q) * d, Math.sin(q) * d);
    else c.moveTo(Math.cos(q) * d, Math.sin(q) * d);
  }
  c.closePath();
  c.fill();
  c.stroke();
}, { rim: 5, glow: 9 });
export function lyStar(g, x, y, r, a, t, long = 1, P = LY_LIGHT) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  liTail(g, r * 5.6 * long, r * 0.86, P[3], P[2]);
  liTail(g, r * 3.2 * long, r * 0.46, '#ffffff', P[4]);
  g.restore();
  lyHalo(g, x, y, r * 2.4, P[2], 0.5);
  liPut(g, lyStarBody(P), x, y, r * 3, r * 3, t * 7);
}
