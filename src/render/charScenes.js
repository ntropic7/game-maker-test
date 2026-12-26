// v0.31 캐릭터 무기의 카드 속 장면: 진화 전(CHAR_SCENES) · 진화 후(CHAR_EVO_SCENES). 100×100 칸. 함께 쓰는 무기는 kitArt.js · evoScenes.js.
// 판 안과 같은 그림(charArt · buildArt · evoArt)을 csAt으로 절반쯤 줄여 쓴다. 상태는 모른다.
import { TAU, clamp, easeOutCubic, lerp } from '../core/math.js';
import { buAnvil, buCart, buHouse, buRails, buShade, buTrain } from './buildArt.js';
import {
  chAimLine, chAurora, chBall, chBeam, chCradle, chFeather, chFlare, chFlower, chGuardian, chKite, chLace, chLasso, chMeadow, chMuzzle, chNeedle, chPetals, chPhoenix, chPost, chReticle,
  chSeam, chSeed, chSew, chShot, chSpear, chSpiritPut, chSteel, chStitches, chSunflower, chThread,
} from './charArt.js';
import { caFlames } from './castArt.js';
import { eaLoop, eaSprite } from './emberArt.js';
import { evBeams, evJangseung, evMortar, evRobot, evShell } from './evoArt.js';
import { faScarecrow, faSwirl, faTurret } from './formArt.js';
import { kaBack, kaFoes, kaHero } from './kitStage.js';
import { skStrike } from './strikeFx.js';
import { taColor } from './toolArt.js';
import { lyCord, lyWave } from './toolLight.js';
import { vxPalette } from './vfxArt.js';

const csIn = (t, from, to) => clamp((t - from) / (to - from), 0, 1);
const csAt = (g, x, y, s, draw) => { g.save(); g.translate(x, y); g.scale(s, s); draw(); g.restore(); };
const csHand = (x, y) => [x + 5, y - 15]; // 카드 속 주인공의 손
// 떨어지는 물건의 높이: 천천히 뜨기 시작해 빠르게 내려온다
const csFall = k => 1 - k * k;
// 길 위의 점(꺾은선 [[x, y], …])을 같은 빠르기로 지난다
function csAlong(path, k) {
  const legs = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  let run = clamp(k, 0, 0.9999) * legs.reduce((sum, leg) => sum + leg, 0);
  let i = 0;
  while (run > legs[i]) run -= legs[i++];
  const u = run / legs[i];
  const [x0, y0] = path[i];
  const [x1, y1] = path[i + 1];
  return { x: lerp(x0, x1, u), y: lerp(y0, y1, u), vx: x1 - x0, vy: y1 - y0, i };
}
// 도착하는 때(전체를 1로)
function csTimes(path) {
  const legs = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  const total = legs.reduce((sum, leg) => sum + leg, 0);
  let run = 0;
  return legs.map(leg => (run += leg) / total);
}
const CS_PONG = [[25, 72], [50, 42], [80, 56], [58, 82], [90, 88]];
const CS_BALL = [[52, 40], [83, 52], [58, 88], [30, 50], [84, 66], [52, 40]]; // 핀볼: 기둥 셋 사이
const CS_TRACK = (() => { // 카드를 가로지르는 철길(판 안 크기 = 카드의 두 배)
  const path = [];
  for (let i = 0; i <= 20; i++) { const k = i / 20; path.push(-60 + 320 * k, 168 - 52 * k - Math.sin(k * Math.PI) * 28); }
  let long = 0;
  for (let i = 2; i < path.length; i += 2) long += Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]);
  return { path, long };
})();

