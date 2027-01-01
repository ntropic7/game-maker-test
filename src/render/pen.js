// v0.29 그림 공통 붓(설계 docs/art/afterlight-v029-art-direction.md). 오너: "보스 디자인 다시 한 김에 캐릭터 · 몹 · 다른 디자인도 더 게임답게".
// 전 그림은 조각마다 같은 굵기의 선을 두르고 한 색으로 칠해 스티커처럼 평평했고, 어두운 땅에 몸이 묻혀 눈만 떠다녔다.
// 이제 모든 인물 · 몹 · 사물이 같은 세 가지 규칙으로 그려진다:
//   ① 바깥 윤곽만 굵은 먹선: 조각 전부의 윤곽을 먼저 깔고(①-1 옅은 테 ①-2 먹선) 그 위에 칠한다 → 안쪽 선은 가늘어 덩어리로 읽힌다
//   ② 딱 끊기는 두 톤 명암: 빛은 언제나 왼쪽 위, 그늘은 오른쪽 아래(penPart의 shade · light가 모양을 밀어 초승달로 남긴다)
//   ③ 옅은 테(halo): 몹은 어두운 땅과 갈라지게 먹선 바깥에 한 겹 더 두른다(v0.40부터 모두 PEN_FOE)
// 굽는 그림(스프라이트)에만 쓴다: 매 프레임 부르기에는 무겁다.
import { TAU } from '../core/math.js';

export const PEN_INK = '#150c1d';
// v0.40 적은 모두 같은 연분홍 테를 두른다(오너 테스트 #16 "어느게 적이고"). 전에는 저마다 제 몸 색의 어두운 테라서, 밤바다의 날치와 상어는 물빛에 묻혔다.
// 적의 탄도 붉은 테(vfxArt VX_FOE)라서 "붉은 테 = 닿으면 다친다" 하나로 읽힌다. 주민 · 내 배 · 물건에는 쓰지 않는다
export const PEN_FOE = '#ffb0ba';

let penStage = 0; // 0 칠하기 · 1 윤곽 깔기
let penGrow = 0; // 윤곽 두께(한쪽)
let penTint = PEN_INK; // 윤곽 색
let penFlip = 1; // 거울로 뒤집은 쪽(-1)에서도 빛이 왼쪽 위에서 오게
const PEN_PLAIN = Object.freeze({});

// 좌우로 뒤집힌 캔버스에 구울 때(왼쪽 보는 그림) 켜면 빛이 그대로 왼쪽 위에서 온다
export function penMirror(on) {
  penFlip = on ? -1 : 1;
}
// 인물 한 덩어리: draw를 윤곽(옅은 테 → 먹선) → 칠하기 순서로 여러 번 부른다
export function penFigure(g, draw, line = 2, halo = 0, haloColor = '') {
  const saved = [penStage, penGrow, penTint, penFlip];
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (halo > 0) {
    penStage = 1;
    penGrow = line + halo;
    penTint = haloColor;
    draw();
  }
  if (line > 0) {
    penStage = 1;
    penGrow = line;
    penTint = PEN_INK;
    draw();
  }
  penStage = 0;
  draw();
  [penStage, penGrow, penTint, penFlip] = saved;
}

// 모양 바깥(왼쪽 위로 민 자리)만 남겨 초승달 그늘 · 빛을 만든다. 이미 그 모양으로 오려 둔(clip) 상태에서 부른다
function penCrescent(g, path, color, dx, dy) {
  g.save();
  g.beginPath();
  g.rect(-600, -600, 1200, 1200);
  g.translate(dx * penFlip, dy);
  path(g);
  g.restore();
  g.fillStyle = color;
  g.fill('evenodd');
}

