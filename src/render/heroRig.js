// 몸짓을 짓는다(v0.39 오너 테스트 #15 "배를탈거면 배타는 모션 다른행동하면 다른액션이여야지").
// 팔을 뗀 몸 한 장(자리표의 act: r 달리기 · l 기울기 · x 움찔) 위에 두 팔을 손 놓을 자리로 돌려 얹고, 무기 · 노 · 밧줄을 쥐여 준다. 무엇을 할지는 heroAct.js가 정한다.
// 좌표는 heroFigure.js와 같다: 발밑 가운데가 원점, 키 60 남짓, 오른쪽을 본다. 장을 굽는 법은 art/figures/acts.py
import { clamp } from '../core/math.js';
import { penHaze, penShadow } from './pen.js';
import { CH_STAFF, chLook } from './heroLook.js';
import { HERO_SHEETS } from './heroSheetMap.js';
import { hsHas, hsPut } from './heroSheet.js';
import { HF_FLAME, HF_HAMMER, HF_LIFT, HF_TIP, hfCog, hfGlint, hfThread, hfWorn } from './heroFigure.js';

export const HR_LEANS = Object.freeze([-1, -0.66, -0.33, 0, 0.33, 0.66, 1, 1.75]); // l0~l7의 기울기(acts.py LEANS와 같은 차례)
const HR_BENDS = 8; // 팔이 굽은 만큼 여덟 장
// 물건의 머리(등불 · 바늘 끝 · 망치)가 구운 그림에서 향한 쪽
const HR_HEAD = Object.freeze({ pio: Math.atan2(HF_FLAME.y, HF_FLAME.x), daol: Math.atan2(HF_TIP.y, HF_TIP.x), dodam: Math.atan2(HF_HAMMER.y, HF_HAMMER.x) });
export const hrReady = who => Boolean(HERO_SHEETS[who].act) && hsHas(who, 'act') && hsHas(who, 'play');
export const hrTurn = (who, a) => a - HR_HEAD[who]; // 물건의 머리가 a쪽을 보게 돌리는 각
// 몸 한 장의 자리표: 가까운 어깨 · 먼 어깨 · 등
export function hrBody(who, body) {
  const pin = HERO_SHEETS[who].act.pin[body];
  return { nx: pin[0], ny: pin[1], fx: pin[12], fy: pin[13], bx: pin[14], by: pin[15] };
}

// ── 팔 ── 어깨에서 손 놓을 자리까지의 거리에 가장 가까운 장을 골라 돌리고, 남는 만큼만 늘이거나 줄인다
const hrHands = new Map();
function hrHandsOf(who) {
  let list = hrHands.get(who);
  if (!list) {
    list = Array.from({ length: HR_BENDS }, (_, i) => { const [x, y] = HERO_SHEETS[who].act.pin[`n${i}`]; return [x, y, Math.hypot(x, y)]; });
    hrHands.set(who, list);
  }
  return list;
}
export const hrReach = who => hrHandsOf(who)[0][2]; // 팔을 쭉 폈을 때의 길이
function hrArm(who, sx, sy, hand) {
  const dx = hand.x - sx;
  const dy = hand.y - sy;
  const d = Math.max(1, Math.hypot(dx, dy));
  const list = hrHandsOf(who);
  let k = 0;
  for (let i = 1; i < list.length; i++) if (Math.abs(list[i][2] - d) < Math.abs(list[k][2] - d)) k = i;
  const [hx, hy, len] = list[k];
  const side = hand.side < 0 ? -1 : 1; // 1 = 팔꿈치가 뒤 · 아래, -1 = 앞 · 위
  const s = clamp(d / len, 0.86, 1.14);
  return { k, side, s, sx, sy, a: Math.atan2(dy, dx) - Math.atan2(hy, hx * side), x: sx + (dx / d) * len * s, y: sy + (dy / d) * len * s };
}
function hrPutArm(g, who, layer, arm, tag) {
  const name = `${layer}${arm.k}`;
  g.save();
  g.translate(arm.sx, arm.sy);
  g.rotate(arm.a);
  g.scale(arm.s * arm.side, arm.s);
  if (!tag || !hsPut(g, who, 'act', `${name}+${tag}`)) hsPut(g, who, 'act', name); // 소매가 바뀌는 옷은 팔을 통째로 갈아 끼운다
  g.restore();
}

