// v0.31 도담만 드는 무기와 그 진화의 모습(움직임 core/charTools.js, 놓는 자리 charFx.js): 모루 → 초가집, 수레 → 기관차.
// 규칙은 castArt.js와 같다: 먹선 없이 하얀 속 → 색 테 → 번짐. color = 'light' 또는 속성 색.
import { TAU, clamp } from '../core/math.js';
import { trainAt } from '../core/charTools.js';
import { chBake, chCut } from './charArt.js';
import { liBody, liDisc, liPut, liRgba, liTail } from './lightArt.js';
import { penHash } from './pen.js';
import { lyHalo } from './toolLight.js';
import { vxPalette } from './vfxArt.js';

// ── 모루 ── 왼쪽에 뿔이 달린 쇳덩이. (x, y) = 바닥에 닿는 자리
const buAnvilBody = color => liBody(`bu-anvil|${color}`, 150, 110, 1.5, vxPalette(color), c => {
  c.beginPath();
  c.moveTo(-62, -30);
  c.quadraticCurveTo(-40, -40, -26, -40);
  c.lineTo(52, -40);
  c.lineTo(56, -14);
  c.lineTo(34, -12);
  c.quadraticCurveTo(18, -6, 18, 8);
  c.quadraticCurveTo(20, 18, 38, 22);
  c.lineTo(40, 38);
  c.lineTo(-40, 38);
  c.lineTo(-38, 22);
  c.quadraticCurveTo(-20, 18, -18, 8);
  c.quadraticCurveTo(-18, -4, -30, -10);
  c.quadraticCurveTo(-52, -16, -62, -30);
  c.closePath();
  c.fill();
  chCut(c, 3);
  c.beginPath();
  c.moveTo(-28, -29);
  c.lineTo(46, -29);
  c.moveTo(-28, 28);
  c.lineTo(28, 28);
  c.stroke();
  c.beginPath();
  c.arc(42, -35, 2.6, 0, TAU);
  c.fill();
}, { rim: 7, glow: 11 });
export function buAnvil(g, x, y, r, h, color = 'light', alpha = 1, squash = 0) {
  if (alpha <= 0.02) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  const s = r / 54;
  g.globalAlpha = was * alpha;
  if (h > 8) { // 떨어지는 동안 뒤로 끌리는 빛
    g.save();
    g.translate(x, y - h - 20 * s);
    g.rotate(Math.PI / 2);
    liTail(g, 130 * s, 32 * s, liRgba(P[3], 0.5), P[2]);
    g.restore();
  }
  g.save();
  g.translate(x, y - h + 8 * s);
  g.scale(s * (1 + squash * 0.24), s * (1 - squash * 0.26));
  g.drawImage(buAnvilBody(color), -75, -93, 150, 110);
  g.restore();
  g.globalAlpha = was;
}