export const CHAR_SCENES = Object.freeze({
  // ───────── 피오 ─────────
  split(g, time, char) {
    const t = eaLoop(time, 1.05);
    kaBack(g);
    kaFoes(g, [[60, 30, 0.4], [82, 44, 0.48], [88, 70, 0.5], [66, 58, 0.34]], t, time);
    for (let i = 0; i < 5; i++) {
      const a = -0.66 + (i - 2) * 0.3;
      const k = csIn(t, 0.08, 0.66);
      if (k <= 0 || k >= 1) continue;
      csAt(g, 26 + Math.cos(a) * k * 88, 72 + Math.sin(a) * k * 88, 0.62, () => chShot(g, 0, 0, a, 8, 'light', 1 - csIn(k, 0.85, 1)));
    }
    kaHero(g, char, time);
  },
  scatter(g, time, char) {
    const t = eaLoop(time, 1.15);
    kaBack(g);
    const kick = t > 0.2 ? Math.exp(-(t - 0.2) * 9) : 0;
    const shove = (x, y, at) => { const k = 9 * easeOutCubic(csIn(t, at, at + 0.16)); return [x + k, y - k * 0.4, at + 0.1]; };
    kaFoes(g, [shove(52, 56, 0.28), shove(60, 72, 0.3), shove(70, 50, 0.34), shove(76, 70, 0.36), shove(66, 86, 0.33), shove(88, 60, 0.42)], t, time);
    for (let i = 0; i < 9; i++) {
      const a = -0.16 + (i / 8 - 0.5) * 1.05;
      const far = 70 + (i % 3) * 9;
      const k = csIn(t, 0.2, 0.52);
      if (k > 0 && k < 1) csAt(g, 26 + Math.cos(a) * k * far, 72 + Math.sin(a) * k * far, 0.52, () => chShot(g, 0, 0, a, 8, 'light', 1 - csIn(k, 0.75, 1)));
    }
    csAt(g, 29, 71, 0.5, () => chMuzzle(g, 0, 0, -0.16, 70, t - 0.2));
    kaHero(g, char, time, 20 - kick * 3, 90);
  },
  snipe(g, time, char) {
    const t = eaLoop(time, 1.5);
    kaBack(g);
    const boom = 0.75;
    const a = Math.atan2(38 - 72, 84 - 26);
    kaFoes(g, [[46, 65, boom], [65, 54, boom], [84, 44, boom], [58, 88, boom + 9], [90, 78, boom + 9]], t, time);
    kaHero(g, char, time, 18, 90);
    const k = csIn(t, 0.12, boom);
    if (t > 0.12 && t < boom) csAt(g, 0, 0, 0.5, () => {
      chAimLine(g, 60, 140, 168, 76, time, 'light', 0.75);
      chReticle(g, 168, 76, 24, k, 'light', 1);
    });
    if (t >= boom) csAt(g, 27, 71, 0.5, () => chBeam(g, 0, 0, a, 250, 15, t - boom));
    for (const [x, y] of [[46, 60], [65, 49], [84, 38]]) skStrike(g, x, y, 10, t - boom, 'light');
  },
  pong(g, time, char) {
    const t = eaLoop(time, 1.6);
    kaBack(g);
    const at = csTimes(CS_PONG).map(k => 0.1 + k * 1.1);
    kaFoes(g, CS_PONG.slice(1).map(([x, y], i) => [x, y + 5, at[i]]), t, time);
    kaHero(g, char, time, 20, 90);
    CS_PONG.slice(1).forEach(([x, y], i) => skStrike(g, x, y, 9, t - at[i], 'light', i));
    const k = csIn(t, 0.1, 1.2);
    if (k > 0 && k < 1) {
      const p = csAlong(CS_PONG, k);
      csAt(g, p.x, p.y, 0.55, () => chBall(g, 0, 0, 12, time * 12, p.vx * 14, p.vy * 14));
    }
  },
  twin(g, time) {
    const t = eaLoop(time, 1.3);
    kaBack(g);
    const foes = [[70, 34, 0.42], [88, 56, 0.46], [72, 78, 0.72], [90, 86, 0.78]];
    kaFoes(g, foes, t, time);
    const bob = Math.sin(time * 5) * 0.6;
    chSpiritPut(g, 'pio', `i${Math.floor(time * 2.4) % 4}`, 40, 60 + bob, 0.5, 'light', false, 0.95, true);
    kaHero(g, 'pio', time, 20, 92);
    for (const [x0, y0, i] of [[46, 46, 0], [46, 46, 2], [27, 76, 1], [27, 76, 3]]) {
      const [x, y, at] = foes[i];
      const k = csIn(t, at - 0.3, at);
      if (k > 0 && k < 1) csAt(g, lerp(x0, x, k), lerp(y0, y - 4, k), 0.56, () => chShot(g, 0, 0, Math.atan2(y - 4 - y0, x - x0), 8));
    }
  },
  // ───────── 다올 ─────────
  silk(g, time, char) {
    const len = 3.2;
    const t = eaLoop(time, len);
    kaBack(g);
    const at = q => { const a = (q / len) * TAU; return [50 + Math.cos(a) * 33, 62 + Math.sin(a) * 22]; };
    kaFoes(g, [0.5, 1.3, 2.1, 2.8].map((q, i) => { const [x, y] = at(q); return [x + (i % 2 ? 3 : -3), y + 4, q + 0.3]; }), t, time);
    const pts = [];
    for (let i = 26; i >= 0; i--) { const [x, y] = at(t - i * 0.062); pts.push({ x, y }); }
    chThread(g, pts, 4, time);
    const [hx, hy] = at(t);
    kaHero(g, char, time, hx, hy + 4, (t / len) * 175, Math.sin((t / len) * TAU) > 0);
  },
  blaze(g, time, char) {
    const t = eaLoop(time, 2.6);
    kaBack(g);
    const land = 0.42;
    const on = csIn(t, land, land + 0.08) * (1 - csIn(t, 2.2, 2.5));
    if (on > 0) csAt(g, 64, 62, 0.5, () => chLace(g, 0, 0, 62, time * 0.5, 'light', on));
    kaFoes(g, [[54, 56, 0.6], [76, 58, 0.95], [66, 74, 1.3], [62, 46, 1.65]], t, time);
    kaHero(g, char, time, 18, 92);
    const k = csIn(t, 0.1, land);
    if (k > 0 && k < 1) csAt(g, lerp(24, 64, k), lerp(74, 62, k) - Math.sin(k * Math.PI) * 26, 0.5, () => chLace(g, 0, 0, lerp(9, 44, k * k), time * 16));
    skStrike(g, 64, 62, 24, t - land, 'light');
  },
  needle(g, time, char) {
    const t = eaLoop(time, 2);
    kaBack(g);
    const [x0, y0, x1, y1] = [26, 74, 112, 32];
    const k = csIn(t, 0.12, 0.5);
    const at = x => 0.12 + 0.38 * ((x - x0) / (x1 - x0));
    kaFoes(g, [[48, 65, at(48)], [68, 56, at(68)], [88, 45, at(88)], [lerp(58, 58, 0), lerp(98, 62, csIn(t, 0.2, 1.1)), 1.12], [lerp(84, 80, 0), lerp(12, 46, csIn(t, 0.2, 1.3)), 1.34]], t, time);
    if (k > 0) csAt(g, 0, 0, 0.5, () => chSeam(g, x0 * 2, y0 * 2, lerp(x0, x1, k) * 2, lerp(y0, y1, k) * 2, time, 'light', 1 - csIn(t, 1.6, 1.9), 3.4));
    kaHero(g, char, time, 19, 92);
    if (k > 0 && k < 1) csAt(g, lerp(x0, x1, k), lerp(y0, y1, k), 0.5, () => chNeedle(g, 0, 0, Math.atan2(y1 - y0, x1 - x0), 0.9));
  },
  lasso(g, time, char) {
    const t = eaLoop(time, 1.55);
    kaBack(g);
    const land = 0.38;
    const snap = 1.02;
    const pull = easeOutCubic(csIn(t, land, snap));
    const foes = [[-22, -12], [20, -16], [27, 6], [-16, 17], [10, 20]].map(([x, y], i) => [62 + lerp(x, x * 0.32, pull), 62 + lerp(y, y * 0.32, pull), snap + i * 0.02]);
    kaFoes(g, foes, t, time);
    kaHero(g, char, time, 17, 93);
    const k = csIn(t, 0.08, land);
    const r = t < land ? 58 * (0.3 + 0.7 * k) : lerp(58, 20, pull);
    const out = 1 - csIn(t, snap, snap + 0.14);
    const [hx, hy] = csHand(17, 93);
    if (k > 0 && out > 0) csAt(g, 0, 0, 0.5, () => chLasso(g, lerp(hx, 62, k) * 2, (lerp(hy, 60, k) - Math.sin(k * Math.PI) * 16) * 2, r, time, hx * 2, hy * 2, 'light', out));
    skStrike(g, 62, 62, 20, t - snap, 'light');
  },
  kite(g, time, char) {
    const len = 2.2;
    const t = eaLoop(time, len);
    kaBack(g);
    const at = q => { const a = (q / len) * TAU; return [56 + Math.cos(a) * 32, 48 + Math.sin(a * 2) * 20]; };
    kaFoes(g, [[0.3, 6], [0.85, 6], [1.45, 6], [1.95, 6]].map(([q, d]) => { const [x, y] = at(q); return [x, y + d, q]; }), t, time);
    kaHero(g, char, time, 44, 92);
    const [x, y] = at(t);
    const [nx, ny] = at(t + 0.04);
    const [hx, hy] = csHand(44, 92);
    g.globalAlpha = 0.8;
    lyCord(g, hx, hy, x, y, time, undefined, 1.3);
    g.globalAlpha = 1;
    csAt(g, x, y, 0.5, () => chKite(g, 0, 0, 15, Math.atan2(ny - y, nx - x), time));
  },
  // ───────── 도담 ─────────
  turret(g, time) {
    const t = eaLoop(time, 1.3);
    kaBack(g);
    const foes = [[70, 34, 0.4], [86, 58, 0.72], [72, 82, 1.0]];
    kaFoes(g, foes, t, time);
    const on = foes.findIndex(foe => t < foe[2] + 0.05);
    const target = foes[on < 0 ? 0 : on];
    faTurret(g, 28, 70, 1.05, Math.atan2(target[1] - 6 - 58, target[0] - 28), false, clamp(1 - Math.abs(t - target[2] + 0.24) / 0.1, 0, 1));
    foes.forEach(([x, y, at]) => {
      const k = csIn(t, at - 0.24, at);
      if (k > 0 && k < 1) csAt(g, lerp(34, x, k), lerp(54, y - 6, k), 0.66, () => chShot(g, 0, 0, Math.atan2(y - 60, x - 34), 9));
      skStrike(g, x, y - 5, 10, t - at, 'light');
    });
    kaHero(g, 'dodam', time, 12, 97);
  },
  totem(g, time) {
    const t = eaLoop(time, 1.35);
    kaBack(g);
    const r = 44 * easeOutCubic(csIn(t, 0.3, 0.85));
    kaFoes(g, [[22, 58, 0.55], [80, 50, 0.58], [76, 86, 0.62], [38, 40, 0.5]], t, time);
    if (t > 0.3 && t < 0.95) lyWave(g, 50, 66, r, 46);
    eaSprite(g, 'totem', 50, 80, 1.05);
    caFlames(g, 50, 41, 9, time, 1, '#ff8a3c');
    kaHero(g, 'dodam', time, 14, 97);
  },
  scarecrow(g, time) {
    const t = eaLoop(time, 1.85);
    kaBack(g);
    const boom = 1.3;
    const k = easeOutCubic(csIn(t, 0, 1.1));
    kaFoes(g, [[8, 44], [96, 40], [92, 92], [22, 96]].map(([x, y], i) => [lerp(x, 54 + Math.cos(i * 1.57 + 0.6) * 13, k), lerp(y, 62 + Math.sin(i * 1.57 + 0.6) * 11, k), boom + i * 0.02]), t, time);
    if (t < boom) faScarecrow(g, 54, 78, 0.9, Math.sin(time * 14) * 0.05 * k, false); // 몰려든 몹 위로 솟아 보이게 마지막에
    skStrike(g, 54, 62, 33, t - boom, 'light');
    kaHero(g, 'dodam', time, 13, 97);
  },
  anvil(g, time) {
    const t = eaLoop(time, 1.55);
    kaBack(g);
    const boom = 0.72;
    const k = csIn(t, 0.2, boom);
    const after = t - boom;
    if (t < boom) csAt(g, 63, 68, 0.5, () => buShade(g, 0, 0, 58, k));
    kaFoes(g, [[52, 64, boom], [74, 62, boom], [64, 78, boom]], t, time);
    kaHero(g, 'dodam', time, 17, 92);
    if (k > 0 && after < 0.55) csAt(g, 63, 70, 0.5, () => buAnvil(g, 0, 0, 46, after < 0 ? 170 * csFall(k) : 0, 'light', 1 - csIn(after, 0.35, 0.55), after < 0 ? 0 : Math.exp(-after * 14)));
    skStrike(g, 63, 70, 28, after, 'light');
  },
  cart(g, time) {
    const t = eaLoop(time, 1.55);
    kaBack(g);
    const boom = 1.02;
    const x = lerp(24, 82, csIn(t, 0.08, boom));
    // 앞에 있던 적은 밀려 간다
    kaFoes(g, [[44, 76], [58, 82], [68, 74]].map(([fx, fy], i) => [Math.max(fx, x + 9 + i * 3), fy, boom + i * 0.02]), t, time);
    kaHero(g, 'dodam', time, 14, 92);
    if (t < boom) csAt(g, x, 82, 0.5, () => buCart(g, 0, 0, 31, 0, time, 'light', csIn(t, 0.04, 0.14)));
    skStrike(g, 88, 78, 27, t - boom, 'light');
  },
});

