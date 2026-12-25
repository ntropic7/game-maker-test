// v0.28 카드 속 움직이는 그림: 무기 열아홉 · 속성 여섯 · 진화한 무기(무기 × 속성). 고르는 순간 글보다 그림이 먼저 말하게 한다.
// 100×100 칸에 그린다(부르는 쪽이 크기를 맞춘다). 조각은 판 안 그림(toolArt · formArt · emberArt)을 그대로 쓴다. 상태는 모른다.
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { eaBack, eaBurst, eaEnemy, eaFlame, eaGlow, eaHero, eaLoop, eaPulse, eaSprite } from './emberArt.js';
import { faBigStar, faIced, faLantern, faScarecrow, faTurret } from './formArt.js';
import { rxFly } from './rosterFx.js';
import { vxDrawBolt, vxHitFrames } from './vfxArt.js';
import {
  taBee, taBomb, taBoomerang, taChain, taCoil, taCoilBase, taColor, taFire, taFlail, taFleck, taFrostWave, taGong, taHive, taHoop, taMine, taPool, taSpray, taSwatter, taTop, taWave, taWhirl, taZap,
} from './toolArt.js';

const KA_WARM = Object.freeze({ thunder: '#8a6a1c', flame: '#94381a', frost: '#2a6ca0', venom: '#4c7a1e', gust: '#2c8a7c', blast: '#8c3076' });
const kaBack = (g, el) => eaBack(g, KA_WARM[el] || '#4a5a92');