// ── 초가집 ── 둥근 이엉지붕 · 새끼줄 · 창호문. (x, y) = 바닥 가운데. 240×200
const buHouseBody = color => liBody(`bu-house|${color}`, 270, 220, 1.3, vxPalette(color), c => {
  // 벽
  c.beginPath();
  c.roundRect(-82, 6, 164, 78, 6);
  c.fill();
  // 지붕: 둥글게 덮이고 처마 끝이 들쭉날쭉하다
  c.beginPath();
  c.moveTo(-118, 20);
  c.bezierCurveTo(-116, -26, -74, -78, 0, -80);
  c.bezierCurveTo(74, -78, 116, -26, 118, 20);
  for (let i = 0; i < 14; i++) {
    const x0 = 118 - i * 16.86;
    c.quadraticCurveTo(x0 - 5, 30 + (i % 3) * 3, x0 - 16.86, 21 + ((i * 5) % 4));
  }
  c.closePath();
  c.fill();
  // 용마루
  c.beginPath();
  c.roundRect(-46, -90, 92, 17, 8);
  c.fill();
  // 댓돌
  c.beginPath();
  c.roundRect(-96, 80, 192, 12, 5);
  c.fill();
  chCut(c, 3);
  // 새끼줄: 가로 셋 · 비스듬한 세로 다섯
  c.beginPath();
  for (const [w, y] of [[62, -56], [90, -32], [108, -6]]) {
    c.moveTo(-w, y + 10);
    c.quadraticCurveTo(0, y - 10, w, y + 10);
  }
  for (const x of [-62, -31, 0, 31, 62]) {
    c.moveTo(x * 0.62, -74);
    c.quadraticCurveTo(x * 1.1, -34, x * 1.5, 16);
  }
  c.stroke();
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(-108, 24);
  c.quadraticCurveTo(0, 38, 108, 24);
  c.stroke();
  // 문과 창
  c.lineWidth = 3.2;
  c.beginPath();
  c.roundRect(-22, 38, 44, 42, 3);
  c.moveTo(0, 38);
  c.lineTo(0, 80);
  for (const y of [50, 62]) { c.moveTo(-22, y); c.lineTo(22, y); }
  for (const x of [-11, 11]) { c.moveTo(x, 38); c.lineTo(x, 80); }
  c.roundRect(-66, 44, 26, 22, 3);
  c.moveTo(-53, 44);
  c.lineTo(-53, 66);
  c.moveTo(-66, 55);
  c.lineTo(-40, 55);
  c.roundRect(40, 44, 26, 22, 3);
  c.moveTo(53, 44);
  c.lineTo(53, 66);
  c.moveTo(40, 55);
  c.lineTo(66, 55);
  c.stroke();
}, { rim: 8, glow: 15 });
export function buHouse(g, x, y, r, h, color, alpha = 1, squash = 0) {
  if (alpha <= 0.02) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  const s = r / 122;
  g.globalAlpha = was * alpha;
  lyHalo(g, x, y - h - 50 * s, r * 1.35, P[2], 0.45);
  if (h > 20) {
    for (const off of [-0.62, 0, 0.62]) {
      g.save();
      g.translate(x + off * r, y - h - 90 * s);
      g.rotate(Math.PI / 2);
      liTail(g, (off ? 170 : 260) * s, 13 * s, liRgba(P[4], 0.85), P[2]);
      g.restore();
    }
  }
  g.save();
  g.translate(x, y - h + 16 * s);
  g.scale(s * (1 + squash * 0.2), s * (1 - squash * 0.24));
  g.drawImage(buHouseBody(color), -135, -202, 270, 220);
  g.restore();
  g.globalAlpha = was;
}
// 떨어질 자리의 그늘(내 공격이라 빨강을 쓰지 않는다): k = 0 → 1로 짙어진다
export function buShade(g, x, y, r, k) {
  g.fillStyle = `rgba(6,8,18,${0.1 + 0.32 * k})`;
  g.beginPath();
  g.ellipse(x, y, r * (0.42 + 0.5 * k), r * (0.42 + 0.5 * k) * 0.55, 0, 0, TAU);
  g.fill();
}

// ── 수레 ── 오른쪽으로 구른다. 짐칸 · 손잡이, 바퀴는 따로 돌린다. (x, y) = 바퀴가 닿는 자리
const buCartBody = color => liBody(`bu-cart|${color}`, 170, 146, 1.5, vxPalette(color), c => {
  c.beginPath();
  c.moveTo(-34, -32);
  c.lineTo(66, -36);
  c.lineTo(58, 6);
  c.lineTo(-26, 6);
  c.closePath();
  c.fill();
  c.beginPath();
  c.moveTo(-26, 0);
  c.lineTo(-76, -10);
  c.lineTo(-77, -3);
  c.lineTo(-26, 9);
  c.closePath();
  c.fill();
  // 짐: 돌 셋
  for (const [x, y, r] of [[-8, -38, 14], [18, -43, 17], [44, -40, 13]]) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }
  chCut(c, 3);
  c.beginPath();
  c.moveTo(-32, -21);
  c.lineTo(64, -24);
  c.moveTo(-29, -8);
  c.lineTo(61, -10);
  c.moveTo(-34, -33);
  c.lineTo(66, -37);
  c.stroke();
}, { rim: 5.5, glow: 10 });
const buWheelBody = color => liBody(`bu-wheel|${color}`, 74, 74, 1.7, vxPalette(color), c => {
  c.lineWidth = 7;
  c.beginPath();
  c.arc(0, 0, 25, 0, TAU);
  c.stroke();
  c.lineWidth = 4.4;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    c.beginPath();
    c.moveTo(Math.cos(a) * 25, Math.sin(a) * 25);
    c.lineTo(-Math.cos(a) * 25, -Math.sin(a) * 25);
    c.stroke();
  }
  c.beginPath();
  c.arc(0, 0, 7.6, 0, TAU);
  c.fill();
}, { rim: 3.4, glow: 7 });
export function buCart(g, x, y, r, a, t, color = 'light', alpha = 1) {
  if (alpha <= 0.02) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  const s = r / 40;
  const dir = Math.cos(a) < 0 ? -1 : 1;
  g.globalAlpha = was * alpha;
  lyHalo(g, x, y - 26 * s, 62 * s, P[2], 0.34);
  g.save();
  g.translate(x, y - Math.abs(Math.sin(t * 17)) * 2.6 * s);
  g.scale(dir * s, s);
  g.rotate(clamp(Math.sin(a) * 0.34 * dir, -0.34, 0.34) + Math.sin(t * 17) * 0.03);
  g.drawImage(buCartBody(color), -85, -101, 170, 146);
  g.restore();
  liPut(g, buWheelBody(color), x + 14 * dir * s, y - 14 * s, 74 * s, 74 * s, t * 11 * dir);
  g.globalAlpha = was;
}

