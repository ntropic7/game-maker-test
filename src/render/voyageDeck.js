// v0.35 내 배의 갑판: 주인공과 사람이 서는 자리, 돛대 끝, 노. 판(voyageFx.js)과 장비 카드(voyageCardArt.js)가 함께 쓴다.
import { TAU } from '../core/math.js';
import { PEN_INK } from './pen.js';
import { vmPoint } from './voyageMesh.js';

// 배 단계마다 hero [앞, 위] · 돛대 끝 [앞, 위] · 태운 사람의 자리 [옆, 앞, 위]
export const VO_DECK = Object.freeze([
  Object.freeze({ hero: [-4, 5], mast: null, seats: Object.freeze([[-7, -24, 6], [7, -26, 6], [-6, 16, 6], [6, 18, 6]]) }),
  Object.freeze({ hero: [-14, 8], mast: [14, 84], seats: Object.freeze([[-12, -34, 9], [11, -30, 9], [-13, -8, 9], [14, -12, 9], [0, -46, 11]]) }),
  Object.freeze({ hero: [-34, 46], mast: [34, 116], seats: Object.freeze([[-26, -56, 26], [25, -58, 26], [-27, -10, 26], [27, -12, 26], [-12, -2, 26], [13, 2, 26], [0, -60, 26], [-22, 12, 26]]) }),
  Object.freeze({ hero: [-36, 54], mast: [27, 120], seats: Object.freeze([[-13, -76, 20], [13, -76, 20], [0, -80, 20]]) }),
]);
// 노: [앞, 뱃전까지의 옆 거리, 길이]
const VO_OARS = Object.freeze([
  Object.freeze([[-2, 18, 28]]), null,
  Object.freeze([[-44, 30, 26], [-22, 32, 27], [0, 33, 27], [22, 33, 26], [42, 30, 24]]),
  Object.freeze([[-54, 37, 26], [-32, 40, 28], [-10, 40, 28], [12, 40, 28], [34, 38, 27], [54, 33, 24]]),
]);

// 노를 젓는다. push = 힘차게 젓는 만큼
export function voOars(ctx, stage, x, y, turn, push, clock) {
  const list = VO_OARS[stage];
  if (!list) return;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) for (let i = 0; i < list.length; i++) {
    const [f, s, len] = list[i];
    const beat = clock * (2.6 + push * 1.6) + i * 0.32;
    const swing = Math.sin(beat);
    const lift = Math.cos(beat) > 0 ? 5 : -1;
    const a = vmPoint(turn, side * (s - 5), f, 10);
    const b = vmPoint(turn, side * (s + len), f + swing * 15 - 4, lift);
    for (const [w, color] of [[4.6, PEN_INK], [2.4, '#b57a45']]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x + a[0], y + a[1]);
      ctx.lineTo(x + b[0], y + b[1]);
      ctx.stroke();
    }
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    ctx.fillStyle = PEN_INK;
    ctx.beginPath(); ctx.ellipse(x + b[0], y + b[1], 7.4, 4.2, ang, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d9a062';
    ctx.beginPath(); ctx.ellipse(x + b[0], y + b[1], 5.6, 2.6, ang, 0, TAU); ctx.fill();
    if (lift < 0) {
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = '#f2fdfd';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(x + b[0], y + b[1] + 2, 9, 4, 0, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}
