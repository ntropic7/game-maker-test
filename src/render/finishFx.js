// v0.36 대장간 ★5 필살(core/finisher.js): 거대한 흑금 무기가 하늘에서 떨어져 떼 한가운데에 꽂힌다.
// 오너 테스트 #13 "무기자체에대한 성능 외형 이펙트등도 무기강화 등을 통해 바꿀수 있게끔" → 다 벼린 무기만의 한 방.
// 떨어지는 것은 카드 · 가방 · 대장간과 같은 그림(kitIcon.js kiCanvas의 흑금)이다: 내가 벼린 그것이 그대로 커져서 떨어진다.
// 땅에 닿기 전에는 그림자가 커지며 빛 테가 좁아 들어 어디에 떨어질지 보인다. 꽂힌 뒤 잠깐 서 있다가 금빛 가루로 흩어진다.
import { TAU, clamp, easeInCubic } from '../core/math.js';
import { avTrail } from './armoryVfx.js';
import { kiCanvas } from './kitIcon.js';
import { vxPalette } from './vfxArt.js';

const GF_PX = 384; // 굽는 크기(폰 2.6배 화면에서 230쯤으로 보인다)
// 아이콘은 비스듬히 놓여 있다: 날 · 총구 · 부리가 아래를 보게 돌리는 각. spin = 돌며 떨어지는 것
const GF_TURN = Object.freeze({
  swatter: 2.36, snipe: 2.29, firefly: 2.27, needle: 2.36, split: 2.36, scatter: 2.36, kite: 2.27, spray: 1.92, meteor: 0.78, cart: 0.4,
  gatling: 2.36, grenade: 2.36, scissors: 2.36, ballista: 2.36, spikes: Math.PI,
});
const GF_SPIN = Object.freeze(['ringshot', 'boomerang', 'hoop', 'pong', 'coil', 'lasso', 'blaze']);
const gfArt = weapon => kiCanvas(weapon, null, GF_PX, true, 2);
export const gfWarm = weapon => { gfArt(weapon); };

// 떨어질 자리: 어두운 바닥이 커지고 금빛 테가 좁아 든다. k = 떨어지는 진행도 0~1
export function gfMark(g, x, y, r, k, color) {
  const P = vxPalette(color);
  g.save();
  g.translate(x, y);
  g.scale(1, 0.72);
  g.fillStyle = `rgba(10,6,20,${0.2 + 0.36 * k})`;
  g.beginPath();
  g.arc(0, 0, r * (0.34 + 0.5 * k), 0, TAU);
  g.fill();
  for (const [wide, tone, q] of [[9, P[0], 0.55], [5, P[3], 1], [1.8, '#ffffff', 0.9]]) { // 또렷한 금빛 테(적의 붉은 경고와 헷갈리지 않게)
    g.globalAlpha = q * Math.min(1, k * 3);
    g.strokeStyle = tone;
    g.lineWidth = wide;
    g.beginPath();
    g.arc(0, 0, r * (1.45 - 0.5 * k), 0, TAU);
    g.stroke();
  }
  g.restore();
}

// 무기 한 자루. fall = 떨어지는 진행도(1이면 닿았다), gone = 닿은 뒤 흐른 시간, stay = 꽂혀 있는 시간
export function gfDrop(g, weapon, x, y, r, fall, gone, stay, color, t, alpha = 1) {
  const art = gfArt(weapon);
  if (!art) return;
  const size = r * 1.72;
  const ground = y + r * 0.2;
  const high = 520 * (1 - easeInCubic(fall));
  const spin = GF_SPIN.includes(weapon);
  const hop = gone > 0 && gone < 0.13 ? 1 - gone / 0.13 : 0; // 닿는 순간 눌렸다 펴진다
  const end = clamp((gone - stay * 0.62) / (stay * 0.38), 0, 1);
  const a = (GF_TURN[weapon] || 0) + (spin ? (gone > 0 ? 0.3 : t * 9) : 0) + (gone > 0 && gone < 0.24 ? Math.sin(gone * 70) * 0.03 * (1 - gone / 0.24) : 0);
  const cy = ground - high - size * 0.42 * (1 - 0.14 * hop);
  if (fall < 1 || gone < 0.16) avTrail(g, x, cy, Math.PI / 2, 420, size * 0.3, t, color, alpha * 0.85 * (fall < 1 ? Math.min(1, fall * 2.6) : 1 - gone / 0.16)); // 하늘에서 내려온 빛줄기
  g.save();
  g.globalAlpha = alpha * Math.min(1, fall * 5) * (1 - end);
  g.translate(x, cy - end * 14);
  g.scale(1 + 0.12 * hop + 0.06 * end, 1 - 0.16 * hop + 0.06 * end);
  g.rotate(a);
  g.drawImage(art, -size / 2, -size / 2, size, size);
  if (gone > 0 && gone < 0.1) { // 닿는 두 프레임은 하얗게
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = alpha * (1 - gone / 0.1);
    g.drawImage(art, -size / 2, -size / 2, size, size);
  }
  g.restore();
}

// 꽂힌 자리에서 사방으로 튀는 금 조각의 자리(입자로 뿌린다)
export const gfShardAt = (x, y, r, i, n) => { const a = (i / n) * TAU + 0.3; const d = r * (0.25 + 0.2 * (i % 3)); return [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, a]; };
