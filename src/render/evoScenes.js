// v0.30 진화 카드 속 움직이는 그림 열아홉 장: 진화하면 무엇이 어떻게 달라지는지 글보다 먼저 보인다.
// 100×100 칸에 그린다. 조각은 판 안과 같은 evoArt.js, 땅 · 적 · 주인공은 kitStage.js. 상태는 모른다.
import { TAU, clamp, easeOutCubic, lerp } from '../core/math.js';
import { eaGlow, eaLoop, eaPulse } from './emberArt.js';
import { faSwirl } from './formArt.js';
import {
  evBeams, evBell, evClap, evClapHit, evCloud, evDrop, evFountain, evFuse, evJangseung, evKing, evLantern, evMace, evMaceTrail, evMine, evMortar, evQueen, evRobot, evRock, evShell, evSprinkler,
  evSprinklerHead, evStar, evTrail, evVine, evWheel, evWisp,
} from './evoArt.js';
import { kaBack, kaFoes, kaHero } from './kitStage.js';
import { taChain, taColor, taFleck } from './toolArt.js';
import { vxBand, vxBoom } from './vfxArt.js';

const esIn = (t, from, to) => clamp((t - from) / (to - from), 0, 1);
const esBoom = (g, el, x, y, r, k) => { if (k > 0 && k < 1) vxBoom(g, x, y, r, k, taColor(el), 0.16); };