// ── 손에 든 것 ──
function hrWeapon(g, who, L, x, y, turn, f, glow) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  const el = L.el ? L.el.glow : null;
  if (who === 'pio') {
    const s = CH_STAFF[L.staff - 1];
    g.save();
    g.translate(0, (1 - s) * HF_LIFT * 0.4);
    g.scale(s, s);
    hfCog(g, who, L.gear, f, true);
    hsPut(g, who, 'play', `staff${L.staffEvo ? 'e' : ''}${L.elAt}`);
    penHaze(g, HF_FLAME.x, HF_FLAME.y, (L.el ? 25 : 20) * (1 + 0.7 * glow), el || '#ffb03c', Math.min(1, (L.staffEvo ? 0.75 : L.el ? 0.65 : 0.45) + 0.5 * glow));
    if (glow > 0.05) penHaze(g, HF_FLAME.x, HF_FLAME.y, 11 + 9 * glow, '#fffbe0', Math.min(1, glow));
    hfGlint(g, L.gear, HF_FLAME.x + 6, HF_FLAME.y - 7, f);
    g.restore();
  } else {
    hfCog(g, who, L.gear, f, true);
    hsPut(g, who, 'play', `staff${L.elAt}`);
    const tip = who === 'daol' ? HF_TIP : HF_HAMMER;
    penHaze(g, tip.x, tip.y, (who === 'daol' ? (L.el ? 14 : 10) : 13) * (1 + 0.8 * glow), el || (who === 'daol' ? '#bfe8ff' : '#ff8a2e'), Math.min(1, (who === 'daol' ? 0.7 : 0.3) + 0.5 * glow));
    hfGlint(g, L.gear, tip.x + (who === 'daol' ? 0 : 6), tip.y + (who === 'daol' ? 3 : -6), f);
  }
  g.restore();
}
// 노: 손잡이 끝(h)에서 뱃고물의 놋좆(s)을 지나 물속의 넓은 날까지. dip = 날이 물을 미는 만큼(0~1)
const HR_INK = '#190d0a';
function hrOar(g, o) {
  const dx = o.sx - o.hx;
  const dy = o.sy - o.hy;
  const d = Math.hypot(dx, dy) || 1;
  const x = dx / d;
  const y = dy / d;
  const at = t => [o.sx + x * t, o.sy + y * t];
  const line = (from, to, width, color) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(from[0], from[1]);
    g.lineTo(to[0], to[1]);
    g.stroke();
  };
  const top = [o.hx - x * 7, o.hy - y * 7];
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // 물에 잠긴 날: 물빛에 묻혀 옅다
  const blade = grow => {
    g.beginPath();
    for (const [t, w] of [[8, 1.4], [13, 4.3], [29, 5], [34, 2.6]]) g.lineTo(at(t + (t > 20 ? grow : -grow))[0] - y * (w + grow), at(t + (t > 20 ? grow : -grow))[1] + x * (w + grow));
    for (const [t, w] of [[34, 2.6], [29, 5], [13, 4.3], [8, 1.4]]) g.lineTo(at(t + (t > 20 ? grow : -grow))[0] + y * (w + grow), at(t + (t > 20 ? grow : -grow))[1] - x * (w + grow));
    g.closePath();
  };
  g.globalAlpha = 0.82;
  g.fillStyle = HR_INK;
  blade(1.3);
  g.fill();
  g.fillStyle = '#b06a34';
  blade(0);
  g.fill();
  line(at(13), at(31), 1.3, '#e6ac68');
  // 물을 미는 날 둘레의 거품
  g.globalAlpha = 0.35 + 0.5 * o.dip;
  g.strokeStyle = '#dff6ff';
  g.lineWidth = 1.5;
  const [wx, wy] = at(18);
  g.beginPath();
  g.ellipse(wx, wy, 8 + 5 * o.dip, 3.4 + 2 * o.dip, 0, 0, Math.PI * 2);
  g.stroke();
  g.globalAlpha = 1;
  line(top, at(11), 4.8, HR_INK);
  line(top, at(11), 3, '#8a4e24');
  line([top[0] - y * 0.5, top[1] + x * 0.5], [at(9)[0] - y * 0.5, at(9)[1] + x * 0.5], 1, '#dca05c');
  line([o.hx - x * 5, o.hy - y * 5], [o.hx + x * 6, o.hy + y * 6], 3.2, '#3f6ea8'); // 손잡이 감개
  g.fillStyle = HR_INK; // 놋좆
  g.beginPath();
  g.arc(o.sx, o.sy, 3, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#e9ab38';
  g.beginPath();
  g.arc(o.sx, o.sy, 1.7, 0, Math.PI * 2);
  g.fill();
  g.restore();
}
// 사람을 끌어올리는 밧줄: 손에서 그 사람까지 축 늘어진다(slack 0 = 팽팽)
function hrRope(g, x, y, rope) {
  const mx = (x + rope.x) / 2;
  const my = (y + rope.y) / 2 + 12 * rope.slack;
  g.save();
  g.lineCap = 'round';
  for (const [w, color] of [[4.2, HR_INK], [2.4, '#e8c98c']]) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(mx, my, rope.x, rope.y);
    g.stroke();
  }
  g.restore();
}

