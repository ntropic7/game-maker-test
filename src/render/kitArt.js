// v0.28 카드 속 움직이는 그림: 고르는 순간 글보다 그림이 먼저 말하게 한다. 여기는 속성 여섯, 무기와 그 진화는 armoryScenes.js.
// 100×100 칸에 그린다(부르는 쪽이 크기를 맞춘다). 조각은 판 안 그림을 그대로 쓴다. 상태는 모른다.
import { clamp, lerp, easeOutCubic } from '../core/math.js';
import { afChain, afFireField, afFrostRing } from './afflictArt.js';
import { AS_BASE, AS_EVO } from './armoryScenes.js';
import { NS_BASE, NS_EVO } from './newArmsScenes.js';
import { avCyclone, avNova, avRoar } from './armoryVfx.js';
import { eaLoop } from './emberArt.js';
import { kaBack, kaFoes, kaHero } from './kitStage.js';
import { taBomb, taPool } from './toolArt.js';

const ka05 = (g, x, y, draw) => { g.save(); g.translate(x, y); g.scale(0.5, 0.5); draw(); g.restore(); };

const KA_SCENES = {
  ...AS_BASE, // 무기(armoryScenes.js)
  ...NS_BASE, // v0.39 새 무기(newArmsScenes.js)
  // ── 속성 혼자 있을 때(판 안 toolFx.js와 같은 그림을 절반으로) ──
  'el-thunder'(g, time, char) { // 하늘에서 떨어져 옆으로 튄다
    const t = eaLoop(time, 1.7);
    kaBack(g, 'thunder');
    const foes = [[52, 56, 0.25], [76, 44, 0.31], [66, 82, 0.95], [88, 70, 1.01]];
    kaFoes(g, foes, t, time);
    kaHero(g, char, time);
    ka05(g, 0, 0, () => {
      for (const i of [0, 2]) {
        const [x, y, at] = foes[i];
        const [nx, ny] = foes[i + 1];
        const k = (t - at) / 0.36;
        if (k >= 0 && k < 1) afChain(g, [{ x: x * 2 + 10, y: -24 }, { x: x * 2, y: y * 2 - 10 }, { x: nx * 2, y: ny * 2 - 10 }], k, i + 3 + Math.floor(t * 20) * 7, '#ffe95c', 1.1);
      }
    });
  },
  'el-flame'(g, time, char) { // 적이 모인 곳에 불이 번진다
    const t = eaLoop(time, 2.2);
    kaBack(g, 'flame');
    const on = clamp((t - 0.25) / 0.2, 0, 1) * (1 - clamp((t - 1.8) / 0.3, 0, 1));
    kaFoes(g, [[56, 52, 0.6], [76, 60, 0.75], [62, 78, 0.9], [88, 46, 1.05]], t, time);
    ka05(g, 70, 64, () => afFireField(g, 0, 0, 58, time, 3, on));
    kaHero(g, char, time);
  },
  'el-frost'(g, time, char) { // 둘레로 얼음 기둥이 솟는다
    const t = eaLoop(time, 2);
    kaBack(g, 'frost');
    kaFoes(g, [[20, 48, 0.42], [78, 42, 0.45], [84, 82, 0.47], [16, 88, 0.44]], t, time, 'frost');
    kaHero(g, char, time, 50, 76);
    const k = (t - 0.2) / 1.1;
    ka05(g, 50, 64, () => {
      if (t > 0.2 && t < 0.6) avRoar(g, 0, 0, 92, clamp((t - 0.2) / 0.4, 0.001, 0.999), '#8fe3ff');
      afFrostRing(g, 0, 0, 84, clamp(k, 0, 1), 4);
    });
  },
  'el-venom'(g, time, char) { // 걸어간 자리에 독이 남는다
    const t = eaLoop(time, 2.4);
    kaBack(g, 'venom');
    const hx = lerp(22, 88, clamp(t / 2.2, 0, 1));
    for (let i = 0; i < 4; i++) {
      const x = 20 + i * 18;
      if (x < hx - 6) taPool(g, x, 78 + (i % 2) * 5, 14, time, i, false, 0.9);
    }
    kaFoes(g, [[lerp(-4, 26, clamp(t / 0.9, 0, 1)), 74, 0.9], [lerp(4, 40, clamp(t / 1.3, 0, 1)), 88, 1.3], [lerp(-2, 54, clamp(t / 1.7, 0, 1)), 70, 1.7]], t, time, 'venom');
    kaHero(g, char, time, hx, 86, t < 2.2 ? hx - 22 : null);
  },
  'el-gust'(g, time, char) { // 회오리가 빨아들인다
    const t = eaLoop(time, 2.4);
    kaBack(g, 'gust');
    const k = easeOutCubic(clamp((t - 0.2) / 1.2, 0, 1));
    const foes = [0.3, 1.9, 3.4, 4.9].map((a, i) => {
      const d = lerp(40, 9, k);
      const q = a + k * 3.4;
      return [64 + Math.cos(q) * d, 62 + Math.sin(q) * d * 0.72, 1.6 + i * 0.05];
    });
    kaFoes(g, foes, t, time);
    ka05(g, 64, 76, () => avCyclone(g, 0, 0, 40, 104, time, '#d6fff0', clamp(t / 0.25, 0, 1) * (1 - clamp((t - 2) / 0.35, 0, 1))));
    kaHero(g, char, time, 16, 92);
  },
  'el-blast'(g, time, char) { // 폭탄이 날아가 터진다
    const t = eaLoop(time, 1.8);
    kaBack(g, 'blast');
    const boom = 0.75;
    const k = clamp((t - 0.1) / (boom - 0.1), 0, 1);
    kaFoes(g, [[58, 48, boom], [78, 54, boom], [66, 70, boom]], t, time);
    kaHero(g, char, time);
    if (t < boom) taBomb(g, lerp(26, 67, k), lerp(70, 56, k) - Math.sin(k * Math.PI) * 34, time, 1);
    else ka05(g, 67, 56, () => avNova(g, 0, 0, 76, clamp((t - boom) / 0.5, 0.001, 0.999), '#bb8cff', 0.4, true));
  },
};
const KA_STILL = Object.freeze({
  swatter: 0.5, coil: 0.68, spray: 0.7, boomerang: 0.5, hoop: 0.6, flail: 0.62, gong: 0.56, bubble: 1, landmine: 1.12, firefly: 0.52, orbit: 0.42, meteor: 0.66,
  split: 0.36, scatter: 0.34, snipe: 0.6, pong: 0.6, twin: 0.42, silk: 1.7, blaze: 0.9, needle: 0.36, lasso: 0.8, kite: 0.9, turret: 0.5, totem: 0.52, scarecrow: 1.1, cart: 0.7,
  gatling: 0.62, ringshot: 0.72, grenade: 0.8, scissors: 0.36, anvil: 0.62, top: 0.7, ballista: 0.6, pylon: 0.46, spikes: 0.84, flamer: 0.5, lamp: 0.16,
  'el-thunder': 0.68, 'el-flame': 0.9, 'el-frost': 0.6, 'el-venom': 1.6, 'el-gust': 1, 'el-blast': 0.86,
});
// 진화한 무기의 멈춘 그림(새 모습이 가장 잘 보이는 때)
const KA_STILL_EVO = Object.freeze({
  swatter: 0.68, coil: 0.42, spray: 0.8, top: 0.9, boomerang: 0.5, hoop: 0.8, flail: 0.7, gong: 0.86, bubble: 0.9, landmine: 0.86, firefly: 0.72, orbit: 0.9, meteor: 0.82,
  split: 0.8, scatter: 0.78, snipe: 0.8, pong: 0.9, twin: 0.58, silk: 1.6, blaze: 0.92, needle: 0.9, lasso: 0.72, kite: 0.55, turret: 0.5, totem: 1.05, scarecrow: 0.72, anvil: 0.72, cart: 0.86,
  gatling: 0.9, ringshot: 0.86, grenade: 0.84, scissors: 0.66, ballista: 0.66, pylon: 0.95, spikes: 1.36, flamer: 0.9, lamp: 0.8,
});
const kaStill = (id, el) => (el && KA_STILL_EVO[id]) || KA_STILL[id] || 0.5;
export const kaHas = id => Boolean(KA_SCENES[id]);
// 그림이 시작하는 때: 창이 열리자마자 무기가 보여야 한다(0초부터 돌리면 아직 아무것도 안 나온 빈 바닥이 먼저 보였다)
export const kaStart = (id, el = null) => kaStill(id, el) - 0.12;

// (0, 0)~(size, size)에 그림 한 장. id = 무기 id 또는 'el-<속성>', el = 진화한 속성. t = 초(null이면 멈춘 그림)
export function kaDraw(g, id, size, t = null, char = 'pio', el = null) {
  const scene = (el && (AS_EVO[id] || NS_EVO[id])) || KA_SCENES[id];
  if (!scene) return false;
  g.save();
  g.beginPath();
  g.rect(0, 0, size, size);
  g.clip();
  g.scale(size / 100, size / 100);
  scene(g, t === null ? kaStill(id, el) : t, char, el);
  g.restore();
  return true;
}