export const EV_SCENES = Object.freeze({
  swatter(g, time, char, el) {
    const t = eaLoop(time, 1.6);
    kaBack(g, el);
    const k = esIn(t, 0.16, 0.5) ** 2;
    const pull = easeOutCubic(esIn(t, 0.5, 0.66));
    kaFoes(g, [[62, 34, 0.5], [68, 56, 0.5], [60, 80, 0.5], [80, 62, 0.52]].map(([x, y, at]) => [x, lerp(y, 58, 0.55 * pull), at]), t, time, el);
    kaHero(g, char, time, 20, 90);
    if (t > 0.1 && t < 1) evClap(g, 66, 57, 0, 19, 1.6, k, time, el, 1 - esIn(t, 0.78, 1));
    evClapHit(g, 66, 57, Math.PI / 2, 27, (t - 0.5) / 0.34, el);
  },
  coil(g, time, char, el) {
    const t = eaLoop(time, 1.8);
    kaBack(g, el);
    const foes = [[22, 74, 0.3], [80, 60, 0.75], [62, 94, 1.15], [30, 52, 1.35]];
    kaFoes(g, foes, t, time, el);
    kaHero(g, char, time, 50, 80);
    evCloud(g, 50, 74, 41, time, el);
    foes.forEach(([x, y, at], i) => { const k = (t - at + 0.1) / 0.42; if (k > 0) evDrop(g, x, y - 3, 12, k, el, i + 3, time); });
  },
  spray(g, time, char, el) {
    const turn = 2.6;
    const len = TAU / 4 / turn * 3;
    const t = eaLoop(time, len);
    kaBack(g, el);
    const spots = [[24, 40], [84, 54], [40, 92], [72, 86]];
    kaFoes(g, spots.map(([x, y]) => {
      const a = Math.atan2(y - 60, x - 50);
      return [x, y, eaLoop((a - 0.5) / turn, TAU / 4 / turn) + 0.25];
    }), t, time, el);
    evSprinkler(g, 50, 58, 0.5 + t * turn, 4, 50, 0.26, time, el);
    kaHero(g, char, time, 50, 80);
    evSprinklerHead(g, 50, 36, 0.5, 0.5 + t * turn);
  },
  top(g, time, char, el) {
    const len = 2.2;
    const t = eaLoop(time, len);
    kaBack(g, el);
    kaHero(g, char, time, 16, 92);
    const path = [[96, 78], [48, 34], [94, 34], [34, 74], [96, 78]];
    const u = (t / len) * 4;
    const i = Math.min(3, Math.floor(u));
    const x = lerp(path[i][0], path[i + 1][0], u - i);
    const y = lerp(path[i][1], path[i + 1][1], u - i);
    kaFoes(g, [[72, 56, 0.28], [52, 40, 0.52], [76, 34, 0.86], [60, 56, 1.38], [44, 70, 1.6]], t, time, el);
    const shock = (u - i) / 0.4;
    if (shock < 1) vxBand(g, path[i][0], path[i][1] + 6, 8 + 24 * easeOutCubic(shock), 6 * (1 - shock) + 0.8, taColor(el), (1 - shock) * 0.9);
    evKing(g, x, y, 18, time, 0, el);
  },
  boomerang(g, time, char, el) {
    const t = eaLoop(time, 2);
    kaBack(g, el);
    kaFoes(g, [[52, 48, 0.32], [76, 36, 0.5], [84, 58, 0.72], [64, 66, 0.94], [40, 70, 1.6]], t, time, el);
    kaHero(g, char, time, 18, 92);
    const out = easeOutCubic(esIn(t, 0.05, 0.4));
    const back = esIn(t, 1.35, 1.78) ** 1.6;
    if (t > 0.05 && back < 1) evStar(g, lerp(lerp(22, 70, out), 22, back), lerp(lerp(74, 52, out), 74, back), 19, time, 0, el, out >= 1 && back <= 0 ? 1 : 0);
  },
  hoop(g, time, char, el) {
    const t = eaLoop(time, 2.2);
    kaBack(g, el);
    kaFoes(g, [[46, 74, 0.32], [66, 66, 0.52], [84, 78, 0.78], [54, 54, 1.42]], t, time, el);
    kaHero(g, char, time, 14, 94);
    const go = esIn(t, 0.05, 0.95);
    const back = esIn(t, 1.05, 1.95);
    const x = back > 0 ? lerp(82, -14, back ** 1.4) : lerp(16, 82, 1 - (1 - go) ** 1.7);
    evWheel(g, x, back > 0 ? lerp(58, 64, back) : lerp(72, 58, go), 19, time, back > 0 ? -1 : 1, el);
  },
  flail(g, time, char, el) {
    const turn = 4.2;
    const len = TAU / turn;
    const t = eaLoop(time, len);
    kaBack(g, el);
    const spot = a => [50 + Math.cos(a) * 33, 60 + Math.sin(a) * 28];
    kaFoes(g, [0.2, 0.5, 0.86, 1.2].map((at, i) => [...spot(at * turn + (i % 2) * Math.PI), at]).map(([x, y, at]) => [x, y + 6, at]), t, time, el);
    g.save();
    g.translate(50, 60);
    g.scale(1, 0.85);
    evMaceTrail(g, 0, 0, 33, t * turn, 12, el, 1);
    g.restore();
    kaHero(g, char, time, 50, 78);
    for (const off of [0, Math.PI]) {
      const [x, y] = spot(t * turn + off);
      taChain(g, 50, 60, x, y, el);
      evMace(g, x, y, 12, time * 7, time, el);
    }
  },
  gong(g, time, char, el) {
    const t = eaLoop(time, 2.1);
    kaBack(g, el);
    const out = easeOutCubic(esIn(t, 0.25, 0.75));
    const back = esIn(t, 0.8, 1.35);
    const r = back > 0 ? 46 * (1 - back) : 46 * out;
    const foes = [-0.4, 0.8, 2.4, 3.6, 4.9].map((a, i) => [50 + Math.cos(a) * 36, 62 + Math.sin(a) * 29, 0.88 + (i % 2) * 0.05]);
    kaFoes(g, foes, t, time, el);
    kaHero(g, char, time, 50, 84);
    if (r > 3 && t > 0.25) {
      vxBand(g, 50, 62, r, back > 0 ? 9 : 11 * (1 - 0.4 * out), taColor(el), 0.9);
      for (let i = 0; i < 8; i++) taFleck(g, el, 50 + Math.cos(i * 0.785 + time) * r, 62 + Math.sin(i * 0.785 + time) * r, 5, time, i, 0.95);
    }
    evBell(g, 50, 33, 0.4, 1 - esIn(t, 0.2, 0.8) || 0.02, time, el);
  },
  hive(g, time, char, el) {
    const t = eaLoop(time, 1.9);
    kaBack(g, el);
    kaHero(g, char, time, 16, 94);
    kaFoes(g, [[36, 66, 0.3], [56, 54, 0.4], [78, 42, 0.52], [80, 74, 1.12], [54, 82, 1.26]], t, time, el);
    const runs = [[[18, 78], [92, 32], 0.2, 0.62], [[92, 72], [30, 92], 1.02, 1.42]];
    const run = t < 0.86 ? runs[0] : runs[1];
    const k = esIn(t, run[2], run[3]);
    const at = q => [lerp(run[0][0], run[1][0], q), lerp(run[0][1], run[1][1], q)];
    if (k > 0 && k < 1) {
      const pts = [];
      for (let i = 0; i <= 8; i++) { const [x, y] = at(Math.max(0, k - 0.5 * (1 - i / 8))); pts.push({ x, y }); }
      evTrail(g, pts, 9, el, 0.85);
    }
    const [x, y] = at(k);
    evQueen(g, x, y, 0.56, Math.atan2(run[1][1] - run[0][1], run[1][0] - run[0][0]), time, el, k > 0 && k < 1 ? 1 : 0);
  },
  landmine(g, time, char, el) {
    const t = eaLoop(time, 2.2);
    kaBack(g, el);
    const mines = [[28, 72, 0.9], [54, 56, 1.06], [78, 74, 1.22]];
    const walk = esIn(t, 0, 0.9);
    mines.forEach(([x, y, at], i) => { const next = mines[i + 1]; if (next && t < at) evFuse(g, x, y, next[0], next[1], time, el, t > 0.8 ? 1 : 0); });
    mines.forEach(([x, y, at], i) => { if (t < at) evMine(g, x, y, time, true, i, el, 0.86, t > at - 0.16 ? 1 : 0); });
    kaFoes(g, [[lerp(0, 26, walk), 72, 0.9], [lerp(28, 50, walk), 40, 1.06], [lerp(74, 62, walk), 36, 1.08], [lerp(99, 84, walk), 60, 1.22], [lerp(96, 74, walk), 94, 1.24]], t, time, el);
    kaHero(g, char, time, 50, 96);
    mines.forEach(([x, y, at]) => esBoom(g, el, x, y - 4, 24, (t - at) / 0.4));
  },
  firefly(g, time, char, el) {
    const t = eaLoop(time, 1.9);
    kaBack(g, el);
    const foes = [[46, 44, 0.42], [76, 32, 0.66], [84, 64, 0.9], [56, 78, 1.14]];
    kaFoes(g, foes, t, time, el);
    kaHero(g, char, time, 18, 92);
    const stops = [[24, 70, 0.06], ...foes.map(([x, y, at]) => [x, y - 5, at])];
    for (let i = 0; i < 4; i++) {
      const k = eaPulse(t, stops[i][2], stops[i + 1][2] - stops[i][2]);
      if (k <= 0 || k >= 1) continue;
      const dx = stops[i + 1][0] - stops[i][0];
      const dy = stops[i + 1][1] - stops[i][1];
      evWisp(g, stops[i][0] + dx * k, stops[i][1] + dy * k - Math.sin(k * Math.PI) * 9, 10, dx, dy, time, 0, el);
    }
  },
  orbit(g, time, char, el) {
    const len = 2.4;
    const t = eaLoop(time, len);
    kaBack(g, el);
    kaFoes(g, [[24, 52, 0.4], [80, 44, 0.8], [76, 88, 1.2], [22, 88, 1.6]], t, time, el);
    kaHero(g, char, time, 50, 80);
    for (let i = 0; i < 8; i++) {
      const k = eaLoop(time / len + Math.floor(i / 2) / 4, 1);
      const a = (i % 2) * Math.PI + k * 4 + time * 0.5;
      const d = 9 + 44 * k;
      evLantern(g, 50 + Math.cos(a) * d, 60 + Math.sin(a) * d * 0.86, 6 + 5 * k, time, i, el, clamp(k / 0.1, 0, 1) * clamp((1 - k) / 0.14, 0, 1));
    }
  },
  meteor(g, time, char, el) {
    const t = eaLoop(time, 1.8);
    kaBack(g, el);
    const drops = [[40, 48, 0.3, 7], [78, 40, 0.5, 7], [58, 66, 0.95, 15], [86, 74, 1.2, 7], [36, 76, 1.4, 7]];
    kaFoes(g, [[40, 50, 0.3], [78, 42, 0.5], [54, 66, 0.95], [66, 72, 0.96], [86, 76, 1.2]], t, time, el);
    kaHero(g, char, time, 16, 94);
    for (const [x, y, at, r] of drops) {
      evRock(g, x, y - 3, r, (t - at + 0.46) / 0.46, time, x, el, 0.32);
      esBoom(g, el, x, y - 3, r * 2, (t - at) / 0.38);
    }
  },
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
  silk(g, time, char, el) {
    kaBack(g, el);
    const len = 3;
    const t = eaLoop(time, len);
    const at = q => [50 + Math.cos((q / len) * TAU) * 33, 62 + Math.sin((q / len) * TAU) * 24];
    kaFoes(g, [0.4, 1.15, 1.95].map((q, i) => { const [x, y] = at(q); return [x + (i - 1) * 2, y + 5, q + 0.3]; }), t, time, el);
    const pts = [];
    for (let i = 34; i >= 0; i--) { const [x, y] = at(t - i * 0.058); pts.push({ x, y }); }
    evVine(g, pts, 7, time, el);
    const [hx, hy] = at(t);
    kaHero(g, char, time, hx, hy + 5, (t / len) * 181, Math.sin((t / len) * TAU) > 0);
  },
  blaze(g, time, char, el) {
    const t = eaLoop(time, 2);
    kaBack(g, el);
    g.globalAlpha = 0.34;
    g.fillStyle = taColor(el);
    g.beginPath(); g.ellipse(56, 64, 38, 25, 0, 0, TAU); g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = taColor(el);
    g.lineWidth = 3;
    g.beginPath(); g.ellipse(56, 64, 38, 25, 0, 0, TAU); g.stroke();
    const spots = [[40, 60, 0.3], [74, 56, 0.8], [58, 80, 1.3]];
    kaFoes(g, spots.flatMap(([x, y, at]) => [[x - 4, y, at], [x + 7, y + 4, at + 0.02]]), t, time, el);
    kaHero(g, char, time, 14, 96);
    for (const [x, y, at] of spots) evFountain(g, x, y + 5, 14, 46, (t - at) / 0.56, time, el);
  },
  turret(g, time, char, el) {
    const t = eaLoop(time, 1.8);
    kaBack(g, el);
    const boom = 0.95;
    kaFoes(g, [[70, 44, boom], [84, 52, boom], [76, 64, boom + 0.02], [62, 58, boom + 0.02]], t, time, el);
    const k = esIn(t, 0.2, boom);
    evMortar(g, 26, 84, 0.72, 0, 1 - esIn(t, 0.2, 0.46) || 0, time, el);
    if (t > 0.2 && t < boom) evShell(g, lerp(38, 74, k), lerp(58, 54, k) - Math.sin(k * Math.PI) * 42, 6.4, time, el);
    esBoom(g, el, 74, 52, 38, (t - boom) / 0.42);
  },
  totem(g, time, char, el) {
    const t = eaLoop(time, 2);
    kaBack(g, el);
    const k = easeOutCubic(esIn(t, 0, 1.1));
    faSwirl(g, 50, 74, 48, time, 0.85, taColor(el));
    kaFoes(g, [0.2, 1.4, 2.7, 3.8, 5.1].map((a, i) => {
      const d = lerp(46, 17, k);
      const q = a + k * 1.7;
      return [50 + Math.cos(q) * d, 74 + Math.sin(q) * d * 0.62, 1.2 + (i % 2) * 0.05];
    }), t, time, el);
    const wave = esIn(t, 1.15, 1.6);
    evJangseung(g, 50, 90, 0.56, time, el, 1 - Math.min(1, Math.abs(t - 1.2) / 0.2));
    if (wave > 0 && wave < 1) vxBand(g, 50, 74, 10 + 36 * easeOutCubic(wave), 8 * (1 - wave) + 1, taColor(el), 1 - wave);
  },
  scarecrow(g, time, char, el) {
    const t = eaLoop(time, 1.9);
    kaBack(g, el);
    const hit = 1.05;
    const x = lerp(20, 60, esIn(t, 0, 0.95));
    kaFoes(g, [[46, 80, hit], [76, 78, hit], [62, 58, hit], [84, 92, hit + 0.02], [40, 96, hit + 0.02]], t, time, el);
    const wave = (t - hit) / 0.42;
    if (wave > 0 && wave < 1) {
      eaGlow(g, taColor(el), 60, 84, 46, 0.8 * (1 - wave));
      vxBand(g, 60, 84, 8 + 34 * easeOutCubic(wave), 9 * (1 - wave) + 1, taColor(el), 1 - wave);
    }
    const stomp = t > hit ? 1 - esIn(t, hit, hit + 0.3) : 0;
    evRobot(g, x, 88 - (t > 0.95 && t < hit ? 8 * Math.sin(((t - 0.95) / (hit - 0.95)) * Math.PI) : 0), 0.62, time, el, { walk: t < 0.95 ? (time * 1.7) % 1 : null, stomp });
  },
});
