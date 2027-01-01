// 갯마을 이야기 그림(글 storyText.js, 도구 storyKit.js, 과수원 편 storyArt.js). 바다와 갯벌은 vistaArt.js의 place: 'shore'
// t = 그 장이 열린 뒤 흐른 초. 말풍선이 뜨는 때와 그림이 움직이는 때를 맞춘다(storyText.js의 셋째 칸)
import { TAU, clamp, lerp, easeOutCubic, easeInOutSine } from '../core/math.js';
import { bsDrawEmber } from '../render/bossStage.js';
import { SB_SEG, sbImuFace, sbSnake, sbWithSkin, sbWrapBand } from '../render/shoreBossArt.js';
import { vsNight } from '../render/vistaArt.js';
import { smTubBack, smTubFront, smTubLamp } from '../render/seaMobArt.js';
import { txSide } from '../render/turtleFx.js';
import { yardPaintBoat } from '../render/voyageBake.js';
import { US_NEAR, US_SUN, US_VISTA, usActor, usBoss, usBug, usCaged, usGlow, usHopAt, usPerson, usSprite, usStar, usTower, usWalk, usWind } from './storyKit.js';

export const UH_STILL = Object.freeze({ far: 3.2, sea: 5, snake: 6, snatch: 1.6, wake: 5.4, sail: 2.2, port: 1.05, boat: 7.6, seastar: 5.6, ink: 4, redsea: 2.6, leave: 3 });

const UH_VISTA = Object.freeze({ ...US_VISTA, place: 'shore' });
const UH_MOON = Object.freeze([0.7, 0.36, 32]);
const uhBack = (g, w, h, t, dim = 0) => vsNight(g, w, h, t, { ...UH_VISTA, dim });
function uhDawn(g, w, h, t, s) {
  vsNight(g, w, h, t, { ...UH_VISTA, moon: US_SUN, tone: 'dawn' });
  usGlow(g, '#ffd08a', w * US_SUN[0], h * 0.56, 96 * s, 0.4);
}
// 앞으로 밀려오는 물: y = 물가 높이. 위에 흰 거품 테, 안쪽에 옅은 물결 몇 줄
function uhWater(g, w, h, y, t, s, tone = ['rgba(38,104,146,0.93)', '#e6f7fb', '#7cc4dc']) {
  const edge = x => y + Math.sin(x / (36 * s) + t * 2.1) * 2.8 * s + Math.sin(x / (15 * s) - t * 1.5) * 1.1 * s;
  g.save();
  g.beginPath();
  g.moveTo(-6, h + 6);
  for (let i = 0; i <= 40; i++) { const x = (i / 40) * (w + 12) - 6; g.lineTo(x, edge(x)); }
  g.lineTo(w + 6, h + 6);
  g.closePath();
  g.fillStyle = tone[0];
  g.fill();
  g.beginPath();
  for (let i = 0; i <= 40; i++) { const x = (i / 40) * (w + 12) - 6; if (i) g.lineTo(x, edge(x)); else g.moveTo(x, edge(x)); }
  g.strokeStyle = tone[1];
  g.lineWidth = 2.4 * s;
  g.lineJoin = 'round';
  g.stroke();
  g.fillStyle = tone[2];
  for (let i = 0; i < 16; i++) {
    const k = ((i * 7) % 16) / 16;
    const yy = y + (10 + k * 66) * s;
    if (yy > h) continue;
    g.globalAlpha = 0.5;
    g.beginPath(); g.roundRect((((i * 0.618 + t * 0.02) % 1) * 1.1 - 0.05) * w, yy, (11 + 15 * k) * s, 1.7 * s, s); g.fill();
  }
  g.restore();
}
// 물보라: k 0(튐) ~ 1(사라짐)
function uhSplash(g, x, y, r, k) {
  if (k <= 0 || k >= 1) return;
  g.save();
  g.globalAlpha = 1 - k;
  g.strokeStyle = '#eefbff';
  g.lineWidth = r * 0.12 * (1 - k * 0.6);
  g.beginPath(); g.ellipse(x, y, r * (0.4 + 0.8 * k), r * (0.12 + 0.24 * k), 0, 0, TAU); g.stroke();
  g.fillStyle = '#d6f4ff';
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * (0.12 + 0.76 * (i / 8));
    const up = (0.7 + 0.5 * ((i * 5) % 3) / 2) * r;
    g.beginPath(); g.arc(x + Math.cos(a) * up * k * 1.2, y + Math.sin(a) * up * Math.sin(k * 2.6), r * 0.085 * (1 - k * 0.5), 0, TAU); g.fill();
  }
  g.restore();
}
// 등대를 감은 이무기(x, y = 등대 발밑). 등대 뒤로 돌아간 토막(front=false)은 등대보다 먼저, 앞의 토막과 머리는 나중에. up 0 = 엎드려 잔다, 1 = 고개를 들었다
const uhHead = { x: 0, y: 0, a: 0, s: 1, time: 0 };
const UH_WRAP = Object.freeze([Object.freeze([33, 12, 30]), Object.freeze([30, 43, 28]), Object.freeze([27, 72, 25])]); // [반폭, 왼쪽 끝 높이, 굵기]
function uhWrap(g, x, y, s, t, front, up) {
  const breathe = Math.sin(t * 1.6) * 0.7;
  if (!front) {
    for (let i = 0; i < 2; i++) {
      const [r, h, w] = UH_WRAP[i];
      const [r1, h1] = UH_WRAP[i + 1];
      sbWrapBand(g, x + r * s, y - (h + 15) * s, x, y - (h + 24) * s, x - r1 * s, y - h1 * s, w * 0.86 * s);
    }
    return;
  }
  // 꼬리: 등대 발치를 돌아 앞으로 나온다
  sbWrapBand(g, x - 74 * s, y + 3 * s, x - 56 * s, y + 9 * s, x - 33 * s, y - 9 * s, 13 * s);
  UH_WRAP.forEach(([r, h, w], i) => {
    const swell = breathe * (i + 1) * 0.5;
    sbWrapBand(g, x - r * s, y - (h + swell) * s, x + 2 * s, y - (h - 13 + swell) * s, x + r * s, y - (h + 15 + swell) * s, w * s);
  });
  const [r, h] = UH_WRAP[2];
  const hx = x + lerp(38, 45, up) * s;
  const hy = y - lerp(h + 4, h + 41, up) * s + breathe * s;
  if (up > 0.05) {
    sbWrapBand(g, x + r * s, y - (h + 15) * s, x + (r + 15) * s, y - (h + 20) * s, hx, hy + 6 * s, 21 * s);
    usGlow(g, '#ffc860', hx, hy - 20 * s, 44 * s, 0.4 * up);
  }
  sbWithSkin(0, () => sbImuFace(g, hx, hy, lerp(0.38, 0.45, up) * s, { time: t, open: up > 0.98 && t % 2.4 < 1 ? 1 : 0, eyes: up, turn: lerp(0.62, 0.05, up) + Math.sin(t * 1.5) * 0.03 }));
}
function uhHouse(g, x, y, s, variant, lit, flip = false) {
  usSprite(g, 'fhouse', x, y, s, { variant, lit }, 0, flip);
}

