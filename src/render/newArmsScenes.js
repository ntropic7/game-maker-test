// v0.39 새 무기가 카드 속에서 싸우는 그림: 진화 전(NS_BASE) · 진화 뒤(NS_EVO). 100×100 칸(armoryScenes.js와 같은 규칙, kitArt.js가 합친다).
import { TAU, clamp, easeOutCubic, lerp } from '../core/math.js';
import { afChain } from './afflictArt.js';
import { arGlow, arPut } from './armoryArt.js';
import { asAt, asBoom, asFade, asIn, asRing, asRoar, asShot, asToss } from './armoryScenes.js';
import { avBeam, avCharge, avCut, avCutLine, avMagic, avPlunge, avTrail } from './armoryVfx.js';
import { caFireball } from './castArt.js';
import { eaLoop } from './emberArt.js';
import { hvDraw, hvFalling, hvShards } from './heroVfx.js';
import { kaBack, kaFoes, kaHero } from './kitStage.js';
import { nvCone, nvJet, nvSun } from './newArmsArt.js';
import { nvBar, nvBeacon, nvCatapult, nvCrossbow, nvDrum, nvFurnace, nvJudge, nvMill, nvMuzzle, nvPop, nvPost, nvRampart, nvShears, nvSkybow, nvStake } from './newArmsPut.js';
import { taColor } from './toolArt.js';
import { vxPalette } from './vfxArt.js';

const NS_PIO = Object.freeze({ x: 50, y: 78 });
// 가운데 선 주인공에게서 뻗는 탄의 고리. since = 쏜 뒤 흐른 시간
const nsVolley = (g, since, n, turn, far, size, id, color) => {
  const k = since / 0.72;
  if (k <= 0 || k >= 1) return;
  for (let i = 0; i < n; i++) { const a = ((i + turn) / n) * TAU; asFade(g, Math.min(1, (1 - k) * 4), () => arPut(g, id, NS_PIO.x + Math.cos(a) * far * k, NS_PIO.y - 12 + Math.sin(a) * far * k * 0.92, size, id === 'ringorb' ? k * 9 : a, color)); }
};
const nsPylons = (g, a, b, time, color, wide = 0.9) => asAt(g, 0, 0, 0.5, () => afChain(g, [{ x: a[0] * 2, y: a[1] * 2 }, { x: a[0] + b[0], y: a[1] + b[1] + 12 }, { x: b[0] * 2, y: b[1] * 2 }], 0.28, Math.floor(time * 16), vxPalette(color)[2], wide));

