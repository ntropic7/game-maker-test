// 갯마을 바다의 몹 그림: 농게(해적선에 탄 선원) · 문어(주꾸미 떼) · 해파리. 날치는 fishArt.js, 해적선은 voyageFx.js가 그린다.
// mobArt.js의 몹과 같은 재료로 그린다(굵은 먹선 · 두 톤 명암 · 제 색 테). 원점은 발밑 가운데이고 오른쪽을 본다. f는 0~8, 자세는 하나뿐이다.
import { TAU } from '../core/math.js';
import { penFigure, penPart, penBlob, penLimb, penOnly, penSide, penDot, penFill, penShadow, penSpike } from './pen.js';

const SB_BONE = Object.freeze(['#c08a3c', '#f2d48a', '#fff6d6']);
const SB_SIDES = Object.freeze([-1, 1]);
const sbPhase = f => (f / 8) * TAU;
const sbMix = (a, b, k) => a + (b - a) * k;

// ───────────── 농게: 제 몸만 한 흰 집게를 흔들며 옆걸음으로 온다. 자세 0 ─────────────
const SB_CRAB = Object.freeze({ shell: '#c25a55', shade: '#6a2742', light: '#f39a7c', leg: '#a24654', claw: '#ffe6bd', clawShade: '#d08c5c', clawLight: '#fffbe6', halo: '#a05a62' });
const sbCrabBob = f => -Math.abs(Math.sin(sbPhase(f))) * 1.5;
// 집게 하나(원점 = 손목, +x로 뻗는다). open = 벌린 각
function sbClaw(g, s, open, P) {
  g.save();
  g.scale(s, s);
  penPart(g, P.claw, p => { p.moveTo(-3, 3); p.quadraticCurveTo(1, 9.4, 11, 8); p.quadraticCurveTo(17.4, 6.6, 21.4, 1.8); p.quadraticCurveTo(15, 3.6, 11.4, 2.4); p.lineTo(9.6, 0.6); p.lineTo(4, -1); p.closePath(); }, { shade: P.clawShade, light: P.clawLight, sx: 1.4, sy: 1.8, lx: 0.8, ly: 1.1, line: 0.8 });
  g.save();
  g.translate(4, -2);
  g.rotate(-open);
  penPart(g, P.claw, p => { p.moveTo(-6, 3); p.quadraticCurveTo(-3.4, -8.4, 7, -7.6); p.quadraticCurveTo(15.4, -6.6, 18, 2.4); p.quadraticCurveTo(12.6, -0.8, 9, 0.2); p.lineTo(6.4, 2.2); p.lineTo(1, 4); p.closePath(); }, { shade: P.clawShade, light: P.clawLight, sx: 1.4, sy: 2, lx: 0.9, ly: 1.2, line: 0.8 });
  g.restore();
  g.restore();
}
export function mbDrawCrab(g, pose, f) {
  const P = SB_CRAB;
  const ph = sbPhase(f);
  const up = sbCrabBob(f);
  penShadow(g, 15, 3.8, 0.38);
  penFigure(g, () => {
    // 다리 셋씩: 번갈아 디딘다
    for (const s of SB_SIDES) for (let i = 0; i < 3; i++) {
      const step = Math.sin(ph + i * 2.1 + (s > 0 ? 0 : 1.2));
      const lift = Math.max(0, Math.cos(ph + i * 2.1 + (s > 0 ? 0 : 1.2))) * 2.6;
      const fx = s * (10.6 + i * 4.4) + step * 2.2;
      penLimb(g, P.leg, 2.4, p => { p.moveTo(s * 7, -9 + up); p.quadraticCurveTo(s * (13 + i * 3.4), -16.4 + i * 3.2 + up, fx, -0.8 - lift); }, { inner: 0.6 });
    }
    // 작은 집게(왼쪽)
    penLimb(g, P.leg, 2.8, p => { p.moveTo(-8, -11 + up); p.quadraticCurveTo(-15, -12 + up, -15.4, -17 + up); }, { inner: 0.6 });
    g.save();
    g.translate(-15.2, -18.4 + up);
    g.scale(-1, 1);
    g.rotate(-1.05 + Math.sin(ph) * 0.12);
    sbClaw(g, 0.46, 0.35, P);
    g.restore();
    // 눈자루
    for (const x of [-3.6, 4.8]) penLimb(g, P.shell, 2.5, p => { p.moveTo(x * 0.8, -17 + up); p.lineTo(x, -26 + up); }, { inner: 0.6, light: P.light });
    // 등딱지: 위가 넓고 양 끝이 뾰족하다
    penPart(g, P.shell, p => {
      p.moveTo(-14.6, -18.6 + up);
      p.quadraticCurveTo(-7, -21.6 + up, 0, -21.4 + up);
      p.quadraticCurveTo(7, -21.6 + up, 14.6, -18.6 + up);
      p.quadraticCurveTo(12.4, -8.4 + up, 6.4, -5 + up);
      p.quadraticCurveTo(0, -3.2 + up, -6.4, -5 + up);
      p.quadraticCurveTo(-12.4, -8.4 + up, -14.6, -18.6 + up);
      p.closePath();
    }, {
      shade: P.shade, light: P.light, sx: 2.6, sy: 3.4, lx: 1.4, ly: 2, line: 0.9,
      inside: c => { c.strokeStyle = 'rgba(80,24,48,0.6)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-8, -15.4 + up); c.quadraticCurveTo(-4, -12.4 + up, -2.6, -8.4 + up); c.moveTo(8, -15.4 + up); c.quadraticCurveTo(4, -12.4 + up, 2.6, -8.4 + up); c.stroke(); },
    });
    // 입: 어금니 둘
    penFill(g, '#3a1026', p => { p.ellipse(0, -8 + up, 4, 2, 0, 0, TAU); });
    for (const s of SB_SIDES) penSpike(g, s * 1.9, -9.2 + up, Math.PI / 2, 3.6, 1, 0, SB_BONE, { line: 0.4 });
    for (const x of [-3.6, 4.8]) penBlob(g, '#2a1020', x, -27.4 + up, 2.9, 2.9, 0, { line: 0.6 });
    // 큰 집게(오른쪽): 한 걸음에 한 번 들었다 내린다
    const wave = Math.sin(ph) * 0.24;
    penLimb(g, P.leg, 3.8, p => { p.moveTo(9, -10.4 + up); p.quadraticCurveTo(16.4, -7.6 + up, 17.6, -13.4 + up); }, { inner: 0.7, light: P.light });
    g.save();
    g.translate(17, -15 + up);
    g.rotate(-1.02 + wave);
    sbClaw(g, 1, 0.3 + Math.max(0, Math.sin(ph)) * 0.24, P);
    g.restore();
  }, 1.8, 0.9, P.halo);
}

// ───────────── 문어: 다리를 오므렸다 펴며 헤엄친다 ─────────────
const SB_OCTO = Object.freeze({ body: '#c4527e', shade: '#631f56', light: '#ff9cb4', sucker: '#ffd9cf', spot: '#8e2f68', mouth: '#2a0a2c', halo: '#a04c7c' });
const sbOctoHead = f => ({ ry: 14.4 + Math.sin(sbPhase(f)) * 0.6, rx: 13.4, y: -24 + Math.sin(sbPhase(f)) * 0.8 });
export const mbOctoEye = f => { const h = sbOctoHead(f); return [0, h.y + h.ry * 0.54]; };
export function mbDrawOcto(g, pose, f) {
  const P = SB_OCTO;
  const ph = sbPhase(f);
  const h = sbOctoHead(f);
  penShadow(g, 21, 5, 0.4);
  // 다리 하나: 뿌리 → 바깥으로 내려와 → 끝이 말린다
  const leg = (s, i, near) => {
    const w = Math.sin(ph + i * 1.7 + (s > 0 ? 0 : 0.9));
    const [kx, ky, fx, fy] = [[9, -13, 15, -1.4], [15, -13.4, 23, -4.4], [17.4, -17.4, 25, -12]][i];
    const lift = Math.max(0, w) * 2.4;
    const x = s * fx + w * 1.6;
    const y = fy - lift;
    penLimb(g, near ? P.body : P.shade, [6, 5.2, 4.4][i], p => {
      p.moveTo(s * (3 + i * 2.4), -11);
      p.quadraticCurveTo(s * kx, ky, x, y);
      p.quadraticCurveTo(x + s * 6.6, y + 1.6, x + s * 6, y - 4);
      p.quadraticCurveTo(x + s * 4.6, y - 6.4, x + s * 2.6, y - 4.2);
    }, { inner: 0.8, light: near ? P.light : undefined });
    if (near) penOnly(() => { for (const [k, r] of [[0.45, 1.25], [0.7, 1.1], [0.95, 0.9]]) penDot(g, P.sucker, sbMix(s * kx, x, k), sbMix(ky, y, k) + 2.2, r); });
  };
  penFigure(g, () => {
    for (const s of SB_SIDES) leg(s, 2, false);
    for (const s of SB_SIDES) leg(s, 1, true);
    // 둥근 머리: 살짝 뒤로 처진 주머니
    penPart(g, P.body, p => {
      p.moveTo(-8.4, h.y + h.ry * 0.96);
      p.quadraticCurveTo(-h.rx * 1.14, h.y + h.ry * 0.3, -h.rx, h.y - h.ry * 0.3);
      p.quadraticCurveTo(-h.rx * 0.8, h.y - h.ry * 1.06, 0, h.y - h.ry);
      p.quadraticCurveTo(h.rx * 0.8, h.y - h.ry * 1.06, h.rx, h.y - h.ry * 0.3);
      p.quadraticCurveTo(h.rx * 1.14, h.y + h.ry * 0.3, 8.4, h.y + h.ry * 0.96);
      p.quadraticCurveTo(0, h.y + h.ry * 1.24, -8.4, h.y + h.ry * 0.96);
      p.closePath();
    }, {
      shade: P.shade, light: P.light, sx: 3.4, sy: 3.6, lx: 1.8, ly: 2.4, line: 1,
      inside: c => { c.fillStyle = P.spot; c.globalAlpha = 0.7; for (const [x, y, r] of [[-6, -0.5, 2.6], [1, -0.72, 2], [7, -0.44, 2.4], [-1.4, -0.24, 1.6], [9.6, -0.06, 1.5]]) { c.beginPath(); c.ellipse(x, h.y + h.ry * y, r, r * 0.84, 0, 0, TAU); c.fill(); } c.globalAlpha = 1; },
    });
    for (const s of SB_SIDES) leg(s, 0, true);
    // 눈구멍과 찌푸린 눈두덩
    const ey = h.y + h.ry * 0.54;
    for (const s of SB_SIDES) penSide(g, s, () => {
      penFill(g, '#2c0a2a', p => { p.ellipse(5.2, ey, 4.4, 3.6, 0, 0, TAU); });
      penPart(g, P.body, p => { p.moveTo(0.6, ey - 0.6); p.quadraticCurveTo(5, ey - 7.4, 11, ey - 5); p.quadraticCurveTo(7, ey - 3.4, 0.6, ey - 0.6); p.closePath(); }, { light: P.light, lx: 0.6, ly: 1, line: 0.8 });
    });
    // 먹물 주둥이
    const my = h.y + h.ry * 0.98;
    const mr = 3;
    penBlob(g, P.light, 0, my, mr + 1.7, (mr + 1.7) * 0.86, 0, { shade: P.shade, sx: 1.2, sy: 1.6, line: 0.8 });
    penFill(g, P.mouth, p => { p.ellipse(0, my, mr, mr * 0.8, 0, 0, TAU); });
  }, 1.9, 0.9, P.halo);
}

// ───────────── 해파리: 갓을 폈다 오므리며 떠 있다 ─────────────
const SB_JELLY = Object.freeze({ bell: '#b56be0', shade: '#5f2c98', light: '#f2c4ff', rim: '#ffb0e6', limb: '#d490f2', organ: '#ff8ad0', halo: '#9a5ad0' });
export const mbJellyEye = f => [0, -29.4 + Math.sin(sbPhase(f)) * 1.6];
export function mbDrawJelly(g, pose, f) {
  const P = SB_JELLY;
  const ph = sbPhase(f);
  const beat = Math.sin(ph); // 1 = 갓을 폈다, -1 = 오므렸다
  const cy = -30 + beat * 1.6;
  const rx = 16.4 + beat * 1.8;
  const ry = 13.4 - beat * 1.4;
  penFigure(g, () => {
    // 촉수: 뒤엣것은 가늘고 어둡다
    for (const [x, len, w, k] of [[-10, 19, 2, 0], [10, 18, 2, 2], [-5, 24, 2.8, 1], [5, 23, 2.8, 3], [0, 26, 3.2, 4]]) {
      const sway = Math.sin(ph + k) * 3.2;
      penLimb(g, w > 2.4 ? P.limb : P.shade, w, p => { p.moveTo(x, cy + 5); p.bezierCurveTo(x + sway, cy + 5 + len * 0.4, x - sway, cy + 5 + len * 0.7, x + sway * 0.6, cy + 5 + len); }, { inner: 0.6, light: w > 2.4 ? P.light : undefined });
    }
    // 갓
    const bell = p => {
      p.moveTo(-rx, cy + 5);
      p.quadraticCurveTo(-rx * 1.04, cy - ry * 0.96, 0, cy - ry);
      p.quadraticCurveTo(rx * 1.04, cy - ry * 0.96, rx, cy + 5);
      for (let i = 0; i < 5; i++) { const x = rx - (i + 0.5) * (rx * 0.4); p.quadraticCurveTo(x, cy + 11, x - rx * 0.2, cy + 5.4); }
      p.closePath();
    };
    penPart(g, P.bell, bell, {
      shade: P.shade, light: P.light, sx: 3, sy: 3.4, lx: 1.7, ly: 2.2, line: 0.9,
      inside: c => {
        // 비쳐 보이는 속: 꽃잎 넷
        c.strokeStyle = P.organ;
        c.lineWidth = 2;
        c.globalAlpha = 0.85;
        for (const [x, y] of [[-6.4, -5.4], [6.4, -5.4], [0, -8.6]]) { c.beginPath(); c.ellipse(x, cy + y, 3.4, 2.4, 0, 0, TAU); c.stroke(); }
        c.globalAlpha = 1;
        c.strokeStyle = P.rim;
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(-rx, cy + 4.4);
        for (let i = 0; i < 5; i++) { const x = -rx + (i + 0.5) * (rx * 0.4); c.quadraticCurveTo(x, cy + 9.4, x + rx * 0.2, cy + 4.4); }
        c.stroke();
      },
    });
    penFill(g, '#3a145c', p => { p.ellipse(0, cy + 0.8, 9.6, 3.6, 0, 0, TAU); });
  }, 1.8, 0.9, P.halo);
}
