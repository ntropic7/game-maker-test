// 이야기 그림(글과 순서는 storyText.js, 창은 story.js). 판 안 그림(sprites.js 정의 · bossArt.js · mobArt.js)을 캔버스에 직접 그린다.
// t = 그 장이 열린 뒤 흐른 초. 되풀이하지 않는다: 말풍선이 뜨는 때와 그림이 움직이는 때가 맞아야 하고(storyText.js의 셋째 칸),
// 부서진 등대가 다시 켜지거나 커진 벌레가 도로 작아지면 이야기가 거꾸로 간다. 끝난 뒤에는 숨 쉬고 흔들리는 것만 남는다
import { eaBeat, eaSprite } from '../render/emberArt.js';
import { GAIT_STRIDE, hopPose } from '../render/gait.js';
import { glowSprite } from '../render/particles.js';
import { baPose, baWalkCue, drawBossBody, drawBossGlow } from '../render/bossArt.js';
import { bsDrawEmber } from '../render/bossStage.js';
import { mbDrawWhole } from '../render/mobArt.js';
import { penBlob, penFigure, penLimb } from '../render/pen.js';
import { vsNight } from '../render/vistaArt.js';
import { TAU, clamp, lerp, easeInCubic, easeOutCubic, easeInOutSine } from '../core/math.js';

// 움직임 줄이기 · 이야기 목록의 작은 그림: 장마다 가장 많이 말하는 순간 한 장
export const US_STILL = Object.freeze({ ember: 1.2, crash: 3.05, swallow: 4.2, lost: 1.2, hope: 5.3, taken: 1.4, swarm: 3.2, stars: 3.5, dim: 6, moon: 3, home: 1.05, away: 2.2 });

// ── 그림: 판 안 그림 하나를 발밑 (x, y)에 scale로(flip이면 좌우 반전). 구워 둔 그림을 붙인다(emberArt.js) ──
const usSprite = eaSprite;

function usGlow(g, color, x, y, r, alpha) {
  g.save();
  g.globalCompositeOperation = 'screen';
  g.globalAlpha = alpha;
  g.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  g.restore();
}

// 하늘 · 별 · 땅(vistaArt.js, 시작 화면과 같은 풍경). dim(0~1)이 크면 더 어둡다(등대 불이 약해진 장면)
const US_VISTA = Object.freeze({ px: 2, ground: 0.76, moon: Object.freeze([0.13, 0.32, 17]) });
const US_SUN = Object.freeze([0.3, 0.82, 30]);
const usBackdrop = (g, w, h, t, dim = 0) => vsNight(g, w, h, t, { ...US_VISTA, dim });