export const NS_BASE = Object.freeze({
  // ───────── 피오 ─────────
  gatling(g, time) {
    const t = eaLoop(time, 1.6);
    kaBack(g);
    const n = 20;
    const aim = i => -0.42 + Math.sin((i / n) * TAU) * 0.5;
    const spots = [[58, 62], [74, 62], [66, 82], [88, 78], [60, 42], [80, 40], [92, 54]];
    kaFoes(g, spots.map(([x, y]) => { const a = Math.atan2(y - 78, x - 19); let best = 0; for (let i = 0; i < n; i++) if (Math.abs(aim(i) - a) < Math.abs(aim(best) - a)) best = i; return [x, y, 0.1 + best * 0.05 + 0.2]; }), t, time);
    kaHero(g, 'pio', time, 17, 92);
    const now = clamp((t - 0.1) / 0.05, 0, n);
    const a = aim(now);
    for (let i = 0; i < n; i++) { const b = aim(i); asShot(g, 24, 78, 24 + Math.cos(b) * 96, 78 + Math.sin(b) * 96, (t - 0.1 - i * 0.05) / 0.36, 5.6, arGlow(), 'bullet', 0.8); }
    const kick = now < n ? (now % 1) * 1.6 : 0;
    arPut(g, 'gatgun', 23 - Math.cos(a) * kick, 79 - Math.sin(a) * kick, 11, a);
  },
  ringshot(g, time) {
    const t = eaLoop(time, 1.9);
    kaBack(g);
    kaFoes(g, [...asRing(6, 30, 50, 68, 0.3).map(([x, y]) => [x, y, 0.64]), ...asRing(4, 46, 50, 68, 0.9).map(([x, y]) => [x, y, 1.06])], t, time);
    nsVolley(g, t - 0.2, 12, 0, 74, 5.4, 'ringorb', arGlow());
    nsVolley(g, t - 0.56, 12, 0.5, 74, 5.4, 'ringorb', arGlow());
    nsVolley(g, t - 0.92, 12, 0, 74, 5.4, 'ringorb', arGlow());
    kaHero(g, 'pio', time, NS_PIO.x, NS_PIO.y);
  },
  grenade(g, time) {
    const t = eaLoop(time, 1.7);
    kaBack(g);
    const boom = 0.66;
    const k = asIn(t, 0.1, boom);
    const bits = [[48, 44], [88, 48], [84, 82], [52, 84]];
    kaFoes(g, [...asToss([[60, 60], [74, 54], [70, 70]], t, boom, 12), ...bits.map(([x, y]) => [x, y + 3, boom + 0.36])], t, time);
    kaHero(g, 'pio', time, 15, 93);
    if (k > 0 && k < 1) { const a = Math.atan2(-16 - Math.cos(k * Math.PI) * 105, 50); const x = lerp(20, 68, k); const y = lerp(74, 61, k) - Math.sin(k * Math.PI) * 36; avTrail(g, x, y, a, 24, 5, time, arGlow(), 0.9); arPut(g, 'lob', x, y, 8.5, a); }
    bits.forEach(([x, y], i) => { const q = asIn(t, boom, boom + 0.34); if (q > 0 && q < 1) arPut(g, 'lob', lerp(68, x, q), lerp(61, y, q) - Math.sin(q * Math.PI) * 14, 4.4, q * 9 + i); asBoom(g, x, y, 14, t - boom - 0.34, arGlow(), i, 0.34); });
    asBoom(g, 68, 60, 27, t - boom);
  },
  // ───────── 다올 ─────────
  scissors(g, time) {
    const t = eaLoop(time, 1.3);
    kaBack(g);
    const snip = 0.5;
    const a = -0.34;
    const q = asIn(t, snip - 0.1, snip);
    const open = t < 0.36 ? 0.62 * easeOutCubic(asIn(t, 0.04, 0.34)) : t < snip ? 0.62 * (1 - q * q * 0.95) : 0.03;
    const line = (x, y) => { const along = (x - 24) * Math.cos(a) + (y - 78) * Math.sin(a); return [lerp(x, 24 + Math.cos(a) * along, 0.7 * q), lerp(y, 78 + Math.sin(a) * along, 0.7 * q), snip + 0.1]; };
    kaFoes(g, [line(56, 48), line(70, 76), line(78, 50), line(54, 82), line(66, 62)], t, time);
    kaHero(g, 'daol', time, 16, 93);
    asFade(g, asIn(t, 0.02, 0.1) * (1 - asIn(t, snip + 0.12, snip + 0.3)), () => nvShears(g, 36, 73, 25, a, open, arGlow(), 0));
    if (t > snip) avCut(g, 66, 62, a, 78, 7, asIn(t, snip, snip + 0.3), arGlow());
  },
  // ───────── 도담 ─────────
  anvil(g, time) {
    const t = eaLoop(time, 1.8);
    kaBack(g);
    const shot = 0.3;
    const boom = 0.86;
    const k = asIn(t, shot, boom);
    asFade(g, t < boom ? 0.6 * k : 0, () => { g.fillStyle = '#06080e'; g.beginPath(); g.ellipse(74, 66, 20 * k, 12 * k, 0, 0, TAU); g.fill(); });
    kaFoes(g, asToss([[64, 58], [84, 60], [74, 76], [90, 74]], t, boom, 12), t, time);
    kaHero(g, 'dodam', time, 12, 94);
    nvCatapult(g, 36, 88, 14.5, -0.2, clamp(1 - (t - shot) / 0.3, 0, 1) * (t > shot ? 1 : 0), t < shot ? 1 : asIn(t, 1.1, 1.6), arGlow(), 0);
    if (k > 0 && t < boom) hvFalling(g, 'boulder', lerp(36, 74, k), lerp(62, 70, k) - Math.sin(k * Math.PI) * 44, 12, 0, k * 6, 0, arGlow(), 0, 1);
    asRoar(g, 74, 66, 30, t - boom);
    if (t > boom) asAt(g, 74, 64, 0.5, () => hvShards(g, 0, 0, 62, asIn(t, boom, boom + 0.5), 11, arGlow()));
  },
  top(g, time) {
    const t = eaLoop(time, 2);
    kaBack(g);
    hvDraw(g, 58, 76, 36, time * 1.5, arGlow(), 0.9);
    kaFoes(g, [[0.2, 46, 0.9], [1.6, 44, 1.2], [3, 46, 1.5], [4.2, 44, 0.7], [5.3, 47, 1.75]].map(([q, d, at]) => { const k = asIn(t, 0, at); const a = q + k * 2.2; const r = lerp(d, 18, k); return [58 + Math.cos(a) * r, 72 + Math.sin(a) * r * 0.74, at]; }), t, time);
    kaHero(g, 'dodam', time, 13, 95);
    nvMill(g, 58, 80, 17, time * 9, arGlow(), 0, 1, 0.94);
  },
  ballista(g, time) {
    const t = eaLoop(time, 1.3);
    kaBack(g);
    const shot = 0.5;
    const a = -0.38;
    const k = asIn(t, shot, shot + 0.22);
    kaFoes(g, [[54, 72], [68, 65], [81, 60], [94, 54]].map(([x, y], i) => [x, y + 4, shot + 0.05 + i * 0.05]), t, time);
    kaHero(g, 'dodam', time, 12, 94);
    if (t > 0.1 && t < shot) avCutLine(g, 72, 62, a, 84, asIn(t, 0.1, shot) * 0.8, arGlow());
    nvCrossbow(g, 34, 89, 16, a, t > shot ? clamp(1 - (t - shot) / 0.14, 0, 1) : 0, t < shot ? 1 : asIn(t, 0.75, 1.2), arGlow(), 0);
    if (k > 0 && k < 1) { const x = lerp(40, 124, k); const y = lerp(75, 41, k); avTrail(g, x, y, a, 62, 5, time, arGlow(), 1); arPut(g, 'bolt', x, y, 12, a); }
    if (t > shot) avCut(g, 74, 61, a, 92, 4, asIn(t, shot + 0.06, shot + 0.4), arGlow());
  },
  pylon(g, time) {
    const t = eaLoop(time, 1.6);
    kaBack(g);
    const tops = [[36, 51], [78, 43]];
    kaFoes(g, [[56, 76, 0.5], [90, 82, 0.9], [60, 54, 0.7], [18, 62, 1.15], [94, 56, 1.3]], t, time);
    kaHero(g, 'dodam', time, 14, 95);
    nvPost(g, 78, 72, 12.5, arGlow(), 0);
    nvPost(g, 36, 82, 13.5, arGlow(), 0);
    nsPylons(g, tops[0], tops[1], time, arGlow());
    [[0, 56, 72, 0.36], [1, 90, 78, 0.76], [0, 18, 58, 1.01], [1, 94, 52, 1.16]].forEach(([i, x, y, at], n) => { const q = asIn(t, at, at + 0.22); if (q > 0 && q < 1) asAt(g, 0, 0, 0.5, () => afChain(g, [{ x: tops[i][0] * 2, y: tops[i][1] * 2 }, { x: x * 2, y: y * 2 }], q, n + 3, vxPalette(arGlow())[2], 1)); });
  },
  spikes(g, time) {
    const t = eaLoop(time, 1.8);
    kaBack(g);
    const line = [[62, 40], [66, 51], [67, 63], [66, 75], [62, 87]];
    kaFoes(g, [[0.1, 47, 0.62], [0.3, 62, 0.95], [0, 76, 0.8], [0.45, 54, 1.3], [0.4, 84, 1.22]].map(([late, y, at]) => [lerp(104, 75, easeOutCubic(asIn(t, late, at - 0.1))) + 6 * asIn(t, at, at + 0.14), y, at + 0.1]), t, time);
    kaHero(g, 'dodam', time, 22, 90);
    const jab = at => clamp(1 - Math.abs(t - at) / 0.1, 0, 1);
    line.forEach(([x, y], i) => nvStake(g, x, y + 5, 12.5, (i - 2) * 0.28, arGlow(), 0, 1, Math.max(jab([0.7, 0.72, 1.02, 0.88, 1.3][i]), jab([1.4, 1.38, 9, 9, 9][i]))));
  },
  flamer(g, time) {
    const t = eaLoop(time, 2);
    kaBack(g);
    const a = -0.3 + 0.34 * Math.sin((t / 2) * TAU);
    kaFoes(g, [[62, 60, 0.5], [76, 72, 0.3], [84, 54, 0.7], [70, 48, 1.3], [88, 84, 0.2], [62, 84, 1.9]].map(([x, y, at]) => [x, y, at + 0.1]), t, time);
    kaHero(g, 'dodam', time, 12, 95);
    const m = nvMuzzle(34, 86, 13.5, a);
    nvJet(g, m.x, m.y, a, 56, 0.34, time, arGlow(), 1);
    nvDrum(g, 34, 86, 13.5, a, 1, time, arGlow(), 0);
  },
  lamp(g, time) {
    const t = eaLoop(time, 2.1);
    kaBack(g);
    const turn = (t / 2.1) * TAU;
    const spots = [[84, 54], [70, 84], [30, 84], [16, 56], [34, 36], [72, 34]];
    kaFoes(g, spots.map(([x, y]) => { const a = ((Math.atan2(y - 58, x - 50) % TAU) + TAU) % TAU; return [x, y, 2.1 * (a / TAU) + 0.03]; }), t, time);
    const beam = () => { const a = Math.atan2(Math.sin(turn) * 44 + 21, Math.cos(turn) * 52); nvCone(g, 50, 37, a, 66, 17, arGlow(), 1); nvCone(g, 50, 37, a, 66, 8, arGlow(), 1); };
    if (Math.sin(turn) < 0) beam();
    kaHero(g, 'dodam', time, 82, 97);
    nvBeacon(g, 50, 78, 15.5, arGlow(), 0);
    if (Math.sin(turn) >= 0) beam();
  },
});