export const CHAR_EVO_SCENES = Object.freeze({
  // ───────── 피오 ─────────
  split(g, time, char, el) {
    const turn = 2.2;
    const len = Math.PI / turn;
    const t = eaLoop(time, len);
    kaBack(g, el);
    const spots = [[84, 40], [22, 34], [80, 84], [20, 82], [52, 18]];
    kaFoes(g, spots.map(([x, y]) => [x, y + 5, eaLoop((Math.atan2(y - 60, x - 50) + 0.9) / turn, len)]), t, time, el);
    evBeams(g, 50, 60, -0.9 + t * turn, 62, 21, time, el, 1, 6);
    kaHero(g, char, time, 50, 80);
  },
  scatter(g, time, char, el) {
    const t = eaLoop(time, 2);
    const c = taColor(el);
    kaBack(g, el);
    const foes = [[16, 34], [48, 22], [84, 32], [92, 66], [78, 92], [12, 76]].map(([x, y]) => [x, y, 0.42 + Math.hypot(x - 50, y - 62) * 0.012]);
    kaFoes(g, foes, t, time, el);
    const hot = csIn(t, 0.2, 0.32) * (1 - csIn(t, 1.3, 1.6));
    csAt(g, 50, 70, 0.5, () => chSunflower(g, 0, 0, 62, time * (0.4 + hot), easeOutCubic(csIn(t, 0, 0.3)), hot, c, 1));
    kaHero(g, char, time, 50, 80);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996;
      const k = csIn(t, 0.3 + (i % 13) * 0.06, 0.86 + (i % 13) * 0.06);
      if (k > 0 && k < 1) csAt(g, 50 + Math.cos(a) * (12 + k * 66), 66 + Math.sin(a) * (10 + k * 60), 0.55, () => chSeed(g, 0, 0, a, 8, c, 1 - csIn(k, 0.8, 1)));
    }
  },
  snipe(g, time, char, el) {
    const t = eaLoop(time, 2.1);
    const c = taColor(el);
    kaBack(g, el);
    const foes = [[36, 34], [56, 28], [74, 40], [88, 56], [84, 82]].map(([x, y], i) => [x, y, 0.92 + i * 0.12]);
    kaFoes(g, foes, t, time, el);
    kaHero(g, char, time, 24, 92);
    foes.forEach(([x, y, at], i) => {
      const a0 = -2.7 + i * 0.56;
      const [x0, y0] = [26 + Math.cos(a0) * 24, 68 + Math.sin(a0) * 26];
      const k = csIn(t, at - 0.2, at);
      const shown = easeOutCubic(csIn(t, 0.05 + i * 0.08, 0.35 + i * 0.08));
      if (shown > 0 && k < 1) {
        const a = Math.atan2(y - 5 - y0, x - x0);
        csAt(g, lerp(x0, x, k * k), lerp(y0, y - 5, k * k), 0.5, () => chSpear(g, 0, 0, a, 0.42 + 0.1 * k, c, shown, k));
      }
      skStrike(g, x, y - 4, 14, t - at, c, i);
    });
  },
  pong(g, time, char, el) {
    const t = eaLoop(time, 2.2);
    const c = taColor(el);
    kaBack(g, el);
    const path = CS_BALL;
    const at = csTimes(path).map(k => 0.1 + k * 1.8);
    kaFoes(g, [[70, 44, at[0] + 0.12], [72, 72, at[1] + 0.12], [40, 68, at[2] + 0.14], [88, 80, at[1] + 0.05], [36, 38, at[3] - 0.05], [66, 30, at[0] - 0.02]], t, time, el);
    kaHero(g, char, time, 14, 95);
    const posts = [[52, 36], [87, 52], [58, 92], [26, 48]];
    posts.forEach(([x, y], i) => csAt(g, x, y, 0.34, () => chPost(g, 0, 0, 0.9, i < at.length && t > at[i] ? t - at[i] : 9, c)));
    path.slice(1, 5).forEach(([x, y], i) => skStrike(g, x, y, 14, t - at[i], c, i));
    const p = csAlong(path, csIn(t, 0.1, 1.9));
    csAt(g, p.x, p.y, 0.5, () => chSteel(g, 0, 0, 15, p.vx * 12, p.vy * 12, c));
  },
  twin(g, time, char, el) {
    const t = eaLoop(time, 2);
    const c = taColor(el);
    kaBack(g, el);
    kaFoes(g, [[68, 44, 0.5], [84, 58, 0.54], [80, 78, 0.6], [62, 88, 0.64], [92, 84, 1.05], [90, 40, 1.12]], t, time, el);
    kaHero(g, char, time, 14, 96);
    const n = t < 0.85 ? 0 : 1;
    const k = csIn(t, n ? 0.95 : 0.4, n ? 1.2 : 0.65);
    const fade = csIn(t, 0.05, 0.25) * (1 - csIn(t, 1.5, 1.75));
    csAt(g, 42, 80, 0.3, () => chGuardian(g, 0, 0, -0.05, 1.25, 178, k * k * (3 - 2 * k), n ? -1 : 1, time, c, fade));
    skStrike(g, 74, 62, 20, t - 0.52, c);
    skStrike(g, 86, 60, 20, t - 1.08, c, 2);
  },
  // ───────── 다올 ─────────
  silk(g, time, char, el) {
    const len = 3.2;
    const t = eaLoop(time, len);
    const c = taColor(el);
    kaBack(g, el);
    const at = q => { const a = (q / len) * TAU; return [50 + Math.cos(a) * 33, 66 + Math.sin(a) * 20]; };
    kaFoes(g, [0.5, 1.2, 1.9, 2.6].map((q, i) => { const [x, y] = at(q); return [x + (i % 2 ? 3 : -3), y + 3, q + 0.4]; }), t, time, el);
    const pts = [];
    for (let i = 50; i >= 0; i--) { const [x, y] = at(t - i * 0.036); pts.push({ x: x * 2, y: y * 2 }); }
    csAt(g, 0, 0, 0.5, () => {
      chAurora(g, pts, 96, time, c, 1);
      const p = pts[Math.floor(eaLoop(time * 0.9, 1) * 50)];
      chFlare(g, p.x, p.y, 34, 104, c);
    });
    const [hx, hy] = at(t);
    kaHero(g, char, time, hx, hy + 4, (t / len) * 170, Math.sin((t / len) * TAU) > 0);
  },
  blaze(g, time, char, el) {
    const t = eaLoop(time, 2.4);
    const c = taColor(el);
    kaBack(g, el);
    const beds = [[46, 54, 0.75], [70, 46, 1.05], [84, 66, 1.35], [60, 74, 0.9], [40, 80, 1.5]];
    csAt(g, 63, 66, 0.5, () => chMeadow(g, 0, 0, 82, c, csIn(t, 0.05, 0.3)));
    beds.forEach(([x, y, at], i) => {
      if (t < at) csAt(g, x, y, 0.5, () => chFlower(g, 0, 0, 0.94, easeOutCubic(csIn(t, 0.1 + i * 0.06, 0.45 + i * 0.06)), time, i, c));
    });
    kaFoes(g, beds.map(([x, y, at], i) => { const k = csIn(t, 0, at); const [sx, sy] = [[20, 32], [84, 14], [108, 58], [70, 108], [10, 60]][i]; return [lerp(sx, x + 3, k), lerp(sy, y, k), at]; }), t, time, el);
    kaHero(g, char, time, 16, 96);
    beds.forEach(([x, y, at], i) => {
      skStrike(g, x, y - 4, 14, t - at, c, i);
      const k = csIn(t, at, at + 0.7);
      if (k > 0 && k < 1) csAt(g, x, y - 4, 0.5, () => chPetals(g, 0, 0, 46, k, i, c));
    });
  },
  needle(g, time, char, el) {
    const t = eaLoop(time, 1.8);
    const c = taColor(el);
    kaBack(g, el);
    const n = 6;
    const step = 0.17;
    const from = 0.18;
    const at = i => from + i * step;
    const sx = i => 30 + i * 11.5;
    kaFoes(g, Array.from({ length: n }, (_, i) => [sx(i), 78 - i * 2.4 + (i % 2 ? 4 : -3), at(i)]), t, time, el);
    const live = csIn(t, from, at(n - 1));
    csAt(g, 0, 0, 0.5, () => chStitches(g, 60, 152, -0.2, 124 * live, csIn(t, at(n - 1) + 0.05, at(n - 1) + 0.2), c, 1 - csIn(t, 1.45, 1.75)));
    kaHero(g, char, time, 13, 96);
    const since = t < from ? 0 : ((t - from) / step) % 1;
    const out = csIn(t, 0.02, 0.14) * (1 - csIn(t, at(n - 1) + 0.12, at(n - 1) + 0.35));
    if (out > 0) csAt(g, sx(live * (n - 1)), 76 - live * 12, 0.4, () => chSew(g, 0, 0, 0.72, t < at(n - 1) + 0.1 ? Math.sin(since * Math.PI) : 0.7, 1, c, out));
    for (let i = 0; i < n; i++) skStrike(g, sx(i), 76 - i * 2.4, 11, t - at(i), c, i);
  },
  lasso(g, time, char, el) {
    const t = eaLoop(time, 1.8);
    const c = taColor(el);
    kaBack(g, el);
    const snap = 1.25;
    const pull = easeOutCubic(csIn(t, 0.85, snap));
    kaFoes(g, [0.2, 1.4, 2.6, 3.8, 5].map((a, i) => { const d = lerp(i % 2 ? 26 : 17, 8, pull); return [58 + Math.cos(a) * d, 58 + Math.sin(a) * d * 0.86, snap + i * 0.02]; }), t, time, el);
    kaHero(g, char, time, 13, 96);
    const out = 1 - csIn(t, snap + 0.02, snap + 0.2);
    if (t > 0.1 && out > 0) csAt(g, 58, 56, 0.5, () => chCradle(g, 0, 0, lerp(72, 26, pull), -Math.PI / 2 + pull * 0.5, 7, csIn(t, 0.1, 0.8) * 7, pull, time, c, out));
    skStrike(g, 58, 56, 30, t - snap, c);
  },
  kite(g, time, char, el) {
    const t = eaLoop(time, 2.4);
    const c = taColor(el);
    kaBack(g, el);
    const k = csIn(t, 0.05, 1.05);
    const u = k * 2 - 1;
    const x = lerp(-34, 134, k);
    const y = 30 + 26 * (1 - u * u);
    const drops = [[34, 62], [54, 72], [74, 62], [62, 48], [44, 84], [86, 82]].map(([fx, fy], i) => [fx, fy, 1.05 + i * 0.09]);
    kaFoes(g, [[40, 52, 0.42], [60, 54, 0.52], [80, 46, 0.64], ...drops.slice(3)], t, time, el);
    kaHero(g, char, time, 14, 96);
    drops.forEach(([fx, fy, at], i) => {
      const from = 0.05 + ((fx + 34) / 168);
      if (t > from && t < at) csAt(g, fx, fy, 0.5, () => chFeather(g, 0, 0, 90 * (1 - csIn(t, from, at)), time, i, c, 1));
      skStrike(g, fx, fy, 13, t - at, c, i);
    });
    if (k > 0 && k < 1) csAt(g, x, y, 0.5, () => chPhoenix(g, 0, 0, 0.56, -u * 0.5, 1, time, c));
  },
  // ───────── 도담 ─────────
  turret(g, time, char, el) {
    const t = eaLoop(time, 1.8);
    const c = taColor(el);
    kaBack(g, el);
    const boom = 0.95;
    kaFoes(g, [[70, 44, boom], [84, 52, boom], [76, 64, boom + 0.02], [62, 58, boom + 0.02]], t, time, el);
    const k = csIn(t, 0.2, boom);
    evMortar(g, 26, 84, 0.72, 0, t < 0.46 ? 1 - csIn(t, 0.2, 0.46) : 0, time, el);
    if (t > 0.2 && t < boom) evShell(g, lerp(38, 74, k), lerp(58, 54, k) - Math.sin(k * Math.PI) * 42, 6.4, time, el);
    skStrike(g, 74, 54, 38, t - boom, c);
  },
  totem(g, time, char, el) {
    const t = eaLoop(time, 2);
    const c = taColor(el);
    kaBack(g, el);
    const k = easeOutCubic(csIn(t, 0, 1.1));
    faSwirl(g, 50, 74, 48, time, 0.85, c);
    kaFoes(g, [0.2, 1.4, 2.7, 3.8, 5.1].map((a, i) => {
      const d = lerp(46, 17, k);
      const q = a + k * 1.7;
      return [50 + Math.cos(q) * d, 74 + Math.sin(q) * d * 0.62, 1.2 + (i % 2) * 0.05];
    }), t, time, el);
    evJangseung(g, 50, 90, 0.56, time, el, 1 - Math.min(1, Math.abs(t - 1.2) / 0.2));
    if (t > 1.15 && t < 1.75) lyWave(g, 50, 74, 8 + 40 * easeOutCubic(csIn(t, 1.15, 1.7)), 50, vxPalette(c));
  },
  scarecrow(g, time, char, el) {
    const t = eaLoop(time, 1.9);
    const c = taColor(el);
    kaBack(g, el);
    const hit = 1.05;
    const x = lerp(20, 60, csIn(t, 0, 0.95));
    kaFoes(g, [[46, 80, hit], [76, 78, hit], [62, 58, hit], [84, 92, hit + 0.02], [40, 96, hit + 0.02]], t, time, el);
    skStrike(g, 60, 86, 34, t - hit, c);
    evRobot(g, x, 88 - (t > 0.95 && t < hit ? 8 * Math.sin(((t - 0.95) / (hit - 0.95)) * Math.PI) : 0), 0.62, time, el, { walk: t < 0.95 ? (time * 1.7) % 1 : null, stomp: t > hit ? 1 - csIn(t, hit, hit + 0.3) : 0 });
  },
  anvil(g, time, char, el) {
    const t = eaLoop(time, 2.2);
    const c = taColor(el);
    kaBack(g, el);
    const boom = 0.75;
    const again = boom + 0.42;
    const k = csIn(t, 0.1, boom);
    if (t < boom) csAt(g, 58, 72, 0.5, () => buShade(g, 0, 0, 96, k));
    kaFoes(g, [[38, 66, boom], [54, 58, boom], [76, 64, boom], [48, 84, boom], [72, 86, boom], [92, 76, again], [22, 78, again]], t, time, el);
    kaHero(g, 'dodam', time, 12, 97);
    const after = t - boom;
    const last = t < again ? after : t - again;
    const hop = after > 0 && t < again ? Math.sin((after / 0.42) * Math.PI) * 30 : 0;
    if (k > 0) csAt(g, 58, 76, 0.5, () => buHouse(g, 0, 0, 82, after < 0 ? 240 * csFall(k) : hop, c, 1 - csIn(t, again + 0.35, again + 0.6), after > 0 ? Math.exp(-last * 13) : 0));
    skStrike(g, 58, 76, 40, after, c);
    skStrike(g, 58, 76, 44, t - again, c, 2);
  },
  cart(g, time, char, el) {
    const t = eaLoop(time, 2.1);
    const c = taColor(el);
    kaBack(g, el);
    const { path, long } = CS_TRACK;
    const s = lerp(-20, long + 240, csIn(t, 0.45, 1.9));
    const it = { path, long, s };
    const when = x => 0.45 + (1.45 * (((x + 30) / 160) * long + 20)) / (long + 260);
    kaFoes(g, [[22, 66], [40, 62], [58, 60], [74, 56], [90, 56], [48, 76]].map(([x, y]) => [x, y, when(x)]), t, time, el);
    csAt(g, 0, 0, 0.5, () => buRails(g, it, long * easeOutCubic(csIn(t, 0.05, 0.45)), Math.max(0, s - 190), c, 0.9));
    kaHero(g, 'dodam', time, 14, 97);
    csAt(g, 0, 0, 0.5, () => buTrain(g, it, 4, 54, 29, time, c, 1));
    for (const x of [22, 58, 90]) skStrike(g, x, 60 - x * 0.06, 13, t - when(x), c, x);
  },
});
