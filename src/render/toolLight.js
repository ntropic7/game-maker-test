// v0.31 판에서 움직이는 내 무기의 모습(진화 전). 먹선을 두른 물건 그림(toolArt.js)은 카드 · 아이콘에만 쓰고, 판에서는 같은 윤곽을 빛으로 그린다.
// 오너 테스트 #10: "공격 같지도 않고 정신 사납다", "내 스킬인데 몹 같아서 계속 피하게 된다" → 하얀 속 + 금빛 테 = 언제나 내 공격.
// 떠다니는 소품(징 · 벌집 · 모기향 받침)은 없앴다. 가만히 있는 것이 움직이는 것과 섞이면 무엇을 봐야 할지 모른다.
// P = 색 다섯(vxPalette). 진화 전에는 언제나 'light'.
import { TAU, clamp } from '../core/math.js';
import { liBody, liCanvas, liDisc, liPut, liRgba, liRing, liTail } from './lightArt.js';
import { penHash } from './pen.js';
import { vxPalette, vxSwoosh } from './vfxArt.js';

export const LY_LIGHT = vxPalette('light');
const LY_AIR = Object.freeze(['#3b5a56', '#8fb9ac', '#d3efe2', '#f1fff8', '#ffffff']); // 연기 · 물안개: 금빛을 얇게 펴면 흙먼지처럼 탁해진다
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

// ── 파리채 ── 채의 윤곽(테 · 그물 · 자루). 반지름 88 기준
const lyNet = p => {
  for (let i = -2; i <= 2; i++) {
    p.moveTo(i * 27, -72);
    p.lineTo(i * 27, 72);
    p.moveTo(-76, i * 26);
    p.lineTo(76, i * 26);
  }
};
const lyPaddle = P => liBody(`ly-paddle|${P[2]}`, 220, 340, 0.9, P, c => {
  c.translate(0, -62);
  c.lineWidth = 15;
  c.beginPath();
  c.roundRect(-84, -80, 168, 160, 34);
  c.stroke();
  c.lineWidth = 5;
  c.beginPath();
  lyNet(c);
  c.stroke();
  c.beginPath();
  c.moveTo(-15, 82); c.lineTo(15, 82); c.lineTo(9, 112); c.lineTo(8, 224); c.lineTo(-8, 224); c.lineTo(-9, 112); c.closePath();
  c.fill();
}, { rim: 5, glow: 10 });
// 바닥에 찍힌 그물 자국: 테와 그물코만 남는다
const lyPrint = P => liBody(`ly-print|${P[2]}`, 220, 210, 0.9, P, c => {
  c.lineWidth = 9;
  c.beginPath();
  c.roundRect(-84, -80, 168, 160, 34);
  c.stroke();
  c.lineWidth = 6;
  c.beginPath();
  lyNet(c);
  c.stroke();
}, { rim: 4, glow: 9 });
// k = 0(머리 위로 쳐듦) ~ 1(바닥)
export function lySwatter(g, x, y, a, r, k, alpha = 1, P = LY_LIGHT) {
  const s = (r / 88) * (1.34 - 0.34 * k);
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y - (1 - k) * r * 1.3);
  g.rotate(a + Math.PI / 2);
  g.scale(s, s * (0.78 + 0.22 * (1 - k)));
  g.drawImage(lyPaddle(P), -110, -170, 220, 340);
  g.restore();
}
// it.t = 내리친 뒤 흐른 시간(초). 채는 두세 프레임만 땅에 붙어 있다가 걷히고, 자국이 잠깐 빛난다
export function lySwatPrint(g, x, y, a, r, t, P = LY_LIGHT) {
  const k = clamp(t / 0.38, 0, 1);
  if (k >= 1) return;
  g.save();
  g.translate(x, y);
  g.rotate(a + Math.PI / 2);
  const s = (r / 88) * (1.06 - 0.06 * Math.min(1, t / 0.08));
  g.scale(s, s * 0.8);
  g.globalAlpha *= (1 - k) ** 1.2;
  g.drawImage(lyPrint(P), -110, -105, 220, 210);
  g.restore();
}

