// 이야기 장면을 그리는 도구(두 마을이 같이 쓴다: storyArt.js 과수원 · storyShoreArt.js 갯마을). 판 안 그림(sprites.js 정의 · bossArt.js · mobArt.js)을 캔버스에 직접 그린다.
import { eaBeat, eaSprite } from '../render/emberArt.js';
import { GAIT_STRIDE, hopPose } from '../render/gait.js';
import { glowSprite } from '../render/particles.js';
import { baPose, baWalkCue, drawBossBody, drawBossGlow } from '../render/bossArt.js';
import { bsDrawEmber } from '../render/bossStage.js';
import { mbDrawWhole } from '../render/mobArt.js';
import { penBlob, penFigure, penLimb } from '../render/pen.js';
import { vsNight } from '../render/vistaArt.js';
import { TAU, lerp } from '../core/math.js';

// ── 그림: 판 안 그림 하나를 발밑 (x, y)에 scale로(flip이면 좌우 반전). 구워 둔 그림을 붙인다(emberArt.js) ──
export const usSprite = eaSprite;

export function usGlow(g, color, x, y, r, alpha) {
  g.save();
  g.globalCompositeOperation = 'screen';
  g.globalAlpha = alpha;
  g.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  g.restore();
}

// 하늘 · 별 · 땅(vistaArt.js, 시작 화면과 같은 풍경). dim(0~1)이 크면 더 어둡다(등대 불이 약해진 장면)
export const US_VISTA = Object.freeze({ px: 2, ground: 0.76, moon: Object.freeze([0.13, 0.32, 17]) });
export const US_SUN = Object.freeze([0.3, 0.82, 30]);
export const usBackdrop = (g, w, h, t, dim = 0) => vsNight(g, w, h, t, { ...US_VISTA, dim });

// 나방 한 마리(날개 그림 + 불씨 몸 + 두 눈). trail이면 불꼬리(불로 날아드는 중)
export function usMoth(g, x, y, s, t, i, trailTo = null) {
  if (trailTo) {
    const dx = trailTo.x - x;
    const dy = trailTo.y - y;
    const d = Math.hypot(dx, dy) || 1;
    for (let k = 4; k >= 1; k--) usGlow(g, '#ffa040', x - (dx / d) * k * 7 * s, y - 10 * s - (dy / d) * k * 7 * s, (14 - k * 2) * s, 0.5 - k * 0.09);
    usGlow(g, '#ffa040', x, y - 10 * s, 14 * s, 0.85);
  }
  g.save();
  g.translate(x, y + Math.sin(t * 9 + i) * 1.5 * s);
  g.scale(s, s);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  mbDrawWhole(g, 'moth', 0, Math.floor(t * 14 + i) % 8);
  g.restore();
}

export function usTree(g, x, y, s, v) {
  usSprite(g, 'tree', x, y, s, { variant: v });
}

// 식은 몸은 따로 한 장에 그린 뒤 통째로 물을 뺀다. 색 필터를 켠 채 바로 그리면 몸 조각마다 화면만 한 층이 하나씩 생겨
// 이 두 장(들이받기 · 삼키기)만 초당 서너 장으로 떨어졌다
export const US_COLD_R = 262; // 발밑에서 뿔 끝까지(기울어도 잘리지 않는 반지름, 보스 1배 기준)
let usColdLayer = null;
export function usColdBody(g, kind, p, cold) {
  const m = g.getTransform();
  const px = Math.hypot(m.a, m.b) || 1;
  const r = US_COLD_R * p.s;
  const size = Math.max(2, Math.ceil(r * 2 * px));
  if (!usColdLayer) usColdLayer = document.createElement('canvas');
  if (usColdLayer.width < size) {
    usColdLayer.width = size;
    usColdLayer.height = size;
  }
  const c = usColdLayer.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, usColdLayer.width, usColdLayer.height);
  c.setTransform(px, 0, 0, px, r * px, r * px);
  drawBossBody(c, kind, { ...p, x: 0, y: 0 });
  g.save();
  g.filter = `grayscale(${(0.7 * cold).toFixed(2)}) brightness(${(1 - 0.25 * cold).toFixed(2)})`;
  g.drawImage(usColdLayer, 0, 0, size, size, p.x - r, p.y - r, r * 2, r * 2);
  g.restore();
}

