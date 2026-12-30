// v0.36 카드 속 움직이는 그림: 무기 28종의 진화 전(AS_BASE) · 진화 뒤(AS_EVO). 100×100 칸, 판 안과 같은 그림을 절반쯤 줄여 쓴다.
// 고르는 순간 글보다 그림이 먼저 말한다: 적이 오고, 무기가 때리고, 적이 사라진다. 바탕 · 적 · 주인공은 kitStage.js. 상태는 모른다.
import { TAU, clamp, easeInCubic, easeOutBack, easeOutCubic, lerp } from '../core/math.js';
import { afChain } from './afflictArt.js';
import { arGlow, arPut } from './armoryArt.js';
import { avBeam, avChain, avCharge, avClaw, avCut, avCutLine, avCyclone, avHole, avMagic, avNova, avPlunge, avPull, avRoar, avSlash, avTrail, avWave } from './armoryVfx.js';
import { buRails } from './buildArt.js';
import { caBreath, caDragon, caErupt, caFireball, caFlames, caVent } from './castArt.js';
import { chAurora, chFlare, chReticle, chSpiritPut, chThread } from './charArt.js';
import { eaLoop } from './emberArt.js';
import { hvBed, hvBird, hvConstellation, hvCord, hvDraw, hvFalling, hvGuardian, hvLotus, hvNet, hvPetals, hvPin, hvRifle, hvShards, hvSnare, hvStatue, hvTrain, hvTurret } from './heroVfx.js';
import { kaBack, kaFoes, kaHero } from './kitStage.js';
import { taColor } from './toolArt.js';
import { vxPalette } from './vfxArt.js';

const asIn = (t, from, to) => clamp((t - from) / (to - from), 0, 1);
const asAt = (g, x, y, s, draw) => { g.save(); g.translate(x, y); g.scale(s, s); draw(); g.restore(); };
const asBoom = (g, x, y, r, since, color = arGlow(), turn = 0.3, dur = 0.5) => { if (since > 0 && since < dur) asAt(g, x, y, 0.5, () => avNova(g, 0, 0, r * 2, since / dur, color, turn)); };
const asRoar = (g, x, y, r, since, color = arGlow(), dur = 0.44) => { if (since > 0 && since < dur) asAt(g, x, y, 0.5, () => avRoar(g, 0, 0, r * 2, since / dur, color)); };
const asFade = (g, a, draw) => { if (a <= 0.02) return; const base = g.globalAlpha; g.globalAlpha = base * Math.min(1, a); draw(); g.globalAlpha = base; };
// 맞고 떠오른 적: at초에 맞아 높이 h까지 솟았다 사라진다
const asToss = (foes, t, at, h) => foes.map(([x, y]) => { const k = asIn(t, at, at + 0.45); return [x, y - h * 4 * k * (1 - k), k > 0 && k < 1 ? at + 0.45 : t < at ? at + 9 : at + 0.45]; });
// 밀려난 적: (cx, cy)에서 바깥으로 far만큼
const asShove = (foes, t, at, cx, cy, far, gone = 0.2) => foes.map(([x, y]) => { const d = Math.hypot(x - cx, y - cy) || 1; const k = far * easeOutCubic(asIn(t, at, at + 0.22)); return [x + ((x - cx) / d) * k, y + ((y - cy) / d) * k, at + gone]; });
// 날아가는 탄 하나
const asShot = (g, x0, y0, x1, y1, k, u, color = arGlow(), id = 'bullet', tail = 1) => {
  if (k <= 0 || k >= 1) return;
  const a = Math.atan2(y1 - y0, x1 - x0);
  const x = lerp(x0, x1, k);
  const y = lerp(y0, y1, k);
  if (tail) avTrail(g, x, y, a, u * 3.4 * tail, u * 0.5, k * 3, color, 0.9);
  arPut(g, id, x, y, u, a, color);
};
const asRing = (n, r, cx, cy, off = 0, flat = 0.86) => Array.from({ length: n }, (_, i) => [cx + Math.cos(off + (i / n) * TAU) * r, cy + Math.sin(off + (i / n) * TAU) * r * flat]);

