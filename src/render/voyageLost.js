// v0.38 바다에서 내가 쓰러지는 순간(사건 fallen): 작은 돛단배가 두 동강 나 가라앉고, 주인공은 널조각을 붙들고 물에 떠 남는다.
// 어두워지는 막(renderer.drawFallenOverlay)이 내 배만 제 빛깔로 다시 그리므로, 여기 것은 모두 drawSail 한 자리에서 그린다.
// 등대가 꺼져서 진 판은 여기가 아니라 등대를 비춘다(renderer.drawDarkTower).
import { TAU, clamp } from '../core/math.js';
import { vmPoint } from './voyageMesh.js';
import { VS_DECK } from './voyageShipArt.js';
import { yardBoat } from './voyageBake.js';
import { vqLace, vqScrap } from './voyageBits.js';

const VL_SPLIT = 2.2; // 두 동강이 다 가라앉기까지(초). 결과 화면은 1.8초 뒤에 덮는다
const VL_JUMP = 0.55; // 배에서 물로 떨어지는 시간

// 배 한 장(frame)을 가운데의 들쭉날쭉한 금으로 나눠 두 동강을 벌린다. ease = 벌어진 만큼(0~1), dip = 잠기는 깊이
export function vlHalves(ctx, frame, x, y, { turn, spin, power = 1, dip = 10 }, ease, alpha) {
  const { canvas, box } = frame;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const far = 220;
  for (const half of [-1, 1]) {
    const apart = half * (5 + 26 * ease * (0.4 + power * 0.6));
    ctx.save();
    ctx.translate(x + s * apart, y - c * apart * 0.8 + dip * ease);
    ctx.rotate(half * spin * ease * 0.5 * (0.5 + power * 0.5));
    ctx.scale(1 - ease * 0.08, 1 - ease * 0.2);
    ctx.beginPath();
    const nx = c;
    const ny = s * 0.8;
    const fx = s * half;
    const fy = -c * 0.8 * half;
    for (let i = 0; i <= 8; i++) {
      const u = (i / 8 - 0.5) * far;
      const jag = i > 0 && i < 8 ? (i % 2 ? 6 : -5) * half : 0;
      const px = nx * u + s * jag;
      const py = ny * u - c * 0.8 * jag;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.lineTo(nx * far * 0.5 + fx * far, ny * far * 0.5 + fy * far);
    ctx.lineTo(-nx * far * 0.5 + fx * far, -ny * far * 0.5 + fy * far);
    ctx.closePath();
    ctx.clip();
    ctx.rotate(frame.rest);
    ctx.globalAlpha = alpha;
    ctx.drawImage(canvas, box.x, box.y, box.w, box.h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

export function createVoyageLost({ ctx, water }) {
  let lost = null;

  function begin(state) {
    const { voyage, player } = state;
    const { turn } = voyage;
    const { x, y } = player;
    lost = { x, y, turn, sails: Boolean(voyage.parts.sails), t: 0, spin: turn < 0 ? 1 : -1 };
    // 뱃머리에서 고물까지 두 번 터진다
    for (const [k, f] of [0.2, -0.5].entries()) {
      const at = vmPoint(turn, (k - 0.5) * 9, f * 44, 10);
      water.blast(x + at[0], y + at[1], k ? 40 : 60, 'fire', 0.6, k * 0.14);
      water.smoke(x + at[0], y + at[1] - 8, 6, 16, { color: '#7d7280', life: 1.6, spread: 30, lift: 56 });
    }
    water.scatter(x, y, 18, 1.1);
    water.ring(x, y, 24, 140, 0.8, '#f2fdfd', 9);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; water.splash(x + Math.cos(a) * 52, y + Math.sin(a) * 38, 1.15, 0.04 + i * 0.03); }
  }

  // hero(x, y) = 주인공을 그린다(쓰러진 몸)
  function draw(hero, clock) {
    const { x, y, turn, sails } = lost;
    const k = clamp(lost.t / VL_SPLIT, 0, 1);
    const ease = 1 - (1 - k) ** 2.4;
    vlHalves(ctx, yardBoat(turn, sails), x, y, { turn, spin: lost.spin, power: 1.3, dip: 24 }, ease, clamp((1 - k) * 2, 0, 1));
    // 잠기는 자리의 거품
    const f = 66 * (0.75 + ease * 0.5);
    ctx.globalAlpha = Math.sin(Math.min(1, k * 1.5 + 0.12) * Math.PI) * 0.85;
    ctx.drawImage(vqLace(Math.floor(clock * 5)), x - f, y - f * 0.55, f * 2, f * 1.3);
    ctx.globalAlpha = 1;
    const fall = clamp(lost.t / VL_JUMP, 0, 1);
    const deck = vmPoint(turn, 0, ...VS_DECK.hero);
    const px = x + deck[0] * (1 - fall);
    const py = y + deck[1] * (1 - fall) + 14 * fall;
    if (fall < 1) { hero(px, py - Math.sin(fall * Math.PI) * 30); return; }
    // 널조각을 붙들고 떠 있다
    const bob = Math.sin(clock * 2) * 1.8;
    ctx.save();
    ctx.translate(px, py + 5 + bob);
    ctx.rotate(0.1 * Math.sin(clock * 1.3));
    ctx.scale(1.9, 1.9);
    ctx.drawImage(vqScrap(0), -22, -11, 44, 22);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(px - 40, py - 80 + bob, 80, 82);
    ctx.clip();
    hero(px, py + 9 + bob);
    ctx.restore();
    water.wadeRing(px, py + 3 + bob, 27, 0.9);
  }

  return {
    begin, draw,
    reset() { lost = null; },
    update(dt) { if (lost) lost.t += dt; },
    get on() { return Boolean(lost); },
  };
}
