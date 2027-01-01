// 카드 속 움직이는 그림의 바탕: 땅 · 적 · 주인공(100×100 칸). 무기 그림 armoryScenes.js와 속성 그림 kitArt.js가 함께 쓴다.
import { clamp, easeOutCubic } from '../core/math.js';
import { afArcPut, afChain, afCloudPut, afFlamePut, afFusePut, afIcePut, afShatter, afSickPut, afWindPut } from './afflictArt.js';
import { avNova } from './armoryVfx.js';
import { eaBack, eaBackRoll, eaEnemy, eaHero, eaTurn } from './emberArt.js';
import { taColor } from './toolArt.js';
import { vxHitFrames } from './vfxArt.js';

const KA_WARM = Object.freeze({ thunder: '#8a6a1c', flame: '#94381a', frost: '#2a6ca0', venom: '#4c7a1e', gust: '#2c8a7c', blast: '#56349a' });
// run = 달린 거리: 주인공은 그 자리에 두고 땅이 뒤로 흐른다(kaHero에도 같은 거리를 넘긴다)
export const kaBack = (g, el, run = null) => (run === null ? eaBack : eaBackRoll)(g, KA_WARM[el] || '#4a5a92', run);

// 맞은 자리의 짧은 별(판 안 particles.hit과 같은 그림)
function kaPop(g, x, y, k) {
  if (k < 0 || k >= 1) return;
  g.drawImage(vxHitFrames('#ffcf6a')[Math.min(3, Math.floor(k * 4))], x - 15, y - 15, 30, 30);
}
// 적 [x, y, at]: at초에 맞는다. 속성이 있으면 맞은 뒤의 모습이 판 안과 똑같이 갈린다(afflictArt.js):
//   번개 = 감전되고 옆으로 튄다 · 불 = 타다가 터진다 · 얼음 = 얼었다가 깨진다 · 독 = 녹아 독구름이 된다 · 바람 = 멀리 날아간다 · 폭발 = 부풀다 터진다
const KA_LINGER = Object.freeze({ flame: 0.42, frost: 0.46, venom: 0.5, thunder: 0.3, gust: 0.34, blast: 0.26 });
export function kaFoes(g, foes, now, clock, el = null, s = 0.42) {
  const list = [...foes].sort((a, b) => a[1] - b[1]);
  const at05 = (x, y, draw) => { g.save(); g.translate(x, y); g.scale(0.5, 0.5); draw(); g.restore(); };
  for (const [x, y, at] of list) {
    const seed = x * 0.7 + y;
    const n = Math.round(seed) % 7;
    const back = easeOutCubic(clamp(now / 0.25, 0, 1));
    const size = s * (0.4 + 0.6 * back);
    const past = now - at;
    if (past < 0) {
      eaEnemy(g, x, y, size, clock, seed);
      continue;
    }
    if (!el) {
      if (past < 0.12) eaEnemy(g, x, y, size, clock, seed, 0.55);
      kaPop(g, x, y - 6, past / 0.28);
      continue;
    }
    const stay = KA_LINGER[el];
    const k = past / stay;
    const mid = y - 6;
    const after = (past - stay) / 0.4;
    if (el === 'gust') { // 가운데에서 바깥으로 날아간다
      const d = Math.hypot(x - 42, y - 66) || 1;
      const [ux, uy] = [(x - 42) / d, (y - 66) / d];
      if (k < 1) {
        const far = 46 * k * (1.5 - 0.5 * k);
        eaEnemy(g, x + ux * far, y + uy * far - 9 * Math.sin(k * Math.PI), size, clock, seed, 0.3 * (1 - k));
        at05(x + ux * far, mid + uy * far - 9 * Math.sin(k * Math.PI), () => afWindPut(g, 0, 0, 19, ux * 620, uy * 620, 1 - k * 0.6));
      }
      continue;
    }
    if (k < 1) {
      eaEnemy(g, x, y, el === 'blast' ? size * (1 + 0.24 * k) : size, clock, seed, el === 'frost' ? 0 : 0.15 + 0.5 * k);
      at05(x, mid, () => {
        if (el === 'thunder') afArcPut(g, 0, 0, 19, clock, n);
        else if (el === 'flame') afFlamePut(g, 0, 3, 19, clock, n);
        else if (el === 'frost') afIcePut(g, 0, 2, 17, 1 + 0.35 * Math.max(0, 1 - past / 0.12), n);
        else if (el === 'venom') afSickPut(g, 0, 0, 19, clock, n);
        else afFusePut(g, 0, 0, 19, k, clock);
      });
    } else if (after < 1) at05(x, mid, () => {
      if (el === 'frost') afShatter(g, 0, 0, 40, after, n, true);
      else if (el === 'venom') afCloudPut(g, 0, 4, 34 + 8 * after, clock, n, 1 - after * after);
      else if (el === 'flame') avNova(g, 0, 0, 38, after, taColor(el), n, true);
      else if (el === 'blast') avNova(g, 0, 0, 50, after, taColor(el), n, true);
    });
  }
  // 번개는 맞은 적에서 다음 적으로 튄다
  if (el === 'thunder') at05(0, 0, () => foes.forEach(([x, y, at], i) => {
    const k = (now - at) / 0.34;
    if (k < 0 || k >= 1 || foes.length < 2) return;
    const [nx, ny] = foes[(i + 1) % foes.length];
    afChain(g, [{ x: x * 2, y: y * 2 - 12 }, { x: nx * 2, y: ny * 2 - 12 }], k, i + 1 + Math.floor(now * 20), taColor(el), 0.72);
  }));
}
// moving = 걸은 거리(그림 단위): 그만큼 다리가 돈다. 안 걷는 장면은 넘기지 않는다(제자리에서 달리는 그림을 만들지 않는다)
export const kaHero = (g, char, t, x = 20, y = 90, walked = null, flip = false) => eaHero(g, char, x, y, 0.56, t, walked === null ? false : eaTurn(walked, char, 0.56), flip);