export const NS_EVO = Object.freeze({
  gatling(g, time, char, el) { // 탄막
    const t = eaLoop(time, 2);
    const c = taColor(el);
    kaBack(g, el);
    kaFoes(g, [...asRing(7, 30, 50, 66, 0.3).map(([x, y], i) => [x, y, 0.36 + (i / 7) * 0.5]), ...asRing(7, 46, 50, 66, 0.7).map(([x, y], i) => [x, y, 0.8 + (i / 7) * 0.5])], t, time, el);
    for (let i = 0; i < 26; i++) {
      const born = 0.06 + i * 0.045;
      const k = (t - born) / 0.66;
      if (k <= 0 || k >= 1) continue;
      for (let arm = 0; arm < 4; arm++) { const a = i * 0.26 + (arm / 4) * TAU; asFade(g, (1 - k) * 5, () => arPut(g, 'pellet', 50 + Math.cos(a) * (6 + 70 * k), 64 + Math.sin(a) * (6 + 70 * k) * 0.9, 6.4, a, c)); }
    }
    kaHero(g, 'pio', time, 50, 80);
  },
  ringshot(g, time, char, el) { // 일식
    const t = eaLoop(time, 2.4);
    const c = taColor(el);
    kaBack(g, el);
    const boom = 1.5;
    const pull = asIn(t, 0.4, boom);
    kaFoes(g, asRing(7, 1, 0, 0, 0.3).map(([x, y], i) => { const d = lerp(i % 2 ? 42 : 32, 15, pull); return [58 + x * d, 60 + y * d, boom + i * 0.01]; }), t, time, el);
    kaHero(g, 'pio', time, 12, 96);
    for (const at of [0.45, 0.8, 1.15]) { const q = asIn(t, at, at + 0.34); if (q > 0 && q < 1) asAt(g, 58, 60, 0.5, () => avMagic(g, 0, 0, 92 * (1 - 0.66 * q), time, c, 0.9 * (1 - q * q), 0.3)); }
    const up = easeOutCubic(asIn(t, 0.05, 0.4));
    asFade(g, 1 - asIn(t, boom + 0.02, boom + 0.2), () => nvSun(g, 58, 44, 15.5 * up * (1 + 0.5 * asIn(t, boom, boom + 0.2)), time, c, up, [0.45, 0.8, 1.15].reduce((q, at) => Math.max(q, t > at ? 1 - asIn(t, at, at + 0.2) : 0), 0)));
    asBoom(g, 58, 58, 42, t - boom, c, 0.6, 0.6);
  },
  grenade(g, time, char, el) { // 융단폭격
    const t = eaLoop(time, 2);
    const c = taColor(el);
    kaBack(g, el);
    const line = Array.from({ length: 5 }, (_, i) => [24 + i * 16.5, 76 - i * 9.5, 0.5 + i * 0.12]);
    kaFoes(g, line.map(([x, y, at], i) => [x + (i % 2 ? 4 : -3), y + (i % 2 ? 6 : -4), at]), t, time, el);
    kaHero(g, 'pio', time, 14, 97);
    if (t > 0.06 && t < 0.5) avCutLine(g, 57, 57, -0.52, 92, asIn(t, 0.06, 0.5), c);
    line.forEach(([x, y, at], i) => {
      const k = asIn(t, at - 0.24, at);
      if (k > 0 && k < 1) { avPlunge(g, x, y - 92 * (1 - k) - 16, 13, 62, c, 0.9); arPut(g, 'bigbomb', x, y - 92 * (1 - k) - 12, 13, Math.PI / 2, c); }
      asBoom(g, x, y, 24, t - at, c, i, 0.5);
    });
  },
  scissors(g, time, char, el) { // 단죄
    const t = eaLoop(time, 1.9);
    const c = taColor(el);
    kaBack(g, el);
    const shut = 0.92;
    const a = -0.42;
    const k = asIn(t, 0.42, shut);
    const open = t < shut ? 0.66 * (1 - k * k) : 0.012;
    const gather = ([x, y]) => { const along = (x - 12) * Math.cos(a) + (y - 82) * Math.sin(a); return [lerp(x, 12 + Math.cos(a) * along, 0.82 * k * k), lerp(y, 82 + Math.sin(a) * along, 0.82 * k * k), shut + 0.1]; };
    kaFoes(g, [[46, 44], [58, 84], [72, 76], [66, 36], [80, 60], [88, 40]].map(gather), t, time, el);
    kaHero(g, 'daol', time, 12, 98);
    asFade(g, asIn(t, 0.02, 0.2) * (1 - asIn(t, shut + 0.3, shut + 0.55)), () => nvJudge(g, 12, 82, 98, a, open, c, 0));
    if (t > shut) avCut(g, 57, 62, a, 122, 16, asIn(t, shut, shut + 0.46), c);
  },
  ballista(g, time, char, el) { // 천궁
    const t = eaLoop(time, 1.8);
    const c = taColor(el);
    kaBack(g, el);
    const shot = 0.74;
    const a = -0.5;
    kaFoes(g, [[52, 66], [62, 58], [72, 54], [84, 48], [92, 40], [74, 70]].map(([x, y], i) => [x, y + 3, shot + 0.06 + i * 0.03]), t, time, el);
    kaHero(g, 'dodam', time, 17, 97);
    const pull = t < shot ? easeOutCubic(asIn(t, 0.1, shot - 0.06)) : -0.3 * Math.exp(-(t - shot) * 12) * Math.cos((t - shot) * 55);
    if (t < shot) avCutLine(g, 68, 56, a, 94, asIn(t, 0.2, shot), c);
    else { avCut(g, 70, 55, a, 122, 15, asIn(t, shot, shot + 0.46), c); const go = asIn(t, shot, shot + 0.12); if (go < 1) arPut(g, 'arrow', lerp(30, 120, go), lerp(76, 27, go), 26, a, c); }
    asFade(g, asIn(t, 0.04, 0.2) * (1 - asIn(t, 1.2, 1.5)), () => nvSkybow(g, 30, 76, 15, a, pull, c, 0));
  },
  pylon(g, time, char, el) { // 뇌옥
    const t = eaLoop(time, 2.3);
    const c = taColor(el);
    kaBack(g, el);
    const on = 0.5;
    const boom = 1.5;
    kaFoes(g, asRing(6, 1, 0, 0, 0.4).map(([x, y], i) => { const d = lerp(i % 2 ? 27 : 18, i % 2 ? 19 : 12, asIn(t, 0, on)); return [60 + x * d + (t > on && t < boom ? Math.sin(time * 40 + i) * 1.2 : 0), 62 + y * d, boom + i * 0.01]; }), t, time, el);
    kaHero(g, 'dodam', time, 13, 97);
    const posts = asRing(6, 33, 60, 64, 0.26, 0.74);
    const fade = 1 - asIn(t, boom + 0.15, boom + 0.5);
    if (t > on && t < boom) asAt(g, 60, 64, 0.5, () => avMagic(g, 0, 0, 62, time, c, 0.8, 0.3));
    const order = posts.map((p, i) => [...p, i]).sort((p, q) => p[1] - q[1]);
    order.forEach(([x, y, i]) => { const from = 0.08 + i * 0.05; nvBar(g, x, y + 3, 15, 1 - asIn(t, from, from + 0.18), c, 0, asIn(t, from, from + 0.06) * fade); });
    if (t > on && t < boom) asAt(g, 0, 0, 0.5, () => posts.forEach(([x, y], i) => { const [x1, y1] = posts[(i + 1) % 6]; afChain(g, [{ x: x * 2, y: y * 2 - 68 }, { x: x1 * 2, y: y1 * 2 - 68 }], 0.28, Math.floor(time * 15) + i * 3, vxPalette(c)[2], 0.9); }));
    asBoom(g, 60, 60, 40, t - boom, c, 0.6, 0.55);
  },
  spikes(g, time, char, el) { // 철옹성
    const t = eaLoop(time, 2.1);
    const c = taColor(el);
    kaBack(g, el);
    const on = 0.34;
    const thrust = 1.3;
    const out = easeOutCubic(asIn(t, thrust, thrust + 0.24));
    kaFoes(g, asRing(8, 1, 0, 0, 0.2).map(([x, y], i) => { const d = lerp(56, 40, asIn(t, 0, 1.1)) + 16 * out; return [50 + x * d, 62 + y * d, thrust + 0.22 + (i % 3) * 0.03]; }), t, time, el);
    const walls = asRing(11, 29, 50, 64, 0.28, 0.72).map((p, i) => [...p, i]).sort((p, q) => p[1] - q[1]);
    const fade = 1 - asIn(t, thrust + 0.34, thrust + 0.6);
    const wall = ([x, y, i]) => asFade(g, fade, () => nvRampart(g, x, y + 8, 11.5, 0.28 + (i / 11) * TAU, c, 0, nvPop(asIn(t, 0.05 + i * 0.012, on)), t > thrust ? 1 - asIn(t, thrust + 0.1, thrust + 0.34) : 0));
    walls.filter(w => w[1] < 64).forEach(wall);
    kaHero(g, 'dodam', time, 50, 78);
    walls.filter(w => w[1] >= 64).forEach(wall);
    if (t > thrust) for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; const d = 30 + 20 * out; asFade(g, 1 - asIn(t, thrust + 0.1, thrust + 0.36), () => arPut(g, 'spear', 50 + Math.cos(a) * d, 60 + Math.sin(a) * d * 0.8, 14, a, c)); }
    asRoar(g, 50, 62, 52, t - thrust, c, 0.5);
  },
  flamer(g, time, char, el) { // 용광로
    const t = eaLoop(time, 2.5);
    const c = taColor(el);
    kaBack(g, el);
    const on = 0.32;
    const boom = 1.8;
    const turn = 0.4 + (t - on) * 1.5;
    kaFoes(g, asRing(8, 42, 54, 64, 0.5).map(([x, y], i) => { const a = 0.5 + (i / 8) * TAU; const gap = (((a - 0.4) % (TAU / 3)) + TAU / 3) % (TAU / 3); return [x, y, on + gap / 1.5 + 0.06]; }), t, time, el);
    kaHero(g, 'dodam', time, 12, 98);
    const jets = list => list.forEach(a => { if (t > on && t < boom) asAt(g, 54 + Math.cos(a) * 12, 47 + Math.sin(a) * 4, 0.5, () => nvJet(g, 0, 0, Math.atan2(Math.sin(a) * 74 + 22, Math.cos(a) * 80), 96, 0.24, time + a, c, Math.min(1, (t - on) * 8))); });
    const angles = [0, 1, 2].map(i => turn + (i / 3) * TAU);
    jets(angles.filter(a => Math.sin(a) < 0));
    asFade(g, 1 - asIn(t, boom + 0.1, boom + 0.4), () => nvFurnace(g, 54, 82, 15.5, time, c, 0, nvPop(asIn(t, 0.02, on))));
    jets(angles.filter(a => Math.sin(a) >= 0));
    asBoom(g, 54, 62, 32, t - boom, c, 0.6);
    for (let i = 0; i < 6; i++) { const k = asIn(t, boom, boom + 0.36); const a = i * 1.05 + 0.3; const x = 54 + Math.cos(a) * 42 * k; const y = 56 + Math.sin(a) * 34 * k - Math.sin(k * Math.PI) * 24; if (k > 0 && k < 1) caFireball(g, x, y, 5, a, time + i, c); asBoom(g, 54 + Math.cos(a) * 42, 56 + Math.sin(a) * 34, 13, t - boom - 0.36, c, i, 0.34); }
  },
  lamp(g, time, char, el) { // 백야
    const t = eaLoop(time, 2.2);
    const c = taColor(el);
    kaBack(g, el);
    const on = 0.34;
    const off = 1.6;
    const turn = 0.2 + (t - on) * 0.85;
    kaFoes(g, [...asRing(6, 30, 50, 64, 0.6), ...asRing(6, 45, 50, 64, 1.1)].map(([x, y]) => { const a = Math.atan2(y - 64, x - 50); const gap = (((a - 0.2) % (TAU / 6)) + TAU / 6) % (TAU / 6); return [x, y, on + gap / 0.85 + 0.05]; }), t, time, el);
    if (t < on) asAt(g, 50, 60, 0.5, () => avCharge(g, 0, 0, 64, asIn(t, 0, on), time, c));
    else if (t < off) for (let i = 0; i < 6; i++) { const a = turn + (i / 6) * TAU; asAt(g, 50, 62, 0.5, () => { nvCone(g, 0, 0, a, 130, 40, c, 0.5); avBeam(g, Math.cos(a) * 14, Math.sin(a) * 14, a, 124, 13, time + i, c, Math.min(1, (t - on) * 9)); }); }
    kaHero(g, 'dodam', time, 50, 80);
    asBoom(g, 50, 62, 44, t - off, c, 0.5, 0.5);
  },
});
