// v0.30 진화 카드 속 움직이는 그림: 진화하면 무엇이 어떻게 달라지는지 글보다 먼저 보인다.
// 100×100 칸에 그린다. 함께 쓰는 무기는 판 안과 같은 castArt.js, 캐릭터 무기는 charScenes.js, 땅 · 적 · 주인공은 kitStage.js. 상태는 모른다.
import { TAU, clamp, easeOutCubic, lerp } from '../core/math.js';
import { CHAR_EVO_SCENES } from './charScenes.js';
import { eaLoop } from './emberArt.js';
import { caBell, caBloom, caBreath, caClub, caComet, caDragon, caErupt, caFireball, caFlames, caFog, caHands, caHula, caMoon, caOrb, caRipple, caRocket, caSplash, caStorm, caTruck, caVent, caWhale } from './castArt.js';
import { kaBack, kaFoes, kaHero } from './kitStage.js';
import { taColor } from './toolArt.js';
import { lyWave } from './toolLight.js';
import { skStrike } from './strikeFx.js';
import { vxPalette } from './vfxArt.js';

const esIn = (t, from, to) => clamp((t - from) / (to - from), 0, 1);
// 판 안 크기의 그림을 카드 칸에 맞춰 줄여 그린다
const esScaled = (g, x, y, s, draw) => {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  draw();
  g.restore();
};
// 맞고 튀어 오른 적: at초에 맞아 높이 h까지 솟았다 떨어지며 사라진다
const esToss = (foes, t, at, h) => foes.map(([x, y]) => {
  const k = esIn(t, at, at + 0.5);
  return [x, y - h * 4 * k * (1 - k), k > 0 && k < 1 ? at + 0.5 : t < at ? at + 9 : at + 0.5];
});