// ── 모기향 ── 둘레를 천천히 도는 옅은 안개 띠. 몹이 또렷이 비친다(받침 소품은 없앴다)
const lyMist = P => lyBake(`mist|${P[2]}`, 320, 320, g => {
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU + Math.sin(i * 2.3) * 0.12;
    const d = 114 + Math.sin(i * 5.3) * 14;
    const r = 26 + penHash(i, 3) * 18;
    liDisc(g, Math.cos(a) * d, Math.sin(a) * d, r, [[0, liRgba(P[3], 0.26)], [0.6, liRgba(P[2], 0.12)], [1, liRgba(P[2], 0)]]);
  }
  // 바람결 몇 줄
  g.lineWidth = 2.4;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + penHash(i, 7);
    g.strokeStyle = liRgba(P[4], 0.3 + penHash(i, 9) * 0.25);
    g.beginPath();
    g.arc(0, 0, 100 + penHash(i, 11) * 36, a, a + 0.4 + penHash(i, 13) * 0.4);
    g.stroke();
  }
});
export function lyCoil(g, x, y, r, t, alpha = 1, P = LY_AIR) {
  if (alpha <= 0.02) return;
  g.save();
  g.translate(x, y);
  g.globalAlpha *= 0.62 * alpha;
  const s = (r / 138) * 320 * (1 + 0.02 * Math.sin(t * 2));
  g.rotate(t * 0.55);
  g.drawImage(lyMist(P), -s / 2, -s / 2, s, s);
  g.rotate(-t * 1.0);
  g.globalAlpha *= 0.7;
  g.drawImage(lyMist(P), -s * 0.46, -s * 0.46, s * 0.92, s * 0.92);
  g.restore();
}

// ── 분무기 ── 부채꼴로 밀려 나가는 물안개. 방울이 앞으로 흐른다
const lyJet = P => lyBake(`jet|${P[2]}`, 256, 200, g => {
  g.translate(-128, 0);
  for (let i = 0; i < 54; i++) {
    const k = penHash(i, 21) ** 0.8;
    const off = (penHash(i, 23) - 0.5) * 1.7;
    const d = 14 + k * 226;
    const r = 8 + k * 24;
    liDisc(g, d, off * d * 0.4, r, [[0, liRgba(P[3], 0.2 * (1.1 - k * 0.6))], [1, liRgba(P[2], 0)]]);
  }
});
export function lySpray(g, x, y, a, range, half, t, alpha = 1, P = LY_AIR) {
  if (alpha <= 0.02) return;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  const base = g.globalAlpha * alpha;
  g.globalAlpha = base * 0.8;
  const wide = range * Math.sin(half) * 2.3;
  g.drawImage(lyJet(P), 0, -wide / 2, range * 1.04, wide);
  // 앞으로 쏘아져 나가는 물줄기 열여섯
  g.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const k = (t * 2.7 + penHash(i, 31)) % 1;
    const off = (penHash(i, 33) - 0.5) * 1.8 * half;
    const d = 12 + k * range * 0.96;
    const len = 9 + 15 * k;
    g.globalAlpha = base * Math.min(1, k * 8) * (1 - k) ** 0.8;
    g.strokeStyle = i % 3 ? P[4] : P[3];
    g.lineWidth = 1.5 + k * 1.7;
    g.beginPath();
    g.moveTo(Math.cos(off) * d, Math.sin(off) * d);
    g.lineTo(Math.cos(off) * (d + len), Math.sin(off) * (d + len));
    g.stroke();
  }
  g.restore();
}

