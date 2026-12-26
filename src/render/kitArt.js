// v0.28 카드 속 움직이는 그림: 함께 쓰는 무기 열셋 · 속성 여섯. 고르는 순간 글보다 그림이 먼저 말하게 한다. 캐릭터 무기는 charScenes.js, 진화한 무기는 evoScenes.js.
// 100×100 칸에 그린다(부르는 쪽이 크기를 맞춘다). 조각은 판 안 그림(toolLight · strikeFx · toolArt)을 그대로 쓴다. 상태는 모른다.
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { CHAR_SCENES } from './charScenes.js';
import { eaBurst, eaLoop, eaPulse } from './emberArt.js';
import { EV_SCENES } from './evoScenes.js';
import { kaBack, kaFoes, kaHero } from './kitStage.js';
import { vxBoom } from './vfxArt.js';
import { taBomb, taFire, taFleck, taFrostWave, taPool, taWhirl, taZap } from './toolArt.js';
import { lyBall, lyBoomerang, lyBubble, lyCoil, lyCord, lyFly, lyHoop, lyLamp, lyMine, lySpray, lySwatPrint, lySwatter, lyStar, lyTop, lyWave } from './toolLight.js';
import { skStrike } from './strikeFx.js';

const KA_SCENES = {
  ...CHAR_SCENES, // 캐릭터 무기
  swatter(g, time, char) {
    const t = eaLoop(time, 1.5);
    kaBack(g);
    kaFoes(g, [[58, 52, 0.5], [76, 64, 0.5], [84, 46, 0.52]], t, time);
    kaHero(g, char, time, 22, 90);
    if (t > 0.5) lySwatPrint(g, 71, 55, -0.5, 25, (t - 0.5) * 0.6);
    if (t > 0.12 && t < 0.62) lySwatter(g, 71, 55, -0.5, 25, clamp((t - 0.22) / 0.28, 0, 1) ** 3, (t < 0.5 ? 0.35 + 0.5 * t : 1) * (1 - clamp((t - 0.52) / 0.1, 0, 1)));
    skStrike(g, 71, 55, 27, t - 0.5, 'light');
  },
  coil(g, time, char) {
    const t = eaLoop(time, 2.6);
    kaBack(g);
    lyCoil(g, 50, 60, 38, time, 1);
    const into = (x, y, at) => [lerp(x, 50, 0.32 * clamp(t / at, 0, 1)), lerp(y, 62, 0.32 * clamp(t / at, 0, 1)), at];
    kaFoes(g, [into(10, 52, 1.1), into(92, 42, 1.6), into(84, 92, 2.1)], t, time);
    kaHero(g, char, time, 50, 76);
  },
  spray(g, time, char) {
    const t = eaLoop(time, 2);
    const run = Math.max(0, time) * 48; // 달아나면서 등 뒤로 뿌린다
    kaBack(g, null, run);
    kaFoes(g, [[24, 58, 0.55], [12, 76, 0.85], [32, 82, 1.15]], t, time);
    lySpray(g, 68, 64, Math.PI + 0.06, 62, 0.42, time, clamp(t / 0.2, 0, 1) * (1 - clamp((t - 1.6) / 0.3, 0, 1)));
    kaHero(g, char, time, 78, 84, run);
  },
  top(g, time, char) {
    const len = 2.4;
    const t = eaLoop(time, len);
    kaBack(g);
    const path = [[14, 84], [48, 26], [88, 60], [56, 92], [14, 84]];
    const at = q => {
      const u = eaLoop(q / len, 1) * 4;
      const i = Math.min(3, Math.floor(u));
      return [lerp(path[i][0], path[i + 1][0], u - i), lerp(path[i][1], path[i + 1][1], u - i)];
    };
    kaFoes(g, [[48, 28, 0.55], [84, 60, 1.15], [58, 90, 1.75]], t, time);
    kaHero(g, char, time, 40, 74);
    for (const off of [0, 1.2]) {
      const [x, y] = at(t + off);
      lyTop(g, x, y, 11, time, off);
    }
  },
  boomerang(g, time, char) {
    const t = eaLoop(time, 1.7);
    kaBack(g);
    kaFoes(g, [[50, 42, 0.36], [84, 38, 0.72], [62, 80, 1.1]], t, time);
    kaHero(g, char, time, 20, 90);
    const k = clamp((t - 0.08) / 1.4, 0, 1);
    if (k > 0 && k < 1) {
      const a = k * TAU;
      lyBoomerang(g, 55 - Math.cos(a) * 33 + Math.sin(a) * 4, 60 - Math.sin(a) * 25 + Math.cos(a) * 6, 13, time, 0);
    }
  },
  hoop(g, time, char) {
    const t = eaLoop(time, 1.7);
    kaBack(g);
    kaFoes(g, [[46, 76, 0.42], [66, 68, 0.68], [86, 62, 0.94]], t, time);
    kaHero(g, char, time, 15, 92);
    const k = clamp((t - 0.05) / 1.3, 0, 1);
    if (k > 0 && k < 1) lyHoop(g, lerp(20, 116, k), lerp(74, 46, k), 15, time, 1);
  },
  flail(g, time, char) {
    const turn = 4.4;
    const len = TAU / turn;
    const t = eaLoop(time, len);
    kaBack(g);
    const spot = at => [50 + Math.cos(at * turn) * 34, 60 + Math.sin(at * turn) * 29];
    const foes = [0.22, 0.6, 1.02].map(at => [...spot(at), at]);
    kaFoes(g, foes.map(([x, y, at]) => [x, y + 6, at]), t, time);
    kaHero(g, char, time, 50, 76);
    const [x, y] = spot(t);
    lyCord(g, 50, 60, x, y, time, undefined, 2);
    lyBall(g, x, y, 12, t * turn, 0.8, -Math.sin(t * turn), Math.cos(t * turn));
  },
  gong(g, time, char) {
    const t = eaLoop(time, 2);
    kaBack(g);
    const r = 48 * easeOutCubic(clamp((t - 0.35) / 0.5, 0, 1));
    const foes = [[-0.5, 0.52], [0.75, 0.52], [2.3, 0.52], [3.7, 0.52]].map(([a, at]) => {
      const d = 25 + 17 * easeOutCubic(clamp((t - at) / 0.35, 0, 1));
      return [50 + Math.cos(a) * d, 62 + Math.sin(a) * d * 0.86, 1.15];
    });
    kaFoes(g, foes, t, time);
    kaHero(g, char, time, 50, 78);
    skStrike(g, 50, 62, 15, t - 0.35, 'light');
    if (r > 1 && t < 0.95) lyWave(g, 50, 60, r, 48);
  },
  bubble(g, time, char) {
    const t = eaLoop(time, 2.4);
    kaBack(g);
    const spots = [[70, 44, 1.5], [82, 70, 1.72], [52, 34, 1.94]];
    // 방울에 갇힌 몹은 떠올랐다가 함께 터진다
    kaFoes(g, spots.map(([x, y, at]) => [x, y - 6 * clamp((t - at + 0.55) / 0.3, 0, 1), at]), t, time);
    kaHero(g, char, time, 20, 90);
    spots.forEach(([x, y, at], i) => {
      const k = clamp((t - 0.15 - i * 0.08) / (at - 0.7), 0, 1);
      if (k <= 0) return;
      if (t < at) lyBubble(g, lerp(26, x, k), lerp(72, y - 8, k) - Math.sin(k * Math.PI) * 8, k < 1 ? 10 : 13 + 2 * clamp((t - at + 0.55) / 0.55, 0, 1), time, i);
      else skStrike(g, x, y - 8, 21, t - at, 'light');
    });
  },
  landmine(g, time, char) {
    const t = eaLoop(time, 2.2);
    kaBack(g);
    const boom = 1.05;
    const walk = clamp(t / boom, 0, 1);
    if (t < boom) lyMine(g, 40, 74, time, true, 0, undefined, 0.9);
    lyMine(g, 64, 84, time, t > 0.4, 2, undefined, 0.9);
    kaFoes(g, [[lerp(4, 38, walk), 74, boom], [lerp(-8, 26, walk), 62, boom], [lerp(0, 34, walk), 90, boom + 0.04]], t, time);
    const step = lerp(0, 28, clamp(t / 1.4, 0, 1)); // 지나가면서 지뢰를 놓는다
    kaHero(g, char, time, 56 + step, 88, t < 1.4 ? step : null);
    if (t > boom) { skStrike(g, 40, 70, 27, t - boom, 'light'); vxBoom(g, 40, 68, 30, (t - boom) / 0.46, 'light'); }
  },
  firefly(g, time, char) {
    const t = eaLoop(time, 1.7);
    kaBack(g, 'gust');
    const foes = [[62, 30, 0.6], [84, 56, 0.72], [60, 74, 0.84], [86, 88, 0.96]];
    kaFoes(g, foes, t, time);
    kaHero(g, char, time);
    foes.forEach(([x, y, at], i) => {
      const k = eaPulse(t, at - 0.5, 0.5);
      if (k <= 0 || k >= 1) return;
      const px = lerp(24, x, k) + Math.sin(k * Math.PI) * (i % 2 ? 10 : -10);
      const py = lerp(68, y - 6, k) - Math.sin(k * Math.PI) * 14;
      lyFly(g, px, py, Math.atan2(y - 74, x - 24), 5.4, time, i);
    });
  },
  orbit(g, time, char) {
    const turn = 3;
    const len = TAU / 3 / turn * 2;
    const t = eaLoop(time, len);
    kaBack(g);
    const spot = a => [50 + Math.cos(a) * 32, 60 + Math.sin(a) * 32];
    kaFoes(g, [0.3, 0.62, 0.95].map((at, i) => {
      const [x, y] = spot(at * turn + (i * TAU) / 3);
      return [x, y + 6, at];
    }), t, time);
    kaHero(g, char, time, 50, 78);
    for (let i = 0; i < 3; i++) lyLamp(g, 50, 60, 32, t * turn + (i / 3) * TAU, 0.5, 0.9);
  },
  meteor(g, time, char) {
    const t = eaLoop(time, 1.9);
    kaBack(g);
    const hit = 0.85;
    const k = clamp(t / hit, 0, 1);
    if (t < hit) {
      g.fillStyle = `rgba(6,8,14,${0.5 * k})`;
      g.beginPath();
      g.ellipse(66, 66, 24 * k, 15 * k, 0, 0, TAU);
      g.fill();
    }
    kaFoes(g, [[54, 62, hit], [74, 58, hit], [66, 80, hit]], t, time);
    kaHero(g, char, time);
    if (t < hit) {
      lyStar(g, lerp(104, 66, k * k), lerp(-30, 62, k * k), 12, 1.96, time, 1);
    } else {
      skStrike(g, 66, 66, 32, t - hit, 'light');
      vxBoom(g, 66, 62, 34, (t - hit) / 0.46, 'light');
    }
  },
  // ── 속성 혼자 있을 때 ──
  'el-thunder'(g, time, char) {
    const t = eaLoop(time, 1.7);
    kaBack(g, 'thunder');
    const foes = [[52, 58, 0.25], [80, 46, 0.6], [72, 84, 0.95]];
    kaFoes(g, foes, t, time, 'thunder');
    kaHero(g, char, time);
    foes.forEach(([x, y, at], i) => {
      const k = (t - at) / 0.32;
      if (k >= 0 && k < 1) taZap(g, [{ x: x + 8, y: -6 }, { x, y: y - 4 }], k, i + 3 + Math.floor(t * 18), 1.05);
    });
  },
  'el-flame'(g, time, char) {
    const t = eaLoop(time, 2.2);
    kaBack(g, 'flame');
    const on = clamp((t - 0.25) / 0.2, 0, 1) * (1 - clamp((t - 1.8) / 0.3, 0, 1));
    kaFoes(g, [[56, 50, 0.6], [74, 60, 0.75], [62, 76, 0.9], [88, 44, 1.05]], t, time, 'flame');
    if (on > 0) taFire(g, 68, 62, 27, time, 3, on);
    kaHero(g, char, time);
  },
  'el-frost'(g, time, char) {
    const t = eaLoop(time, 2);
    kaBack(g, 'frost');
    kaFoes(g, [[22, 50, 0.45], [78, 42, 0.5], [84, 80, 0.52], [18, 88, 0.48]], t, time, 'frost');
    taFrostWave(g, 50, 64, 46, clamp((t - 0.2) / 0.55, 0, 1));
    kaHero(g, char, time, 50, 78);
  },
  'el-venom'(g, time, char) {
    const t = eaLoop(time, 2.4);
    kaBack(g, 'venom');
    const hx = lerp(22, 88, clamp(t / 2.2, 0, 1));
    for (let i = 0; i < 4; i++) {
      const x = 20 + i * 18;
      if (x < hx - 6) taPool(g, x, 78 + (i % 2) * 5, 14, time, i, false, 0.9);
    }
    kaFoes(g, [[lerp(-4, 26, clamp(t / 0.9, 0, 1)), 74, 0.9], [lerp(4, 40, clamp(t / 1.3, 0, 1)), 88, 1.3], [lerp(-2, 54, clamp(t / 1.7, 0, 1)), 70, 1.7]], t, time, 'venom');
    kaHero(g, char, time, hx, 86, t < 2.2 ? hx - 22 : null);
  },
  'el-gust'(g, time, char) {
    const t = eaLoop(time, 2.4);
    kaBack(g, 'gust');
    const k = easeOutCubic(clamp((t - 0.2) / 1.2, 0, 1));
    const foes = [0.3, 1.9, 3.4, 4.9].map((a, i) => {
      const d = lerp(40, 9, k);
      const q = a + k * 3.4;
      return [64 + Math.cos(q) * d, 60 + Math.sin(q) * d * 0.72, 1.6 + i * 0.05];
    });
    kaFoes(g, foes, t, time, null);
    taWhirl(g, 64, 76, 44, time, clamp(t / 0.25, 0, 1) * (1 - clamp((t - 2) / 0.35, 0, 1)), 1);
    kaHero(g, char, time, 16, 92);
  },
  'el-blast'(g, time, char) {
    const t = eaLoop(time, 1.8);
    kaBack(g, 'blast');
    const boom = 0.75;
    const k = clamp((t - 0.1) / (boom - 0.1), 0, 1);
    kaFoes(g, [[58, 48, boom], [78, 54, boom], [66, 70, boom]], t, time, 'blast');
    kaHero(g, char, time);
    if (t < boom) taBomb(g, lerp(26, 67, k), lerp(70, 56, k) - Math.sin(k * Math.PI) * 34, time, 1);
    else {
      eaBurst(g, 67, 56, 38, (t - boom) / 0.5, '#ff8ad6', 13);
      for (let i = 0; i < 8; i++) {
        const q = clamp((t - boom) / 0.7, 0, 1);
        const a = (i / 8) * TAU + 0.3;
        taFleck(g, 'blast', 67 + Math.cos(a) * 36 * easeOutCubic(q), 56 + Math.sin(a) * 30 * easeOutCubic(q) + q * q * 9, 6 * (1 - q), time, i, 1 - q);
      }
    }
  },
};
const KA_STILL = Object.freeze({
  swatter: 0.5, coil: 0.9, spray: 0.6, top: 0.62, boomerang: 0.46, hoop: 0.66, flail: 0.62, gong: 0.6, bubble: 1, landmine: 1.12, firefly: 0.5, orbit: 0.42, meteor: 0.62,
  split: 0.44, scatter: 0.36, snipe: 0.6, pong: 0.6, twin: 0.42, silk: 1.7, blaze: 0.9, needle: 0.42, lasso: 0.7, kite: 0.95, turret: 0.5, totem: 0.62, scarecrow: 1.2, anvil: 0.76, cart: 0.7,
  'el-thunder': 0.68, 'el-flame': 0.9, 'el-frost': 0.6, 'el-venom': 1.6, 'el-gust': 1, 'el-blast': 0.86,
});
// 진화한 무기의 멈춘 그림(새 모습이 가장 잘 보이는 때)
const KA_STILL_EVO = Object.freeze({
  swatter: 0.4, coil: 0.42, spray: 0.5, top: 0.42, boomerang: 0.66, hoop: 0.5, flail: 0.62, gong: 0.55, bubble: 0.44, landmine: 0.7, firefly: 0.56, orbit: 0.9, meteor: 0.86,
  split: 0.4, scatter: 0.8, snipe: 0.7, pong: 0.62, twin: 0.55, silk: 1.6, blaze: 0.62, needle: 0.62, lasso: 0.8, kite: 0.6, turret: 0.55, totem: 0.8, scarecrow: 0.6, anvil: 0.78, cart: 1.1,
});
const kaStill = (id, el) => (el && KA_STILL_EVO[id]) || KA_STILL[id] || 0.5;
export const kaHas = id => Boolean(KA_SCENES[id]);
// 그림이 시작하는 때: 창이 열리자마자 무기가 보여야 한다(0초부터 돌리면 아직 아무것도 안 나온 빈 바닥이 먼저 보였다)
export const kaStart = (id, el = null) => kaStill(id, el) - 0.12;

// (0, 0)~(size, size)에 그림 한 장. id = 무기 id 또는 'el-<속성>', el = 진화한 속성. t = 초(null이면 멈춘 그림)
export function kaDraw(g, id, size, t = null, char = 'pio', el = null) {
  const scene = (el && EV_SCENES[id]) || KA_SCENES[id];
  if (!scene) return false;
  g.save();
  g.beginPath();
  g.rect(0, 0, size, size);
  g.clip();
  g.scale(size / 100, size / 100);
  scene(g, t === null ? kaStill(id, el) : t, char, el);
  g.restore();
  return true;
}
