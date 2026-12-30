// v0.35 바다에서 쓰러지는 순간(사건 fallen): 내 배가 두 동강 나 가라앉고, 주인공과 타고 있던 사람들은 널조각을 붙들고 물에 떠 남는다.
// 뭍에서는 주인공이 주저앉으면 진 것이 보이지만, 바다에서는 여태 키운 배가 멀쩡히 서 있으면 왜 졌는지 보이지 않는다.
// 어두워지는 막(renderer.drawFallenOverlay)이 내 배만 제 빛깔로 다시 그리므로, 여기 것은 모두 drawSail 한 자리에서 그린다.
import { TAU, clamp } from '../core/math.js';
import { vmPoint } from './voyageMesh.js';
import { VO_DECK } from './voyageDeck.js';
import { yardMine } from './voyageBake.js';
import { vqLace, vqScrap } from './voyageBits.js';

const VL_SPLIT = 2.4; // 두 동강이 다 가라앉기까지(초). 결과 화면은 1.8초 뒤에 덮는다
const VL_JUMP = 0.6; // 갑판에서 물로 떨어지는 시간

// tools = voyageFx가 넘기는 것: water(물보라 · 연기 · 폭발) · halves(배 한 장을 두 동강으로) · wadeRing(물에 잠긴 자리)
export function createVoyageLost({ ctx, sprites, water, halves, wadeRing }) {
  let lost = null;

  function begin(state, crew, parts) {
    const { voyage, player } = state;
    const { stage, turn } = voyage;
    const { x, y } = player;
    const big = 1 + stage * 0.24;
    const folk = VO_DECK[stage].seats.map((seat, i) => ({ seat, who: crew[i] })).filter(item => item.who).map(({ seat, who }, i, all) => {
      const from = vmPoint(turn, ...seat);
      const a = (i / all.length) * TAU + 0.5;
      return { who, from: [from[0], from[1]], to: [Math.cos(a) * (62 + stage * 10 + (i % 2) * 16), Math.sin(a) * (40 + stage * 6) + 18], wait: 0.05 + (i % 3) * 0.05 };
    });
    lost = { x, y, stage, turn, parts, t: 0, spin: turn < 0 ? 1 : -1, folk };
    // 뱃머리에서 고물까지 세 번 터진다
    for (const [k, f] of [0.1, 0.55, -0.6].entries()) {
      const at = vmPoint(turn, (k - 1) * 9, f * 52 * big, 10);
      water.blast(x + at[0], y + at[1], (k ? 40 : 66) * big, 'fire', 0.62, k * 0.13);
      water.smoke(x + at[0], y + at[1] - 8, 6, 17 * big, { color: '#7d7280', life: 1.7, spread: 34 * big, lift: 62 });
    }
    water.scatter(x, y, Math.round(20 * big), 1.15);
    water.ring(x, y, 30, 150 * big, 0.8, '#f2fdfd', 9);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; water.splash(x + Math.cos(a) * 62 * big, y + Math.sin(a) * 44 * big, 1.25, 0.04 + i * 0.03); }
  }

  // 널조각을 붙들고 뜬 사람 하나. draw(x, y)가 몸을 그린다. k = 떨어진 만큼(0 갑판, 1 물)
  function afloat(px, py, k, bob, plank, draw) {
    if (k < 1) { draw(px, py); return; }
    ctx.save();
    ctx.translate(px, py + 5 + bob);
    ctx.rotate(0.1 * Math.sin(px + bob));
    ctx.scale(plank, plank);
    ctx.drawImage(vqScrap(Math.abs(Math.round(px)) % 4), -22, -11, 44, 22);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(px - 40, py - 80 + bob, 80, 82);
    ctx.clip();
    draw(px, py + 9 + bob);
    ctx.restore();
    wadeRing(px, py + 3 + bob, 14 * plank, 0.9);
  }

  // hero(x, y) = 주인공을 그린다(쓰러진 몸)
  function draw(hero, clock) {
    const { x, y, stage, turn } = lost;
    const k = clamp(lost.t / VL_SPLIT, 0, 1);
    const ease = 1 - (1 - k) ** 2.4;
    const frame = yardMine(stage, lost.parts, turn);
    halves(frame, x, y, { turn, spin: lost.spin, power: 1.5, s: 1, dip: 26 }, ease, clamp((1 - k) * 2, 0, 1));
    // 잠기는 자리의 거품
    const f = (74 + stage * 24) * (0.75 + ease * 0.5);
    ctx.globalAlpha = Math.sin(Math.min(1, k * 1.5 + 0.12) * Math.PI) * 0.85;
    ctx.drawImage(vqLace(Math.floor(clock * 5)), x - f, y - f * 0.55, f * 2, f * 1.3);
    ctx.globalAlpha = 1;
    const fall = clamp(lost.t / VL_JUMP, 0, 1);
    const deck = vmPoint(turn, 0, ...VO_DECK[stage].hero);
    const list = lost.folk.map((man, i) => {
      const q = clamp((lost.t - man.wait) / VL_JUMP, 0, 1);
      return { q, i, who: man.who, x: x + man.from[0] + (man.to[0] - man.from[0]) * q, y: y + man.from[1] + (man.to[1] - man.from[1]) * q, z: Math.sin(q * Math.PI) * 46 };
    });
    list.push({ q: fall, x: x + deck[0] * (1 - fall), y: y + deck[1] * (1 - fall) + 14 * fall, z: Math.sin(fall * Math.PI) * 30, hero: true });
    list.sort((a, b) => a.y - b.y);
    for (const one of list) {
      const bob = one.q < 1 ? 0 : Math.sin(clock * 2 + (one.i || 0) * 1.7) * 1.8;
      if (one.hero) { afloat(one.x, one.y - one.z, one.q, bob, 1.9, hero); continue; }
      const { who } = one;
      afloat(one.x, one.y - one.z, one.q, bob, 1.12, (px, py) => sprites.draw(ctx, who.kid ? 'kid' : 'villager', px, py, { time: clock * 1.3 + one.i, moving: false, variant: who.v, lit: true, air: true, flip: one.i % 2 === 1, scale: who.kid ? 0.66 : 0.84, pose: one.q < 1 ? 'cheer' : 'crouch' }));
    }
  }

  return {
    begin, draw,
    reset() { lost = null; },
    update(dt) { if (lost) lost.t += dt; },
    get on() { return Boolean(lost); },
  };
}