// ── 팽이 ── 빛으로 된 팽이. 옆면 줄무늬가 돌고, 발밑에 도는 바람결이 붙는다
const lyTopBody = (P, n) => liBody(`ly-top|${P[2]}|${n}`, 64, 68, 2, P, c => {
  c.beginPath();
  c.moveTo(-21, -8);
  c.quadraticCurveTo(-20, 10, 0, 25);
  c.quadraticCurveTo(20, 10, 21, -8);
  c.quadraticCurveTo(0, -18, -21, -8);
  c.fill();
  c.beginPath();
  c.roundRect(-3.4, -23, 6.8, 11, 3);
  c.fill();
  c.globalCompositeOperation = 'destination-out';
  c.lineWidth = 2.2;
  for (let i = -2; i < 4; i++) {
    const q = -22 + (i + n / 3) * 15;
    c.beginPath();
    c.moveTo(q, -10);
    c.quadraticCurveTo(q + 8, 2, q + 11, 14);
    c.stroke();
  }
  c.beginPath();
  c.ellipse(0, -9, 17, 4.6, 0, 0.2, Math.PI - 0.2);
  c.stroke();
}, { rim: 4, glow: 7 });
export function lyTop(g, x, y, r, t, seed = 0, P = LY_LIGHT, color = 'light') {
  const s = r / 20;
  lyHalo(g, x, y, r * 2, P[2], 0.5);
  g.save();
  g.translate(x, y + 17 * s);
  g.scale(1, 0.42);
  const a = t * 14 + seed;
  vxSwoosh(g, 0, 0, 22 * s, a, a + 2.4, 7 * s, color, 0.85);
  vxSwoosh(g, 0, 0, 22 * s, a + Math.PI, a + Math.PI + 2.4, 7 * s, color, 0.85);
  g.restore();
  liPut(g, lyTopBody(P, Math.floor(t * 20 + seed) % 3), x, y - 4 * s, 64 * s, 68 * s, Math.sin(t * 8 + seed) * 0.16);
}

// ── 부메랑 ── 도는 빛 날개와 짧은 초승달 자국
const lyBoomBody = P => liBody(`ly-boomerang|${P[2]}`, 80, 80, 1.7, P, c => {
  c.translate(3, 2);
  c.beginPath();
  c.moveTo(-28, -20);
  c.quadraticCurveTo(-6, -27, 8, -10);
  c.quadraticCurveTo(26, 4, 23, 28);
  c.quadraticCurveTo(15, 35, 8, 27);
  c.quadraticCurveTo(6, 12, -5, 3);
  c.quadraticCurveTo(-14, -5, -29, -5);
  c.quadraticCurveTo(-36, -13, -28, -20);
  c.fill();
}, { rim: 4.4, glow: 8 });
export function lyBoomerang(g, x, y, r, t, seed = 0, P = LY_LIGHT, color = 'light') {
  const a = t * 19 + seed;
  vxSwoosh(g, x, y, r * 1.06, a - 2.7, a - 0.4, r * 0.7, color, 0.85);
  vxSwoosh(g, x, y, r * 1.06, a - 2.7 + Math.PI, a - 0.4 + Math.PI, r * 0.7, color, 0.5);
  liPut(g, lyBoomBody(P), x, y, r * 3.1, r * 3.1, a);
}

// ── 굴렁쇠 ── 구르는 빛 고리. 방울 셋이 돌아 구르는 것이 보인다
const lyHoopBody = P => liBody(`ly-hoop|${P[2]}`, 128, 128, 1.5, P, c => {
  c.lineWidth = 7.4;
  c.beginPath();
  c.arc(0, 0, 47, 0, TAU);
  c.stroke();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    c.beginPath();
    c.arc(Math.cos(a) * 47, Math.sin(a) * 47, 9, 0, TAU);
    c.fill();
  }
}, { rim: 3, glow: 8 });
export function lyHoop(g, x, y, r, t, dx, alpha = 1, P = LY_LIGHT) {
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.rotate(clamp(dx * 0.35, -0.35, 0.35));
  g.scale(0.84, 1);
  g.rotate(t * 10 * (dx < 0 ? -1 : 1));
  const s = r / 50;
  g.drawImage(lyHoopBody(P), -64 * s, -64 * s, 128 * s, 128 * s);
  g.restore();
}