// 나방 한 마리(날개 그림 + 불씨 몸 + 두 눈). trail이면 불꼬리(불로 날아드는 중)
function usMoth(g, x, y, s, t, i, trailTo = null) {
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

function usTree(g, x, y, s, v) {
  usSprite(g, 'tree', x, y, s, { variant: v });
}

// 식은 몸은 따로 한 장에 그린 뒤 통째로 물을 뺀다. 색 필터를 켠 채 바로 그리면 몸 조각마다 화면만 한 층이 하나씩 생겨
// 이 두 장(들이받기 · 삼키기)만 초당 서너 장으로 떨어졌다
const US_COLD_R = 262; // 발밑에서 뿔 끝까지(기울어도 잘리지 않는 반지름, 보스 1배 기준)
let usColdLayer = null;
function usColdBody(g, kind, p, cold) {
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
function usBoss(g, kind, x, y, s, over = {}, glow = 1, cold = 0, step = null) {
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
function usWalk(t, T, speed, stop) {
  const u = Math.min(t, T);
  const slow = Math.max(0, u - (T - stop)) / stop;
  return { dist: speed * (u - (stop / 2) * slow * slow), full: speed * (T - stop / 2), go: 1 - slow };
}
// 사람 하나: 걷는 동안은 나아간 거리만큼 다리가 돌고(그 자리에서 달리는 것처럼 보이지 않게), 서면 숨을 쉬고, hop 0~1이면 한 번 뛴다(그림자는 땅에)
function usPerson(g, kind, x, y, s, opts, { walk = null, stride = GAIT_STRIDE.folk, t = 0, hop = 0, flip = false } = {}) {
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
const usBump = (t, at, dur) => (t < at || t > at + dur ? 0 : Math.sin(((t - at) / dur) * Math.PI));
// 등대 등실 자리(등대 그림 발밑 기준)
const usLamp = (x, y, s) => ({ x, y: y - 116 * s });

// 네 사람: 이야기에서 부르는 이름 → 판 안 그림과 배율(도담은 몸집이 커서 조금 줄여야 키가 맞는다)
const US_CAST = Object.freeze({
  pio: Object.freeze({ kind: 'pio', s: 1, stride: GAIT_STRIDE.pio, opts: Object.freeze({}) }),
  daol: Object.freeze({ kind: 'pio', s: 1, stride: GAIT_STRIDE.pio, opts: Object.freeze({ variant: 2 }) }),
  dodam: Object.freeze({ kind: 'dodam', s: 0.84, stride: GAIT_STRIDE.pio, opts: Object.freeze({}) }),
  nuri: Object.freeze({ kind: 'villager', s: 0.86, stride: GAIT_STRIDE.folk, opts: Object.freeze({ named: 'nuri', lit: 1 }) }),
});
const US_NEAR = 1.2; // 이야기에서는 사람이 주인공이라 풍경보다 조금 크게
function usActor(g, who, x, y, s, { pose = null, ...motion } = {}) {
  const c = US_CAST[who];
  usPerson(g, c.kind, x, y, s * c.s * US_NEAR, pose ? { ...c.opts, pose } : c.opts, { stride: c.stride, ...motion });
}
// 한 번 뛰기: at초부터 dur초(0~1, 그 밖에서는 0)
const usHopAt = (t, at, dur = 0.55) => (t > at && t < at + dur ? (t - at) / dur : 0);
// 벌레 한 마리(판 안 그림 그대로, 왼쪽을 보려면 flip)
function usBug(g, kind, x, y, s, f, { flip = false, spin = 0 } = {}) {
  g.save();
  g.translate(x, y);
  if (spin) g.rotate(spin);
  g.scale(flip ? -s : s, s);
  mbDrawWhole(g, kind, 0, f);
  g.restore();
}
// 바람: 가로로 흐르는 흰 줄 몇과 날리는 잎
function usWind(g, w, h, t, s) {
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
function usStar(g, x0, y0, x1, y1, k, r) {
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
function usTower(g, x, y, s, t, power) {
  const lamp = usLamp(x, y, s);
  usGlow(g, '#ffc060', lamp.x, lamp.y, (34 + 84 * power) * s * (1 + 0.03 * Math.sin(t * 2.3)), 0.3 + 0.45 * power);
  usSprite(g, 'tower', x, y, s);
  if (power > 0) bsDrawEmber(g, lamp.x, lamp.y + 2 * s, (5 + 10 * power) * s * (1 + 0.06 * Math.sin(t * 9)), t, 1);
  return lamp;
}
// 새벽 하늘
function usDawn(g, w, h, t, s, sun = US_SUN) {
  vsNight(g, w, h, t, { ...US_VISTA, moon: sun, tone: 'dawn' });
  usGlow(g, '#ffd08a', w * sun[0], h * 0.6, 96 * s, 0.4);
}

// 장면들(t = 그 장이 열린 뒤 흐른 초)
const US_SCENES = {
  // 등대가 밤새 마을을 비춘다. 벌레는 불빛 가장자리까지 왔다가 밀려난다
  ember(g, w, h, t) {
    usBackdrop(g, w, h, t, 0);
    const s = h / 235;
    const gx = w * 0.5;
    const gy = h * 0.92;
    const lamp = usLamp(gx, gy, s);
    // 등대 불빛 두 줄기(천천히 돈다)
    g.save();
    g.globalCompositeOperation = 'screen';
    for (const side of [-1, 1]) {
      const a = side * (0.95 + 0.22 * Math.sin(t * 0.7)) - Math.PI / 2;
      const grad = g.createRadialGradient(lamp.x, lamp.y, 6, lamp.x, lamp.y, w * 0.62);
      grad.addColorStop(0, 'rgba(255,224,150,0.5)');
      grad.addColorStop(1, 'rgba(255,190,90,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(lamp.x, lamp.y);
      g.arc(lamp.x, lamp.y, w * 0.62, a - 0.17, a + 0.17);
      g.closePath();
      g.fill();
    }
    g.restore();
    usTree(g, w * 0.07, h * 0.9, s * 0.85, 1);
    usTree(g, w * 0.94, h * 0.92, s * 0.85, 2);
    usSprite(g, 'house', w * 0.23, h * 0.9, s * 0.78, { variant: 1, lit: 4 });
    usSprite(g, 'house', w * 0.77, h * 0.91, s * 0.78, { variant: 2, lit: 4 }, 0, true);
    usTower(g, gx, gy, s, t, 1);
    [[-1, 0.3], [1, 0.22], [1, 0.5]].forEach(([side, my], i) => {
      const push = Math.abs(Math.sin(t * 0.9 + i * 1.7)); // 다가왔다가(0) 불빛에 밀려난다(1)
      usMoth(g, w * (0.5 + side * (0.36 + 0.09 * push)), h * my + Math.sin(t * 1.6 + i) * 6 * s, s * 0.62, t, i);
    });
    usActor(g, 'pio', w * 0.36, h * 0.98, s * 0.92, { t });
    usActor(g, 'nuri', w * 0.63, h * 0.98, s * 0.92, { t: t + 0.7, flip: true });
  },
  // 멀리서 점 하나가 다가온다(~2.6초) → 쾅 → 불이 세 조각으로 흩어지고 어두워진다. 장수풍뎅이는 땅에 떨어져 있다
  crash(g, w, h, t) {
    const hit = 2.6;
    const past = t - hit;
    const shake = past > 0 ? Math.exp(-past * 5) * 7 : 0;
    g.save();
    g.translate(Math.sin(t * 70) * shake, Math.cos(t * 61) * shake);
    const dark = clamp(past / 0.8, 0, 1);
    usBackdrop(g, w, h, t, dark * 0.75);
    const s = h / 235;
    const lx = w * 0.46;
    const ly = h * 0.94;
    const lamp = usLamp(lx, ly, s);
    usTree(g, w * 0.05, h * 0.92, s * 0.85, 0);
    usTree(g, w * 0.96, h * 0.93, s * 0.85, 2);
    usTower(g, lx, ly, s, t, past < 0 ? 1 : 0.12 * (1 - 0.4 * dark));
    usActor(g, 'pio', w * 0.17, h * 0.98, s * 0.9, { t, hop: usHopAt(t, hit + 0.02, 0.5) });
    usActor(g, 'nuri', w * 0.3, h * 0.985, s * 0.9, { t: t + 0.7, pose: past > 0.1 ? 'crouch' : null });
    // 장수풍뎅이: 오른쪽 하늘의 점에서 커지며 날아와 부딪고, 튕겨서 오른쪽 땅에 떨어진다(아직 작고 불이 없다)
    const k = clamp((t - 0.4) / (hit - 0.4), 0, 1);
    const landX = w * 0.82;
    const landY = h * 0.95;
    if (past < 0) {
      if (k > 0) usBoss(g, 'beetle', lerp(w * 0.98, lamp.x + 24 * s, easeInCubic(k)), lerp(h * 0.12, lamp.y + 40 * s, easeInCubic(k)), lerp(0.05, 0.4, easeInCubic(k)) * s, { time: t * 3, mode: 'charge', k: 1, open: 1, lean: -0.5, eyes: 1, heat: 0.2, shadow: 0 }, 0, 1);
    } else {
      const q = clamp(past / 0.95, 0, 1);
      const bounce = Math.sin(q * Math.PI) * 78 * s;
      const down = q >= 1;
      usBoss(g, 'beetle', lerp(lamp.x + 24 * s, landX, q), lerp(lamp.y + 40 * s, landY, q * q) - bounce, 0.4 * s, { time: t, mode: down ? 'still' : 'charge', k: 1, open: down ? 0 : 0.3, lean: down ? 0.12 * Math.sin(t * 6) * Math.exp(-(past - 0.95) * 1.6) : 0.9 * Math.min(1, past * 2), eyes: down ? 0.7 : 1, heat: 0.2, shadow: down ? 1 : 0 }, 0, 1);
    }
    // 쾅
    if (past > 0) {
      const f = Math.exp(-past * 6);
      usGlow(g, '#fff4d0', lamp.x, lamp.y, 170 * s * (1 - f * 0.4), f);
      if (f > 0.01) {
        g.save();
        g.globalAlpha = f;
        g.strokeStyle = '#fff0c0';
        g.lineWidth = 5 * s;
        g.beginPath();
        g.arc(lamp.x, lamp.y, (20 + 260 * (1 - f)) * s, 0, TAU);
        g.stroke();
        g.restore();
      }
      // 세 조각: 왼쪽 밖 · 산 너머 · 오른쪽 땅(여기 것은 남아서 탄다)
      const to = [[-0.62, 0.3, 0.5], [0.16, -0.5, 0.35], [0.23, 0.42, 0.62]];
      to.forEach(([dx, dy, up], i) => {
        const e = easeOutCubic(clamp(past / 1.7, 0, 1));
        for (let j = 5; j >= 0; j--) {
          const q = clamp(e - j * 0.035, 0, 1);
          const x = lamp.x + dx * w * q;
          const y = lamp.y + (dy * h * q * q - Math.sin(q * Math.PI) * h * 0.3 * up);
          if (!j) bsDrawEmber(g, x, y, 8.5 * s, t + i, 1);
          else if (e < 0.98) usGlow(g, '#ff9a40', x, y, (13 - j * 1.6) * s, 0.4 - j * 0.05);
        }
      });
    }
    g.restore();
  },
  // 한 조각씩 삼키고 커진다: 세 칸. 작은 벌레 → 불이 떨어진다 → 꿀꺽 → 부풀어 오른다
  swallow(g, w, h, t) {
    const cells = [
      { kind: 'kingBurr', sky: ['#1c1030', '#43203a'], big: 0.62, small: 0.22, mouth: -24 },
      { kind: 'queenSpider', sky: ['#100c2c', '#2c1c50'], big: 0.5, small: 0.17, mouth: -18 },
      { kind: 'beetle', sky: ['#220c14', '#5a2018'], big: 0.5, small: 0.18, mouth: -20 },
    ];
    const s = h / 235;
    const cw = w / 3;
    const slant = 16 * s;
    cells.forEach((cell, i) => {
      const x0 = i * cw;
      g.save();
      g.beginPath();
      g.moveTo(x0 + (i ? slant : -4), 0);
      g.lineTo(x0 + cw + (i < 2 ? slant : 4), 0);
      g.lineTo(x0 + cw + (i < 2 ? -slant : 4), h);
      g.lineTo(x0 + (i ? -slant : -4), h);
      g.closePath();
      g.clip();
      usBackdrop(g, w, h, t, 0.3);
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, cell.sky[0]);
      sky.addColorStop(1, cell.sky[1]);
      g.globalAlpha = 0.66;
      g.fillStyle = sky;
      g.fillRect(x0 - slant * 2, 0, cw + slant * 4, h);
      g.globalAlpha = 1;
      const at = 0.5 + i * 0.45; // 왼쪽부터 차례로
      const fall = clamp((t - at) / 0.7, 0, 1);
      const gulp = at + 0.7;
      const up = clamp((t - gulp - 0.15) / 0.7, 0, 1);
      const swell = up <= 0 ? 0 : 1 - Math.exp(-up * 5) * Math.cos(up * 9) * (1 - up);
      const cx = x0 + cw / 2;
      const cy = h * 0.93;
      const size = lerp(cell.small, cell.big, clamp(swell, 0, 1.15)) * s;
      const squash = 1 + 0.18 * usBump(t, gulp, 0.18);
      const lit = clamp((t - gulp) / 0.5, 0, 1);
      if (i === 1) usWeb(g, cx, h * 0.06, cw * 0.62, 0.55 - 0.3 * lit);
      if (lit > 0) usGlow(g, '#ff7a2a', cx, cy - 70 * s * swell, 100 * s * swell, 0.55);
      usBoss(g, cell.kind, cx, cy, size, { time: t + i, sx: squash, sy: 1 / squash, eyes: lit, heat: 0.75 + 0.3 * Math.sin(t * 4 + i) * lit, open: usBump(t, gulp + 0.3, 1.1) > 0.25 ? 1 : 0, mode: 'still' }, lit, 1 - lit);
      if (fall > 0 && fall < 1) bsDrawEmber(g, cx, lerp(-20 * s, cy + cell.mouth * s, easeInCubic(fall)), 8 * s, t + i, 1);
      const flash = usBump(t, gulp, 0.3);
      if (flash > 0) usGlow(g, '#fff0c0', cx, cy + cell.mouth * s, 60 * s, flash);
      g.restore();
      if (i) {
        g.strokeStyle = 'rgba(255,210,130,0.75)';
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(x0 + slant, 0);
        g.lineTo(x0 - slant, h);
        g.stroke();
      }
    });
  },
  // 장수풍뎅이가 뿔에 누리의 우리를 매달고 등대에서 멀어진다. 세 사람은 왼쪽에 모여 있고, 주민들은 나무 밑에 웅크렸다
  lost(g, w, h, t) {
    usCarry(g, w, h, t);
    const s = h / 235;
    usActor(g, 'dodam', w * 0.07, h * 0.97, s * 0.86, { t: t + 0.4 });
    usActor(g, 'daol', w * 0.19, h * 0.985, s * 0.86, { t: t + 0.9 });
    usActor(g, 'pio', w * 0.32, h * 0.995, s * 0.88, { t, hop: usHopAt(t, 1.5) });
    usPerson(g, 'villager', w * 0.83, h * 0.995, s * 0.8, { variant: 2, pose: 'crouch' }, { t: t + 0.9, flip: true });
    usPerson(g, 'villager', w * 0.95, h * 0.98, s * 0.8, { variant: 3, pose: 'crouch' }, { t: t + 0.4, flip: true });
    [[0.27, 0.36], [0.43, 0.56]].forEach(([mx, my], i) => usMoth(g, w * mx + Math.sin(t * 1.3 + i) * 8 * s, h * my + Math.cos(t * 1.1 + i * 2) * 5 * s, s * 0.7, t, i));
  },
  // 2단계 앞: 또 잡혀간다. 바람이 세고, 피오가 뒤쫓아 뛴다
  taken(g, w, h, t) {
    usCarry(g, w, h, t);
    const s = h / 235;
    const run = usWalk(t, 2.2, 74 * s, 0.4);
    usActor(g, 'pio', w * 0.3 - (run.full - run.dist), h * 0.99, s * 0.92, { walk: run, t });
    usWind(g, w, h, t, s);
  },
  // 산 쪽에서 등대벌레가 줄지어 온다. 두 번째 말("종 치면")에서 등대가 종을 울린다
  swarm(g, w, h, t) {
    const s = h / 235;
    usBackdrop(g, w, h, t, 0.25);
    usBoss(g, 'beetle', w * 0.88, h * 0.82, 0.46 * s, { time: t, mode: 'still', heat: 0.8 + 0.2 * Math.sin(t * 4) }, 1);
    const tx = w * 0.27;
    const lamp = usTower(g, tx, h * 0.92, s * 0.96, t, 0.8);
    const ring = t - 2;
    if (ring > 0) {
      g.save();
      g.strokeStyle = '#ffe08a';
      g.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const k = (ring * 0.9 + i / 3) % 1;
        g.globalAlpha = (1 - k) * 0.85;
        g.lineWidth = 3 * s;
        for (const side of [0, Math.PI]) { g.beginPath(); g.arc(lamp.x, lamp.y, (22 + 46 * k) * s, side - 0.5, side + 0.5); g.stroke(); }
      }
      g.restore();
    }
    // 네 마리씩 네 줄. 앞줄이 화면 가운데를 조금 지난 데서 멈춘다
    const march = usWalk(t, 5.5, 19 * s, 0.8);
    for (let row = 0; row < 4; row++) {
      for (let col = 3; col >= 0; col--) {
        const x = w * 0.96 + (col * 40 + (row % 2) * 17) * s - march.dist;
        const y = h * (0.79 + row * 0.066);
        if (x > w + 40 * s) continue;
        usBug(g, 'gnawer', x, y, s * 0.72, Math.floor(march.dist / (3 * s) + row * 2 + col * 3) % 8, { flip: true });
      }
    }
    usActor(g, 'dodam', w * 0.1, h * 0.97, s * 0.88, { t: t + 0.4 });
    usActor(g, 'daol', w * 0.4, h * 0.96, s * 0.88, { t: t + 0.9 });
    usActor(g, 'pio', w * 0.5, h * 0.99, s * 0.92, { t });
    usWind(g, w, h, t, s);
  },
  // 별똥별: 처음에는 예쁘게 흐르다가(~2초), 큰 것이 벌레 머리 위로 떨어진다
  stars(g, w, h, t) {
    const s = h / 235;
    usBackdrop(g, w, h, t, 0);
    for (let i = 0; i < 5; i++) {
      const k = ((t * 0.55 + i * 0.41) % 2.1) / 0.8;
      usStar(g, w * (0.2 + i * 0.17), -8 * s, w * (0.42 + i * 0.17), h * (0.26 + (i % 3) * 0.08), k, 1.6 * s);
    }
    usTower(g, w * 0.93, h * 0.88, s * 0.7, t, 0.8);
    // 땅에 떨어지는 것: [떨어지는 때, 자리, 맞는 벌레]
    for (const [at, px, py, kind, flip] of [[2.5, 0.7, 0.95, 'gnawer', true], [4.2, 0.83, 0.985, 'biter', true], [6.1, 0.6, 0.9, 'apple', true]]) {
      const x = w * px;
      const y = h * py;
      const hit = t - at;
      if (hit < 0) {
        usBug(g, kind, x + Math.max(0, -hit) * 9 * s, y, s * 0.74, Math.floor(t * 9) % 8, { flip });
        usStar(g, x - w * 0.42, -20 * s, x, y - 8 * s, clamp((t - at + 0.6) / 0.6, 0, 1), 5 * s);
        continue;
      }
      const f = Math.exp(-hit * 5);
      if (hit < 1) usBug(g, kind, x + hit * 74 * s, y - Math.sin(Math.min(1, hit) * Math.PI) * 52 * s, s * 0.74, 2, { flip, spin: hit * 9 });
      usGlow(g, '#cfe6ff', x, y - 6 * s, (30 + 60 * (1 - f)) * s, f);
      if (f > 0.02) {
        g.save();
        g.globalAlpha = f;
        g.strokeStyle = '#f2f8ff';
        g.lineWidth = 4 * s;
        g.beginPath(); g.ellipse(x, y, (14 + 60 * (1 - f)) * s, (5 + 20 * (1 - f)) * s, 0, 0, TAU); g.stroke();
        g.restore();
      }
    }
    usActor(g, 'dodam', w * 0.1, h * 0.97, s * 0.9, { t: t + 0.4 });
    usActor(g, 'daol', w * 0.23, h * 0.985, s * 0.9, { t: t + 0.9, hop: usHopAt(t, 0.4) });
    usActor(g, 'pio', w * 0.37, h * 0.99, s * 0.94, { t, hop: usHopAt(t, 1.7) });
  },
  // 등대 불이 가늘어진다. 셋째 말에서 등불을 든 주민들이 들어오고 불이 도로 커진다
  dim(g, w, h, t) {
    const s = h / 235;
    const fade = easeInOutSine(clamp(t / 2.6, 0, 1));
    const refill = easeInOutSine(clamp((t - 6.4) / 1.2, 0, 1));
    const power = 0.75 - 0.68 * fade + 0.6 * refill;
    usBackdrop(g, w, h, t, 0.95 * fade * (1 - 0.6 * refill));
    usTree(g, w * 0.04, h * 0.91, s * 0.85, 1);
    usTower(g, w * 0.58, h * 0.92, s, t, power);
    const walk = usWalk(Math.max(0, t - 3.6), 2.8, 46 * s, 0.4);
    if (t > 3.6) {
      for (let i = 2; i >= 0; i--) {
        const x = w * 0.74 + i * 31 * s + (walk.full - walk.dist);
        usGlow(g, '#ffdc96', x - 8 * s, h * 0.97 - 22 * s, 30 * s, 0.7);
        usPerson(g, 'villager', x, h * (0.975 + (i % 2) * 0.012), s * 0.84, { variant: i + 1, lit: 1 }, { walk, t: t + i * 0.6, flip: true });
      }
    }
    usActor(g, 'dodam', w * 0.13, h * 0.97, s * 0.9, { t: t + 0.4 });
    usActor(g, 'daol', w * 0.27, h * 0.985, s * 0.9, { t: t + 0.9 });
    usActor(g, 'pio', w * 0.41, h * 0.99, s * 0.94, { t });
  },
  // 붉은 달 아래 보스 셋이 나란히 서 있다. 눈과 몸의 불이 숨 쉬듯 커졌다 작아진다
  moon(g, w, h, t) {
    const s = h / 235;
    vsNight(g, w, h, t, { ...US_VISTA, moon: US_RED_MOON, tone: 'red' });
    usGlow(g, '#ff5a3a', w * US_RED_MOON[0], h * US_VISTA.ground * US_RED_MOON[1], 104 * s, 0.4 + 0.08 * Math.sin(t * 2));
    const heat = 0.95 + 0.3 * Math.sin(t * 3.4);
    usBoss(g, 'kingBurr', w * 0.55, h * 0.87, 0.36 * s, { time: t, mode: 'still', heat, eyes: 1 }, 1);
    usBoss(g, 'queenSpider', w * 0.93, h * 0.87, 0.3 * s, { time: t + 1, mode: 'still', heat, eyes: 1 }, 1);
    usBoss(g, 'beetle', w * 0.74, h * 0.92, 0.5 * s, { time: t + 2, mode: 'still', heat, eyes: 1, open: usBump(t, 0.6, 1.4) > 0.25 ? 1 : 0 }, 1);
    usActor(g, 'dodam', w * 0.07, h * 0.97, s * 0.9, { t: t + 0.4 });
    usActor(g, 'daol', w * 0.19, h * 0.985, s * 0.9, { t: t + 0.9 });
    usActor(g, 'pio', w * 0.32, h * 0.99, s * 0.94, { t });
  },
  // 깬 다음 날 새벽: 등대에 불이 돌아왔고 넷이 모였다. 처음에는 저마다 뛰며 좋아한다
  home(g, w, h, t) {
    const s = h / 235;
    usDawn(g, w, h, t, s);
    usTree(g, w * 0.04, h * 0.9, s * 0.8, 2);
    usSprite(g, 'house', w * 0.93, h * 0.89, s * 0.74, { variant: 2, lit: 4 }, 0, true);
    usTower(g, w * 0.74, h * 0.91, s * 0.98, t, 0.8);
    const glad = i => (t < 2.4 ? ((t * 1.15 + i * 0.31) % 1) / 0.72 : 0);
    const pose = t < 2.4 ? 'cheer' : null;
    usActor(g, 'dodam', w * 0.12, h * 0.97, s * 0.92, { t: t + 0.4, hop: glad(2), pose });
    usActor(g, 'daol', w * 0.27, h * 0.985, s * 0.92, { t: t + 0.9, hop: glad(1), pose });
    usActor(g, 'pio', w * 0.43, h * 0.99, s * 0.96, { t, hop: glad(0), pose });
    usActor(g, 'nuri', w * 0.59, h * 0.985, s * 0.96, { t: t + 0.7, flip: true, hop: glad(3), pose });
  },
  // 장수풍뎅이가 산 너머로 사라진다. 강 건너에는 불 꺼진 등대 하나가 안개 속에 서 있다(2탄 안개 나루)
  away(g, w, h, t) {
    const s = h / 235;
    usDawn(g, w, h, t, s, US_AWAY_SUN);
    const k = clamp(t / 3.4, 0, 1);
    if (k < 1) usBoss(g, 'beetle', lerp(w * 0.46, w * 0.13, k), lerp(h * 0.42, h * 0.2, Math.sin(k * Math.PI * 0.5)), lerp(0.34, 0.03, easeOutCubic(k)) * s, { time: t * 3, mode: 'charge', k: 1, open: 1, lean: -0.35, eyes: 0, heat: 0, shadow: 0 }, 0, 0.6);
    // 강: 납작한 색 띠 셋
    const top = h * 0.68;
    const bank = h * 0.83;
    for (const [q, color] of [[0, '#f2a27e'], [0.3, '#d9878a'], [0.68, '#b06f8e']]) { g.fillStyle = color; g.fillRect(0, top + (bank - top) * q, w, (bank - top) * (1 - q) + 6 * s); }
    g.fillStyle = '#ffcf9a';
    for (let i = 0; i < 14; i++) {
      const y = top + 5 * s + (((i * 7) % 11) / 11) * (bank - top - 5 * s);
      g.beginPath(); g.roundRect((((i * 0.618) % 1) * 1.1 - 0.05) * w + Math.sin(t * 1.3 + i) * 5 * s, y, (12 + ((i * 13) % 17)) * s, 1.8 * s, 0.9 * s); g.fill();
    }
    // 강 건너 나루: 불 꺼진 등대
    const fx = w * 0.79;
    g.fillStyle = '#7e5478';
    g.beginPath(); g.ellipse(fx, top + 2 * s, 62 * s, 12 * s, 0, Math.PI, TAU); g.fill();
    g.save();
    g.filter = 'brightness(0.62) saturate(0.7)';
    usSprite(g, 'tower', fx, top - 6 * s, s * 0.5);
    g.restore();
    // 안개: 나중 말("원래 꺼져 있었어?")에서 짙어진다
    const fog = 0.35 + 0.35 * clamp((t - 4) / 2, 0, 1);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = `rgba(236,222,240,${(fog * (0.5 + 0.14 * i)).toFixed(3)})`;
      g.beginPath(); g.ellipse(fx + Math.sin(t * 0.4 + i * 1.8) * 26 * s + (i - 1.5) * 22 * s, top - (6 - i * 5) * s, (46 + i * 7) * s, (8 + i) * s, 0, 0, TAU); g.fill();
    }
    // 이쪽 둑
    g.fillStyle = '#4a7a58';
    g.beginPath(); g.moveTo(0, bank); for (let i = 0; i <= 12; i++) g.lineTo((i / 12) * w, bank + Math.sin(i * 1.7) * 2.4 * s); g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill();
    g.fillStyle = '#6a9a5e';
    g.beginPath(); g.moveTo(0, bank + 6 * s); for (let i = 0; i <= 12; i++) g.lineTo((i / 12) * w, bank + 6 * s + Math.sin(i * 1.7 + 0.6) * 2.4 * s); g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill();
    usActor(g, 'dodam', w * 0.1, h * 0.975, s * 0.92, { t: t + 0.4 });
    usActor(g, 'daol', w * 0.24, h * 0.99, s * 0.92, { t: t + 0.9 });
    usActor(g, 'pio', w * 0.39, h * 0.985, s * 0.96, { t, hop: usHopAt(t, 0.5) });
    usActor(g, 'nuri', w * 0.52, h * 0.99, s * 0.96, { t: t + 0.7, pose: t < 1.6 ? 'cheer' : null, hop: usHopAt(t, 0.3) });
  },
  // 세 사람이 구한 사람들을 데리고 걸어 들어온다. 불 셋이 하나씩 등대로 돌아가면 하늘이 밝아지고 다 같이 뛰며 기뻐한다
  hope(g, w, h, t) {
    const s = h / 235;
    const landed = [1.3, 2.4, 3.5].reduce((n, at) => n + clamp((t - at) / 0.35, 0, 1), 0);
    const dawn = easeInOutSine(clamp((t - 3.5) / 1.6, 0, 1));
    usBackdrop(g, w, h, t, 0.3 * (1 - dawn));
    if (dawn > 0) {
      g.save();
      g.globalAlpha = dawn;
      vsNight(g, w, h, t, { ...US_VISTA, moon: US_SUN, tone: 'dawn' });
      g.restore();
      usGlow(g, '#ffd08a', w * US_SUN[0], h * 0.6, 90 * s * dawn, 0.4 * dawn);
    }
    const tx = w * 0.82;
    const ty = h * 0.88;
    const lamp = usLamp(tx, ty, s * 0.9);
    usGlow(g, '#ffc060', lamp.x, lamp.y, (22 + 26 * landed) * s, (0.3 + 0.2 * landed) * (1 - 0.5 * dawn));
    usTree(g, w * 0.05, h * 0.9, s * 0.8, 2);
    usSprite(g, 'tower', tx, ty, s * 0.9);
    if (landed > 0) bsDrawEmber(g, lamp.x, lamp.y + 2 * s, (4 + 3.6 * landed) * s, t, 1);
    // 불 셋: 왼쪽 위에서 하나씩 등실로
    [[0.12, 0.2], [0.3, 0.12], [0.48, 0.2]].forEach(([ex, ey], i) => {
      const k = easeInOutSine(clamp((t - 0.5 - i * 1.1) / 0.8, 0, 1));
      if (k >= 1) return;
      const x = lerp(w * ex, lamp.x, k);
      const y = lerp(h * ey, lamp.y, k) - Math.sin(k * Math.PI) * 26 * s;
      bsDrawEmber(g, x, y + Math.sin(t * 2 + i) * 2.5 * s, 9 * s, t + i * 1.3, clamp(t / 0.3, 0, 1));
    });
    const walk = usWalk(t, 2.8, 62 * s, 0.4);
    const px = w * 0.6 - (walk.full - walk.dist);
    const py = h * 0.97;
    const glad = i => (t < 3.9 ? 0 : (((t - 3.9) * 1.1 + i * 0.31) % 1) / 0.72); // 불 셋이 다 돌아온 뒤 저마다 뛴다
    usGlow(g, '#ffe6a0', px + 10 * s, py - 30 * s, 46 * s, 0.55);
    const line = ['dodam', 2, 'daol', 1]; // 뒤에서 앞으로. 수는 주민의 생김새
    line.forEach((who, j) => {
      const i = line.length - j;
      const x = px - i * 37 * s;
      const y = py + (i % 2) * 2 * s;
      if (typeof who === 'string') usActor(g, who, x, y, s * 0.95, { walk, t: t + i * 0.6, hop: glad(i), pose: t < 3.9 ? null : 'cheer' });
      else usPerson(g, 'villager', x, y, s * 0.86 * US_NEAR, { variant: who, lit: 1, pose: t < 3.9 ? null : 'cheer' }, { walk, t: t + i * 0.6, hop: glad(i) });
    });
    usActor(g, 'pio', px, py, s, { walk, t, hop: glad(0), pose: t < 3.9 ? null : 'cheer' });
  },
};
const US_RED_MOON = Object.freeze([0.74, 0.34, 34]);
const US_AWAY_SUN = Object.freeze([0.36, 0.8, 26]);

// 불 꺼진 등대를 뒤로하고 장수풍뎅이가 누리의 우리를 뿔에 매달고 간다(8초 걷고 멈춰 선다)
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
function usCarry(g, w, h, t) {
  usBackdrop(g, w, h, t, 0.85);
  const s = h / 235;
  usSprite(g, 'tower', w * 0.13, h * 0.8, s * 0.5);
  usGlow(g, '#ff9a40', w * 0.13, h * 0.8 - 58 * s, 13 * s, 0.25 + 0.15 * Math.sin(t * 7));
  const pace = usWalk(t, 8, 9 * s, 0.7);
  const step = { walk: pace.dist / (34 * s), go: pace.go, ux: 1, uy: 0, stride: 34 * s };
  const bx = w * 0.5 + pace.dist;
  const by = h * 0.83;
  usTree(g, w * 0.97, h * 0.9, s * 0.95, 2);
  usBoss(g, 'beetle', bx, by, 0.64 * s, { time: t, mode: 'walk', heat: 0.9 + 0.15 * Math.sin(t * 5) }, 1, 0, step);
  const lift = Math.abs(Math.sin(step.walk * TAU)) * 4.6 * s * step.go; // 몸이 걸음에 맞춰 오르내린 만큼(baWalkCue)
  // 큰 뿔 끝에 사슬로 매달린 우리: 몸 옆으로 크게 빼서 누리가 바로 보이게
  const hx = bx + 27 * s + Math.sin(step.walk * TAU) * 3.3 * s * step.go;
  const hy = by - 114 * s - lift;
  const cx = bx + 74 * s + Math.sin(t * 2.3) * 5 * s;
  const cy = by - 58 * s - lift * 0.7;
  g.strokeStyle = '#120a08';
  g.lineWidth = 3.6 * s;
  g.beginPath();
  g.moveTo(hx, hy);
  g.quadraticCurveTo(hx + 34 * s, hy - 10 * s, cx, cy - 46 * s);
  g.stroke();
  g.strokeStyle = '#c79a5a';
  g.lineWidth = 1.7 * s;
  g.stroke();
  usGlow(g, '#ffb0c8', cx, cy - 20 * s, 46 * s, 0.55 + 0.1 * Math.sin(t * 3));
  usSprite(g, 'cageBack', cx, cy, s * 1.6);
  usGlow(g, '#ffe2a8', cx, cy - 22 * s, 30 * s, 0.95); // 어두운 우리 안에서도 누리가 보이게
  usSprite(g, 'villager', cx, cy - 3 * s, s * 0.95, { named: 'nuri', pose: t % 1.4 < 0.7 ? 'cheer' : null, lit: 1 });
  usBars(g, cx, cy, s * 1.6);
}
// 거미줄(가운데 칸 위)
function usWeb(g, x, y, r, alpha) {
  g.save();
  g.globalAlpha = Math.max(0, alpha);
  g.strokeStyle = '#cfd4ff';
  g.lineWidth = 1;
  const arms = 9;
  for (let i = 0; i < arms; i++) {
    const a = (i / (arms - 1)) * Math.PI;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    g.stroke();
  }
  for (let ring = 1; ring <= 4; ring++) {
    g.beginPath();
    for (let i = 0; i < arms; i++) {
      const a = (i / (arms - 1)) * Math.PI;
      const q = (r * ring) / 4.4;
      if (i) g.quadraticCurveTo(x + Math.cos(a - 0.2) * q * 0.88, y + Math.sin(a - 0.2) * q * 0.88, x + Math.cos(a) * q, y + Math.sin(a) * q);
      else g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    g.stroke();
  }
  g.restore();
}

export function uiStoryDraw(ctx, w, h, scene, t) {
  const draw = US_SCENES[scene] || US_SCENES.ember;
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  draw(ctx, w, h, t);
  ctx.restore();
}
