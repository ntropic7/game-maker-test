// v0.29 도감과 새 적 카드의 그림(설계 docs/art/afterlight-v029-art-direction.md §6). 전에는 한 줄 선으로 그린 아이콘이라 판에서 만난 몹과 이어지지 않았다.
// 판 안 그림을 그대로 크게 세운다. 뒤는 몹 몸 색과 갈리는 두 색 빛살. cdxPicture(열쇠) → data URL(한 번만 굽는다). 그림이 없는 열쇠나 캔버스가 없는 곳은 ''.
import { TAU } from '../core/math.js';
import { baPose, drawBossBody, drawBossGlow } from './bossArt.js';
import { figDrawKid, figDrawPerson } from './figureArt.js';
import { heroDrawDodam, heroDrawPio } from './heroFigure.js';
import { hsUrl } from './heroSheet.js';
import { IT_CHEST_FOOT, IT_CHEST_H, IT_CHEST_W, IT_LANTERN, IT_NEST, IT_SEAL_FOOT, IT_SEAL_H, IT_SEAL_W, itChestLarge, itChestSprite, itCoinSprite, itLanternSprite, itNestSprite, itSealSprite } from './itemArt.js';
import { kiCanvas } from './kitIcon.js';
import { mbDrawCrown, mbDrawWhole } from './mobArt.js';
import { ptBackdrop } from './portraitArt.js';
import { prDrawTower } from './propArt.js';
import { vxBoomFrames } from './vfxArt.js';
import { smTubBack, smTubFront } from './seaMobArt.js';
import { sxPaint } from './seaMobFx.js';
import { txPaint } from './turtleFx.js';