// ── 쇠공 ── 줄에 매달린 빛 덩이. 빠를수록 꼬리가 길다
const lyBallBody = P => liBody(`ly-ball|${P[2]}`, 84, 84, 1.8, P, c => {
  c.beginPath();
  c.arc(0, 0, 25, 0, TAU);
  c.fill();
  c.globalCompositeOperation = 'destination-out';
  c.lineWidth = 2.2;
  c.beginPath();
  c.ellipse(0, 0, 24, 8, -0.5, 0.15, Math.PI - 0.15);
  c.stroke();
}, { rim: 7, glow: 10 });
export function lyBall(g, x, y, r, a, fast, vx, vy, P = LY_LIGHT) {
  const v = Math.hypot(vx, vy);
  if (fast > 0.15 && v > 1) {
    // 지나온 쪽으로 끌리는 빛 꼬리 셋
    for (let i = 3; i > 0; i--) lyHalo(g, x - (vx / v) * r * 0.62 * i * (0.5 + fast), y - (vy / v) * r * 0.62 * i * (0.5 + fast), r * (1.5 - i * 0.24), P[2], (0.62 - i * 0.14) * fast);
  }
  liPut(g, lyBallBody(P), x, y, r * 3.36, r * 3.36, a);
}
// 빛 줄: 마디가 흐르는 가는 줄
export function lyCord(g, x0, y0, x1, y1, t, P = LY_LIGHT, w = 3) {
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2 + 7;
  const was = g.globalAlpha;
  g.lineCap = 'round';
  const line = (wide, color, alpha) => {
    g.globalAlpha = was * alpha;
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(mx, my, x1, y1);
    g.stroke();
  };
  line(w * 2.6, P[2], 0.24);
  line(w, P[3], 0.95);
  line(w * 0.45, '#ffffff', 1);
  g.fillStyle = '#ffffff';
  g.globalAlpha = was * 0.95;
  for (let i = 0; i < 5; i++) {
    const k = (i / 5 + t * 0.6) % 1;
    const q = 1 - k;
    g.beginPath();
    g.arc(q * q * x0 + 2 * q * k * mx + k * k * x1, q * q * y0 + 2 * q * k * my + k * k * y1, w * 0.86, 0, TAU);
    g.fill();
  }
  g.globalAlpha = was;
}

// ── 징 ── 밖으로 밀려 나가는 소리 벽: 앞줄이 하얗고 뒤로 옅게 끌린다
export function lyWave(g, x, y, r, max, P = LY_LIGHT, strong = 1) {
  const k = clamp(r / max, 0, 1);
  const alpha = Math.min(1, (1 - k) * 2.2) * strong;
  if (alpha <= 0.02) return;
  liRing(g, x, y, r, (26 - 10 * k) * Math.min(1, r / 40), P, alpha);
}

// ── 비눗방울 ── 속이 비치는 방울. 두 군데에 빛이 맺힌다
const lyBubbleBody = P => lyBake(`bubble|${P[2]}`, 132, 132, g => {
  liDisc(g, 0, 0, 62, [[0, liRgba(P[3], 0.06)], [0.62, liRgba(P[3], 0.12)], [0.84, liRgba(P[3], 0.42)], [0.93, liRgba(P[4], 0.95)], [1, liRgba(P[2], 0)]]);
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 6;
  g.beginPath();
  g.arc(0, 0, 45, 3.5, 4.5);
  g.stroke();
  g.lineWidth = 4;
  g.beginPath();
  g.arc(0, 0, 45, 0.5, 0.95);
  g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(-14, -36, 4.4, 0, TAU);
  g.fill();
});
export function lyBubble(g, x, y, r, t, seed = 0, alpha = 1, P = LY_LIGHT) {
  const wob = Math.sin(t * 5 + seed) * 0.05;
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.drawImage(lyBubbleBody(P), x - r * 1.07 * (1 + wob), y - r * 1.07 * (1 - wob), r * 2.14 * (1 + wob), r * 2.14 * (1 - wob));
  g.globalAlpha = was;
}

