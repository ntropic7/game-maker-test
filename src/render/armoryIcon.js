// v0.36 무기 아이콘(64×64 칸, 가운데 32, 32): 판 위의 무기와 같은 그림을 그대로 쓴다. 카드 · 가방 · HUD · 대장간 · 진화 연출이 모두 kitIcon.js를 거쳐 여기 그림을 본다.
// AI_BASE = 진화 전(대장간 모습 look 0~2), AI_EVO = 진화 뒤(속성 색 color, t = 움직이는 때).
import { TAU } from '../core/math.js';
import { afChain } from './afflictArt.js';
import { arPut } from './armoryArt.js';
import { avBeam, avClaw, avCut, avCyclone, avHole, avMagic, avNova, avTrail, avWave } from './armoryVfx.js';
import { caDragon, caFireball, caVent } from './castArt.js';
import { chAurora, chSpiritPut } from './charArt.js';
import { eaGlow } from './emberArt.js';
import { figDrawPerson } from './figureArt.js';
import { hsPut } from './heroSheet.js';
import { hvBed, hvConstellation, hvCord, hvNet, hvTurret } from './heroVfx.js';
import { VX_FORGED, vxPalette } from './vfxArt.js';

const aiIn = (g, x, y, s, draw) => { g.save(); g.translate(x, y); g.scale(s, s); draw(); g.restore(); };
const aiFan = (g, x, y, far, r, list, look, id = 'bullet') => { for (const a of list) arPut(g, id, x + Math.cos(a) * far, y + Math.sin(a) * far, r, a, aiC(look), look); };