// ── 기관차 ── 위에서 비스듬히 본 모양이라 어느 쪽으로 굽은 철길이든 그대로 따라간다. 오른쪽이 앞
// 두께: 같은 모양을 아래에 색으로 한 장, 위에 하얗게 한 장
const buCarShape = (c, kind) => {
  if (kind === 'engine') {
    c.beginPath(); // 보일러
    c.roundRect(-14, -17, 46, 34, 15);
    c.fill();
    c.beginPath(); // 운전칸
    c.roundRect(-34, -21, 26, 42, 5);
    c.fill();
    c.beginPath(); // 배장기
    c.moveTo(26, -17);
    c.lineTo(43, 0);
    c.lineTo(26, 17);
    c.closePath();
    c.fill();
  } else {
    c.beginPath();
    c.roundRect(-21, -18, 42, 36, 6);
    c.fill();
  }
};
const buCarSide = (color, kind) => chBake(`car-side|${kind}|${color}`, 110, 70, 1.6, g => {
  const P = vxPalette(color);
  g.shadowColor = P[2];
  g.shadowBlur = 14;
  g.fillStyle = P[1];
  buCarShape(g, kind);
  g.shadowBlur = 0;
  g.fillStyle = liRgba(P[2], 0.55);
  buCarShape(g, kind);
});
const buCarTop = (color, kind) => liBody(`bu-car-${kind}|${color}`, 110, 70, 1.6, vxPalette(color), c => {
  buCarShape(c, kind);
  chCut(c, 2.8);
  c.beginPath();
  if (kind === 'engine') {
    c.roundRect(-30, -16, 17, 32, 3); // 지붕 테
    c.moveTo(-2, -15);
    c.lineTo(-2, 15);
    c.moveTo(6, -16);
    c.lineTo(6, 16);
  } else {
    c.roundRect(-16, -13, 32, 26, 4);
    c.moveTo(0, -13);
    c.lineTo(0, 13);
  }
  c.stroke();
}, { rim: 5, glow: 5 });
const buChimney = color => liBody(`bu-chimney|${color}`, 34, 40, 2, vxPalette(color), c => {
  c.beginPath();
  c.moveTo(-6, 12);
  c.lineTo(-9.5, -10);
  c.lineTo(9.5, -10);
  c.lineTo(6, 12);
  c.closePath();
  c.fill();
  c.beginPath();
  c.ellipse(0, -11, 11, 4.6, 0, 0, TAU);
  c.fill();
  chCut(c, 2);
  c.beginPath();
  c.ellipse(0, -11, 6, 2.2, 0, 0, TAU);
  c.fill();
}, { rim: 3, glow: 5 });
function buCar(g, x, y, a, s, kind, color, t, n) {
  const jog = Math.sin(t * 24 + n * 2.1) * 0.9;
  g.save();
  g.translate(x, y - 5 * s);
  g.rotate(a);
  g.drawImage(buCarSide(color, kind), -55 * s, -35 * s, 110 * s, 70 * s);
  g.restore();
  g.save();
  g.translate(x, y - 17 * s + jog);
  g.rotate(a);
  g.drawImage(buCarTop(color, kind), -55 * s, -35 * s, 110 * s, 70 * s);
  g.restore();
}
const buSpot = { x: 0, y: 0, a: 0 };
// it = { path, long, s }(core trainAt과 같은 자리). 뒤 칸부터 그려 앞 칸이 위에 온다
export function buTrain(g, it, cars, gap, r, t, color, alpha = 1) {
  if (alpha <= 0.02) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  const s = r / 30;
  for (let i = cars - 1; i >= 0; i--) {
    const at = it.s - i * gap;
    if (at < -10 || at > it.long + 10) continue;
    const spot = trainAt(it, at, buSpot);
    const { x, y, a } = spot;
    g.globalAlpha = was * alpha * clamp((at + 10) / 40, 0, 1) * clamp((it.long + 10 - at) / 40, 0, 1);
    if (!i) { // 앞을 비추는 불빛
      g.save();
      g.translate(x, y - 12 * s);
      g.rotate(a);
      const beam = g.createLinearGradient(30 * s, 0, 190 * s, 0);
      beam.addColorStop(0, liRgba(P[4], 0.66));
      beam.addColorStop(1, liRgba(P[2], 0));
      g.fillStyle = beam;
      g.beginPath();
      g.moveTo(32 * s, -7 * s);
      g.lineTo(190 * s, -46 * s);
      g.lineTo(190 * s, 46 * s);
      g.lineTo(32 * s, 7 * s);
      g.fill();
      g.restore();
    }
    buCar(g, x, y, a, s, i ? 'wagon' : 'engine', color, t, i);
    if (!i) {
      const cx = x + Math.cos(a) * 14 * s;
      const cy = y + Math.sin(a) * 14 * s - 34 * s;
      liPut(g, buChimney(color), cx, cy, 34 * s, 40 * s);
      lyHalo(g, x + Math.cos(a) * 42 * s, y - 14 * s + Math.sin(a) * 42 * s, 26 * s, '#ffffff', 0.95);
    } else if (i > 1) lyHalo(g, x, y - 18 * s, 22 * s, P[3], 0.55);
  }
  g.globalAlpha = was;
}
// 철길: 침목과 두 줄. shown = 놓인 길이(앞에서부터), gone = 지나간 뒤 사라진 길이
export function buRails(g, it, shown, gone, color, alpha = 1) {
  if (alpha <= 0.02 || shown <= gone) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  g.save();
  g.lineCap = 'round';
  const step = 23;
  g.strokeStyle = liRgba(P[2], 0.62);
  g.lineWidth = 7;
  g.globalAlpha = was * alpha;
  g.beginPath();
  for (let s = Math.ceil(gone / step) * step; s < Math.min(shown, it.long); s += step) { // 침목
    const { x, y, a } = trainAt(it, s, buSpot);
    g.moveTo(x - Math.sin(a) * 22, y + Math.cos(a) * 22);
    g.lineTo(x + Math.sin(a) * 22, y - Math.cos(a) * 22);
  }
  g.stroke();
  for (const [w, tone, q] of [[8, P[2], 0.36], [3.6, '#ffffff', 0.95]]) {
    g.globalAlpha = was * alpha * q;
    g.strokeStyle = tone;
    g.lineWidth = w;
    g.beginPath();
    for (const side of [-13, 13]) {
      let first = true;
      for (let s = gone; s < Math.min(shown, it.long) + 9; s += 10) {
        const { x, y, a } = trainAt(it, Math.min(s, shown, it.long), buSpot);
        const px = x - Math.sin(a) * side;
        const py = y + Math.cos(a) * side;
        if (first) g.moveTo(px, py); else g.lineTo(px, py);
        first = false;
      }
    }
    g.stroke();
  }
  g.restore();
  g.globalAlpha = was;
}
// 굴뚝에서 나와 뒤로 흐르는 연기 한 덩이. k = 0 → 1
const buPuffBody = color => chBake(`puff|${color}`, 80, 80, 1.4, g => {
  const P = vxPalette(color);
  for (let i = 0; i < 7; i++) {
    const a = penHash(i, 71) * TAU;
    const d = penHash(i, 73) * 15;
    liDisc(g, Math.cos(a) * d, Math.sin(a) * d, 17 + penHash(i, 75) * 8, [[0, liRgba('#ffffff', 0.7)], [0.6, liRgba(P[4], 0.4)], [1, liRgba(P[3], 0)]]);
  }
});
export function buPuff(g, x, y, k, color) {
  if (k <= 0 || k >= 1) return;
  const was = g.globalAlpha;
  const s = 22 + 46 * k;
  g.globalAlpha = was * 0.8 * (1 - k) * Math.min(1, k * 8);
  g.drawImage(buPuffBody(color), x - s / 2, y - s / 2, s, s);
  g.globalAlpha = was;
}

const BU_BODIES = Object.freeze({
  anvil: [buHouseBody], cart: [c => buCarSide(c, 'engine'), c => buCarSide(c, 'wagon'), c => buCarTop(c, 'engine'), c => buCarTop(c, 'wagon'), buChimney, buPuffBody],
});
const BU_BARE = Object.freeze({ anvil: [buAnvilBody], cart: [buCartBody, buWheelBody] });
const buReady = new Set();
export function buWarm(weapon, color) {
  const list = (color === 'light' ? BU_BARE : BU_BODIES)[weapon] || [];
  for (let i = 0; i < list.length; i++) {
    const key = `${weapon}|${color}|${i}`;
    if (buReady.has(key)) continue;
    buReady.add(key);
    list[i](color);
    return true;
  }
  return false;
}