// v0.38 등대를 업은 돌거북(판 안의 그 거북). (x, y) = 등대 밑동, out 0 = 다리를 넣고 앉은 돌, 1 = 일어나 헤엄친다. power = 등대 불빛(usTower)
function uhTurtle(g, x, y, s, t, { out = 0, power = 0, dir = 1 } = {}) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.fillStyle = 'rgba(10,18,40,0.34)';
  g.beginPath(); g.ellipse(0, 26, 108 + 20 * out, 40, 0, 0, TAU); g.fill();
  txSide(g, 0, {}, { dir, beat: (t * 0.3) % 1, out });
  if (out > 0.6) { // 뱃전처럼 물이 갈라진다
    g.strokeStyle = `rgba(230,247,252,${(0.75 * out).toFixed(2)})`;
    g.lineWidth = 3.4;
    for (const [r0, r1, a0, a1] of [[112, 44, 0.2, 1.3], [112, 44, 1.85, 2.95], [132, 54, 0.45, 1], [132, 54, 2.1, 2.65]]) { g.beginPath(); g.ellipse(0, 20, r0, r1, 0, a0, a1); g.stroke(); }
  }
  g.restore();
  return usTower(g, x, y, s, t, power);
}
// 함지박을 타고 떠 있는 사람
function uhTub(g, x, y, s, t, variant, kid = false) {
  const bob = Math.sin(t * 1.9 + variant * 2) * 2.4 * s;
  g.save();
  g.translate(x, y + bob);
  g.rotate(Math.sin(t * 1.4 + variant) * 0.08);
  g.scale(s, s);
  smTubBack(g);
  usSprite(g, kid ? 'kid' : 'villager', 0, kid ? -3 : -1, kid ? 0.74 : 0.92, { variant, lit: 1, air: true, pose: 'cheer' }, Math.floor(t * 6 + variant * 3) % 8);
  smTubFront(g, variant % 3);
  g.translate(-13, -7);
  smTubLamp(g);
  g.restore();
}