const aiC = (look = 0) => VX_FORGED[look]; // 벼린 모습의 빛(0 그대로 · 1 은빛 · 2 흑금)
// 빛으로만 된 무기(수호진 · 파동 · 장판)는 밝은 바탕(가방 줄의 폭주 노랑 · 카드의 흰 칸)에서 사라진다: 어두운 판을 깐다
function aiPlate(g) {
  const dark = g.createRadialGradient(32, 27, 4, 32, 32, 30);
  dark.addColorStop(0, '#4a4783');
  dark.addColorStop(1, '#1f1c42');
  g.fillStyle = dark;
  g.beginPath();
  g.arc(32, 32, 29.5, 0, TAU);
  g.fill();
  g.strokeStyle = '#0e0a20';
  g.lineWidth = 2.4;
  g.stroke();
}
export const AI_BASE = Object.freeze({
  // ── 함께 쓰는 무기 ──
  swatter: (g, look) => arPut(g, 'swatter', 32, 32, 30, -0.79, aiC(look), look),
  coil(g, look) {
    aiPlate(g);
    if (look) eaGlow(g, vxPalette(aiC(look))[2], 32, 32, 30, 0.5);
    for (let i = 0; i < 2; i++) aiIn(g, 32, 32, 0.29, () => avMagic(g, 0, 0, 92, 0.4, aiC(look), 1, 0.3));
  },
  spray(g, look) {
    aiPlate(g);
    aiIn(g, 30, 33, 0.3, () => avWave(g, -28, 0, -0.35, 62, 70, aiC(look), 0.7, false, 0.1));
    aiIn(g, 32, 33, 0.3, () => avWave(g, 42, -14, -0.35, 88, 92, aiC(look), 1, false, 0.5));
  },
  top: (g, look) => arPut(g, 'top', 32, 32, 27, 0.2, aiC(look), look),
  boomerang: (g, look) => arPut(g, 'boomerang', 32, 32, 28, 0.35, aiC(look), look),
  hoop: (g, look) => arPut(g, 'hoop', 32, 32, 27, 0.2, aiC(look), look),
  flail: (g, look) => arPut(g, 'flail', 33, 32, 28, 0.2, aiC(look), look),
  gong: (g, look) => arPut(g, 'tiger', 32, 32, 22.5, 0, aiC(look), look),
  bubble: (g, look) => arPut(g, 'bubble', 32, 32, 27, 0, aiC(look), look),
  landmine: (g, look) => arPut(g, 'landmine', 32, 33, 28, 0, aiC(look), look),
  firefly(g, look) {
    avTrail(g, 36, 28, -0.7, 40, 9, 0.3, aiC(look), 0.9);
    arPut(g, 'firefly', 37, 27, 24, -0.7, aiC(look), look);
  },
  orbit: (g, look) => arPut(g, 'orbit', 32, 32, 27, 0, aiC(look), look),
  meteor(g, look) {
    avTrail(g, 40, 40, 0.8, 56, 17, 0.3, aiC(look), 1);
    arPut(g, 'meteor', 40, 40, 19, 0.5, aiC(look), look);
  },
  // ── 피오 ──
  split: (g, look) => aiFan(g, 4, 60, 44, 15, [-1.28, -0.79, -0.3], look),
  scatter(g, look) { aiFan(g, 6, 58, 46, 10.5, [-1.4, -1.09, -0.79, -0.48, -0.17], look); aiFan(g, 6, 58, 22, 9, [-1.1, -0.47], look); },
  snipe: (g, look) => arPut(g, 'rifle', 32, 32, 27.5, -0.72, aiC(look), look),
  pong(g, look) {
    aiIn(g, 0, 0, 0.4, () => { // 앞뒤로 이어지는 번개
      afChain(g, [{ x: 10, y: 150 }, { x: 70, y: 92 }], 0.2, 3, vxPalette(aiC(look))[2], 0.7);
      afChain(g, [{ x: 94, y: 66 }, { x: 152, y: 10 }], 0.2, 5, vxPalette(aiC(look))[2], 0.7);
    });
    arPut(g, 'chainorb', 33, 32, 22, 0.3, aiC(look), look);
  },
  twin(g, look = 0) { // 뒤에 빛으로 된 피오가 하나 더 선다. 벼린 모습은 그 빛의 색
    chSpiritPut(g, 'pio', 'i0', 44, 54, 0.78, aiC(look), false, 0.9, true);
    g.save();
    g.translate(21, 59);
    g.scale(0.78, 0.78);
    if (!hsPut(g, 'pio', 'play', 'i0')) figDrawPerson(g, 'pio', 0, 1.15);
    g.restore();
  },
  // ── 다올 ──
  blaze(g, look) {
    aiPlate(g);
    hvBed(g, 32, 32, 26, 0.2, aiC(look), 1, look);
  },
  needle(g, look) {
    hvCord(g, 6, 58, 28, 36, 1.6, vxPalette(aiC(look)), 0.9, 0.5);
    arPut(g, 'needle', 36, 28, 28, -0.79, aiC(look), look);
  },
  lasso: (g, look) => arPut(g, 'snare', 32, 32, 25.5, 0, aiC(look), look),
  kite: (g, look) => arPut(g, 'falcon', 32, 32, 21.5, -0.7, aiC(look), look),
  // ── 도담 ──
  turret: (g, look) => hvTurret(g, 30, 56, 23, -0.42, 0, aiC(look), look),
  totem: (g, look) => arPut(g, 'totem', 32, 32, 19.5, 0, aiC(look), look),
  scarecrow: (g, look) => arPut(g, 'knight', 32, 32, 22.5, 0, aiC(look), look),
  anvil: (g, look) => arPut(g, 'boulder', 32, 32, 27, 0, aiC(look), look),
  cart: (g, look) => arPut(g, 'ram', 32, 32, 23, -0.4, aiC(look), look),
});

const AI_DRAGON = (() => { // 똬리를 튼 용: 머리(오른쪽 위) → 가슴이 아래로 돌아 꼬리가 왼쪽 위로
  const seg = [];
  for (let i = 0; i < 11; i++) {
    const a = -0.5 + i * 0.44;
    const d = 17 + i * 0.35;
    seg.push({ x: 30 + Math.cos(a) * d, y: 34 + Math.sin(a) * d * 0.92 });
  }
  return seg;
})();
const AI_STARS = Object.freeze(Array.from({ length: 5 }, (_, i) => Object.freeze({ x: 32 + Math.cos(-Math.PI / 2 + (i / 5) * TAU) * 23, y: 33 + Math.sin(-Math.PI / 2 + (i / 5) * TAU) * 23 })));