export const AS_BASE = Object.freeze({
  // ───────── 함께 쓰는 무기 ─────────
  swatter(g, time, char) {
    const t = eaLoop(time, 1.4);
    kaBack(g);
    kaFoes(g, [[62, 42, 0.5], [76, 56, 0.52], [62, 76, 0.55], [86, 40, 0.53]], t, time);
    kaHero(g, char, time, 26, 86);
    const cut = asIn(t, 0.42, 0.52);
    const a = -0.22 + (t < 0.42 ? -1.3 - 0.4 * asIn(t, 0.12, 0.4) : lerp(-1.7, 1.5, easeOutCubic(cut)));
    if (t > 0.46) asAt(g, 30, 68, 0.5, () => avSlash(g, 0, 0, 112, -0.22, asIn(t, 0.46, 0.9), arGlow(), 1));
    asFade(g, asIn(t, 0.08, 0.2) * (1 - asIn(t, 0.6, 0.74)), () => arPut(g, 'swatter', 30 + Math.cos(a) * 25, 68 + Math.sin(a) * 25, 25, a));
  },
  coil(g, time, char) {
    const t = eaLoop(time, 2.4);
    kaBack(g);
    const beat = [0.6, 1.3, 2].map(at => clamp((t - at) / 0.42, 0, 1)).reduce((k, q) => (q > 0 && q < 1 ? q : k), 1);
    asAt(g, 50, 66, 0.5, () => avMagic(g, 0, 0, 84, time, arGlow(), 1, beat));
    const come = (x, y, at) => [lerp(x, 50, 0.36 * asIn(t, 0, at)), lerp(y, 66, 0.36 * asIn(t, 0, at)), at];
    kaFoes(g, [come(8, 52, 0.62), come(94, 44, 1.32), come(86, 96, 1.34), come(16, 98, 2.02)], t, time);
    kaHero(g, char, time, 50, 78);
  },
  spray(g, time, char) {
    const t = eaLoop(time, 1.7);
    kaBack(g);
    const run = asIn(t, 0.2, 1);
    const x = lerp(24, 108, run);
    kaFoes(g, [[50, 50], [62, 66], [56, 82], [78, 56]].map(([fx, fy]) => { const k = clamp(x + 4 - fx, 0, 20); return [fx + k, fy, 0.2 + 0.8 * ((fx + 16 - 24) / 84)]; }), t, time);
    kaHero(g, char, time, 17, 90);
    if (run > 0 && run < 1) asAt(g, x, lerp(74, 62, run), 0.5, () => avWave(g, 0, 0, -0.14, 46 + 40 * run, 78, arGlow(), Math.min(1, run * 6) * (1 - asIn(run, 0.8, 1)), false, time));
  },
  top(g, time, char) {
    const len = 2.4;
    const t = eaLoop(time, len);
    kaBack(g);
    const path = [[14, 84], [48, 26], [88, 60], [56, 92], [14, 84]];
    const at = q => { const u = eaLoop(q / len, 1) * 4; const i = Math.min(3, Math.floor(u)); return [lerp(path[i][0], path[i + 1][0], u - i), lerp(path[i][1], path[i + 1][1], u - i)]; };
    kaFoes(g, [[48, 28, 0.55], [84, 60, 1.15], [58, 90, 1.75]], t, time);
    kaHero(g, char, time, 40, 74);
    for (const off of [0, 1.2]) for (let i = 2; i >= 0; i--) { const [x, y] = at(t + off - i * 0.035); asFade(g, i ? 0.32 - i * 0.08 : 1, () => arPut(g, 'top', x, y, 13.5, (time - i * 0.035) * 19 + off)); }
  },
  boomerang(g, time, char) {
    const t = eaLoop(time, 1.6);
    kaBack(g);
    kaFoes(g, [[50, 42, 0.36], [84, 38, 0.7], [64, 80, 1.04]], t, time);
    kaHero(g, char, time, 20, 90);
    const spot = q => { const a = clamp(q, 0, 1) * TAU; return [55 - Math.cos(a) * 33 + Math.sin(a) * 4, 60 - Math.sin(a) * 25 + Math.cos(a) * 6]; };
    const k = asIn(t, 0.08, 1.4);
    if (k > 0 && k < 1) for (let i = 3; i >= 0; i--) { const [x, y] = spot(k - i * 0.022); asFade(g, i ? 0.34 - i * 0.08 : 1, () => arPut(g, 'boomerang', x, y, 15, time * 17 - i * 0.5)); }
  },
  hoop(g, time, char) {
    const t = eaLoop(time, 1.6);
    kaBack(g);
    kaFoes(g, [[46, 76, 0.4], [66, 68, 0.64], [86, 62, 0.88]], t, time);
    kaHero(g, char, time, 15, 92);
    const k = asIn(t, 0.05, 1.25);
    if (k > 0 && k < 1) for (let i = 2; i >= 0; i--) asFade(g, i ? 0.34 - i * 0.1 : 1, () => arPut(g, 'hoop', lerp(20, 116, k - i * 0.05), lerp(74, 46, k - i * 0.05), 17, time * 11 - i * 0.5));
  },
  flail(g, time, char) {
    const turn = 4.6;
    const len = TAU / turn;
    const t = eaLoop(time, len);
    kaBack(g);
    const spot = q => [50 + Math.cos(q * turn) * 34, 60 + Math.sin(q * turn) * 29];
    kaFoes(g, [0.22, 0.6, 1.02].map(at => { const [x, y] = spot(at); return [x, y + 6, at]; }), t, time);
    kaHero(g, char, time, 50, 76);
    const [x, y] = spot(t);
    asAt(g, 0, 0, 0.5, () => avChain(g, 106, 122, x * 2, y * 2, 13, 0.3));
    for (let i = 3; i >= 0; i--) { const [px, py] = spot(t - i * 0.04); asFade(g, i ? 0.3 - i * 0.07 : 1, () => arPut(g, 'flail', px, py, 15, time * 6)); }
  },
  gong(g, time, char) {
    const t = eaLoop(time, 1.9);
    kaBack(g);
    const at = 0.45;
    kaFoes(g, asShove(asRing(5, 25, 50, 66, 0.4), t, at + 0.05, 50, 66, 16, 0.55), t, time);
    asRoar(g, 50, 64, 50, t - at, arGlow(), 0.6);
    kaHero(g, char, time, 50, 82);
    const k = asIn(t, at - 0.2, at + 0.45);
    asFade(g, Math.min(1, k * 5) * (1 - asIn(k, 0.6, 1)), () => arPut(g, 'tiger', 50 + (t > at ? Math.sin(time * 80) * 0.8 : 0), 40, 19 * (0.7 + 0.4 * easeOutBack(Math.min(1, k * 2.4)))));
  },
  bubble(g, time, char) {
    const t = eaLoop(time, 2);
    kaBack(g);
    const pop = 1.35;
    const pull = easeOutCubic(asIn(t, 0.45, pop - 0.05));
    kaFoes(g, asRing(5, 1, 0, 0, 0.5).map(([cx, cy], i) => { const d = lerp(i % 2 ? 31 : 24, 8, pull); return [68 + cx * d, 56 + cy * d + 4, pop]; }), t, time);
    kaHero(g, char, time, 17, 92);
    const go = asIn(t, 0.08, 0.45);
    const held = asIn(t, 0.45, pop);
    if (go > 0 && t < pop) {
      if (held > 0) asAt(g, 68, 56, 0.5, () => avPull(g, 0, 0, 68, time, arGlow(), 0.95));
      const size = held > 0 ? (held < 0.8 ? 1 + 0.3 * held : 1.24 * (1 - (held - 0.8) / 0.2) + 0.15) : go;
      arPut(g, 'bubble', lerp(24, 68, easeOutCubic(go)), lerp(74, 56, easeOutCubic(go)), 14 * size, 0.2 * Math.sin(time * 3));
    }
    asBoom(g, 68, 56, 32, t - pop);
  },
  landmine(g, time, char) {
    const t = eaLoop(time, 2);
    kaBack(g);
    const boom = 1;
    const walk = asIn(t, 0, boom);
    const mine = (x, y, on) => { arPut(g, 'landmine', x, y, 9.5, 0.4, arGlow(), 0, 1, 0.86); asFade(g, on * (0.5 + 0.5 * Math.sin(time * 12)), () => arPut(g, 'star', x, y - 0.5, 4, 0)); };
    if (t < boom) mine(40, 74, 1);
    mine(66, 84, t > 0.4 ? 1 : 0);
    kaFoes(g, asToss([[lerp(4, 38, walk), 74], [lerp(-8, 27, walk), 62], [lerp(0, 33, walk), 90]], t, boom, 18), t, time);
    const step = lerp(0, 28, asIn(t, 0, 1.3));
    kaHero(g, char, time, 56 + step, 88, t < 1.3 ? step : null);
    asBoom(g, 40, 70, 30, t - boom);
  },
  firefly(g, time, char) {
    const t = eaLoop(time, 1.6);
    kaBack(g);
    const foes = [[62, 30, 0.62], [84, 54, 0.74], [60, 74, 0.86], [86, 86, 0.98]];
    kaFoes(g, foes, t, time);
    kaHero(g, char, time);
    foes.forEach(([x, y, at], i) => {
      const k = asIn(t, at - 0.52, at);
      if (k <= 0 || k >= 1) return;
      const spot = q => [lerp(24, x, q) + Math.sin(q * Math.PI) * (i % 2 ? 13 : -13), lerp(68, y - 6, q) - Math.sin(q * Math.PI) * 14];
      const [px, py] = spot(k);
      const [nx, ny] = spot(k + 0.03);
      const a = Math.atan2(ny - py, nx - px);
      avTrail(g, px, py, a, 26, 5, time, arGlow(), 0.95);
      arPut(g, 'firefly', px, py, 8.5, a);
    });
  },
  orbit(g, time, char) {
    const turn = 3;
    const len = TAU / 3 / turn * 2;
    const t = eaLoop(time, len);
    kaBack(g);
    const spot = a => [50 + Math.cos(a) * 32, 60 + Math.sin(a) * 30];
    kaFoes(g, [0.3, 0.62, 0.95].map((at, i) => { const [x, y] = spot(at * turn + (i * TAU) / 3); return [x, y + 6, at]; }), t, time);
    kaHero(g, char, time, 50, 78);
    for (let i = 0; i < 3; i++) for (let j = 3; j >= 0; j--) { const [x, y] = spot(t * turn + (i / 3) * TAU - j * 0.11); asFade(g, j ? 0.3 - j * 0.07 : 1, () => arPut(g, 'orbit', x, y, 11 * (1 - j * 0.12), 0.2)); }
  },
  meteor(g, time, char) {
    const t = eaLoop(time, 1.8);
    kaBack(g);
    const hit = 0.8;
    const k = easeInCubic(asIn(t, 0.1, hit));
    asFade(g, t < hit ? 0.5 * k : 0, () => { g.fillStyle = '#06080e'; g.beginPath(); g.ellipse(66, 66, 24 * k, 15 * k, 0, 0, TAU); g.fill(); });
    kaFoes(g, asToss([[54, 62], [76, 60], [66, 78]], t, hit, 14), t, time);
    kaHero(g, char, time);
    if (t > 0.1 && t < hit) { const x = lerp(112, 66, k); const y = lerp(-34, 62, k); avTrail(g, x, y, 2.02, 62, 13, time, arGlow(), 1); arPut(g, 'meteor', x, y, 13, time * 8); }
    asBoom(g, 66, 64, 32, t - hit);
  },
  // ───────── 피오 ─────────
  split(g, time, char) {
    const t = eaLoop(time, 0.95);
    kaBack(g);
    kaFoes(g, [[60, 28, 0.34], [82, 40, 0.42], [90, 66, 0.44], [66, 56, 0.28]], t, time);
    kaHero(g, char, time);
    for (let i = 0; i < 5; i++) { const a = -0.62 + (i - 2) * 0.27; asShot(g, 28, 72, 28 + Math.cos(a) * 92, 72 + Math.sin(a) * 92, asIn(t, 0.06, 0.6), 7); }
  },
  scatter(g, time, char) {
    const t = eaLoop(time, 1.1);
    kaBack(g);
    const at = 0.22;
    const kick = t > at ? Math.exp(-(t - at) * 9) : 0;
    kaFoes(g, asShove([[52, 56], [60, 72], [70, 48], [78, 66], [66, 86], [88, 56]], t, at + 0.06, 20, 80, 12, 0.14), t, time);
    kaHero(g, char, time, 20 - kick * 3, 90);
    for (let i = 0; i < 9; i++) { const a = -0.2 + (i / 8 - 0.5) * 1.05; const far = 72 + (i % 3) * 9; asShot(g, 32, 70, 32 + Math.cos(a) * far, 70 + Math.sin(a) * far, asIn(t, at, at + 0.34), 5.6); }
    hvRifle(g, 21 - kick * 3, 74, -0.2, 15, kick, arGlow(), 0, asIn(t, 0.06, 0.14) * (1 - asIn(t, 0.7, 0.85)));
    if (t > at) asAt(g, 36, 70, 0.5, () => { avSlash(g, 0, 0, 66, -0.2, asIn(t, at, at + 0.24), arGlow(), 1); avSlash(g, 0, 0, 46, -0.2, asIn(t, at, at + 0.24), arGlow(), -1); });
  },
  snipe(g, time, char) {
    const t = eaLoop(time, 1.5);
    kaBack(g);
    const boom = 0.75;
    const a = Math.atan2(38 - 74, 84 - 22);
    const kick = t > boom ? Math.exp(-(t - boom) * 10) : 0;
    kaFoes(g, [[46, 65, boom], [65, 54, boom], [84, 44, boom], [58, 90, boom + 9], [92, 80, boom + 9]], t, time);
    kaHero(g, char, time, 18, 92);
    if (t > 0.1 && t < boom) { avCutLine(g, 60, 52, a, 76, asIn(t, 0.1, boom), arGlow()); asAt(g, 84, 38, 0.5, () => chReticle(g, 0, 0, 24, asIn(t, 0.12, boom), arGlow(), 1)); }
    hvRifle(g, 19, 76, a, 19, kick, arGlow(), 0, asIn(t, 0.04, 0.14) * (1 - asIn(t, 1.15, 1.3)));
    if (t > boom) avCut(g, 74, 45, a, 104, 9, asIn(t, boom, boom + 0.34), arGlow());
  },
  pong(g, time, char) {
    const t = eaLoop(time, 1.6);
    kaBack(g);
    const path = [[25, 72], [50, 42], [80, 56], [58, 82], [90, 88]];
    const at = [0.38, 0.66, 0.94, 1.22];
    kaFoes(g, path.slice(1).map(([x, y], i) => [x, y + 5, at[i]]), t, time);
    kaHero(g, char, time, 20, 90);
    const i = t < 0.1 ? -1 : at.findIndex(q => t < q);
    path.slice(1).forEach(([x, y], j) => { // 지나온 줄에는 번개가 잠깐 남는다
      const since = t - at[j];
      if (since > 0 && since < 0.3) asAt(g, 0, 0, 0.5, () => afChain(g, [{ x: path[j][0] * 2, y: path[j][1] * 2 }, { x: x * 2, y: y * 2 }], 0.2 + since * 2.2, j + Math.floor(time * 18), vxPalette(arGlow())[2], 0.9));
      asBoom(g, x, y, 12, since, arGlow(), j, 0.3);
    });
    if (i < 0) return;
    const k = asIn(t, i ? at[i - 1] : 0.1, at[i]);
    const [x0, y0] = path[i];
    const [x1, y1] = path[i + 1];
    const x = lerp(x0, x1, k);
    const y = lerp(y0, y1, k);
    if (k > 0.1) asAt(g, 0, 0, 0.5, () => afChain(g, [{ x: x0 * 2, y: y0 * 2 }, { x: x * 2, y: y * 2 }], 0.18, i + Math.floor(time * 18), vxPalette(arGlow())[2], 0.9));
    arPut(g, 'chainorb', x, y, 12, time * 15);
  },
  twin(g, time) {
    const t = eaLoop(time, 1.3);
    kaBack(g);
    const foes = [[70, 32, 0.42], [88, 54, 0.46], [72, 78, 0.72], [90, 86, 0.78]];
    kaFoes(g, foes, t, time);
    chSpiritPut(g, 'pio', `i${Math.floor(time * 2.4) % 4}`, 40, 60 + Math.sin(time * 5) * 0.6, 0.56, arGlow(), false, 0.95, true);
    kaHero(g, 'pio', time, 20, 92);
    for (const [x0, y0, i] of [[46, 46, 0], [46, 46, 2], [27, 76, 1], [27, 76, 3]]) { const [x, y, at] = foes[i]; asShot(g, x0, y0, x, y - 4, asIn(t, at - 0.3, at), 7); }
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
    chThread(g, pts, 4, time, arGlow());
    const [hx, hy] = at(t);
    kaHero(g, char, time, hx, hy + 4, (t / len) * 175, Math.sin((t / len) * TAU) > 0);
  },
  blaze(g, time, char) {
    const t = eaLoop(time, 2.5);
    kaBack(g);
    const land = 0.42;
    const on = asIn(t, land, land + 0.14) * (1 - asIn(t, 2.1, 2.4));
    asAt(g, 64, 62, 0.5, () => hvBed(g, 0, 0, 64, time, arGlow(), on));
    kaFoes(g, [[52, 56, 0.6], [77, 58, 0.95], [66, 76, 1.3], [62, 44, 1.65]], t, time);
    kaHero(g, char, time, 17, 92);
    const k = asIn(t, 0.08, land);
    if (k > 0 && k < 1) arPut(g, 'lotus', lerp(24, 64, k), lerp(74, 62, k) - Math.sin(k * Math.PI) * 26, lerp(5, 20, k), time * 16);
    asRoar(g, 64, 62, 32, t - land);
  },
  needle(g, time, char) {
    const t = eaLoop(time, 1.9);
    kaBack(g);
    const [x0, y0, x1, y1] = [26, 74, 112, 32];
    const k = asIn(t, 0.12, 0.44);
    const at = x => 0.12 + 0.32 * ((x - x0) / (x1 - x0));
    kaFoes(g, [[48, 65, at(48)], [68, 56, at(68)], [88, 45, at(88)], [58, lerp(98, 62, asIn(t, 0.2, 1.1)), 1.1], [80, lerp(12, 46, asIn(t, 0.2, 1.3)), 1.32]], t, time);
    if (k > 0) hvCord(g, x0, y0, lerp(x0, x1, k), lerp(y0, y1, k), 1.3, vxPalette(arGlow()), 1 - asIn(t, 1.55, 1.85));
    kaHero(g, char, time, 19, 92);
    asShot(g, x0, y0, x1, y1, k, 14, arGlow(), 'needle');
  },
  lasso(g, time, char) {
    const t = eaLoop(time, 1.6);
    kaBack(g);
    const land = 0.36;
    const snap = 1.02;
    const pull = easeOutCubic(asIn(t, land, snap));
    kaFoes(g, [[-22, -12], [20, -16], [27, 6], [-16, 17], [10, 20]].map(([x, y], i) => [62 + lerp(x, x * 0.32, pull), 62 + lerp(y, y * 0.32, pull), snap + i * 0.02]), t, time);
    kaHero(g, char, time, 17, 93);
    const k = asIn(t, 0.06, land);
    const r = t < land ? 58 * (0.3 + 0.7 * k) : lerp(58, 22, pull);
    if (k > 0 && t < snap + 0.12) asAt(g, 0, 0, 0.5, () => hvSnare(g, lerp(22, 62, k) * 2, (lerp(78, 60, k) - Math.sin(k * Math.PI) * 16) * 2, r, 44, 156, arGlow(), 0, 1 - asIn(t, snap, snap + 0.12)));
    asBoom(g, 62, 62, 22, t - snap);
  },
  kite(g, time, char) {
    const len = 2.1;
    const t = eaLoop(time, len);
    kaBack(g);
    const at = q => { const a = (q / len) * TAU; return [56 + Math.cos(a) * 32, 48 + Math.sin(a * 2) * 20]; };
    kaFoes(g, [0.3, 0.8, 1.35, 1.85].map(q => { const [x, y] = at(q); return [x, y + 6, q]; }), t, time);
    kaHero(g, char, time, 44, 92);
    const [x, y] = at(t);
    const [nx, ny] = at(t + 0.04);
    const a = Math.atan2(ny - y, nx - x);
    hvCord(g, 49, 77, x, y, 0.8, vxPalette(arGlow()), 0.7, 0.08);
    for (let i = 2; i >= 0; i--) hvBird(g, 'falcon', x - Math.cos(a) * i * 5, y - Math.sin(a) * i * 5, 14, a, Math.cos(time * 13), arGlow(), 0, i ? 0.24 : 1);
  },
  // ───────── 도담 ─────────
  turret(g, time) {
    const t = eaLoop(time, 1.3);
    kaBack(g);
    const foes = [[70, 34, 0.4], [86, 58, 0.72], [72, 82, 1.0]];
    kaFoes(g, foes, t, time);
    const on = foes.findIndex(foe => t < foe[2] + 0.05);
    const target = foes[on < 0 ? 0 : on];
    const aim = Math.atan2(target[1] - 6 - 64, target[0] - 30);
    hvTurret(g, 30, 76, 16, aim, clamp(1 - Math.abs(t - target[2] + 0.22) / 0.1, 0, 1), arGlow(), 0);
    foes.forEach(([x, y, at], i) => { asShot(g, 40, 60, x, y - 6, asIn(t, at - 0.22, at), 7.4); asBoom(g, x, y - 5, 11, t - at, arGlow(), i, 0.3); });
    kaHero(g, 'dodam', time, 12, 97);
  },
  totem(g, time) {
    const t = eaLoop(time, 1.35);
    kaBack(g);
    const at = 0.4;
    kaFoes(g, asShove([[24, 60], [78, 52], [74, 86], [36, 42]], t, at + 0.08, 50, 68, 5, 0.14), t, time);
    asRoar(g, 50, 70, 46, t - at, arGlow(), 0.56);
    hvStatue(g, 'totem', 50, 84, 17, time, arGlow(), 0, { stomp: t > at ? 1 - asIn(t, at, at + 0.24) : 0, white: t > at ? 0.5 * (1 - asIn(t, at, at + 0.24)) : 0 });
    kaHero(g, 'dodam', time, 13, 97);
  },
  scarecrow(g, time) {
    const t = eaLoop(time, 1.85);
    kaBack(g);
    const boom = 1.3;
    const k = easeOutCubic(asIn(t, 0, 1.1));
    kaFoes(g, asToss([[8, 44], [96, 40], [92, 92], [22, 96]].map(([x, y], i) => [lerp(x, 54 + Math.cos(i * 1.57 + 0.6) * 15, k), lerp(y, 64 + Math.sin(i * 1.57 + 0.6) * 13, k)]), t, boom, 12), t, time);
    if (t < boom) hvStatue(g, 'knight', 54, 80, 17, time, arGlow(), 0, { walk: Math.sin(time * 34) * 0.2 * k, white: 0.8 * asIn(t, 1.05, boom) });
    asBoom(g, 54, 64, 36, t - boom);
    if (t > boom) asAt(g, 54, 64, 0.5, () => hvShards(g, 0, 0, 76, asIn(t, boom, boom + 0.6), 17, arGlow()));
    kaHero(g, 'dodam', time, 13, 97);
  },
  anvil(g, time) {
    const t = eaLoop(time, 1.55);
    kaBack(g);
    const boom = 0.7;
    const k = asIn(t, 0.18, boom);
    asFade(g, t < boom ? 0.6 * k : 0, () => { g.fillStyle = '#06080e'; g.beginPath(); g.ellipse(63, 72, 25 * k, 15 * k, 0, 0, TAU); g.fill(); });
    kaFoes(g, asToss([[50, 66], [76, 64], [64, 82]], t, boom, 12), t, time);
    kaHero(g, 'dodam', time, 17, 92);
    asRoar(g, 63, 70, 34, t - boom);
    if (k > 0 && t < boom + 0.5) hvFalling(g, 'boulder', 63, 80, 21, t < boom ? 100 * (1 - k * k) : 0, t < boom ? (1 - k) * 1.3 : 0, t < boom ? 0 : t - boom, arGlow(), 0, 1 - asIn(t, boom + 0.3, boom + 0.5));
  },
  cart(g, time) {
    const t = eaLoop(time, 1.55);
    kaBack(g);
    const boom = 1;
    const x = lerp(22, 80, asIn(t, 0.08, boom));
    kaFoes(g, [[44, 70], [58, 82], [68, 74]].map(([fx, fy], i) => [Math.max(fx, x + 17 + i * 3), fy, boom + i * 0.02]), t, time);
    kaHero(g, 'dodam', time, 13, 92);
    if (t < boom) { avTrail(g, x - 8, 76, 0, 44, 9, time, arGlow(), 0.8); asFade(g, asIn(t, 0.04, 0.14), () => arPut(g, 'ram', x, 76 + Math.sin(time * 40) * 0.4, 17)); }
    asBoom(g, 90, 74, 30, t - boom);
  },
});