// 맞은 자리의 짧은 별(판 안 particles.hit과 같은 그림)
function kaPop(g, x, y, k) {
  if (k < 0 || k >= 1) return;
  g.drawImage(vxHitFrames('#ffcf6a')[Math.min(3, Math.floor(k * 4))], x - 15, y - 15, 30, 30);
}
// 적 [x, y, at]: at초에 맞는다. 속성이 있으면 맞은 뒤의 모습이 속성마다 다르다(타고 · 얼고 · 중독되고 …)
const KA_LINGER = Object.freeze({ flame: 0.55, frost: 0.7, venom: 0.75, thunder: 0.14, gust: 0.3, blast: 0.1 });
function kaFoes(g, foes, now, clock, el = null, s = 0.42) {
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
const kaHero = (g, char, t, x = 20, y = 90, moving = false, flip = false) => eaHero(g, char, x, y, 0.56, t, moving, flip);
// 옛 무기가 진화한 모습: 판 안(toolFx.drawFusedOld)처럼 옛 그림 위에 속성 빛과 조각
const kaTint = (g, el, x, y, r, t, seed = 0) => {
  if (!el) return;
  eaGlow(g, taColor(el), x, y, r * 2, 0.75);
  taFleck(g, el, x + Math.cos(t * 6 + seed) * r * 0.8, y + Math.sin(t * 6 + seed) * r * 0.8, Math.max(3, r * 0.5), t, seed);
};

const KA_SCENES = {
  swatter(g, time, char, el) {
    const t = eaLoop(time, 1.5);
    kaBack(g, el);
    kaFoes(g, [[58, 52, 0.5], [76, 64, 0.5], [84, 46, 0.52]], t, time, el);
    kaHero(g, char, time, 22, 90);
    if (t > 0.12 && t < 0.95) taSwatter(g, 71, 55, -0.5, 25, clamp((t - 0.22) / 0.28, 0, 1) ** 2, time, el, 1 - clamp((t - 0.72) / 0.23, 0, 1));
  },
  coil(g, time, char, el) {
    const t = eaLoop(time, 2.6);
    kaBack(g, el);
    taCoil(g, 50, 60, 38, time, el, 1);
    const into = (x, y, at) => [lerp(x, 50, 0.32 * clamp(t / at, 0, 1)), lerp(y, 62, 0.32 * clamp(t / at, 0, 1)), at];
    kaFoes(g, [into(10, 52, 1.1), into(92, 42, 1.6), into(84, 92, 2.1)], t, time, el);
    kaHero(g, char, time, 50, 76);
    taCoilBase(g, 34, 80, time, 0.42);
  },
  spray(g, time, char, el) {
    const t = eaLoop(time, 2);
    kaBack(g, el);
    kaFoes(g, [[24, 58, 0.55], [12, 76, 0.85], [32, 82, 1.15]], t, time, el);
    taSpray(g, 68, 64, Math.PI + 0.06, 62, 0.42, time, el, clamp(t / 0.2, 0, 1) * (1 - clamp((t - 1.6) / 0.3, 0, 1)));
    kaHero(g, char, time, 78, 84, true);
  },
  top(g, time, char, el) {
    const len = 2.4;
    const t = eaLoop(time, len);
    kaBack(g, el);
    const path = [[14, 84], [48, 26], [88, 60], [56, 92], [14, 84]];
    const at = q => {
      const u = eaLoop(q / len, 1) * 4;
      const i = Math.min(3, Math.floor(u));
      return [lerp(path[i][0], path[i + 1][0], u - i), lerp(path[i][1], path[i + 1][1], u - i)];
    };
    kaFoes(g, [[48, 28, 0.55], [84, 60, 1.15], [58, 90, 1.75]], t, time, el);
    kaHero(g, char, time, 40, 74);
    for (const off of [0, 1.2]) {
      const [x, y] = at(t + off);
      taTop(g, x, y, 11, time, off, el);
    }
  },
  boomerang(g, time, char, el) {
    const t = eaLoop(time, 1.7);
    kaBack(g, el);
    kaFoes(g, [[50, 42, 0.36], [84, 38, 0.72], [62, 80, 1.1]], t, time, el);
    kaHero(g, char, time, 20, 90);
    const k = clamp((t - 0.08) / 1.4, 0, 1);
    if (k > 0 && k < 1) {
      const a = k * TAU;
      taBoomerang(g, 55 - Math.cos(a) * 33 + Math.sin(a) * 4, 60 - Math.sin(a) * 25 + Math.cos(a) * 6, 13, time, 0, el);
    }
  },
  hoop(g, time, char, el) {
    const t = eaLoop(time, 1.7);
    kaBack(g, el);
    kaFoes(g, [[46, 76, 0.42], [66, 68, 0.68], [86, 62, 0.94]], t, time, el);
    kaHero(g, char, time, 15, 92, true);
    const k = clamp((t - 0.05) / 1.3, 0, 1);
    if (k > 0 && k < 1) taHoop(g, lerp(20, 116, k), lerp(74, 46, k), 15, time, 1, el, 1);
  },
  flail(g, time, char, el) {
    const turn = 4.4;
    const len = TAU / turn;
    const t = eaLoop(time, len);
    kaBack(g, el);
    const spot = at => [50 + Math.cos(at * turn) * 34, 60 + Math.sin(at * turn) * 29];
    const foes = [0.22, 0.6, 1.02].map(at => [...spot(at), at]);
    kaFoes(g, foes.map(([x, y, at]) => [x, y + 6, at]), t, time, el);
    kaHero(g, char, time, 50, 76, true);
    const [x, y] = spot(t);
    taChain(g, 50, 60, x, y, el);
    taFlail(g, x, y, 13, t * turn, 1, time, el);
  },
  gong(g, time, char, el) {
    const t = eaLoop(time, 2);
    kaBack(g, el);
    const r = 48 * easeOutCubic(clamp((t - 0.35) / 0.5, 0, 1));
    const foes = [[-0.5, 0.52], [0.75, 0.52], [2.3, 0.52], [3.7, 0.52]].map(([a, at]) => {
      const d = 25 + 17 * easeOutCubic(clamp((t - at) / 0.35, 0, 1));
      return [50 + Math.cos(a) * d, 62 + Math.sin(a) * d * 0.86, el ? at : 1.15];
    });
    kaFoes(g, foes, t, time, el);
    kaHero(g, char, time, 50, 78);
    taGong(g, 36, 52, 0.62, clamp(1 - Math.abs(t - 0.4) / 0.25, 0, 1), el);
    if (r > 1 && t < 0.95) taWave(g, 50, 60, r, 48, time, el);
  },
  hive(g, time, char, el) {
    const t = eaLoop(time, 2.6);
    kaBack(g, el);
    kaFoes(g, [[72, 66, 2]], t, time, el, 0.78);
    kaHero(g, char, time, 20, 90);
    taHive(g, 34, 50, 0.6);
    if (t < 2.05) for (let i = 0; i < 5; i++) {
      const k = clamp((t - 0.1 - i * 0.09) / 0.55, 0, 1);
      if (k <= 0) continue;
      const a = i * 1.31 + time * 5;
      const x = lerp(34, 72 + Math.cos(a) * 12, k);
      const y = lerp(48, 54 + Math.sin(a) * 10, k) - Math.sin(k * Math.PI) * 14;
      taBee(g, x, y, 0.66, time, i, k < 1 ? false : i % 2 === 0, el);
    }
  },
  landmine(g, time, char, el) {
    const t = eaLoop(time, 2.2);
    kaBack(g, el);
    const boom = 1.05;
    const walk = clamp(t / boom, 0, 1);
    if (t < boom) taMine(g, 40, 74, time, true, 0, el, 1.1);
    taMine(g, 64, 84, time, t > 0.4, 2, el, 1.1);
    kaFoes(g, [[lerp(4, 38, walk), 74, boom], [lerp(-8, 26, walk), 62, boom], [lerp(0, 34, walk), 90, boom + 0.04]], t, time, el);
    kaHero(g, char, time, lerp(64, 84, clamp(t / 1.4, 0, 1)), 88, true);
    if (t > boom) eaBurst(g, 40, 70, 32, (t - boom) / 0.42, taColor(el) || '#ffb04a', 10);
  },
  firefly(g, time, char, el) {
    const t = eaLoop(time, 1.7);
    kaBack(g, el || 'gust');
    const foes = [[62, 30, 0.6], [84, 56, 0.72], [60, 74, 0.84], [86, 88, 0.96]];
    kaFoes(g, foes, t, time, el);
    kaHero(g, char, time);
    foes.forEach(([x, y, at], i) => {
      const k = eaPulse(t, at - 0.5, 0.5);
      if (k <= 0 || k >= 1) return;
      const px = lerp(24, x, k) + Math.sin(k * Math.PI) * (i % 2 ? 10 : -10);
      const py = lerp(68, y - 6, k) - Math.sin(k * Math.PI) * 14;
      eaGlow(g, taColor(el) || '#ffe27a', px, py, 13, 0.7);
      rxFly(g, px, py, 10.5, taColor(el) || '#ffd84a', time, Math.atan2(y - 74, x - 24));
      if (el) taFleck(g, el, px - 9, py + 3, 3.6, time, i);
    });
  },
  orbit(g, time, char, el) {
    const turn = 3;
    const len = TAU / 3 / turn * 2;
    const t = eaLoop(time, len);
    kaBack(g, el);
    const spot = a => [50 + Math.cos(a) * 34, 60 + Math.sin(a) * 28];
    kaFoes(g, [0.3, 0.62, 0.95].map((at, i) => {
      const [x, y] = spot(at * turn + (i * TAU) / 3);
      return [x, y + 6, at];
    }), t, time, el);
    kaHero(g, char, time, 50, 78);
    for (let i = 0; i < 3; i++) {
      const [x, y] = spot(t * turn + (i / 3) * TAU);
      faLantern(g, x, y, 0.92);
      kaTint(g, el, x, y, 9, time, i);
    }
  },
  meteor(g, time, char, el) {
    const t = eaLoop(time, 1.9);
    kaBack(g, el);
    const hit = 0.85;
    const k = clamp(t / hit, 0, 1);
    if (t < hit) {
      g.fillStyle = `rgba(6,8,14,${0.5 * k})`;
      g.beginPath();
      g.ellipse(66, 66, 24 * k, 15 * k, 0, 0, TAU);
      g.fill();
    }
    kaFoes(g, [[54, 62, hit], [74, 58, hit], [66, 80, hit]], t, time, el);
    kaHero(g, char, time);
    if (t < hit) {
      faBigStar(g, 66, 66, 17, k, time);
      if (el) taFleck(g, el, lerp(92, 66, k * k), lerp(-6, 58, k * k), 9, time, 1);
    } else eaBurst(g, 66, 62, 34, (t - hit) / 0.45, taColor(el) || '#ffc04a', 11);
  },
  split(g, time, char, el) {
    const t = eaLoop(time, 1.4);
    kaBack(g, el);
    const foes = [[60, 30, 0.42], [82, 44, 0.5], [88, 70, 0.52], [66, 58, 0.36]];
    kaFoes(g, foes, t, time, el);
    for (let i = 0; i < 5; i++) {
      const a = -0.66 + (i - 2) * 0.3;
      const k = eaPulse(t, 0.08, 0.62);
      if (k <= 0 || k >= 1) continue;
      const d = 18 + k * 80;
      const x = 24 + Math.cos(a) * d;
      const y = 72 + Math.sin(a) * d;
      vxDrawBolt(g, x, y, Math.cos(a), Math.sin(a), 4.5 * Math.min(1, 0.3 + k * 4), taColor(el) || 'gold');
      if (el) taFleck(g, el, x - Math.cos(a) * 11, y - Math.sin(a) * 11, 4.2, time, i);
    }
    kaHero(g, char, time);
  },
  silk(g, time, char, el) {
    kaBack(g, el);
    const len = 3;
    const t = eaLoop(time, len);
    const at = q => [50 + Math.cos((q / len) * TAU) * 33, 64 + Math.sin((q / len) * TAU) * 22];
    kaFoes(g, [0.45, 1.25, 2.05].map((q, i) => {
      const [x, y] = at(q);
      return [x + (i - 1) * 2, y + 5, q + 0.32];
    }), t, time, el);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [width, color] of [[7.4, '#2a1428'], [4.6, taColor(el) || '#ff8a3c'], [1.7, '#fff3cc']]) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      for (let i = 0; i <= 26; i++) {
        const [x, y] = at(t - i * 0.062);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
    for (let i = 2; i < 26; i += 3) {
      const [x, y] = at(t - i * 0.062);
      if (el) taFleck(g, el, x, y - 2, 4.6, time, i, 1 - i / 34);
      else eaFlame(g, x, y + 2, 12 * (1 - i / 34), time, i);
    }
    const [hx, hy] = at(t);
    kaHero(g, char, time, hx, hy + 5, true, Math.sin((t / len) * TAU) > 0);
  },
  blaze(g, time, char, el) {
    const t = eaLoop(time, 2.7);
    kaBack(g, el);
    const ring = 1.05;
    const at = q => [54 + Math.cos(q * TAU - 1.9) * 33, 60 + Math.sin(q * TAU - 1.9) * 24];
    const lit = clamp((t - ring) / 0.2, 0, 1) * (1 - clamp((t - 2.35) / 0.3, 0, 1));
    if (lit > 0) {
      g.globalAlpha = 0.42 * lit;
      g.fillStyle = taColor(el) || '#ff5a1e';
      g.beginPath();
      g.ellipse(54, 60, 33, 24, 0, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
    }
    kaFoes(g, [[42, 56, 1.4], [64, 52, 1.55], [56, 74, 1.7]], t, time, el);
    if (lit > 0) for (let i = 0; i < 11; i++) {
      const a = i * 2.4;
      const d = 0.28 + 0.62 * ((i * 37) % 11) / 11;
      const x = 54 + Math.cos(a) * 33 * d;
      const y = 62 + Math.sin(a) * 24 * d;
      if (el && i % 2) taFleck(g, el, x, y, 5.4, time, i, lit);
      else eaFlame(g, x, y, 15, time, i, lit);
    }
    const drawn = clamp(t / ring, 0, 1);
    g.lineCap = 'round';
    g.globalAlpha = t < ring ? 1 : lit;
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const [x, y] = at((i / 40) * drawn);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    for (const [width, color] of [[6.4, '#2a1428'], [3.8, t < ring ? '#ff9a4a' : taColor(el) || '#ff7a2c'], [1.4, '#ffe6b0']]) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    }
    g.globalAlpha = 1;
    const [hx, hy] = at(drawn);
    kaHero(g, char, time, hx, hy + 4, t < ring, hx > 54 && t < ring);
  },
  turret(g, time, char, el) {
    const t = eaLoop(time, 1.3);
    kaBack(g, el);
    const foes = [[70, 34, 0.4], [86, 58, 0.72], [72, 82, 1.0]];
    kaFoes(g, foes, t, time, el);
    const on = foes.findIndex(foe => t < foe[2] + 0.05);
    const target = foes[on < 0 ? 0 : on];
    const aim = Math.atan2(target[1] - 6 - 58, target[0] - 26);
    faTurret(g, 26, 72, 1.05, aim, false, clamp(1 - Math.abs(t - target[2] + 0.24) / 0.1, 0, 1));
    foes.forEach(([x, y, at], i) => {
      const k = eaPulse(t, at - 0.24, 0.24);
      if (k <= 0 || k >= 1) return;
      const px = lerp(32, x, k);
      const py = lerp(56, y - 6, k);
      vxDrawBolt(g, px, py, x - 32, y - 6 - 56, 5, taColor(el) || '#ffb04a');
      if (el) taFleck(g, el, px, py - 5, 4, time, i);
    });
    if (el) kaTint(g, el, 26, 58, 11, time, 3);
    kaHero(g, 'dodam', time, 12, 96);
  },
  totem(g, time, char, el) {
    const t = eaLoop(time, 1.6);
    kaBack(g, el);
    const r = 42 * easeOutCubic(clamp((t - 0.3) / 0.5, 0, 1));
    kaFoes(g, [[22, 58, 0.55], [80, 50, 0.58], [76, 86, 0.62]], t, time, el);
    for (let i = 0; r > 2 && t < 1 && i < 14; i++) {
      const a = (i / 14) * TAU;
      const x = 50 + Math.cos(a) * r;
      const y = 68 + Math.sin(a) * r * 0.74;
      if (el && i % 2) taFleck(g, el, x, y, 5.4, time, i, 1 - clamp((t - 0.75) / 0.25, 0, 1));
      else eaFlame(g, x, y + 3, 15, time, i, 1 - clamp((t - 0.75) / 0.25, 0, 1));
    }
    eaSprite(g, 'totem', 50, 80, 1.05);
    eaFlame(g, 50, 40, 15, time, 1);
    if (el) kaTint(g, el, 50, 56, 12, time, 1);
    kaHero(g, 'dodam', time, 14, 97);
  },
  scarecrow(g, time, char, el) {
    const t = eaLoop(time, 1.85);
    kaBack(g, el);
    const boom = 1.35;
    const k = easeOutCubic(clamp(t / 1.1, 0, 1));
    const foes = [[8, 44], [96, 40], [92, 92], [16, 90]].map(([x, y], i) => [lerp(x, 54 + Math.cos(i * 1.57 + 0.6) * 13, k), lerp(y, 62 + Math.sin(i * 1.57 + 0.6) * 11, k), boom + i * 0.02]);
    kaFoes(g, foes, t, time, el);
    if (t < boom) faScarecrow(g, 54, 78, 0.9, Math.sin(time * 14) * 0.05 * k, false); // 몰려든 몹 위로 솟아 보이게 마지막에
    if (el && t < boom) kaTint(g, el, 54, 52, 10, time, 1);
    if (t > boom) eaBurst(g, 54, 60, 38, (t - boom) / 0.45, taColor(el) || '#ffb04a', 11);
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
    kaHero(g, char, time, hx, 86, true);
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
  swatter: 0.5, coil: 0.9, spray: 0.6, top: 0.62, boomerang: 0.46, hoop: 0.66, flail: 0.62, gong: 0.6, hive: 1, landmine: 1.12, firefly: 0.5, orbit: 0.42, meteor: 0.62, split: 0.44,
  silk: 1.7, blaze: 1.5, turret: 0.5, totem: 0.62, scarecrow: 1.2, 'el-thunder': 0.68, 'el-flame': 0.9, 'el-frost': 0.6, 'el-venom': 1.6, 'el-gust': 1, 'el-blast': 0.86,
});
export const kaHas = id => Boolean(KA_SCENES[id]);
// 그림이 시작하는 때: 창이 열리자마자 무기가 보여야 한다(0초부터 돌리면 아직 아무것도 안 나온 빈 바닥이 먼저 보였다)
export const kaStart = id => (KA_STILL[id] ?? 0.5) - 0.12;

// (0, 0)~(size, size)에 그림 한 장. id = 무기 id 또는 'el-<속성>', el = 진화한 속성. t = 초(null이면 멈춘 그림)
export function kaDraw(g, id, size, t = null, char = 'pio', el = null) {
  const scene = KA_SCENES[id];
  if (!scene) return false;
  g.save();
  g.beginPath();
  g.rect(0, 0, size, size);
  g.clip();
  g.scale(size / 100, size / 100);
  scene(g, t === null ? KA_STILL[id] ?? 0.5 : t, char, el);
  g.restore();
  return true;
}