export const AI_EVO = Object.freeze({
  swatter(g, t, c, look) {
    avCut(g, 32, 32, -0.79, 82, 9, 0.24, c);
    arPut(g, 'swatter', 36, 28, 22, -0.79, c, look);
  },
  coil: (g, t, c) => aiIn(g, -3, 1, 0.93, () => caDragon(g, AI_DRAGON, -0.12, t, c, { s: 0.42 })),
  spray: (g, t, c) => aiIn(g, 32, 33, 0.34, () => avWave(g, 46, 0, -0.3, 92, 150, c, 1, true, t)),
  top: (g, t, c) => aiIn(g, 32, 57, 0.33, () => avCyclone(g, 0, 0, 62, 148, t, c, 1)),
  boomerang: (g, t, c, look) => arPut(g, 'moon', 29, 35, 22.5, -0.6, c, look),
  hoop(g, t, c, look) {
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + t * 0.5 + 0.2; arPut(g, 'blade', 32 + Math.cos(a) * 19, 32 + Math.sin(a) * 19, 11.5, a, c, look); }
  },
  flail: (g, t, c, look) => arPut(g, 'hammer', 32, 32, 19, 0.42, c, look),
  gong(g, t, c, look) {
    arPut(g, 'tiger', 32, 31, 22, 0, c, look);
    aiIn(g, 34, 36, 0.3, () => avClaw(g, 0, 0, 78, 0.3, 0.3, c));
  },
  bubble: (g, t, c) => aiIn(g, 32, 32, 0.3, () => avHole(g, 0, 0, 98, t, c, 1)),
  landmine(g, t, c) {
    caVent(g, 32, 56, 0.36, t, c, { boom: 0.5 });
    for (const [x, y, a] of [[15, 21, -2.2], [32, 11, -1.57], [49, 20, -0.95]]) caFireball(g, x, y, 4.2, a, t, c);
  },
  firefly(g, t, c, look) {
    for (const [x, y, r] of [[17, 20, 12], [30, 40, 15], [47, 25, 13]]) { avTrail(g, x, y, 1.05, 30, 6, t, c, 0.9); arPut(g, 'arrow', x, y, r, 1.05, c, look); }
  },
  orbit: (g, t, c, look) => arPut(g, 'planet', 32, 32, 20, -0.3, c, look),
  meteor(g, t, c, look) {
    avTrail(g, 42, 42, 0.8, 64, 20, t, c, 1);
    arPut(g, 'meteor', 42, 42, 17, 0.5, c, look);
  },
  split: (g, t, c) => aiIn(g, 10, 54, 0.3, () => avBeam(g, 0, 0, -0.79, 210, 25, t, c, 1)),
  scatter(g, t, c) {
    for (let i = 0; i < 8; i++) avCut(g, 32 + Math.cos(i * TAU / 8 + 0.2) * 15, 32 + Math.sin(i * TAU / 8 + 0.2) * 15, i * TAU / 8 + 0.2, 32, 2.6, 0.2, c);
    aiIn(g, 32, 32, 0.24, () => avNova(g, 0, 0, 74, 0.16, c, 0.4));
  },
  snipe: (g, t, c, look) => arPut(g, 'spear', 31, 33, 25, -0.82, c, look),
  pong: (g, t, c, look) => hvConstellation(g, AI_STARS, t, 8.6, c, look, 1),
  twin: (g, t, c, look) => arPut(g, 'guardian', 32, 33, 15, 0, c, look),
  silk(g, t, c) {
    const pts = [];
    for (let i = 0; i <= 40; i++) pts.push({ x: 14 + i * 3.4, y: 132 + Math.sin(i * 0.24 + 0.6) * 17 });
    aiIn(g, -2, -4, 0.42, () => { chAurora(g, pts, 128, t + 0.4, c, 1); chAurora(g, pts.map(p => ({ x: p.x, y: p.y - 26 })), 92, t + 1.7, c, 0.8); });
  },
  blaze: (g, t, c, look) => arPut(g, 'lotus', 32, 32, 25, t * 0.4, c, look),
  needle(g, t, c, look) {
    for (const [x, y, r] of [[14, 24, 14], [26, 38, 17], [39, 22, 15], [50, 40, 15]]) { avTrail(g, x, y, 1.45, 26, 3.4, t, c, 0.9); arPut(g, 'needle', x, y, r, 1.45, c, look); }
  },
  lasso: (g, t, c, look) => aiIn(g, 32, 33, 0.4, () => hvNet(g, 0, 0, 58, -Math.PI / 2, 7, 7, 0, t, c, look)),
  kite: (g, t, c, look) => arPut(g, 'phoenix', 32, 33, 12, -Math.PI / 2, c, look),
  anvil: (g, t, c, look) => arPut(g, 'mountain', 32, 32, 13.4, 0, c, look),
  cart: (g, t, c, look) => arPut(g, 'loco', 32, 32, 18.5, -0.42, c, look),
  turret: (g, t, c, look) => hvTurret(g, 28, 54, 18, -0.5, 0, c, look, true),
  totem: (g, t, c, look) => arPut(g, 'general', 32, 32, 14.6, 0, c, look),
  scarecrow: (g, t, c, look) => arPut(g, 'titan', 32, 32, 15.4, 0, c, look),
});