export const UH_SCENES = {
  // 바다 건너 갯마을 등대가 깜빡이다 꺼진다
  far(g, w, h, t) {
    const s = h / 235;
    const out = clamp((t - 2.2) / 0.3, 0, 1);
    uhBack(g, w, h, t, 0.42 * out);
    const lx = w * 0.84;
    const ly = h * 0.575;
    const on = (1 - out) * (t > 1.5 && t % 0.3 < 0.14 ? 0.25 : 1);
    if (on > 0.02) usGlow(g, '#ffc860', lx, ly - 46 * s, 62 * s, 0.75 * on);
    g.save();
    g.filter = `brightness(${(0.86 - 0.4 * out).toFixed(2)})`;
    g.save(); g.translate(lx, ly); g.scale(s * 0.42, s * 0.42); txSide(g, 0, {}, { out: 0 }); g.restore(); // 갯마을 등대는 돌거북이 업고 있다
    usSprite(g, 'tower', lx, ly, s * 0.42);
    g.restore();
    if (on > 0.02) bsDrawEmber(g, lx, ly - 48 * s, 5 * s, t, on);
    usActor(g, 'dodam', w * 0.09, h * 0.97, s * 0.92, { t: t + 0.4 });
    usActor(g, 'daol', w * 0.23, h * 0.985, s * 0.92, { t: t + 0.9, hop: usHopAt(t, 2.65) });
    usActor(g, 'nuri', w * 0.38, h * 0.985, s * 0.96, { t: t + 0.7 });
    usActor(g, 'pio', w * 0.53, h * 0.99, s * 0.96, { t, hop: usHopAt(t, 5.7) });
  },
  // 불 꺼진 갯마을. 둘째 말에서 등대에 감긴 것이 고개를 든다
  sea(g, w, h, t) {
    const s = h / 235;
    uhBack(g, w, h, t, 0.62);
    uhHouse(g, w * 0.52, h * 0.8, s * 0.62, 1, 0);
    const tx = w * 0.76;
    const ty = h * 0.86;
    const up = easeOutCubic(clamp((t - 4.1) / 0.7, 0, 1));
    g.save(); g.translate(tx, ty); g.scale(s, s); txSide(g, 0, {}, { out: 0 }); g.restore(); // 등대를 업고 앉아 있는 돌거북
    uhWrap(g, tx, ty, s, t, false, up);
    usTower(g, tx, ty, s * 0.98, t, 0);
    uhWrap(g, tx, ty, s, t, true, up);
    const walk = usWalk(t, 1.7, 58 * s, 0.5);
    const back = walk.full - walk.dist;
    const scared = up > 0.1 ? 'crouch' : null;
    usActor(g, 'dodam', w * 0.07 - back, h * 0.965, s * 0.9, { walk, t: t + 0.4 });
    usActor(g, 'daol', w * 0.18 - back, h * 0.985, s * 0.9, { walk, t: t + 0.9 });
    usActor(g, 'nuri', w * 0.3 - back, h * 0.975, s * 0.92, { walk, t: t + 0.7, pose: scared });
    usActor(g, 'pio', w * 0.41 - back, h * 0.995, s * 0.94, { walk, t });
  },
  // 이무기가 불을 품고 있다. 떨어진 두 조각은 게와 문어가 가져간다
  snake(g, w, h, t) {
    const s = h / 235;
    uhBack(g, w, h, t, 0.55);
    usGlow(g, '#ff9a40', w * 0.5, h * 0.6, 120 * s, 0.5);
    const pulse = 1.1 + 0.25 * Math.sin(t * 5);
    usBoss(g, 'imugi', w * 0.5, h * 0.86, 0.6 * s, { time: t, mode: 'rear', k: easeOutCubic(clamp(t / 0.5, 0, 1)), open: t % 2.6 < 1 ? 1 : 0, heat: pulse, eyes: 1 }, 1);
    uhWater(g, w, h, h * 0.9, t, s);
    // [가져가는 때, 자리, 종류, 크기, 불이 닿는 높이]
    for (const [at, px, kind, size, reach, from] of [[1.5, 0.16, 'kingCrab', 0.42, 88, 0.4], [2.2, 0.86, 'kingOcto', 0.4, 92, 0.6]]) {
      const lit = clamp((t - at) / 0.4, 0, 1);
      const x = w * px;
      const y = h * 0.97;
      if (lit > 0) usGlow(g, '#ff8a30', x, y - reach * size * s, 80 * s, 0.5 * lit);
      usBoss(g, kind, x, y, size * s * (1 + 0.08 * Math.sin(Math.min(1, lit) * Math.PI)), { time: t, mode: 'still', heat: 1 + 0.2 * Math.sin(t * 5 + px * 9), eyes: lit }, lit, 1 - lit);
      const k = clamp((t - at + 0.9) / 0.9, 0, 1);
      if (k > 0 && k < 1) bsDrawEmber(g, lerp(w * from, x, k), lerp(h * 0.42, y - reach * size * s, k * k) - Math.sin(k * Math.PI) * 34 * s, 8.5 * s, t, 1);
    }
  },
  // 이무기가 누리를 데리고 바다로 간다
  snatch(g, w, h, t) {
    const s = h / 235;
    uhBack(g, w, h, t, 0.6);
    const go = usWalk(t, 8, 7 * s, 0.7);
    const bx = w * 0.55 + go.dist;
    const by = h * 0.86;
    const bob = Math.sin(t * 2.1) * 3 * s;
    usGlow(g, '#ffa040', bx, by - 80 * s, 96 * s, 0.4);
    usBoss(g, 'imugi', bx, by + bob, 0.6 * s, { time: t, mode: 'rear', k: 1, heat: 1 + 0.2 * Math.sin(t * 5), eyes: 1 }, 1);
    usCaged(g, bx + 74 * s + Math.sin(t * 2.3) * 4 * s, by - 34 * s + bob * 1.4, s, t);
    uhWater(g, w, h, h * 0.87, t, s);
    for (let i = 0; i < 3; i++) uhSplash(g, bx + (i - 1) * 46 * s, h * 0.89, 26 * s, ((t * 0.8 + i * 0.33) % 1));
    // 바다로 떠내려가는 마을 사람들
    for (const [px, py, v, kid] of [[0.93, 0.97, 1, false], [0.78, 1.0, 0, true], [0.52, 1.01, 3, false]]) uhTub(g, w * px + t * 2.4 * s, h * py, s * 0.86, t, v, kid);
    // 세 사람이 선 물가
    g.save();
    g.beginPath(); g.ellipse(w * 0.1, h * 1.03, w * 0.36, h * 0.17, 0, 0, TAU);
    g.fillStyle = '#8d84a8'; g.fill();
    g.beginPath(); g.ellipse(w * 0.1, h * 1.045, w * 0.35, h * 0.17, 0, 0, TAU);
    g.fillStyle = '#6a6288'; g.fill();
    g.restore();
    const run = usWalk(t, 1.6, 66 * s, 0.4);
    usActor(g, 'dodam', w * 0.05, h * 0.955, s * 0.86, { t: t + 0.4 });
    usActor(g, 'daol', w * 0.16, h * 0.975, s * 0.86, { t: t + 0.9 });
    usActor(g, 'pio', w * 0.28 - (run.full - run.dist), h * 0.985, s * 0.92, { walk: run, t, hop: usHopAt(t, 3) });
  },
  // 등대를 업고 앉아 있던 돌거북이 일어나 바다로 나선다. 거북이 깨어나면 남은 불이 도로 살아난다
  wake(g, w, h, t) {
    const s = h / 235;
    const lit = clamp((t - 2.3) / 0.25, 0, 1) * (t < 3.1 && t % 0.26 < 0.1 ? 0.35 : 1); // 깜빡이다 켜진다
    const out = easeOutCubic(clamp((t - 2.2) / 1.1, 0, 1));
    const go = easeInOutSine(clamp((t - 4.4) / 4.6, 0, 1));
    const rumble = Math.exp(-Math.abs(t - 2.4) * 2.6) * 3 * s;
    uhBack(g, w, h, t, 0.5 - 0.3 * lit);
    uhWater(g, w, h, h * 0.62, t, s, ['rgba(26,82,122,0.96)', '#bfe4ee', '#6db4cc']);
    for (const [px, py, v, kid] of [[0.44, 0.665, 0, false], [0.96, 0.69, 2, true]]) uhTub(g, w * px, h * py, s * 0.44, t, v, kid);
    const x = w * (0.62 + 0.03 * go) + Math.sin(t * 60) * rumble;
    const y = h * (0.83 - 0.02 * out - 0.03 * go) + Math.sin(t * 2) * 2.4 * s * out;
    usGlow(g, '#ffd98a', x, y - 100 * s, 150 * s, 0.5 * lit);
    if (out > 0) for (const q of [-1, 1]) uhSplash(g, x + q * 84 * s, y + 24 * s, 32 * s, clamp((t - 2.3) / 1, 0, 1));
    uhTurtle(g, x, y, s * 0.9, t, { out, power: 0.7 * lit });
    // 우리 배: 물가에 대어 두었다
    const call = usHopAt(t, 5.2, 0.8);
    g.save();
    g.translate(w * 0.42, h * 0.93 + Math.sin(t * 2.1) * 1.8 * s - Math.sin(call * Math.PI) * 8 * s);
    g.scale(s * 0.8, s * 0.8);
    yardPaintBoat(g, 0.7);
    g.restore();
    // 물가
    g.fillStyle = '#d9c08e';
    g.beginPath(); g.ellipse(w * 0.14, h * 1.06, w * 0.36, h * 0.215, 0, 0, TAU); g.fill();
    g.fillStyle = '#458577';
    g.beginPath(); g.ellipse(w * 0.13, h * 1.07, w * 0.33, h * 0.2, 0, 0, TAU); g.fill();
    g.fillStyle = '#2f6a68';
    g.beginPath(); g.ellipse(w * 0.14, h * 1.1, w * 0.31, h * 0.2, 0, 0, TAU); g.fill();
    usActor(g, 'dodam', w * 0.07, h * 0.95, s * 0.86, { t: t + 0.4, hop: usHopAt(t, 5.3) });
    usActor(g, 'daol', w * 0.19, h * 0.965, s * 0.86, { t: t + 0.9, hop: usHopAt(t, 3.2) });
    usActor(g, 'pio', w * 0.31, h * 0.98, s * 0.9, { t, hop: usHopAt(t, 2.5) });
  },
  // 돌거북이 등대를 업고 나아가고 우리 배가 곁을 지킨다. 먼 바다에 불을 하나씩 삼킨 셋이 서 있다
  sail(g, w, h, t) {
    const s = h / 235;
    uhBack(g, w, h, t, 0.3);
    const far = h * 0.6;
    for (const [kind, px, size, reach] of [['kingCrab', 0.13, 0.2, 88], ['imugi', 0.35, 0.27, 120], ['kingOcto', 0.91, 0.21, 92]]) {
      const y = far + 5 * s + Math.sin(t * 1.6 + px * 9) * 1.6 * s;
      usGlow(g, '#ff8a30', w * px, y - reach * size * s, 46 * s, 0.6 + 0.1 * Math.sin(t * 3 + px * 7));
      usBoss(g, kind, w * px, y, size * s, { time: t + px * 5, mode: kind === 'imugi' ? 'rear' : 'still', k: 1, heat: 1.1 + 0.2 * Math.sin(t * 4 + px * 5), eyes: 1, shadow: 0 }, 1);
    }
    uhWater(g, w, h, far, t * 1.1, s, ['rgba(26,82,122,0.97)', '#bfe4ee', '#6db4cc']);
    const go = easeInOutSine(clamp(t / 9, 0, 1));
    const swim = Math.sin(t * 1.9) * 3 * s;
    uhTub(g, w * 0.93, h * 0.78, s * 0.5, t, 2, true);
    uhTurtle(g, w * (0.66 + 0.03 * go), h * 0.8 + swim, s * 0.74, t, { out: 1, power: 0.85 });
    uhTub(g, w * 0.95, h * 0.95, s * 0.66, t, 1);
    // 우리 배: 피오가 앞에서 손을 든다
    const roll = Math.sin(t * 2.1) * 0.05;
    const heave = Math.sin(t * 2.1 + 0.9) * 3.4 * s;
    g.save();
    g.translate(w * (0.24 + 0.02 * go), h * 0.95 + heave);
    g.rotate(roll);
    for (const [who, dx, dy] of [['dodam', -42, -14], ['daol', 2, -15], ['pio', 46, -12]]) usActor(g, who, dx * s, dy * s, s * 0.84, { t: t + dx * 0.02, pose: who === 'pio' && t > 1.5 && t < 3.6 ? 'cheer' : null, hop: who === 'pio' ? usHopAt(t, 1.6) : 0 });
    usSprite(g, 'boat', 0, 6 * s, s * 1.5, { variant: 0 });
    g.restore();
    uhWater(g, w, h, h * 0.965 + heave * 0.3, t * 1.7 + 2, s, ['rgba(28,80,120,0.96)', '#e6f7fb', '#6db4cc']);
  },
  // 깬 다음 날 새벽의 갯마을: 등대가 켜졌고 사람들이 배 옆에 나와 있다
  port(g, w, h, t) {
    const s = h / 235;
    uhDawn(g, w, h, t, s);
    uhHouse(g, w * 0.96, h * 0.79, s * 0.6, 2, 4, true);
    uhTurtle(g, w * 0.76, h * 0.86, s * 0.94, t, { power: 0.8 }); // 돌거북은 제자리에 앉아 다시 돌이 되었다
    usPerson(g, 'villager', w * 0.9, h * 0.985, s * 0.84, { variant: 3, lit: 1, pose: t < 2.4 ? 'cheer' : null }, { t: t + 0.3, flip: true });
    const glad = i => (t < 2.4 ? ((t * 1.15 + i * 0.31) % 1) / 0.72 : 0);
    const pose = t < 2.4 ? 'cheer' : null;
    usActor(g, 'dodam', w * 0.11, h * 0.97, s * 0.92, { t: t + 0.4, hop: glad(2), pose });
    usActor(g, 'daol', w * 0.26, h * 0.985, s * 0.92, { t: t + 0.9, hop: glad(1), pose });
    usActor(g, 'pio', w * 0.42, h * 0.99, s * 0.96, { t, hop: glad(0), pose });
    usActor(g, 'nuri', w * 0.57, h * 0.985, s * 0.96, { t: t + 0.7, flip: true, hop: glad(3), pose });
  },
  // 2단계 앞: 바람 부는 바다 위의 배. 넷째 말(6.4초)에서 이무기가 물 밖으로 솟는다
  boat(g, w, h, t) {
    const s = h / 235;
    uhBack(g, w, h, t, 0.25);
    uhWater(g, w, h, h * 0.6, t * 1.4, s, ['rgba(30,86,126,0.96)', '#cfe9f2', '#6db4cc']);
    uhTurtle(g, w * 0.5, h * 0.655 + Math.sin(t * 1.9) * 3 * s, s * 0.4, t, { out: 1, power: 0.9 }); // 등대는 거북이 업고 앞서 간다
    const up = easeOutCubic(clamp((t - 6.3) / 0.7, 0, 1));
    if (up > 0) {
      usGlow(g, '#ff9a40', w * 0.84, h * 0.6, 90 * s * up, 0.5 * up);
      g.save();
      g.beginPath(); g.rect(0, 0, w, h * 0.86); g.clip();
      usBoss(g, 'imugi', w * 0.84, h * 0.88 + (1 - up) * 190 * s, 0.56 * s, { time: t, mode: 'rear', k: 1, open: 1, heat: 1.2, eyes: 1, skin: 2 }, up);
      g.restore();
    }
    uhWater(g, w, h, h * 0.8, t * 1.6, s, ['rgba(34,92,132,0.96)', '#e6f7fb', '#6db4cc']);
    const roll = Math.sin(t * 2.3) * 0.075;
    const heave = Math.sin(t * 2.3 + 0.9) * 5 * s;
    g.save();
    g.translate(w * 0.37, h * 0.93 + heave);
    g.rotate(roll);
    const crew = [['dodam', -60, -14], ['daol', 22, -14], ['pio', 57, -12], ['nuri', -24, -25]];
    for (const [who, dx, dy] of crew) usActor(g, who, dx * s, dy * s, s * 0.84, { t: t + dx * 0.02, pose: who === 'nuri' && t > 5 ? 'crouch' : null, hop: who === 'pio' ? usHopAt(t, 6.5) : 0 });
    usSprite(g, 'boat', 0, 6 * s, s * 1.55, { variant: 0 });
    g.restore();
    uhWater(g, w, h, h * 0.95 + heave * 0.3, t * 1.9 + 2, s, ['rgba(28,80,120,0.96)', '#e6f7fb', '#6db4cc']);
    if (up > 0) uhSplash(g, w * 0.84, h * 0.84, 52 * s, clamp((t - 6.3) / 1.1, 0, 1));
    usWind(g, w, h, t, s);
  },
  // 3단계 앞: 별똥별이 바다에 떨어지고, 멀리서 이무기가 헤엄쳐 온다
  seastar(g, w, h, t) {
    const s = h / 235;
    uhBack(g, w, h, t, 0);
    for (let i = 0; i < 6; i++) {
      const cycle = 2.3;
      const at = (t * 0.8 + i * 0.41) % cycle;
      const x = w * (0.4 + ((i * 0.37) % 0.56));
      const y = h * (0.62 + ((i * 3) % 5) * 0.024);
      usStar(g, x - w * 0.3, -12 * s, x, y, at / 0.8, 2.6 * s);
      uhSplash(g, x, y, 17 * s, (at - 0.8) / 0.6);
    }
    uhTurtle(g, w * 0.56, h * 0.675 + Math.sin(t * 1.6) * 2 * s, s * 0.36, t, { out: 1, power: 0.85 });
    const near = easeInOutSine(clamp((t - 1) / 6, 0, 1));
    const bx = lerp(w * 1.02, w * 0.85, near);
    const by = lerp(h * 0.66, h * 0.74, near);
    const size = lerp(0.2, 0.36, near) * s;
    g.save();
    g.beginPath(); g.rect(0, 0, w, by - 6 * s); g.clip();
    usBoss(g, 'imugi', bx, by + Math.sin(t * 2.4) * 2 * s, size, { time: t, mode: 'rear', k: 1, open: t % 1.8 < 0.8 ? 1 : 0, heat: 1, eyes: 1, skin: 3 }, 1);
    g.restore();
    uhSplash(g, bx, by - 4 * s, 30 * s * (0.6 + near), (t * 0.9) % 1);
    usActor(g, 'dodam', w * 0.09, h * 0.97, s * 0.9, { t: t + 0.4 });
    usActor(g, 'daol', w * 0.22, h * 0.985, s * 0.9, { t: t + 0.9 });
    usActor(g, 'pio', w * 0.36, h * 0.99, s * 0.94, { t, hop: usHopAt(t, 0.5) });
    usActor(g, 'nuri', w * 0.48, h * 0.985, s * 0.94, { t: t + 0.7, pose: t > 5.2 ? 'crouch' : null });
  },
  // 4단계 앞: 달도 별도 없이 등대까지 어두워진다. 셋째 말 앞에 이무기의 몸이 획 지나가고 누리가 없어진다
  ink(g, w, h, t) {
    const s = h / 235;
    const fade = easeInOutSine(clamp(t / 2.4, 0, 1));
    uhBack(g, w, h, t, 0.9 * fade);
    uhTurtle(g, w * 0.74, h * 0.84 + Math.sin(t * 1.8) * 2 * s, s * 0.88, t, { out: 1, power: 0.7 - 0.6 * fade, dir: -1 });
    [[0.56, 0.6], [0.5, 0.74], [0.97, 0.6]].forEach(([x, y], i) => {
      const yy = h * y + Math.sin(t * 1.3 + i * 2) * 4 * s;
      usGlow(g, '#c79aff', w * x, yy - 12 * s, 30 * s, 0.5 + 0.2 * Math.sin(t * 2 + i));
      usBug(g, 'jelly', w * x, yy, s * 0.6, Math.floor(t * 7 + i * 2) % 8);
    });
    const at = 5.2;
    const pass = clamp((t - at) / 0.75, 0, 1);
    usActor(g, 'dodam', w * 0.09, h * 0.955, s * 0.9, { t: t + 0.4 });
    usActor(g, 'daol', w * 0.22, h * 0.965, s * 0.9, { t: t + 0.9 });
    if (pass < 0.5) usActor(g, 'nuri', w * 0.52, h * 0.975, s * 0.94, { t: t + 0.7, flip: true });
    if (pass > 0 && pass < 1) {
      const head = lerp(-60 * s, w + 330 * s, pass);
      sbWithSkin(0, () => sbSnake(g, 16, (i, o) => {
        o.x = head - (i + 0.5) * SB_SEG * 0.72 * s;
        o.y = h * 0.93 + Math.sin(i * 0.5 - t * 14) * 7 * s;
        o.a = 0;
        o.s = 0.72 * s;
        o.hide = o.x < -40 * s || o.x > w + 40 * s;
      }, Object.assign(uhHead, { x: head, y: h * 0.93, a: 0, s: 0.72 * s, time: t * 3 })));
    }
    usActor(g, 'pio', w * 0.36, h * 0.99, s * 0.94, { t, flip: t > 6 && t < 7 });
  },
  // 5단계 앞: 붉은 달을 등지고 이무기와 무쇠집게가 서 있다. 누리는 벌써 우리 안
  redsea(g, w, h, t) {
    const s = h / 235;
    vsNight(g, w, h, t, { ...UH_VISTA, moon: UH_MOON, tone: 'red' });
    usGlow(g, '#ff5a3a', w * UH_MOON[0], h * US_VISTA.ground * UH_MOON[1], 110 * s, 0.42 + 0.08 * Math.sin(t * 2));
    const heat = 1 + 0.3 * Math.sin(t * 3.4);
    usBoss(g, 'imugi', w * 0.7, h * 0.88, 0.62 * s, { time: t, mode: 'rear', k: 1, heat, eyes: 1, open: t % 3 < 0.8 ? 1 : 0, skin: 5 }, 1);
    usCaged(g, w * 0.7 + 76 * s + Math.sin(t * 2.3) * 4 * s, h * 0.76 + Math.sin(t * 2.1) * 3 * s, s, t);
    usBoss(g, 'kingCrab', w * 0.5, h * 0.95, 0.34 * s, { time: t + 1, mode: 'still', heat, eyes: 1, skin: 5 }, 1);
    usActor(g, 'dodam', w * 0.07, h * 0.97, s * 0.9, { t: t + 0.4 });
    usActor(g, 'daol', w * 0.19, h * 0.985, s * 0.9, { t: t + 0.9 });
    usActor(g, 'pio', w * 0.32, h * 0.99, s * 0.94, { t });
  },
  // 이무기가 들길을 구불구불 기어 산으로 간다. 산꼭대기에 불 꺼진 등대 하나가 있다
  leave(g, w, h, t) {
    const s = h / 235;
    vsNight(g, w, h, t, { ...US_VISTA, moon: US_SUN, tone: 'dawn' });
    usGlow(g, '#ffd08a', w * US_SUN[0], h * 0.6, 96 * s, 0.4);
    // 산꼭대기를 발밑에 가리고 선다(꼭대기 = vistaArt.js의 맨 오른쪽 봉우리)
    g.save();
    g.filter = 'brightness(0.6) saturate(0.75)';
    usSprite(g, 'tower', w * 0.787, h * 0.512, s * 0.34);
    g.restore();
    // 땅에 누운 그림이라 세로를 눌러 그리고, 나무 줄(gy)을 넘으면 가려진다
    const gy = h * 0.75;
    const at = (q, o) => {
      o.x = lerp(w * 0.62, w * 0.86, q) + Math.sin(q * 11) * 24 * s * (1 - 0.6 * q);
      o.y = lerp(h * 0.4, -h * 0.1, q);
    };
    const size = q => lerp(0.36, 0.12, clamp(q, 0, 1)) * s;
    const here = { x: 0, y: 0 };
    const next = { x: 0, y: 0 };
    const place = (q, o) => {
      at(q, here);
      at(q + 0.01, next);
      o.x = here.x; o.y = here.y; o.a = Math.atan2(next.y - here.y, next.x - here.x); o.s = size(q);
      return o;
    };
    const q0 = 0.3 + t * 0.16;
    g.save();
    g.beginPath(); g.rect(0, gy, w, h - gy); g.clip();
    g.translate(0, gy);
    g.scale(1, 0.6);
    const long = w * 0.6;
    sbWithSkin(0, () => sbSnake(g, 17, (i, o) => {
      const q = q0 - (i + 1) * SB_SEG * 0.92 * size(q0 - i * 0.035) / long;
      place(q, o);
      o.hide = q > 1.1 || q < -0.6;
    }, q0 > 1.1 ? null : Object.assign(place(q0, uhHead), { time: t * 2 })));
    g.restore();
    usActor(g, 'dodam', w * 0.09, h * 0.97, s * 0.92, { t: t + 0.4 });
    usActor(g, 'daol', w * 0.23, h * 0.985, s * 0.92, { t: t + 0.9 });
    usActor(g, 'pio', w * 0.38, h * 0.99, s * 0.96, { t, hop: usHopAt(t, 3.3) });
    usActor(g, 'nuri', w * 0.53, h * 0.985, s * US_NEAR * 0.8, { t: t + 0.7, pose: t < 1.6 ? 'cheer' : null });
  },
};
