// v0.39 새 무기의 아이콘(64×64 칸, 가운데 32, 32): 판 위의 그림(newArmsArt.js · newArmsPut.js)을 그대로 쓴다. armoryIcon.js가 제 표에 합친다.
// NI_BASE = 진화 전(대장간 모습 look 0~2), NI_EVO = 진화 뒤(속성 색 c, t = 움직이는 때).
import { TAU } from '../core/math.js';
import { afChain } from './afflictArt.js';
import { arPlate, arPut } from './armoryArt.js';
import { avBeam, avTrail } from './armoryVfx.js';
import { nvCone, nvJet, nvSun } from './newArmsArt.js';
import { nvBar, nvBeacon, nvCatapult, nvCrossbow, nvDrum, nvFurnace, nvJudge, nvMill, nvMuzzle, nvPost, nvRampart, nvShears, nvSkybow, nvStake } from './newArmsPut.js';
import { VX_FORGED, vxPalette } from './vfxArt.js';

const niC = (look = 0) => VX_FORGED[look];
const niIn = (g, x, y, s, draw) => { g.save(); g.translate(x, y); g.scale(s, s); draw(); g.restore(); };
const niRing = (n, r, off, flat = 1) => Array.from({ length: n }, (_, i) => { const a = off + (i / n) * TAU; return [32 + Math.cos(a) * r, 32 + Math.sin(a) * r * flat, a]; });

export const NI_BASE = Object.freeze({
  // ── 피오 ──
  gatling(g, look) {
    for (const [x, y, r] of [[49, 15, 9], [40, 9, 6.5], [56, 24, 6.5]]) arPut(g, 'bullet', x, y, r, -0.79, niC(look), look);
    arPut(g, 'gatgun', 27, 37, 27, -0.79, niC(look), look);
  },
  ringshot(g, look) {
    arPlate(g);
    for (const [x, y, a] of niRing(8, 20.5, 0.2)) arPut(g, 'ringorb', x, y, 8, a, niC(look), look);
    arPut(g, 'ringorb', 32, 32, 9.5, 0.3, niC(look), look);
  },
  grenade(g, look) {
    avTrail(g, 38, 26, -0.79, 46, 13, 0.3, niC(look), 0.95);
    arPut(g, 'lob', 39, 25, 22, -0.79, niC(look), look);
  },
  // ── 다올 ──
  scissors: (g, look) => nvShears(g, 28, 36, 24, -0.79, 0.4, niC(look), look),
  // ── 도담 ──
  anvil: (g, look) => nvCatapult(g, 30, 58, 20, -0.5, 0, 1, niC(look), look),
  top: (g, look) => nvMill(g, 32, 61, 20, 0.3, niC(look), look, 1, 0.9),
  ballista: (g, look) => nvCrossbow(g, 29, 59, 25, -0.62, 0, 1, niC(look), look),
  pylon(g, look) {
    const P = vxPalette(niC(look));
    for (const [x, s] of [[14, 15.5], [50, 15.5]]) nvPost(g, x, 59, s, niC(look), look);
    niIn(g, 0, 0, 0.5, () => { for (const seed of [3, 8]) afChain(g, [{ x: 28, y: 44 }, { x: 64, y: 50 + seed * 2 }, { x: 100, y: 44 }], 0.25, seed, P[2], 0.9); });
  },
  spikes(g, look) {
    for (const [x, y, u, a] of [[47, 45, 18, -0.2], [32, 53, 20, -0.2], [15, 60, 18, -0.2]]) nvStake(g, x, y, u, a, niC(look), look);
  },
  flamer(g, look) {
    const m = nvMuzzle(20, 58, 18, -0.62);
    nvJet(g, m.x - 2, m.y + 1, -0.72, 32, 0.34, 0.37, niC(look), 1);
    nvDrum(g, 20, 58, 18, -0.62, 1, 0.2, niC(look), look);
  },
  lamp(g, look) {
    arPlate(g);
    nvCone(g, 24, 21, 0.28, 36, 11, niC(look), 1);
    nvBeacon(g, 24, 59, 16.5, niC(look), look);
  },
});

export const NI_EVO = Object.freeze({
  gatling(g, t, c) { // 탄막: 소용돌이치는 빛탄
    for (let arm = 0; arm < 4; arm++) for (let i = 1; i < 6; i++) { const a = (arm / 4) * TAU + i * 0.42 + t * 0.8; arPut(g, 'pellet', 32 + Math.cos(a) * i * 5.3, 32 + Math.sin(a) * i * 5.3, 2.6 + i * 1.05, a + 1.1, c); }
  },
  ringshot: (g, t, c) => nvSun(g, 32, 32, 17.5, t, c, 1, 0.3),
  grenade(g, t, c, look) { // 융단폭격: 줄지어 떨어지는 폭탄
    for (const [x, y, r] of [[13, 22, 12], [31, 34, 14.5], [50, 45, 12]]) { avTrail(g, x, y - 4, Math.PI / 2, 26, 9, t, c, 0.9); arPut(g, 'bigbomb', x, y, r, Math.PI / 2, c, look); }
  },
  scissors: (g, t, c, look) => nvJudge(g, 10, 54, 62, -0.79, 0.36, c, look),
  ballista: (g, t, c, look) => nvSkybow(g, 34, 30, 15.5, -0.79, 0.82, c, look),
  pylon(g, t, c, look) { // 뇌옥: 벼락으로 이은 기둥
    const P = vxPalette(c);
    const at = [[12, 42], [25, 32], [40, 32], [53, 42]];
    for (const [x, y] of [at[1], at[2], at[0], at[3]]) nvBar(g, x, y + 14, 12, 0, c, look);
    niIn(g, 0, 0, 0.5, () => afChain(g, at.map(([x, y]) => ({ x: x * 2, y: y * 2 - 26 })), 0.25, Math.floor(t * 14), P[2], 0.9));
  },
  spikes(g, t, c, look) { // 철옹성
    for (const [x, y, a] of niRing(7, 18, -Math.PI / 2, 0.66).sort((p, q) => p[1] - q[1])) nvRampart(g, x, y + 11, 8.6, a, c, look, 1, 0.35);
  },
  flamer: (g, t, c, look) => nvFurnace(g, 32, 58, 15.5, t, c, look),
  lamp(g, t, c) { // 백야: 사방으로 뻗는 빛줄기
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.26 + t * 0.3; niIn(g, 32, 32, 0.24, () => avBeam(g, Math.cos(a) * 12, Math.sin(a) * 12, a, 112, 15, t, c, 1)); }
    nvSunCore(g, c);
  },
});
function nvSunCore(g, c) {
  const P = vxPalette(c);
  const glow = g.createRadialGradient(32, 32, 1, 32, 32, 11);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.55, P[3]);
  glow.addColorStop(1, `${P[2]}00`);
  g.fillStyle = glow;
  g.beginPath();
  g.arc(32, 32, 11, 0, TAU);
  g.fill();
}