const AS_TRACK = (() => { // 카드를 가로지르는 철길(판 안 크기 = 카드의 두 배)
  const path = [];
  for (let i = 0; i <= 20; i++) { const k = i / 20; path.push(-60 + 320 * k, 168 - 52 * k - Math.sin(k * Math.PI) * 28); }
  let long = 0;
  for (let i = 2; i < path.length; i += 2) long += Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]);
  return { path, long };
})();
const asTrack = s => { // 철길의 s만큼 간 자리
  const { path, long } = AS_TRACK;
  const u = clamp(s / long, 0, 0.9999) * (path.length / 2 - 1);
  const i = Math.floor(u) * 2;
  const a = Math.atan2(path[i + 3] - path[i + 1], path[i + 2] - path[i]);
  const over = s - clamp(s, 0, long);
  return { x: lerp(path[i], path[i + 2], u % 1) + Math.cos(a) * over, y: lerp(path[i + 1], path[i + 3], u % 1) + Math.sin(a) * over, a };
};

export const AS_EVO = Object.freeze({
  // ───────── 함께 쓰는 무기 ─────────
  swatter(g, time, char, el) { // 일섬
    const t = eaLoop(time, 1.6);
    const c = taColor(el);
    kaBack(g, el);
    const cut = 0.6;
    const a = -0.36;
    const spots = [[34, 70], [48, 62], [62, 58], [76, 50], [90, 46]];
    kaFoes(g, spots.map(([x, y], i) => [x, y + (i % 2 ? 5 : -2) + (t > cut ? (i % 2 ? 5 : -5) * asIn(t, cut, cut + 0.2) : 0), cut + 0.12]), t, time, el);
    kaHero(g, char, time, 14, 95);
    if (t > 0.1 && t < cut) avCutLine(g, 56, 57, a, 116, asIn(t, 0.1, cut), c);
    if (t > cut) {
      avCut(g, 56, 57, a, 128, 17, asIn(t, cut, cut + 0.5), c);
      const go = asIn(t, cut, cut + 0.13);
      if (go < 1) arPut(g, 'swatter', 56 + Math.cos(a) * 104 * (go - 0.5), 57 + Math.sin(a) * 104 * (go - 0.5), 34, a, c);
    }
  },
  coil(g, time, char, el) { // 용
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
    if (fire) asAt(g, seg[0].x, seg[0].y, 0.36, () => caBreath(g, 0, 0, a, 200, 0.42, time, taColor(el), Math.min(1, (0.75 - t) * 6)));
    caDragon(g, seg, a, time, taColor(el), { s: 0.42, fire });
  },
  spray(g, time, char, el) { // 해일
    const t = eaLoop(time, 1.9);
    const c = taColor(el);
    kaBack(g, el);
    const run = asIn(t, 0.15, 1.35);
    const x = lerp(4, 118, run);
    kaFoes(g, [[32, 56], [40, 78], [56, 48], [60, 72], [74, 60]].map(([fx, fy]) => { const k = clamp(x + 2 - fx, 0, 26); return [fx + k, fy - (k > 0 ? 7 * Math.sin((k / 26) * Math.PI) : 0), 0.15 + 1.2 * ((fx + 22 - 4) / 114)]; }), t, time, el);
    kaHero(g, char, time, 13, 95);
    if (run > 0 && run < 1) asAt(g, x, 60, 0.42, () => avWave(g, 0, 0, -0.06, 120, 150, c, Math.min(1, run * 5) * (1 - asIn(run, 0.82, 1)), true, time));
  },
  top(g, time, char, el) { // 태풍
    const t = eaLoop(time, 2.4);
    kaBack(g, el);
    const x = lerp(30, 66, asIn(t, 0.1, 1));
    const y = lerp(88, 80, asIn(t, 0.1, 1));
    kaFoes(g, [[88, 56], [52, 44], [90, 88], [46, 90], [70, 40]].map(([sx, sy], i) => {
      const k = asIn(t, 0.3 + i * 0.08, 1.2 + i * 0.08) ** 1.4;
      const a = Math.atan2(sy - y, sx - x) + k * 5;
      const d = Math.hypot(sx - x, sy - y) * (1 - k * 0.72);
      return [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6 - 30 * k * (1 - asIn(t, 1.5, 1.7)), 1.3 + i * 0.1];
    }), t, time, el);
    kaHero(g, char, time, 14, 95);
    const c = taColor(el);
    asAt(g, x, y + 4, 0.46, () => avCyclone(g, 0, 0, 58, 168, time, c, 1, (q, px, py, a, size) => arPut(q, 'top', px, py, 17 * size, time * 14 + a, c)));
  },
  boomerang(g, time, char, el) { // 월광
    const t = eaLoop(time, 1.8);
    const c = taColor(el);
    kaBack(g, el);
    kaFoes(g, [[40, 58, 0.2], [58, 46, 0.3], [78, 38, 0.44], [84, 60, 0.94], [56, 72, 1.1], [38, 80, 1.22]], t, time, el);
    kaHero(g, char, time, 15, 93);
    const spot = q => {
      const out = 1 - (1 - asIn(q, 0.05, 0.62)) ** 2;
      const back = asIn(q, 0.7, 1.34) ** 1.7;
      return back > 0 ? [lerp(88, 18, back), lerp(38, 78, back) + Math.sin(back * Math.PI) * 16] : [lerp(18, 88, out), lerp(78, 38, out) - Math.sin(out * Math.PI) * 10];
    };
    if (t < 0.05 || t > 1.34) return;
    const a = t > 0.7 ? 2.5 : -0.5;
    for (let i = 3; i >= 0; i--) { const [x, y] = spot(t - i * 0.035); asFade(g, i ? 0.36 - i * 0.09 : 1, () => arPut(g, 'moon', x, y, 19, a, c)); }
  },
  hoop(g, time, char, el) { // 천검
    const t = eaLoop(time, 1.9);
    const c = taColor(el);
    kaBack(g, el);
    const go = asIn(t, 1.05, 1.4);
    const r = lerp(27, 56, easeOutCubic(go));
    kaFoes(g, [[0.3, 33, 0.35], [2.2, 32, 0.6], [4, 33, 0.85], [1.2, 45, 1.22], [3.1, 46, 1.24], [5.2, 45, 1.22]].map(([a, d, at]) => [50 + Math.cos(a) * d, 62 + Math.sin(a) * d * 0.84, at]), t, time, el);
    kaHero(g, char, time, 50, 80);
    asFade(g, asIn(t, 0, 0.2) * (1 - asIn(t, 1.4, 1.6)), () => {
      for (let i = 0; i < 10; i++) {
        const a = (t < 1.05 ? t : 1.05) * 3.2 + (i / 10) * TAU;
        const x = 50 + Math.cos(a) * r;
        const y = 62 + Math.sin(a) * r * 0.92;
        if (go > 0) avTrail(g, x, y, a, 26, 4.4, time, c, 0.9);
        arPut(g, 'blade', x, y, go > 0 ? 17 : 13, a + 0.55 * (1 - go), c);
      }
    });
  },
  flail(g, time, char, el) { // 천벌
    const t = eaLoop(time, 1.6);
    const c = taColor(el);
    kaBack(g, el);
    const hit = 0.62;
    kaFoes(g, asToss([[50, 74], [66, 64], [82, 76], [66, 90]], t, hit, 22), t, time, el);
    kaHero(g, char, time, 14, 96);
    asBoom(g, 67, 78, 36, t - hit, c, 0.6);
    const k = asIn(t, 0.08, hit);
    const drop = k < 0.66 ? 1 : 1 - easeInCubic((k - 0.66) / 0.34);
    if (k > 0.66) avPlunge(g, 67, 78 - 62 * drop - 18, 26, 70, c, (k - 0.66) / 0.34);
    asFade(g, asIn(t, 0.08, 0.24) * (1 - asIn(t, 1, 1.2)), () => arPut(g, 'hammer', 67, 58 - 62 * drop, 24, 0, c));
  },
  gong(g, time, char, el) { // 백호
    const t = eaLoop(time, 1.9);
    const c = taColor(el);
    kaBack(g, el);
    const at = 0.4;
    kaFoes(g, [[24, 48, 0.86], [40, 40, 0.88], [66, 40, 1.04], [84, 52, 1.05], [80, 82, 1.22], [22, 82, 1.24]], t, time, el);
    kaHero(g, char, time, 50, 92);
    asRoar(g, 50, 62, 56, t - at, c, 0.6);
    asFade(g, asIn(t, 0.1, 0.3) * (1 - asIn(t, 1.4, 1.65)), () => arPut(g, 'tiger', 50 + (t > at && t < 0.9 ? Math.sin(time * 90) : 0), 38, 23 * (0.62 + 0.4 * easeOutBack(asIn(t, 0.1, at))), 0, c));
    [[32, 44, 0.8], [75, 46, 0.98], [54, 80, 1.16]].forEach(([x, y, q], i) => { if (t > q) asAt(g, x, y, 0.42, () => avClaw(g, 0, 0, 84, [-0.5, 0.4, -0.2][i], asIn(t, q, q + 0.4), c)); });
  },
  bubble(g, time, char, el) { // 블랙홀
    const t = eaLoop(time, 2);
    const c = taColor(el);
    kaBack(g, el);
    const pop = 1.4;
    const pull = asIn(t, 0.25, pop) ** 1.3;
    kaFoes(g, [0.2, 1.1, 2, 3, 3.9, 5].map((a, i) => { const d = lerp(i % 2 ? 44 : 33, 6, pull); const q = a + pull * 3.4; return [60 + Math.cos(q) * d, 56 + Math.sin(q) * d * 0.86, pop + i * 0.01]; }), t, time, el);
    kaHero(g, char, time, 13, 96);
    const k = easeOutCubic(asIn(t, 0.05, 0.35));
    if (t < pop) asAt(g, 60, 54, 0.5, () => avHole(g, 0, 0, 82 * (0.3 + 0.7 * clamp((pop - t) / 0.12, 0, 1)), time, c, k));
    asBoom(g, 60, 54, 46, t - pop, c, 1.1);
  },
  landmine(g, time, char, el) { // 화산
    const t = eaLoop(time, 2.3);
    const c = taColor(el);
    kaBack(g, el);
    const boom = 0.7;
    kaFoes(g, [[lerp(20, 34, asIn(t, 0, boom)), 72, boom], [lerp(84, 68, asIn(t, 0, boom)), 66, boom], [22, 50, boom + 0.55], [82, 88, boom + 0.72], [84, 42, boom + 0.9]], t, time, el);
    kaHero(g, char, time, 16, 97);
    caVent(g, 50, 80, 0.33, time, c, { grow: easeOutCubic(asIn(t, 0, 0.3)), boom: t > boom ? 1 - asIn(t, boom, boom + 0.8) : 0, alpha: 1 - asIn(t, 1.8, 2.2) });
    asBoom(g, 50, 70, 32, t - boom, c);
    caErupt(g, 50, 58, 24, (t - boom) / 0.75, time, c);
    [[22, 50, 0.55], [82, 88, 0.72], [84, 42, 0.9], [30, 90, 1]].forEach(([x, y, at], i) => {
      const k = asIn(t, boom + at - 0.45, boom + at);
      if (k > 0 && k < 1) caFireball(g, lerp(50, x, k), lerp(58, y, k) - Math.sin(k * Math.PI) * 30, 4.4, Math.atan2(y - 58 - Math.cos(k * Math.PI) * 90, x - 50), time + i, c);
      asBoom(g, x, y, 15, t - boom - at, c, i, 0.36);
    });
  },
  firefly(g, time, char, el) { // 신기전
    const t = eaLoop(time, 1.8);
    const c = taColor(el);
    kaBack(g, el);
    const foes = [[40, 40], [58, 32], [80, 40], [88, 64], [64, 60], [46, 70], [78, 82]].map(([x, y], i) => [x, y, 0.72 + i * 0.09]);
    kaFoes(g, foes, t, time, el);
    kaHero(g, char, time, 16, 94);
    foes.forEach(([x, y, at], i) => {
      const k = asIn(t, at - 0.62, at);
      if (k > 0 && k < 1) {
        const spot = q => [lerp(20, x, q), lerp(74, y - 4, q) - Math.sin(q * Math.PI) * 58];
        const [px, py] = spot(k);
        const [nx, ny] = spot(k + 0.02);
        const a = Math.atan2(ny - py, nx - px);
        avTrail(g, px, py, a, 26, 4, time + i, c, 0.95);
        arPut(g, 'arrow', px, py, 11, a, c);
      }
      asBoom(g, x, y - 4, 15, t - at, c, i, 0.36);
    });
  },
  orbit(g, time, char, el) { // 행성
    const len = 2.3;
    const t = eaLoop(time, len);
    const c = taColor(el);
    kaBack(g, el);
    const turn = TAU / len;
    const spot = a => [50 + Math.cos(a) * 34, 58 + Math.sin(a) * 27];
    kaFoes(g, [0.35, 0.8, 1.25, 1.75].map((at, i) => { const a = at * turn + (i % 2) * Math.PI; const k = 12 * easeOutCubic(asIn(t, at, at + 0.2)); return [50 + Math.cos(a) * (34 + k), 63 + Math.sin(a) * (27 + k), at + 0.1]; }), t, time, el);
    kaHero(g, char, time, 50, 78);
    for (const off of [0, Math.PI]) for (let j = 4; j >= 0; j--) { const [x, y] = spot(t * turn + off - j * 0.12); asFade(g, j ? 0.3 - j * 0.06 : 1, () => arPut(g, 'planet', x, y, (j ? 11 - j : 15), off ? 0.5 : -0.32, c, 0, off ? -1 : 1, 1)); }
  },
  meteor(g, time, char, el) { // 혜성
    const t = eaLoop(time, 1.9);
    const c = taColor(el);
    kaBack(g, el);
    const hit = 0.72;
    const k = asIn(t, 0.12, hit);
    const at = q => [lerp(-34, 66, q), lerp(-24, 62, q)];
    kaFoes(g, [...asToss([[52, 62], [68, 52], [82, 68], [62, 80]], t, hit, 22), [34, 40, 0.5], [90, 44, 0.86]], t, time, el);
    if (t > hit) for (const [x, y, i] of [[56, 74, 0], [78, 62, 1], [68, 82, 2]]) caFlames(g, x, y, 11, time, i, c, asIn(t, hit + 0.1, hit + 0.2) * (1 - asIn(t, 1.55, 1.85)));
    kaHero(g, char, time, 14, 95);
    if (k > 0 && k < 1) { const [x, y] = at(k); avTrail(g, x, y, 0.71, 92, 20, time, c, 1); arPut(g, 'meteor', x, y, 20, time * 7, c); }
    asBoom(g, 66, 64, 42, t - hit, c, 0.2);
  },
  // ───────── 피오 ─────────
  split(g, time, char, el) { // 섬광포
    const t = eaLoop(time, 1.7);
    const c = taColor(el);
    kaBack(g, el);
    const on = 0.42;
    const a = lerp(-0.72, 0.06, asIn(t, on, 1.2));
    const spots = [[60, 34], [80, 28], [66, 52], [88, 52], [72, 72], [92, 76]];
    kaFoes(g, spots.map(([x, y]) => [x, y, clamp(on + 0.78 * ((Math.atan2(y - 4 - 74, x - 24) + 0.72) / 0.78), on + 0.03, 1.2)]), t, time, el);
    kaHero(g, char, time, 15, 92);
    if (t < on) asAt(g, 26, 74, 0.5, () => avCharge(g, 0, 0, 40, asIn(t, 0.05, on), time, c));
    else if (t < 1.3) asAt(g, 26, 74, 0.5, () => avBeam(g, 0, 0, a, 230, 25, time, c, asIn(t, on, on + 0.06) * (1 - asIn(t, 1.16, 1.3))));
  },
  scatter(g, time, char, el) { // 초신성
    const t = eaLoop(time, 1.8);
    const c = taColor(el);
    kaBack(g, el);
    const at = 0.62;
    kaFoes(g, asShove(asRing(7, 34, 50, 62, 0.3), t, at + 0.05, 50, 62, 14, 0.3), t, time, el);
    kaHero(g, char, time, 50, 78);
    if (t < at) asAt(g, 50, 62, 0.5, () => avCharge(g, 0, 0, 74, asIn(t, 0.05, at), time, c));
    else if (t < at + 0.5) for (let i = 0; i < 10; i++) { const a = 0.2 + (i / 10) * TAU; avCut(g, 50 + Math.cos(a) * 36, 62 + Math.sin(a) * 36, a, 78, 5, asIn(t, at, at + 0.44), c); }
    asBoom(g, 50, 62, 50, t - at, c, 0.2, 0.56);
  },
  snipe(g, time, char, el) { // 빛의 창
    const t = eaLoop(time, 2);
    const c = taColor(el);
    kaBack(g, el);
    const foes = [[40, 32], [60, 26], [78, 38], [90, 58], [84, 82]].map(([x, y], i) => [x, y, 0.92 + i * 0.12]);
    kaFoes(g, foes, t, time, el);
    kaHero(g, char, time, 24, 92);
    foes.forEach(([x, y, at], i) => {
      const a0 = -2.7 + i * 0.56;
      const [x0, y0] = [26 + Math.cos(a0) * 24, 68 + Math.sin(a0) * 26];
      const k = asIn(t, at - 0.16, at);
      const shown = easeOutCubic(asIn(t, 0.05 + i * 0.08, 0.35 + i * 0.08));
      if (shown > 0 && k < 1) {
        const a = Math.atan2(y - 5 - y0, x - x0);
        const px = lerp(x0, x, k * k);
        const py = lerp(y0, y - 5, k * k);
        if (k > 0) avTrail(g, px, py, a, 70, 7, time, c, 1);
        asFade(g, shown, () => arPut(g, 'spear', px, py, 13 * shown + 6 * k, a, c));
      }
      asBoom(g, x, y - 4, 16, t - at, c, i, 0.38);
    });
  },
  pong(g, time, char, el) { // 성좌
    const t = eaLoop(time, 2);
    const c = taColor(el);
    kaBack(g, el);
    const posts = asRing(5, 37, 50, 56, -Math.PI / 2, 0.92).map(([x, y]) => ({ x, y }));
    const order = [0, 2, 4, 1, 3, 0];
    const at = [0.4, 0.75, 1.1, 1.45, 1.8];
    kaFoes(g, order.slice(1).map((q, i) => [posts[q].x + (i % 2 ? 6 : -6), posts[q].y + 6, at[i]]), t, time, el);
    kaHero(g, char, time, 50, 72);
    const hits = posts.map((_, i) => { const n = order.indexOf(i, 1); return n > 0 && t > at[n - 1] ? at[n - 1] : -9; });
    hvConstellation(g, posts, time, 9.5, c, 0, 1, hits, t);
    order.slice(1).forEach((q, i) => asBoom(g, posts[q].x, posts[q].y, 19, t - at[i], c, i, 0.42));
    const i = Math.max(0, at.findIndex(q => t < q));
    const k = asIn(t, i ? at[i - 1] : 0.05, at[i]);
    const from = posts[order[i]];
    const to = posts[order[i + 1]];
    const a = Math.atan2(to.y - from.y, to.x - from.x);
    avTrail(g, lerp(from.x, to.x, k), lerp(from.y, to.y, k), a, 52, 9, time, c, 1);
    arPut(g, 'star', lerp(from.x, to.x, k), lerp(from.y, to.y, k), 13, time * 13, c);
  },
  twin(g, time, char, el) { // 수호신
    const t = eaLoop(time, 1.9);
    const c = taColor(el);
    kaBack(g, el);
    kaFoes(g, [...asShove([[70, 44], [82, 60], [78, 82]], t, 0.52, 40, 74, 10, 0.12), ...asShove([[92, 40], [94, 74], [66, 92]], t, 0.98, 40, 74, 8, 0.12)], t, time, el);
    kaHero(g, char, time, 13, 97);
    const n = t < 0.8 ? 0 : 1;
    const from = n ? 0.86 : 0.4;
    const k = asIn(t, from, from + 0.24);
    asAt(g, 42, 82, 0.34, () => hvGuardian(g, 0, 0, -0.1, 1.3, 190, k * k * (3 - 2 * k), n ? -1 : 1, time, c, 0, asIn(t, 0.05, 0.25) * (1 - asIn(t, 1.45, 1.7))));
    if (t > from + 0.08) asAt(g, 42, 76, 0.36, () => avSlash(g, 0, 0, 176, -0.1, asIn(t, from + 0.08, from + 0.46), c, n ? -1 : 1));
  },
  // ───────── 다올 ─────────
  silk(g, time, char, el) { // 오로라
    const len = 3.2;
    const t = eaLoop(time, len);
    const c = taColor(el);
    kaBack(g, el);
    const at = q => { const a = (q / len) * TAU; return [50 + Math.cos(a) * 33, 66 + Math.sin(a) * 20]; };
    kaFoes(g, [0.5, 1.2, 1.9, 2.6].map((q, i) => { const [x, y] = at(q); return [x + (i % 2 ? 3 : -3), y + 3, q + 0.4]; }), t, time, el);
    const pts = [];
    for (let i = 50; i >= 0; i--) { const [x, y] = at(t - i * 0.036); pts.push({ x: x * 2, y: y * 2 }); }
    asAt(g, 0, 0, 0.5, () => {
      chAurora(g, pts, 112, time, c, 1);
      const p = pts[Math.floor(eaLoop(time * 0.9, 1) * 50)];
      chFlare(g, p.x, p.y, 40, 120, c);
    });
    const [hx, hy] = at(t);
    kaHero(g, char, time, hx, hy + 4, (t / len) * 170, Math.sin((t / len) * TAU) > 0);
  },
  blaze(g, time, char, el) { // 연꽃
    const t = eaLoop(time, 2);
    const c = taColor(el);
    kaBack(g, el);
    const boom = 0.85;
    const open = asIn(t, 0.12, boom);
    asAt(g, 60, 62, 0.5, () => hvLotus(g, 0, 0, t < boom ? 66 : 76, t < boom ? open * 0.86 : 1, time * 0.5, c, 0, asIn(t, 0.1, 0.2) * (1 - asIn(t, 1.65, 1.95))));
    kaFoes(g, asToss(asRing(5, lerp(30, 14, open), 60, 64, 0.5), t, boom, 26), t, time, el);
    kaHero(g, char, time, 13, 96);
    asBoom(g, 60, 60, 40, t - boom, c, 0.4);
    const k = asIn(t, boom, boom + 0.42);
    if (k > 0 && k < 1) asAt(g, 60, 60, 0.5, () => hvPetals(g, 0, 0, 0.2, 40 + 84 * k, 19, 8, time, c, 1 - asIn(k, 0.7, 1)));
  },
  needle(g, time, char, el) { // 만천화우
    const t = eaLoop(time, 1.9);
    const c = taColor(el);
    kaBack(g, el);
    const boom = 1.15;
    const pins = Array.from({ length: 14 }, (_, i) => { const a = i * 2.4; const d = 7 + ((i * 0.618) % 1) * 25; return [62 + Math.cos(a) * d, 62 + Math.sin(a) * d * 0.82, 0.16 + i * 0.055, Math.cos(a) * 0.16]; });
    kaFoes(g, asToss([[46, 58], [62, 46], [80, 58], [70, 76], [50, 80]], t, boom, 16), t, time, el);
    kaHero(g, char, time, 13, 96);
    for (const [x, y, at, tilt] of pins) if (t > at && t < boom + 0.05) hvPin(g, x, y, 15, tilt, asIn(t, at, at + 0.2), c, 0, 1);
    asBoom(g, 62, 60, 42, t - boom, c, 0.9);
    const k = asIn(t, boom, boom + 0.36);
    if (k > 0 && k < 1) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.2; asFade(g, 1 - k * k, () => arPut(g, 'needle', 62 + Math.cos(a) * (14 + 40 * k), 60 + Math.sin(a) * (14 + 40 * k), 12, a, c)); }
  },
  lasso(g, time, char, el) { // 천라지망
    const t = eaLoop(time, 1.9);
    const c = taColor(el);
    kaBack(g, el);
    const snap = 1.25;
    const pull = easeOutCubic(asIn(t, 0.82, snap));
    kaFoes(g, [0.2, 1.4, 2.6, 3.8, 5].map((a, i) => { const d = lerp(i % 2 ? 27 : 17, 7, pull); return [58 + Math.cos(a) * d, 58 + Math.sin(a) * d * 0.86, snap + i * 0.02]; }), t, time, el);
    kaHero(g, char, time, 12, 97);
    if (t > 0.08 && t < snap + 0.1) asAt(g, 58, 56, 0.5, () => hvNet(g, 0, 0, lerp(80, 26, pull) * (0.5 + 0.5 * easeOutCubic(asIn(t, 0.08, 0.26))), -Math.PI / 2 + pull * 0.9, 7, asIn(t, 0.14, 0.72) * 7, pull, time, c, 0, 1 - asIn(t, snap, snap + 0.1)));
    asBoom(g, 58, 56, 40, t - snap, c, 1.4);
  },
  kite(g, time, char, el) { // 봉황
    const t = eaLoop(time, 2.3);
    const c = taColor(el);
    kaBack(g, el);
    const k = asIn(t, 0.05, 0.95);
    const spot = q => { const u = q * 2 - 1; return [lerp(-34, 134, q), 26 + 28 * (1 - u * u)]; };
    const drops = [[34, 64], [54, 74], [74, 64], [62, 50], [44, 86], [86, 84]].map(([x, y], i) => [x, y, 1 + i * 0.08]);
    kaFoes(g, [[40, 54, 0.42], [60, 56, 0.52], [80, 48, 0.62], ...drops.slice(3)], t, time, el);
    kaHero(g, char, time, 13, 97);
    drops.forEach(([x, y, at], i) => {
      const from = 0.05 + ((x + 34) / 168) * 0.9;
      const q = asIn(t, from, at);
      if (t > from && t < at) { const h = 50 * (1 - q ** 3); avPlunge(g, x, y - h - 6, 7, 34, c, 0.8); arPut(g, 'petal', x, y - h - 5, 9, Math.PI / 2, c); }
      asBoom(g, x, y, 17, t - at, c, i, 0.4);
    });
    if (k > 0 && k < 1) {
      const [x, y] = spot(k);
      const [nx, ny] = spot(k + 0.02);
      const a = Math.atan2(ny - y, nx - x);
      avTrail(g, x, y, a, 90, 17, time, c, 0.8);
      hvBird(g, 'phoenix', x, y, 23, a, Math.cos(time * 11), c, 0);
    }
  },
  // ───────── 도담 ─────────
  turret(g, time, char, el) { // 공성포
    const t = eaLoop(time, 1.8);
    const c = taColor(el);
    kaBack(g, el);
    const boom = 0.9;
    kaFoes(g, asToss([[66, 48], [84, 50], [78, 66], [92, 64]], t, boom, 20), t, time, el);
    const k = asIn(t, 0.24, boom);
    hvTurret(g, 26, 88, 21, -0.5, t > 0.24 ? 1 - asIn(t, 0.24, 0.52) : 0, c, 0, true);
    if (t > 0.24 && t < 0.42) avCut(g, 54, 54, -0.5, 44, 7, asIn(t, 0.22, 0.44), c);
    if (k > 0 && k < 1) {
      const y = q => lerp(58, 54, q) - Math.sin(q * Math.PI) * 38;
      const a = Math.atan2(y(k + 0.02) - y(k), 0.8);
      avTrail(g, lerp(48, 80, k), y(k), a, 34, 7, time, c, 1);
      arPut(g, 'bullet', lerp(48, 80, k), y(k), 11, a, c);
    }
    asBoom(g, 80, 56, 42, t - boom, c, 0.5);
  },
  totem(g, time, char, el) { // 대장군
    const t = eaLoop(time, 1.9);
    const c = taColor(el);
    kaBack(g, el);
    const hit = 1.1;
    const k = easeOutCubic(asIn(t, 0, hit));
    asAt(g, 50, 78, 0.5, () => hvDraw(g, 0, 0, 100, time, c, 0.9));
    kaFoes(g, asToss([0.2, 1.4, 2.7, 3.8, 5.1].map(a => { const d = lerp(46, 22, k); const q = a + k * 1.7; return [50 + Math.cos(q) * d, 78 + Math.sin(q) * d * 0.62]; }), t, hit, 20), t, time, el);
    asBoom(g, 50, 82, 38, t - hit, c, 0.7);
    const wind = asIn(t, hit - 0.3, hit);
    hvStatue(g, 'general', 50, 92 - (t < hit ? 7 * Math.sin(wind * Math.PI) : 0), 17.5, time, c, 0, { stomp: t > hit ? 1 - asIn(t, hit, hit + 0.24) : 0, white: t > hit ? 0.5 * (1 - asIn(t, hit, hit + 0.2)) : 0 });
  },
  scarecrow(g, time, char, el) { // 거신
    const t = eaLoop(time, 1.9);
    const c = taColor(el);
    kaBack(g, el);
    const hit = 1.05;
    const x = lerp(18, 58, asIn(t, 0, 0.9));
    kaFoes(g, asToss([[40, 78], [80, 76], [66, 56], [86, 94], [32, 94]], t, hit, 20), t, time, el);
    asRoar(g, 58, 90, 44, t - hit, c, 0.44);
    if (t > hit) asAt(g, 58, 88, 0.5, () => hvShards(g, 0, 0, 84, asIn(t, hit, hit + 0.5), 23, c));
    hvStatue(g, 'titan', x, 94 - (t > 0.9 && t < hit ? 9 * Math.sin(asIn(t, 0.9, hit) * Math.PI) : 0), 18.5, time, c, 0, { walk: t < 0.9 ? Math.sin(time * 9) : 0, stomp: t > hit ? 1 - asIn(t, hit, hit + 0.3) : 0 });
  },
  anvil(g, time, char, el) { // 태산
    const t = eaLoop(time, 2.1);
    const c = taColor(el);
    kaBack(g, el);
    const boom = 0.68;
    const again = boom + 0.34;
    const k = asIn(t, 0.08, boom);
    asFade(g, t < boom ? 0.6 * k : 0, () => { g.fillStyle = '#06080e'; g.beginPath(); g.ellipse(58, 78, 40 * k, 20 * k, 0, 0, TAU); g.fill(); });
    kaFoes(g, [...[[38, 66], [54, 58], [78, 64], [48, 86], [74, 88]].map(([x, y]) => [x, y, boom]), ...asToss([[94, 74], [20, 78], [90, 46]], t, again, 18)], t, time, el);
    kaHero(g, 'dodam', time, 11, 98);
    asBoom(g, 58, 78, 44, t - boom, c, 0.2);
    asRoar(g, 58, 78, 54, t - again, c, 0.46);
    const hop = t > boom && t < again ? Math.sin(asIn(t, boom, again) * Math.PI) * 9 : 0;
    if (k > 0) hvFalling(g, 'mountain', 58, 92, 23.5, t < boom ? 130 * (1 - k * k) : hop, 0, t < boom ? 0 : t < again ? t - boom : t - again + 0.001, c, 0, 1 - asIn(t, again + 0.35, again + 0.6));
  },
  cart(g, time, char, el) { // 기관차
    const t = eaLoop(time, 2);
    const c = taColor(el);
    kaBack(g, el);
    const { path, long } = AS_TRACK;
    const s = lerp(-20, long + 260, asIn(t, 0.4, 1.7));
    const when = x => 0.4 + 1.3 * ((((x + 30) / 160) * long + 20) / (long + 280)) - 0.05;
    kaFoes(g, [[22, 66], [40, 60], [58, 60], [74, 54], [90, 56], [48, 78]].map(([x, y]) => [x, y, when(x)]), t, time, el);
    asAt(g, 0, 0, 0.5, () => buRails(g, AS_TRACK, long * easeOutCubic(asIn(t, 0.05, 0.4)), Math.max(0, s - 200), c, 0.9));
    kaHero(g, 'dodam', time, 13, 98);
    if (s > -10 && path) asAt(g, 0, 0, 0.5, () => hvTrain(g, asTrack, s, long, 3, 78, 34, time, c, 0));
    for (const x of [22, 58, 90]) asBoom(g, x, 60 - x * 0.06, 17, t - when(x), c, x, 0.4);
  },
});