// ── 지뢰 ── 땅에 놓인 납작한 빛 접시. 준비되면 가운데가 맥박친다
const lyMineBody = P => liBody(`ly-mine|${P[2]}`, 56, 44, 2, P, c => {
  c.beginPath();
  c.ellipse(0, 0, 18, 11, 0, 0, TAU);
  c.fill();
  c.globalCompositeOperation = 'destination-out';
  c.lineWidth = 3;
  c.beginPath();
  c.ellipse(0, -1, 10.4, 6, 0, 0, TAU);
  c.stroke();
}, { rim: 4, glow: 6 });
export function lyMine(g, x, y, t, armed, seed = 0, P = LY_LIGHT, s = 1) {
  const beat = armed ? 0.5 + 0.5 * Math.sin(t * 6 + seed) : 0;
  const was = g.globalAlpha;
  g.globalAlpha = was * (armed ? 1 : 0.6);
  lyHalo(g, x, y, (20 + 8 * beat) * s, P[2], 0.3 + 0.4 * beat);
  liPut(g, lyMineBody(P), x, y, 56 * s * 0.86, 44 * s * 0.86);
  g.globalAlpha = was;
}

// ── 반딧불 ── 빛 알맹이와 파닥이는 빛 날개. 먹선 두른 벌레로 그렸더니 몹으로 보였다
export const LY_FLY = '#e2f25c'; // 피오의 금빛 탄환과 구별되는 연둣빛 금
const lyFlyBody = (P, up) => liBody(`ly-fly|${P[2]}|${up}`, 60, 52, 2, P, c => {
  c.beginPath();
  c.ellipse(-3, 3, 12, 8.4, 0, 0, TAU);
  c.fill();
  c.globalAlpha = 0.62;
  for (const side of [-1, 1]) {
    c.save();
    c.translate(2, 0);
    c.rotate(side * (up ? 0.34 : 0.72) - 0.1);
    c.beginPath();
    c.ellipse(-1, -13, 4.6, 9.4, 0, 0, TAU);
    c.fill();
    c.restore();
  }
}, { rim: 4, glow: 8 });
// a = 나는 쪽, s = 몸 반지름
export function lyFly(g, x, y, a, s, t, seed = 0, color = LY_FLY) {
  const P = vxPalette(color);
  lyHalo(g, x, y, s * 2.5, P[2], 0.5 + 0.2 * Math.sin(t * 20 + seed));
  const left = Math.cos(a) < 0;
  liPut(g, lyFlyBody(P, Math.sin(t * 44 + seed) > 0 ? 1 : 0), x, y, s * 5, s * 4.34, left ? a + Math.PI : a, left);
}

// ── 회전 등불 ── 빛으로 된 등과 뒤로 끌리는 자국
const lyLampBody = P => liBody(`ly-lamp|${P[2]}`, 60, 72, 1.9, P, c => {
  c.beginPath();
  c.moveTo(-11, -17);
  c.quadraticCurveTo(-22, 0, -11, 17);
  c.lineTo(11, 17);
  c.quadraticCurveTo(22, 0, 11, -17);
  c.closePath();
  c.fill();
  for (const y of [-21.5, 21.5]) {
    c.beginPath();
    c.roundRect(-9, y - 2.6, 18, 5.2, 2.4);
    c.fill();
  }
  c.lineWidth = 2.4;
  c.beginPath();
  c.arc(0, -27, 4, Math.PI, TAU);
  c.stroke();
  // 살대
  c.globalCompositeOperation = 'destination-out';
  c.lineWidth = 1.7;
  for (const bend of [-8.4, 0, 8.4]) {
    c.beginPath();
    c.moveTo(bend * 0.7, -16);
    c.quadraticCurveTo(bend * 1.7, 0, bend * 0.7, 16);
    c.stroke();
  }
}, { rim: 4.4, glow: 9 });
// (cx, cy) 둘레를 r로 도는 등 하나. a = 지금 각도, tail = 끌리는 자국 길이(라디안)
export function lyLamp(g, cx, cy, r, a, s, tail = 0.8, P = LY_LIGHT, color = 'light') {
  const x = cx + Math.cos(a) * r;
  const y = cy + Math.sin(a) * r;
  if (tail > 0) vxSwoosh(g, cx, cy, r, a - tail, a - 0.06, 17 * s, color, 0.8);
  lyHalo(g, x, y, 27 * s, P[2], 0.42);
  liPut(g, lyLampBody(P), x, y, 60 * s, 72 * s, Math.cos(a) * 0.16);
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