// 보스 한 마리(판 안 보스 그림을 그대로): (x, y) 발밑, grow 0 = 작은 벌레(불씨 없음) ~ 1 = 불씨를 삼킨 큰 몸
// cold = 아직 불씨를 삼키지 않은 보통 벌레(색이 식어 있다. filter를 모르는 브라우저에서는 그냥 같은 색)
// step = 걷는 중(usWalk + stride): 발은 땅에 붙어 있고 몸만 걸음에 맞춰 오르내린다
export function usBoss(g, kind, x, y, s, over = {}, glow = 1, cold = 0, step = null) {
  const p = baPose({ x, y, s, ...over });
  if (step) baWalkCue(p, step, step.stride);
  if (cold > 0.01) usColdBody(g, kind, p, cold);
  else drawBossBody(g, kind, p);
  if (glow > 0.01) {
    g.save();
    g.globalAlpha *= Math.min(1, glow);
    drawBossGlow(g, kind, p, p.heat);
    g.restore();
  }
}
// 걷다가 멈춘다: speed(그림 단위/초)로 T초, 마지막 stop초에 느려진다. dist = 나아간 거리, go = 걷는 정도(1 → 0)
export function usWalk(t, T, speed, stop) {
  const u = Math.min(t, T);
  const slow = Math.max(0, u - (T - stop)) / stop;
  return { dist: speed * (u - (stop / 2) * slow * slow), full: speed * (T - stop / 2), go: 1 - slow };
}
// 사람 하나: 걷는 동안은 나아간 거리만큼 다리가 돌고(그 자리에서 달리는 것처럼 보이지 않게), 서면 숨을 쉬고, hop 0~1이면 한 번 뛴다(그림자는 땅에)
export function usPerson(g, kind, x, y, s, opts, { walk = null, stride = GAIT_STRIDE.folk, t = 0, hop = 0, flip = false } = {}) {
  if (walk && walk.go > 0.02) return usSprite(g, kind, x, y, s, { ...opts, moving: true }, (walk.dist / (stride * s)) * 8, flip);
  if (!(hop > 0 && hop < 1)) return usSprite(g, kind, x, y, s, opts, eaBeat(t, false), flip);
  const p = hopPose(hop, 11 * s);
  g.save();
  g.fillStyle = 'rgba(4,6,15,0.4)';
  g.beginPath();
  g.ellipse(x, y, 11 * s * p.shadow, 3.6 * s * p.shadow, 0, 0, TAU);
  g.fill();
  g.translate(x, y - p.up);
  g.scale(p.sx, p.sy);
  usSprite(g, kind, 0, 0, s, { ...opts, air: true }, 0, flip);
  g.restore();
}
export const usBump = (t, at, dur) => (t < at || t > at + dur ? 0 : Math.sin(((t - at) / dur) * Math.PI));
// 등대 등실 자리(등대 그림 발밑 기준)
export const usLamp = (x, y, s) => ({ x, y: y - 116 * s });