// 몸짓 한 장. P = { body, near, far(손 놓을 자리 { x, y, side }), at 'hand' | 'back'(무기), turn(무기를 돌린 각), glow, oar, rope, shade, guard }
export function hrDraw(g, who, P, look, f) {
  const L = chLook(look);
  const pin = HERO_SHEETS[who].act.pin[P.body];
  const near = hrArm(who, pin[0], pin[1], P.near);
  const far = hrArm(who, pin[12], pin[13], P.far);
  const tag = who === 'dodam' && L.armor ? 'A' : who !== 'pio' && L.gear.coat ? 'V' : null;
  const extra = [who === 'pio' && L.cape ? 'C' : tag === 'A' ? 'A' : L.gear.coat && 'V', L.gear.boots && 'B', P.guard && who !== 'dodam' && 'G'];
  if (P.shade) penShadow(g, 16, 4.6, 0.42);
  if (P.oar && P.oar.behind) hrOar(g, P.oar);
  if (who === 'daol' && L.halo) {
    penHaze(g, pin[3], pin[4], 25, '#aebcff', 0.6);
    g.save();
    g.translate(pin[3], pin[4]);
    hsPut(g, who, 'play', 'halo');
    g.restore();
  }
  if (P.at === 'back') hrWeapon(g, who, L, pin[14], pin[15], P.turn, f, P.glow);
  hrPutArm(g, who, 'f', far, tag);
  if (who === 'daol') hfThread(g, L.el, 0, false);
  hsPut(g, who, 'act', P.body);
  for (const over of extra) if (over) hsPut(g, who, 'act', `${P.body}+${over}`);
  if (who === 'daol') hfThread(g, L.el, 0, true);
  hfWorn(g, who, L.gear, pin, f, true);
  if (P.oar && !P.oar.behind) hrOar(g, P.oar);
  if (P.rope) hrRope(g, near.x, near.y, P.rope);
  if (P.at !== 'back') hrWeapon(g, who, L, near.x, near.y, P.turn, f, P.glow);
  hrPutArm(g, who, 'n', near, tag);
  if (who === 'pio' && L.star > 0) {
    const k = L.starEvo ? 1.3 : 0.86 + L.star * 0.07;
    penHaze(g, pin[3], pin[4], 12 * k, '#ffd75a', L.starEvo ? 0.7 : 0.4);
    g.save();
    g.translate(pin[3], pin[4]);
    g.rotate(-0.12);
    g.scale(k, k);
    hsPut(g, who, 'play', L.starEvo ? 'stare' : 'star');
    g.restore();
  }
}
