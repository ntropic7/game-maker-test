// 카드 속 움직이는 그림의 바탕: 땅 · 적 · 주인공(100×100 칸). 무기 그림 kitArt.js와 진화 그림 evoScenes.js가 함께 쓴다.
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { eaBack, eaBurst, eaEnemy, eaFlame, eaGlow, eaHero, eaLoop } from './emberArt.js';
import { faIced } from './formArt.js';
import { taColor, taFleck, taPool, taWhirl, taZap } from './toolArt.js';
import { vxHitFrames } from './vfxArt.js';

const KA_WARM = Object.freeze({ thunder: '#8a6a1c', flame: '#94381a', frost: '#2a6ca0', venom: '#4c7a1e', gust: '#2c8a7c', blast: '#8c3076' });
export const kaBack = (g, el) => eaBack(g, KA_WARM[el] || '#4a5a92');

// 맞은 자리의 짧은 별(판 안 particles.hit과 같은 그림)
function kaPop(g, x, y, k) {
  if (k < 0 || k >= 1) return;
  g.drawImage(vxHitFrames('#ffcf6a')[Math.min(3, Math.floor(k * 4))], x - 15, y - 15, 30, 30);
}
// 적 [x, y, at]: at초에 맞는다. 속성이 있으면 맞은 뒤의 모습이 속성마다 다르다(타고 · 얼고 · 중독되고 …)
const KA_LINGER = Object.freeze({ flame: 0.55, frost: 0.7, venom: 0.75, thunder: 0.14, gust: 0.3, blast: 0.1 });
export function kaFoes(g, foes, now, clock, el = null, s = 0.42) {
  const list = [...foes].sort((a, b) => a[1] - b[1]);
  for (const [x, y, at] of list) {
    const seed = x * 0.7 + y;
    const back = easeOutCubic(clamp(now / 0.25, 0, 1));
    const size = s * (0.4 + 0.6 * back);
    const past = now - at;
    const stay = el ? KA_LINGER[el] : 0.12;
    if (past < 0) {
      eaEnemy(g, x, y, size, clock, seed);
      continue;
    }
    if (el === 'frost' && past < stay + 0.18) {
      if (past < stay) faIced(g, x, y, size, clock, seed, clamp(past / 0.16, 0.05, 1));
      else eaBurst(g, x, y - 6, 15, (past - stay) / 0.18, '#bfeaff', 7);
      continue;
    }
    if (past < stay) eaEnemy(g, x, y, size, clock, seed, el === 'flame' || el === 'venom' ? 0.15 + 0.6 * (past / stay) : 0.55);
    if (past < 0.14 && el) eaGlow(g, taColor(el), x, y - 8 * s, 16 * s + 5, 0.6);
    if (el === 'flame' && past < stay + 0.2) for (let i = 0; i < 3; i++) eaFlame(g, x + (i - 1) * 5, y + 2, 15 - Math.abs(i - 1) * 4, clock, seed + i, 1 - clamp((past - stay) / 0.2, 0, 1));
    else if (el === 'venom' && past < stay + 0.3) {
      taPool(g, x, y, 13, clock, seed, false, 0.9 * (1 - clamp((past - stay) / 0.3, 0, 1)));
      for (let i = 0; i < 3; i++) taFleck(g, 'venom', x + (i - 1) * 6, y - 12 - eaLoop(clock * 1.4 + i * 0.4, 1) * 14, 3.4, clock, i);
    } else if (el === 'gust' && past < 0.6) taWhirl(g, x, y + 2, 26, clock, 1 - past / 0.6, seed);
    else if (el === 'blast') eaBurst(g, x, y - 5, 23, past / 0.4, '#ff8ad6', 9);
    else if (!el) kaPop(g, x, y - 6, past / 0.28);
  }
  // 번개는 맞은 적에서 다음 적으로 튄다
  if (el === 'thunder') foes.forEach(([x, y, at], i) => {
    const k = (now - at) / 0.3;
    if (k < 0 || k >= 1) return;
    const [nx, ny] = foes[(i + 1) % foes.length];
    taZap(g, [{ x, y: y - 6 }, { x: nx, y: ny - 6 }], k, i + 1 + Math.floor(now * 20), 0.62);
  });
}
export const kaHero = (g, char, t, x = 20, y = 90, moving = false, flip = false) => eaHero(g, char, x, y, 0.56, t, moving, flip);