// 조각 하나. o: shade(오른쪽 아래 그늘색) · light(왼쪽 위 빛색) · sx/sy(그늘 폭) · lx/ly(빛 폭) · line(안쪽 선 굵기, 0 = 없음) · ink(안쪽 선 색) · inside(오려 낸 안쪽에 무늬) · hull(뾰족한 끝을 가진 먹선을 그리는 함수. 색은 이미 잡혀 있다)
export function penPart(g, fill, path, o = PEN_PLAIN) {
  g.beginPath();
  path(g);
  if (penStage === 1) {
    g.fillStyle = penTint;
    g.fill();
    g.strokeStyle = penTint;
    g.lineJoin = 'round';
    g.lineWidth = penGrow * 2;
    g.stroke();
    return;
  }
  g.fillStyle = fill;
  g.fill();
  if (o.shade || o.light || o.inside) {
    g.save();
    g.clip();
    if (o.shade) penCrescent(g, path, o.shade, -(o.sx ?? 2.4), -(o.sy ?? 2.8));
    if (o.light) penCrescent(g, path, o.light, o.lx ?? 1.3, o.ly ?? 1.5);
    if (o.inside) o.inside(g);
    g.restore();
  }
  const line = o.line ?? 0.9;
  if (line > 0) {
    g.beginPath();
    path(g);
    g.strokeStyle = o.ink || 'rgba(21,12,29,0.82)';
    g.lineWidth = line;
    g.lineJoin = 'round';
    g.stroke();
  }
}
export function penBlob(g, fill, x, y, rx, ry, rot = 0, o = PEN_PLAIN) {
  penPart(g, fill, p => { p.ellipse(x, y, Math.max(0.05, rx), Math.max(0.05, ry), rot, 0, TAU); p.closePath(); }, o);
}
// 팔 · 다리 · 줄기처럼 굵은 획. o: inner(안쪽 선 굵기) · light(왼쪽 위로 치우친 밝은 심)
export function penLimb(g, color, width, path, o = PEN_PLAIN) {
  g.lineCap = o.cap || 'round';
  g.lineJoin = 'round';
  g.beginPath();
  path(g);
  if (penStage === 1) {
    g.strokeStyle = penTint;
    g.lineWidth = width + penGrow * 2;
    g.stroke();
    return;
  }
  const inner = o.inner ?? 0.9;
  if (inner > 0) {
    g.strokeStyle = o.ink || 'rgba(21,12,29,0.82)';
    g.lineWidth = width + inner * 2;
    g.stroke();
  }
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
  if (o.light) {
    g.save();
    g.translate(-width * 0.18 * penFlip, -width * 0.2);
    g.beginPath();
    path(g);
    g.restore();
    g.strokeStyle = o.light;
    g.lineWidth = width * 0.36;
    g.stroke();
  }
}
// 칠할 때만 그리는 것(볼 · 무늬 · 반짝임): 윤곽 깔기에서는 건너뛴다
export function penOnly(fn) {
  if (penStage === 0) fn();
}
// 좌우 짝: s = 1 오른쪽, -1 왼쪽(뒤집어 그린다). 빛 방향은 그대로 왼쪽 위
export function penSide(g, s, fn) {
  const saved = penFlip;
  g.save();
  g.scale(s, 1);
  penFlip = saved * s;
  fn(s);
  g.restore();
  penFlip = saved;
}
export function penDot(g, color, x, y, rx, ry = rx, rot = 0) {
  if (penStage === 1) return;
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, Math.max(0.02, rx), Math.max(0.02, ry), rot, 0, TAU);
  g.fill();
}
export function penLine(g, color, width, path) {
  if (penStage === 1) return;
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  path(g);
  g.stroke();
}
export function penFill(g, color, path) {
  if (penStage === 1) return;
  g.fillStyle = color;
  g.beginPath();
  path(g);
  g.fill();
}
// 땅 그림자(인물보다 먼저, 윤곽 없이)
// penAir(true) 동안은 바닥 그림자를 긋지 않는다(뜬 몸: 그림자는 땅에 따로 남긴다)
let penAloft = false;
export function penAir(on) { penAloft = on; }
export function penShadow(g, rx, ry, alpha = 0.4, x = 0, y = 0) {
  if (penAloft) return;
  g.fillStyle = `rgba(4,6,16,${alpha})`;
  g.beginPath();
  g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU);
  g.fill();
}
// 빛 번짐(더하기 합성, 칠할 때만)
export function penGlow(g, x, y, r, color, alpha = 1) {
  if (penStage === 1) return;
  g.save();
  g.globalCompositeOperation = 'screen';
  g.globalAlpha *= alpha;
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(0.4, `${color}77`);
  grad.addColorStop(1, `${color}00`);
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}
// 구운 인물 위에 얹는 번진 빛: 안쪽에서 빨리 옅어진다(고르게 옅어지면 뒤에 둥근 판을 세운 것처럼 보인다)
const PEN_HAZE = Object.freeze([[0, 'ff'], [0.18, 'a4'], [0.42, '46'], [0.7, '16'], [1, '00']]);
export function penHaze(g, x, y, r, color, alpha) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, a] of PEN_HAZE) grad.addColorStop(at, color + a);
  g.save();
  g.globalCompositeOperation = 'screen';
  g.globalAlpha *= alpha;
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}
// 점들을 매끈한 곡선으로 잇는다. [x, y, 1]은 모서리
export function penCurve(p, pts) {
  const n = pts.length;
  const at = k => pts[(k + n) % n];
  const dir = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i++) {
    const a = at(i);
    const b = at(i + 1);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.36;
    const da = a[2] ? dir(a, b) : dir(at(i - 1), b);
    const db = b[2] ? dir(a, b) : dir(a, at(i + 2));
    p.bezierCurveTo(a[0] + da[0] * len, a[1] + da[1] * len, b[0] - db[0] * len, b[1] - db[1] * len, b[0], b[1]);
  }
  p.closePath();
}
export function penBall(g, x, y, r, stops) {
  const grad = g.createRadialGradient(x - r * 0.38 * penFlip, y - r * 0.46, r * 0.08, x, y, r * 1.12);
  const n = stops.length - 1;
  stops.forEach((color, i) => grad.addColorStop(i / n, color));
  return grad;
}
// 뾰족한 뿔 · 가시 · 발톱: (x, y)에서 각 a로 길이 len, 밑변 반폭 w, bend만큼 휜다
export function penSpike(g, x, y, a, len, w, bend, fill, o = PEN_PLAIN) {
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  const tx = x + Math.cos(a) * len + nx * bend;
  const ty = y + Math.sin(a) * len + ny * bend;
  const mx = x + Math.cos(a) * len * 0.5 + nx * bend * 0.2;
  const my = y + Math.sin(a) * len * 0.5 + ny * bend * 0.2;
  let color = fill;
  if (Array.isArray(fill)) {
    color = g.createLinearGradient(x, y, tx, ty);
    fill.forEach((c, i) => color.addColorStop(i / (fill.length - 1), c));
  }
  penPart(g, color, p => {
    p.moveTo(x + nx * w, y + ny * w);
    p.quadraticCurveTo(mx + nx * w * 0.62, my + ny * w * 0.62, tx, ty);
    p.quadraticCurveTo(mx - nx * w * 0.62, my - ny * w * 0.62, x - nx * w, y - ny * w);
    p.closePath();
  }, o);
}
export const penHash = (a, b = 0) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