export const EV_SCENES = Object.freeze({
  ...CHAR_EVO_SCENES, // 캐릭터 무기
  swatter(g, time, char, el) {
    const t = eaLoop(time, 1.7);
    kaBack(g, el);
    const c = taColor(el);
    const pull = easeOutCubic(esIn(t, 0.62, 0.72));
    kaFoes(g, [[36, 58, 0.62], [48, 68, 0.62], [64, 56, 0.62], [74, 66, 0.63], [57, 78, 0.63]].map(([x, y, at]) => [lerp(x, 56, 0.4 * pull), y, at]), t, time, el);
    kaHero(g, char, time, 14, 95);
    if (t > 0.12 && t < 0.98) caHands(g, 56, 56, 40, 23, esIn(t, 0.16, 0.62), c, clamp((t - 0.12) * 5, 0, 1) * (1 - esIn(t, 0.76, 0.98)));
    skStrike(g, 56, 62, 26, t - 0.62, c);
  },
  coil(g, time, char, el) {
    const len = 3.2;
    const t = eaLoop(time, len);
    kaBack(g, el);
    const at = q => { const a = (q / len) * TAU; return { x: 50 + Math.cos(a) * 31, y: 48 + Math.sin(a * 2) * 19 }; };
    kaFoes(g, [[80, 60, 0.5], [70, 74, 0.7], [22, 34, 1.75], [16, 58, 2.1], [38, 82, 2.6]], t, time, el);
    kaHero(g, char, time, 50, 90);
    const seg = [];
    for (let i = 0; i < 11; i++) seg.push(at(t - i * 0.075));
    const next = at(t + 0.05);
    const a = Math.atan2(next.y - seg[0].y, next.x - seg[0].x);
    const fire = t < 0.75 ? 1 : 0;
    if (fire) esScaled(g, seg[0].x, seg[0].y, 0.36, () => caBreath(g, 0, 0, a, 200, 0.42, time, taColor(el), Math.min(1, (0.75 - t) * 6)));
    caDragon(g, seg, a, time, taColor(el), { s: 0.42, fire });
  },
  spray(g, time, char, el) {
    const t = eaLoop(time, 2.2);
    kaBack(g, el);
    const c = taColor(el);
    const x = lerp(-34, 142, esIn(t, 0.1, 1.05));
    kaFoes(g, [[34, 68, 0.44], [56, 62, 0.56], [76, 70, 0.68], [48, 78, 1.35], [70, 56, 1.5]], t, time, el);
    for (let i = 0; i < 8; i++) {
      const fx = 6 + i * 13;
      const k = esIn(x, fx + 20, fx + 40) * (1 - esIn(t, 1.75, 2.15));
      if (k > 0) caFog(g, fx, 68 + (i % 2 ? 4 : -3), 15, time, i, c, k);
    }
    kaHero(g, char, time, 50, 97);
    if (x > -32 && x < 136) caTruck(g, x, 80, 0.36, time, 1, c);
  },
  top(g, time, char, el) {
    const t = eaLoop(time, 2.4);
    kaBack(g, el);
    const x = lerp(28, 66, esIn(t, 0.1, 1));
    const y = lerp(86, 78, esIn(t, 0.1, 1));
    const spots = [[88, 56], [52, 44], [90, 88], [46, 90], [70, 40]];
    kaFoes(g, spots.map(([sx, sy], i) => {
      const k = esIn(t, 0.3 + i * 0.08, 1.2 + i * 0.08) ** 1.4;
      const a = Math.atan2(sy - y, sx - x) + k * 5;
      const d = Math.hypot(sx - x, sy - y) * (1 - k * 0.72);
      return [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6 - 26 * k * (1 - esIn(t, 1.5, 1.7)), 1.3 + i * 0.1];
    }), t, time, el);
    kaHero(g, char, time, 14, 95);
    caStorm(g, x, y + 2, 25, 62, time, taColor(el), 0.95);
  },
  boomerang(g, time, char, el) {
    const t = eaLoop(time, 1.9);
    kaBack(g, el);
    kaFoes(g, [[40, 58, 0.2], [58, 46, 0.3], [78, 38, 0.44], [84, 60, 0.98], [56, 72, 1.14], [38, 80, 1.26]], t, time, el);
    kaHero(g, char, time, 15, 93);
    const out = 1 - (1 - esIn(t, 0.05, 0.65)) ** 2;
    const back = esIn(t, 0.72, 1.38) ** 1.7;
    if (t < 0.05 || back >= 1) return;
    const x = back > 0 ? lerp(88, 18, back) : lerp(18, 88, out);
    const y = back > 0 ? lerp(38, 78, back) + Math.sin(back * Math.PI) * 16 : lerp(78, 38, out) - Math.sin(out * Math.PI) * 10;
    caMoon(g, x, y, 21, back > 0 ? 2.5 : -0.5, time, taColor(el), 1, back > 0 || out < 0.96 ? 0.8 : 0.2);
  },
  hoop(g, time, char, el) {
    const t = eaLoop(time, 2.3);
    kaBack(g, el);
    const r = 12 + 34 * (0.5 - 0.5 * Math.cos((t / 2.3) * TAU));
    const spots = [[0.3, 0.42], [1.5, 0.62], [2.8, 0.5], [4, 0.72], [5.2, 0.58]];
    kaFoes(g, spots.map(([a, at]) => { const push = 7 * esIn(t, at, at + 0.2); return [50 + Math.cos(a) * (14 + at * 34 + push), 64 + Math.sin(a) * (14 + at * 34 + push) * 0.86, at]; }), t, time, el);
    kaHero(g, char, time, 50, 82);
    esScaled(g, 50, 62, 0.46, () => caHula(g, 0, 0, r / 0.46, time * 4.4, taColor(el)));
  },
  flail(g, time, char, el) {
    const t = eaLoop(time, 1.6);
    kaBack(g, el);
    const c = taColor(el);
    kaFoes(g, esToss([[56, 74], [70, 68], [82, 78], [68, 86]], t, 0.56, 22), t, time, el);
    kaHero(g, char, time, 16, 95);
    if (t > 0.1 && t < 0.92) caClub(g, 70, 74, 24, esIn(t, 0.2, 0.56), 1, c, clamp((t - 0.1) * 6, 0, 1) * (1 - esIn(t, 0.72, 0.92)));
    skStrike(g, 70, 74, 27, t - 0.56, c);
  },
  gong(g, time, char, el) {
    const t = eaLoop(time, 2.2);
    kaBack(g, el);
    const c = taColor(el);
    const foes = [-0.5, 0.7, 2.3, 3.5, 4.6].map((a, i) => { const d = i % 2 ? 42 : 34; return [50 + Math.cos(a) * d, 66 + Math.sin(a) * d * 0.7, 0.5 + d * 0.012]; });
    kaFoes(g, foes, t, time, el);
    kaHero(g, char, time, 50, 88);
    const r = lerp(8, 84, esIn(t, 0.5, 1.3));
    if (t > 0.5 && t < 1.3) lyWave(g, 50, 62, r, 84, vxPalette(c), 0.8);
    caBell(g, 50, 32, 0.33, t - 0.5, c, esIn(t, 0.05, 0.25) * (1 - esIn(t, 1.6, 1.9)));
  },
  bubble(g, time, char, el) {
    const t = eaLoop(time, 2.2);
    kaBack(g, el);
    const c = taColor(el);
    const foes = [...esToss([[24, 66], [38, 74], [44, 60]], t, 0.42, 34), [80, 72, 1.24], [90, 82, 1.26], [72, 84, 1.25]];
    kaFoes(g, foes, t, time, el);
    kaHero(g, char, time, 58, 97);
    if (t < 0.42) caRipple(g, 34, 68, 24, t / 0.42, c);
    const k = esIn(t, 0.42, 1.24);
    if (t > 0.42 && k < 1) caWhale(g, lerp(34, 82, k), lerp(66, 74, k) - 44 * 4 * k * (1 - k), 0.27, -Math.atan2(4 * 44 * (1 - 2 * k), 60) * 0.72, time, c);
    caSplash(g, 34, 68, 25, (t - 0.42) / 0.55, c, 0);
    caSplash(g, 82, 78, 22, (t - 1.24) / 0.55, c, 3);
  },
  landmine(g, time, char, el) {
    const t = eaLoop(time, 2.3);
    kaBack(g, el);
    const c = taColor(el);
    const boom = 0.7;
    kaFoes(g, [[lerp(20, 34, esIn(t, 0, boom)), 72, boom], [lerp(84, 68, esIn(t, 0, boom)), 66, boom], [22, 50, boom + 0.55], [82, 88, boom + 0.72], [84, 42, boom + 0.9]], t, time, el);
    kaHero(g, char, time, 16, 97);
    caVent(g, 50, 80, 0.33, time, c, { grow: easeOutCubic(esIn(t, 0, 0.3)), boom: t > boom ? 1 - esIn(t, boom, boom + 0.8) : 0, alpha: 1 - esIn(t, 1.8, 2.2) });
    skStrike(g, 50, 74, 26, t - boom, c);
    caErupt(g, 50, 58, 24, (t - boom) / 0.75, time, c);
    [[22, 50, 0.55], [82, 88, 0.72], [84, 42, 0.9], [30, 90, 1]].forEach(([x, y, at], i) => {
      const k = esIn(t, boom + at - 0.45, boom + at);
      if (k > 0 && k < 1) caFireball(g, lerp(50, x, k), lerp(58, y, k) - Math.sin(k * Math.PI) * 30, 4.4, Math.atan2(y - 58 - Math.cos(k * Math.PI) * 90, x - 50), time + i, c);
      skStrike(g, x, y, 13, t - boom - at, c, i);
    });
  },
  firefly(g, time, char, el) {
    const t = eaLoop(time, 1.7);
    kaBack(g, el);
    const c = taColor(el);
    const foes = [[30, 40, 0.62], [56, 30, 0.72], [82, 44, 0.8], [86, 72, 0.9], [46, 60, 0.98]];
    kaFoes(g, foes, t, time, el);
    kaHero(g, char, time, 46, 92);
    foes.forEach(([x, y, at], i) => {
      const k = esIn(t, 0.1 + i * 0.05, at);
      if (k > 0 && k < 1) {
        const bend = Math.sin(k * Math.PI) * (x < 46 ? -14 : 14);
        const px = q => lerp(46, x, q) + Math.sin(q * Math.PI) * (x < 46 ? -14 : 14);
        const py = q => lerp(74, y - 4, q) - Math.sin(q * Math.PI) * 10;
        esScaled(g, lerp(46, x, k) + bend, py(k), 0.5, () => caRocket(g, 0, 0, Math.atan2(py(k + 0.05) - py(k), px(k + 0.05) - px(k)), time + i, c));
      }
      caBloom(g, x, y - 4, 19, (t - at) / 0.5, c, i);
    });
  },
  orbit(g, time, char, el) {
    const len = 2.3;
    const t = eaLoop(time, len);
    kaBack(g, el);
    const turn = TAU / len;
    const spot = a => [50 + Math.cos(a) * 34, 58 + Math.sin(a) * 27];
    kaFoes(g, [0.35, 0.8, 1.25, 1.75].map((at, i) => { const [x, y] = spot(at * turn + (i % 2) * Math.PI); return [x, y + 5, at]; }), t, time, el);
    kaHero(g, char, time, 50, 78);
    [true, false].forEach((sun, i) => { const [x, y] = spot(t * turn + i * Math.PI); caOrb(g, x, y, 11.5, time, sun, taColor(el)); });
  },
  meteor(g, time, char, el) {
    const t = eaLoop(time, 1.9);
    kaBack(g, el);
    const c = taColor(el);
    const k = esIn(t, 0.15, 0.85);
    const at = q => [lerp(-22, 126, q), lerp(2, 104, q)];
    const hit = x => 0.15 + 0.7 * ((x + 22) / 148);
    kaFoes(g, [[28, 38], [44, 52], [58, 58], [76, 74], [62, 42]].map(([x, y], i) => [x, y, i === 4 ? 1.1 : hit(x)]), t, time, el);
    for (let i = 0; i < 6; i++) {
      const [x, y] = at(0.3 + i * 0.1);
      const on = esIn(t, hit(x), hit(x) + 0.1) * (1 - esIn(t, 1.5, 1.85));
      if (on > 0) caFlames(g, x, y + 2, 12, time, i, c, on);
    }
    kaHero(g, char, time, 20, 95);
    if (k > 0 && k < 1) { const [x, y] = at(k); caComet(g, x, y, 11, 0.6, time, c, 1, 0.62); }
  },
});