// 네 사람: 이야기에서 부르는 이름 → 판 안 그림과 배율(도담은 몸집이 커서 조금 줄여야 키가 맞는다)
export const US_CAST = Object.freeze({
  pio: Object.freeze({ kind: 'pio', s: 1, stride: GAIT_STRIDE.pio, opts: Object.freeze({}) }),
  daol: Object.freeze({ kind: 'pio', s: 1, stride: GAIT_STRIDE.pio, opts: Object.freeze({ variant: 2 }) }),
  dodam: Object.freeze({ kind: 'dodam', s: 0.84, stride: GAIT_STRIDE.pio, opts: Object.freeze({}) }),
  nuri: Object.freeze({ kind: 'villager', s: 0.86, stride: GAIT_STRIDE.folk, opts: Object.freeze({ named: 'nuri', lit: 1 }) }),
});
export const US_NEAR = 1.2; // 이야기에서는 사람이 주인공이라 풍경보다 조금 크게
export function usActor(g, who, x, y, s, { pose = null, ...motion } = {}) {
  const c = US_CAST[who];
  usPerson(g, c.kind, x, y, s * c.s * US_NEAR, pose ? { ...c.opts, pose } : c.opts, { stride: c.stride, ...motion });
}
// 한 번 뛰기: at초부터 dur초(0~1, 그 밖에서는 0)
export const usHopAt = (t, at, dur = 0.55) => (t > at && t < at + dur ? (t - at) / dur : 0);
// 벌레 한 마리(판 안 그림 그대로, 왼쪽을 보려면 flip)
export function usBug(g, kind, x, y, s, f, { flip = false, spin = 0 } = {}) {
  g.save();
  g.translate(x, y);
  if (spin) g.rotate(spin);
  g.scale(flip ? -s : s, s);
  mbDrawWhole(g, kind, 0, f);
  g.restore();
}
// 바람: 가로로 흐르는 흰 줄 몇과 날리는 잎
export function usWind(g, w, h, t, s) {
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = '#dfeaff';
  for (let i = 0; i < 7; i++) {
    const long = (46 + (i % 3) * 26) * s;
    const x = ((t * (0.55 + (i % 4) * 0.12) + i * 0.37) % 1.5 - 0.25) * w;
    const y = h * (0.16 + ((i * 5) % 7) * 0.105);
    g.globalAlpha = 0.34 + 0.12 * (i % 2);
    g.lineWidth = (1.6 + (i % 2)) * s;
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x + long * 0.4, y - 7 * s, x + long * 0.7, y + 7 * s, x + long, y - 2 * s);
    g.stroke();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 9; i++) {
    const x = ((t * (0.42 + (i % 5) * 0.07) + i * 0.29) % 1.3 - 0.15) * w;
    const y = h * (0.2 + ((i * 3) % 8) * 0.09) + Math.sin(t * 5 + i * 2) * 7 * s;
    g.save();
    g.translate(x, y);
    g.rotate(t * 6 + i);
    g.fillStyle = i % 3 ? '#7fb06a' : '#d9b45a';
    g.beginPath();
    g.ellipse(0, 0, 4.2 * s, 2 * s, 0, 0, TAU);
    g.fill();
    g.restore();
  }
  g.restore();
}
// 별똥별 하나: k 0~1로 (x0, y0)에서 (x1, y1)까지. 꼬리는 온 길 쪽으로 가늘어진다
export function usStar(g, x0, y0, x1, y1, k, r) {
  if (k <= 0 || k >= 1) return;
  const x = lerp(x0, x1, k);
  const y = lerp(y0, y1, k);
  const q = Math.max(0, k - 0.32);
  const tx = lerp(x0, x1, q);
  const ty = lerp(y0, y1, q);
  const tail = g.createLinearGradient(tx, ty, x, y);
  tail.addColorStop(0, 'rgba(150,200,255,0)');
  tail.addColorStop(1, 'rgba(255,250,220,0.95)');
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = tail;
  g.lineWidth = r * 1.5;
  g.beginPath(); g.moveTo(tx, ty); g.lineTo(x, y); g.stroke();
  g.restore();
  usGlow(g, '#bfe0ff', x, y, r * 4, 0.8);
  g.fillStyle = '#fffbe6';
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}
// 등대와 그 불빛. power 0(거의 꺼짐)~1
export function usTower(g, x, y, s, t, power) {
  const lamp = usLamp(x, y, s);
  usGlow(g, '#ffc060', lamp.x, lamp.y, (34 + 84 * power) * s * (1 + 0.03 * Math.sin(t * 2.3)), 0.3 + 0.45 * power);
  usSprite(g, 'tower', x, y, s);
  if (power > 0) bsDrawEmber(g, lamp.x, lamp.y + 2 * s, (5 + 10 * power) * s * (1 + 0.06 * Math.sin(t * 9)), t, 1);
  return lamp;
}
// 새벽 하늘
export function usDawn(g, w, h, t, s, sun = US_SUN) {
  vsNight(g, w, h, t, { ...US_VISTA, moon: sun, tone: 'dawn' });
  usGlow(g, '#ffd08a', w * sun[0], h * 0.6, 96 * s, 0.4);
}
// 우리의 앞 살: 판의 우리(propArt.js)는 살이 굵어 누리 얼굴이 가린다. 여기서는 가운데를 비우고 안쪽 살을 가늘게
function usBars(g, x, y, s) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  penFigure(g, () => {
    for (const [at, wide] of [[-12.4, 2.2], [-6.9, 1], [6.9, 1], [12.4, 2.2]]) {
      penLimb(g, '#7c5a58', wide, p => { p.moveTo(at, 0); p.lineTo(at, -19); p.quadraticCurveTo(at * 0.92, -28, 0, -31); }, { light: '#c4a09a' });
    }
    for (const y0 of [-1.4]) penLimb(g, '#7c5a58', 2.8, p => { p.moveTo(-13.4, y0); p.quadraticCurveTo(0, y0 + 2.4, 13.4, y0); }, { light: '#c4a09a' });
    penBlob(g, '#e2a848', 0, -33, 3.2, 3, 0, { shade: '#96601f', light: '#ffe9a8', sx: 0.9, sy: 1, lx: 0.7, ly: 0.9, line: 0.7 });
  }, 1.1);
  g.restore();
}
// 우리에 갇힌 누리(cx, cy = 우리 바닥 가운데)
export function usCaged(g, cx, cy, s, t) {
  usGlow(g, '#ffb0c8', cx, cy - 20 * s, 46 * s, 0.55 + 0.1 * Math.sin(t * 3));
  usSprite(g, 'cageBack', cx, cy, s * 1.6);
  usGlow(g, '#ffe2a8', cx, cy - 22 * s, 30 * s, 0.95); // 어두운 우리 안에서도 누리가 보이게
  usSprite(g, 'villager', cx, cy - 3 * s, s * 0.95, { named: 'nuri', pose: t % 1.4 < 0.7 ? 'cheer' : null, lit: 1 });
  usBars(g, cx, cy, s * 1.6);
}