const CDX_PX = 176;
const CDX_BG = Object.freeze({
  sea: Object.freeze(['#7cc4c0', '#235266']), sky: Object.freeze(['#7fb4e0', '#23457a']), leaf: Object.freeze(['#a6cf7c', '#2f6248']), dusk: Object.freeze(['#b294e6', '#432a72']),
  amber: Object.freeze(['#f6c46a', '#8f4f26']), ember: Object.freeze(['#f08a54', '#6a2030']), night: Object.freeze(['#6a5ab4', '#1c1446']),
});
const cdxPerson = (g, x, y, k, variant, named = null, pose = 'walk') => { g.save(); g.translate(x, y); g.scale(k, k); figDrawPerson(g, 1, pose === 'walk', { named, variant }, pose, 1); g.restore(); };
const cdxStamp = (g, canvas, w, h, ox, oy) => g.drawImage(canvas, -ox, -oy, w, h);
// v0.38 돌거북과 등대 · 등대에서 뻗는 불빛
const cdxTurtle = (g, stage) => { g.fillStyle = 'rgba(226,250,248,0.3)'; g.beginPath(); g.ellipse(0, 4, 118, 96, 0, 0, TAU); g.fill(); txPaint(g, stage); g.translate(0, 2); prDrawTower(g); };
const cdxBeam = g => { for (const [half, color] of [[46, 'rgba(255,196,84,0.4)'], [27, 'rgba(255,232,150,0.75)']]) { g.fillStyle = color; g.beginPath(); g.moveTo(0, -122); g.lineTo(150, -78 - half); g.lineTo(150, -78 + half); g.lineTo(0, -110); g.closePath(); g.fill(); } };
// v0.40 설명서 "화면 보는 법": 판 안의 표시(aimFx.js)와 같은 모양 · 같은 색
const cdxSelf = g => {
  g.save(); g.scale(0.92, 0.92); heroDrawPio(g, 1, false, null, false, ''); g.restore();
  for (const [r, w, color] of [[9, 6.4, 'rgba(20,10,26,0.82)'], [9, 3, '#57e6ff']]) { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.arc(0, -6, r, 0, TAU); g.stroke(); }
  g.fillStyle = '#eafcff'; g.beginPath(); g.arc(0, -6, 4, 0, TAU); g.fill();
};
const cdxRed = g => {
  g.lineWidth = 3.2; g.strokeStyle = '#ff4b46';
  g.fillStyle = 'rgba(220,40,44,0.55)'; g.beginPath(); g.ellipse(-11, 9, 21, 18, 0, 0, TAU); g.fill(); g.stroke();
  g.save(); g.translate(13, -17); g.rotate(-0.5); g.fillRect(-26, -8, 52, 16); g.strokeRect(-26, -8, 52, 16);
  g.strokeStyle = '#ffd9d4'; g.lineWidth = 2.6; for (const x of [-15, -2, 11]) { g.beginPath(); g.moveTo(x + 5, -4.6); g.lineTo(x, 0); g.lineTo(x + 5, 4.6); g.stroke(); } g.restore();
  for (const [x, y, a] of [[16, 20, 0.5], [25, 7, 0.1]]) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#fff1e2'; g.strokeStyle = '#ff3b3b'; g.lineWidth = 2.6; g.beginPath(); g.ellipse(0, 0, 8, 4.4, 0, 0, TAU); g.fill(); g.stroke(); g.restore(); }
};
const cdxAim = g => {
  cdxBoss(g, 'kingBurr');
  g.lineJoin = 'miter'; g.lineCap = 'butt';
  for (const [w, color] of [[17, 'rgba(20,10,26,0.82)'], [9, '#ffd24a']]) {
    g.strokeStyle = color; g.lineWidth = w;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = sx * 70; const y = -66 + sy * 66; g.beginPath(); g.moveTo(x - sx * 34, y); g.lineTo(x, y); g.lineTo(x, y - sy * 34); g.stroke(); }
  }
};
const cdxBoss = (g, kind, over = {}) => { const p = baPose({ s: 1, time: 0.8, shadow: 1, ...over }); drawBossBody(g, kind, p); drawBossGlow(g, kind, p, 1); };
// [보이는 원의 가운데 x, y, 반지름(판 단위, 발밑이 0), 배경, 그리기]
const CDX_ART = Object.freeze({
  moth: [0, -27, 29, 'sea', g => mbDrawWhole(g, 'moth', 0, 0)],
  biter: [-4, -18, 32, 'amber', g => mbDrawWhole(g, 'biter', 1, 1)],
  lump: [0, -29, 41, 'sky', g => mbDrawWhole(g, 'lump', 0, 1)],
  gnawer: [4, -13, 28, 'amber', g => mbDrawWhole(g, 'gnawer', 1, 2)],
  burr: [0, -16, 23, 'dusk', g => mbDrawWhole(g, 'burr', 0, 1)],
  apple: [0, -16, 24, 'sky', g => mbDrawWhole(g, 'apple', 0, 0)],
  worm: [1.4, -6.4, 18, 'dusk', g => mbDrawWhole(g, 'worm', 0, 1)],
  owl: [0, -3, 33, 'amber', g => mbDrawWhole(g, 'owl', 0, 1)],
  spider: [0, -15, 31, 'leaf', g => mbDrawWhole(g, 'spider', 0, 1)],
  spiderling: [0, -8, 18, 'leaf', g => mbDrawWhole(g, 'spiderling', 0, 1)],
  wisp: [0, -21, 26, 'night', g => mbDrawWhole(g, 'wisp', 0, 1)],
  boar: [-1, -26, 38, 'sea', g => mbDrawWhole(g, 'boar', 0, 1)],
  hopper: [-2, -22, 31, 'leaf', g => mbDrawWhole(g, 'hopper', 0, 2)],
  starbug: [3, -24, 33, 'night', g => mbDrawWhole(g, 'starbug', 0, 1)],
  bat: [0, -27, 32, 'ember', g => mbDrawWhole(g, 'bat', 0, 0)],
  // v0.38 갯마을의 바다(seaMobFx.js와 같은 그림). 위에서 본 것은 비스듬히 돌려 세운다
  crab: [2, -19, 43, 'sea', g => sxPaint(g, 'crab', 1)],
  star: [0, 0, 27, 'dusk', g => { g.rotate(0.2); sxPaint(g, 'star', 0); }],
  shark: [2, 0, 58, 'sea', g => { g.rotate(2.5); sxPaint(g, 'shark', 2, 1); }],
  puffer: [0, -17, 31, 'leaf', g => sxPaint(g, 'puffer', 1)],
  jelly: [0, -24, 30, 'night', g => sxPaint(g, 'jelly', 1)],
  octo: [0, -18, 46, 'night', g => sxPaint(g, 'octo', 1)],
  eel: [0, 2, 52, 'leaf', g => { g.rotate(2.6); sxPaint(g, 'eel', 3, 1); }],
  hermit: [7, -34, 68, 'amber', g => sxPaint(g, 'hermit', 1)],
  angler: [-7, -35, 74, 'night', g => sxPaint(g, 'angler', 2)],
  marlin: [6, 2, 56, 'sky', g => { g.rotate(2.5); sxPaint(g, 'marlin', 2, 1); }],
  nova: [0, -20, 34, 'dusk', g => sxPaint(g, 'nova', 1)],
  lurker: [0, -22, 40, 'night', g => sxPaint(g, 'lurker', 1)],
  fish: [-1, -27, 34, 'sea', g => mbDrawWhole(g, 'fish', 0, 1)],
  elite: [0, -31, 34, 'ember', g => { mbDrawWhole(g, 'moth', 0, 0); g.save(); g.translate(0, -36); g.scale(1.25, 1.25); mbDrawCrown(g); g.restore(); }],
  kingBurr: [0, -66, 84, 'ember', g => cdxBoss(g, 'kingBurr')],
  queenSpider: [0, -84, 112, 'night', g => cdxBoss(g, 'queenSpider')],
  beetle: [0, -92, 120, 'ember', g => cdxBoss(g, 'beetle')],
  kingCrab: [14, -92, 122, 'sea', g => cdxBoss(g, 'kingCrab', { claw: { x: 104, y: -112, a: -0.12, open: 0.4, back: false } })],
  kingOcto: [0, -98, 122, 'dusk', g => cdxBoss(g, 'kingOcto')],
  imugi: [0, -128, 146, 'night', g => cdxBoss(g, 'imugi')],
  // 규칙과 물건
  lost: [1, -34, 31, 'leaf', g => cdxPerson(g, 0, 0, 1, 2)],
  bank: [0, -88, 88, 'night', g => prDrawTower(g)],
  goal: [0, -31, 31, 'sea', g => { cdxPerson(g, -17, -4, 0.84, 1); cdxPerson(g, 17, -4, 0.9, 3); cdxPerson(g, 0, 3, 1, 0, 'nuri'); }],
  infuse: [0, 0, 30, 'ember', g => { cdxStamp(g, vxBoomFrames('#ffcf6a')[0], 74, 74, 37, 37); cdxPerson(g, 0, 28, 0.94, 4, null, 'cheer'); }],
  gold: [0, -88, 88, 'dusk', g => { cdxStamp(g, vxBoomFrames('#ffcf6a')[1], 210, 210, 105, 190); prDrawTower(g); }],
  wave: [0, -30, 40, 'sea', g => { for (const [x, y, k, f] of [[-20, -26, 0.72, 2], [20, -24, 0.76, 6], [0, -2, 1.05, 0]]) { g.save(); g.translate(x, y); g.scale(k, k); mbDrawWhole(g, 'moth', 0, f); g.restore(); } }],
  enrage: [0, -66, 84, 'ember', g => cdxBoss(g, 'kingBurr', { open: 1, phase2: true })],
  lantern: [2, -38, 44, 'night', g => cdxStamp(g, itLanternSprite(true), IT_LANTERN.w, IT_LANTERN.h, IT_LANTERN.ox, IT_LANTERN.oy)],
  chest: [0, -17, 27, 'dusk', g => cdxStamp(g, itChestSprite(false, false), IT_CHEST_W, IT_CHEST_H, IT_CHEST_W / 2, IT_CHEST_FOOT)],
  seal: [0, -14, 21, 'amber', g => cdxStamp(g, itSealSprite(false, '#7fe8d0'), IT_SEAL_W, IT_SEAL_H, IT_SEAL_W / 2, IT_SEAL_FOOT)],
  trial: [32, 32, 35, 'sea', g => g.drawImage(kiCanvas('flail'), 0, 0, 64, 64)],
  nest: [0, -14, 32, 'sky', g => { cdxStamp(g, itNestSprite(false), IT_NEST.w, IT_NEST.h, IT_NEST.ox, IT_NEST.oy); g.save(); g.translate(0, -2); g.scale(0.9, 0.9); figDrawKid(g, 0, false, 1, 'idle', 1); g.restore(); cdxStamp(g, itNestSprite(true), IT_NEST.w, IT_NEST.h, IT_NEST.ox, IT_NEST.oy); }],
  market: [2, -36, 33, 'ember', g => cdxPerson(g, 0, 0, 1, 0, 'rang')],
  beam: [18, -62, 104, 'night', g => { cdxBeam(g); prDrawTower(g); }], // v0.38 내 배 쪽을 비추는 등대 불빛
  turtle: [0, -60, 156, 'sea', g => cdxTurtle(g, 2)], // 등대를 업은 돌거북
  float: [0, -16, 34, 'sea', g => { smTubBack(g); cdxPerson(g, 0, -1, 0.92, 2, null, 'cheer'); smTubFront(g); }], // 물에 빠진 주민(함지박)
  // 결과 화면의 무기별 피해에서 무기가 아닌 것(등대 · 주민은 위의 그림을 쓴다)
  flash: [0, 0, 26, 'ember', g => cdxStamp(g, vxBoomFrames('#ffcf6a')[1], 52, 52, 26, 26)],
  signSelf: [0, -32, 40, 'night', cdxSelf],
  signRed: [2, 0, 36, 'night', cdxRed],
  signAim: [0, -66, 88, 'night', cdxAim],
  // 설명서의 마을 쪽
  coin: [0, 0, 15, 'dusk', g => { for (const [x, y, s] of [[-6.4, 1.6, 0.8], [6.6, 2, 0.8], [0, -1.6, 1.15]]) g.drawImage(itCoinSprite(), x - 9 * s, y - 9 * s, 18 * s, 18 * s); }],
  training: [3, -34, 39, 'leaf', g => heroDrawPio(g, 1, false, null, false, '')],
  forge: [4, -32, 39, 'amber', g => heroDrawDodam(g, 1, false, null, false, '')],
  grandkids: [0, -25, 29, 'leaf', g => { for (const [x, y, v] of [[-15, -3, 0], [15, -2, 2], [0, 4, 1]]) { g.save(); g.translate(x, y); figDrawKid(g, 0, false, v, 'idle', 1); g.restore(); } }],
});
const cdxCache = new Map();
export function cdxPicture(key) {
  const art = CDX_ART[key];
  if (!art || typeof document === 'undefined') return '';
  if (cdxCache.has(key)) return cdxCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CDX_PX;
  const g = canvas.getContext('2d');
  const half = CDX_PX / 2;
  const [cx, cy, r, bg, draw] = art;
  ptBackdrop(g, half, half, half * 1.24, CDX_BG[bg], 9);
  // 발밑의 어두운 자리: 떠 보이지 않게
  g.fillStyle = 'rgba(10,8,24,0.28)';
  g.beginPath();
  g.ellipse(half, CDX_PX * 0.93, half * 0.95, half * 0.22, 0, 0, TAU);
  g.fill();
  const k = half / r;
  g.translate(half - cx * k, half - cy * k);
  g.scale(k, k);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  draw(g);
  cdxCache.set(key, hsUrl(canvas));
  return cdxCache.get(key);
}
// 상자를 여는 창의 상자: 닫힌 그림 위에 열린 그림이 겹쳐 있고, 열리는 순간 CSS(.chest-overlay.stage-*)가 바꿔 보인다
const cdxChests = {};
export function cdxChest(gold) {
  if (typeof document === 'undefined') return '';
  const key = gold ? 'gold' : 'wood';
  if (!cdxChests[key]) cdxChests[key] = [false, true].map(open => `<img class="${open ? 'ch-open' : 'ch-shut'}" src="${itChestLarge(gold, open).toDataURL('image/png')}" alt="" draggable="false">`).join('');
  return cdxChests[key];
}
// 엽전 아이콘(마을 · 결과 · 기록): 판에서 줍는 그 동전. 캔버스가 없는 곳은 ''
let cdxCoinUrl = '';
export function cdxCoin() {
  if (typeof document === 'undefined') return '';
  if (!cdxCoinUrl) cdxCoinUrl = itCoinSprite().toDataURL('image/png');
  return `<img class="coin-ic" src="${cdxCoinUrl}" alt="" draggable="false">`;
}
