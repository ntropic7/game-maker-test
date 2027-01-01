// v0.32 단계마다 새로 나오는 몹 그림: 메뚜기(2단계) · 별벌레(3단계) · 박쥐(4단계) · 거미 알(왕거미, 3단계부터).
// mobArt.js의 몹과 같은 재료로 그린다(굵은 먹선 · 두 톤 명암 · 금빛 발톱 · 제 색 테). 멀리서도 갈리는 윤곽: 메뚜기 = 등보다 높이 솟은 뒷다리,
// 별벌레 = 등에 진 별, 박쥐 = 우산살 날개와 큰 귀, 알 = 실로 매단 주머니. 원점은 발밑 가운데, 오른쪽을 본다(박쥐는 앞모습). f는 0~8.
import { TAU } from '../core/math.js';
import { PEN_FOE, penFigure, penPart, penBlob, penLimb, penOnly, penSide, penDot, penLine, penFill, penShadow, penBall, penSpike, penGlow } from './pen.js';

const SM_BONE = Object.freeze(['#c08a3c', '#f2d48a', '#fff6d6']);
const SM_SIDES = Object.freeze([-1, 1]);
const smPhase = f => (f / 8) * TAU;

// ───────────── 메뚜기: 자세 0 앉기 · 1 웅크리기 · 2 뛰기 ─────────────
const SM_HOP = Object.freeze({ body: '#c6d448', shade: '#6f8020', light: '#f0f59a', belly: '#f3dc8e', leg: '#f08a34', legDark: '#9c4416', legLight: '#ffc27a', wing: '#a9e0c4', wingShade: '#5f9c86', halo: PEN_FOE });
const smHopRise = (pose, f) => (pose === 1 ? 4.6 : pose === 2 ? -3 : Math.max(0, Math.sin(smPhase(f))) * -0.9);
export const smHopperEye = (pose, f) => (pose === 2 ? [13.1, -24.6] : [15.8, -19.2 + smHopRise(pose, f)]);
function smHopperLeg(g, pose, near) {
  const P = SM_HOP;
  const [hx, hy, kx, ky, fx, fy] = pose === 2 ? [-3, -14, -15, -24, -33, -13] : pose === 1 ? [-1, -8.4, -17, -20, -13, -0.8] : [-1, -12.6, -14.4, -30, -17.4, -0.8];
  const d = near ? 0 : 1;
  const x = d * 4.4;
  const y = d * -2.2;
  // 종아리: 뒤에 톱니
  penLimb(g, near ? P.leg : P.legDark, 2.5, p => { p.moveTo(kx + x, ky + y); p.lineTo(fx + x, fy + y); }, { inner: 0.6 });
  const a = Math.atan2(fy - ky, fx - kx);
  if (near) for (const k of [0.35, 0.6, 0.84]) penSpike(g, kx + (fx - kx) * k, ky + (fy - ky) * k, a + 1.9, 4.6, 1.1, 0.4, SM_BONE, { line: 0.4 });
  penLimb(g, near ? P.leg : P.legDark, 2.3, p => { p.moveTo(fx + x, fy + y); p.lineTo(fx + x + (pose === 2 ? -5 : 5.4), fy + y + (pose === 2 ? 2.6 : 0.2)); }, { inner: 0.6 });
  // 굵은 허벅지
  const nx = -(ky - hy);
  const ny = kx - hx;
  const n = Math.hypot(nx, ny) || 1;
  const w = near ? 5 : 4;
  penPart(g, near ? P.leg : P.legDark, p => {
    p.moveTo(hx + x - (nx / n) * w * 0.7, hy + y - (ny / n) * w * 0.7);
    p.quadraticCurveTo((hx + kx) / 2 + x - (nx / n) * w * 1.5, (hy + ky) / 2 + y - (ny / n) * w * 1.5, kx + x, ky + y);
    p.quadraticCurveTo((hx + kx) / 2 + x + (nx / n) * w * 0.9, (hy + ky) / 2 + y + (ny / n) * w * 0.9, hx + x + (nx / n) * w * 0.7, hy + y + (ny / n) * w * 0.7);
    p.closePath();
  }, near ? { shade: P.legDark, light: P.legLight, sx: 1.8, sy: 2, lx: 1, ly: 1.2, line: 0.8, inside: c => { c.strokeStyle = 'rgba(80,28,8,0.55)'; c.lineWidth = 1.3; c.beginPath(); for (const k of [0.3, 0.5, 0.7]) { const mx = hx + (kx - hx) * k; const my = hy + (ky - hy) * k; c.moveTo(mx - (nx / n) * 6, my - (ny / n) * 6); c.lineTo(mx + (nx / n) * 3 + (kx - hx) * 0.1, my + (ny / n) * 3 + (ky - hy) * 0.1); } c.stroke(); } } : { line: 0.6 });
}
export function mbDrawHopper(g, pose, f) {
  const P = SM_HOP;
  const ph = smPhase(f);
  const up = smHopRise(pose, f);
  if (pose !== 2) penShadow(g, 17, 4, 0.38); // 뛰는 동안의 그림자는 땅에 따로 그린다(nightBeasts)
  penFigure(g, () => {
    smHopperLeg(g, pose, false);
    g.save();
    g.translate(0, up);
    if (pose === 2) g.rotate(-0.16);
    // 앞다리 둘
    for (const [x, k] of [[9, 0], [3, 1]]) {
      const kick = pose === 2 ? 5 : Math.sin(ph + k * 2) * 0.8;
      penLimb(g, P.legDark, 2, p => { p.moveTo(x, -10); p.lineTo(x + 5.4, -6.4 + (pose === 2 ? 1 : 0)); p.lineTo(x + 5 + kick, (pose === 2 ? -1 : -0.6) - up); }, { inner: 0.5 });
    }
    // 뛰는 동안 펼친 날개
    if (pose === 2) for (const s of [1, 0]) {
      const flap = Math.sin(ph * 2 + s) * 5;
      penPart(g, s ? P.wingShade : P.wing, p => { p.moveTo(4, -18); p.quadraticCurveTo(-6, -40 - flap, -27, -40 - flap + s * 5); p.quadraticCurveTo(-25, -27 - flap * 0.4, -6, -16); p.closePath(); }, { shade: P.wingShade, light: '#e6fff2', sx: 1.8, sy: 2.6, lx: 1, ly: 1.4, line: 0.8, inside: c => { c.strokeStyle = 'rgba(40,86,76,0.6)'; c.lineWidth = 0.9; c.beginPath(); for (const k of [0, 1, 2]) { c.moveTo(3, -18); c.lineTo(-26 + k * 4, -38 - flap + k * 6); } c.stroke(); } });
    }
    // 배: 뒤로 가늘어지는 마디
    penPart(g, P.body, p => { p.moveTo(8, -20); p.quadraticCurveTo(-8, -21.6, -23, -13.4); p.quadraticCurveTo(-24.6, -11.4, -22, -10.2); p.quadraticCurveTo(-6, -4, 8, -6.6); p.closePath(); }, {
      shade: P.shade, light: P.light, sx: 1.8, sy: 3, lx: 1, ly: 1.6, line: 0.8,
      inside: c => { c.fillStyle = P.belly; c.beginPath(); c.ellipse(-4, -6.4, 17, 2.9, 0.08, 0, TAU); c.fill(); c.strokeStyle = 'rgba(70,84,18,0.75)'; c.lineWidth = 1.1; c.beginPath(); for (const x of [-18, -13, -8, -3]) { c.moveTo(x, -22); c.quadraticCurveTo(x - 2.4, -13, x, -5); } c.stroke(); },
    });
    // 접은 날개
    if (pose !== 2) penPart(g, P.wing, p => { p.moveTo(7, -21.4); p.quadraticCurveTo(-8, -25, -25.6, -14.4); p.quadraticCurveTo(-10, -13, 5, -14.4); p.closePath(); }, { shade: P.wingShade, light: '#e6fff2', sx: 1.4, sy: 2, lx: 0.8, ly: 1.1, line: 0.8 });
    // 가슴 갑옷과 머리
    penPart(g, P.body, p => { p.moveTo(3, -21.4); p.quadraticCurveTo(10, -24, 14, -18); p.quadraticCurveTo(14.6, -9, 7, -6.4); p.quadraticCurveTo(1.6, -12, 3, -21.4); p.closePath(); }, { shade: P.shade, light: P.light, sx: 1.8, sy: 2, lx: 1, ly: 1.3, line: 0.9 });
    penPart(g, P.body, p => { p.moveTo(10.6, -24.6); p.quadraticCurveTo(20.6, -26, 22, -17.4); p.quadraticCurveTo(22, -9.6, 16.4, -8.4); p.quadraticCurveTo(10, -10, 10.6, -24.6); p.closePath(); }, { shade: P.shade, light: P.light, sx: 1.8, sy: 2.4, lx: 1, ly: 1.4, line: 0.9 });
    penSpike(g, 18, -10.4, 1.25, 6, 1.7, -1.6, SM_BONE, { line: 0.5 });
    penSpike(g, 20.6, -12, 1.1, 5.4, 1.5, -1.8, SM_BONE, { line: 0.5 });
    penFill(g, '#2a3008', p => { p.ellipse(pose === 2 ? 16.4 : 15.8, -19.2, 4.2, 4, 0, 0, TAU); });
    // 긴 더듬이
    const sway = Math.sin(ph) * 1.6;
    penLimb(g, P.legDark, 1.3, p => { p.moveTo(17.6, -24.6); p.quadraticCurveTo(24, -37 + sway, pose === 2 ? 5 : 12, -44 + sway); p.moveTo(20, -23.6); p.quadraticCurveTo(29, -33 + sway, pose === 2 ? 16 : 24, -42 + sway); }, { inner: 0.3 });
    g.restore();
    smHopperLeg(g, pose, true);
  }, 1.9, 0.9, P.halo);
}

// ───────────── 박쥐: 앞모습. 우산살 날개를 크게 친다 ─────────────
const SM_BAT = Object.freeze({ wing: '#6c4fc4', wingShade: '#3a2676', wingLight: '#a58cf4', finger: '#2a1a58', body: '#8f73dc', bodyShade: '#4a3390', bodyLight: '#c8b6ff', ear: '#ff9db8', halo: PEN_FOE });
const smFlap = f => Math.sin(smPhase(f));
export const smBatBob = f => smFlap(f - 0.8) * 3.6 - 24;
export function mbDrawBat(g, pose, f) {
  const P = SM_BAT;
  const up = smFlap(f);
  penShadow(g, 11 + up, 3, 0.3);
  g.translate(0, smBatBob(f));
  penFigure(g, () => {
    for (const s of SM_SIDES) penSide(g, s, () => {
      const ex = 14 - Math.abs(up) * 1.4; // 팔꿈치
      const ey = -8 - up * 8;
      const tx = 32 - Math.abs(up) * 5; // 날개 끝
      const ty = -5 - up * 17;
      const low = 11 - up * 4;
      penPart(g, P.wing, p => {
        p.moveTo(4, -4);
        p.quadraticCurveTo(8, ey - 1, ex, ey);
        p.quadraticCurveTo(tx - 6, ty - 7, tx, ty);
        p.quadraticCurveTo(tx - 4.6, ty + 7, tx - 6.4, ty + 13 + up * 2); // 물결 셋
        p.quadraticCurveTo(tx - 10.6, ty + 9 + up * 2, 18.4, low + 1);
        p.quadraticCurveTo(14, low - 6, 10, low + 1.4);
        p.quadraticCurveTo(7.6, low - 5, 3.4, 5);
        p.closePath();
      }, {
        shade: P.wingShade, light: P.wingLight, sx: 2.6, sy: 3.4, lx: 1.4, ly: 2, line: 0.9,
        inside: c => { c.strokeStyle = P.finger; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(ex, ey); c.lineTo(tx - 6.4, ty + 13 + up * 2); c.moveTo(ex, ey); c.lineTo(18.4, low + 1); c.moveTo(ex, ey); c.lineTo(10, low + 1.4); c.stroke(); },
      });
      penSpike(g, ex, ey, -Math.PI / 2 + 0.3, 5.6, 1.5, 0.8, SM_BONE, { line: 0.5 });
      // 큰 귀
      penPart(g, P.body, p => { p.moveTo(1.4, -9); p.quadraticCurveTo(4, -21, 10.4, -22.4); p.quadraticCurveTo(11, -13, 7, -6); p.closePath(); }, { shade: P.bodyShade, sx: 1.4, sy: 1.6, line: 0.8 });
      penFill(g, P.ear, p => { p.moveTo(4.2, -10); p.quadraticCurveTo(5.6, -17.4, 8.8, -19); p.quadraticCurveTo(8.8, -13, 6.4, -9); p.closePath(); });
    });
    // 발
    for (const s of SM_SIDES) penLimb(g, P.bodyShade, 1.8, p => { p.moveTo(s * 2.4, 8); p.lineTo(s * 3.4, 12.6); }, { inner: 0.5 });
    // 털 많은 몸과 머리
    penPart(g, P.body, p => { p.moveTo(-7, -1); p.quadraticCurveTo(-7.4, 7, -3.4, 10); p.lineTo(-1.6, 8.4); p.lineTo(0, 11.4); p.lineTo(1.6, 8.4); p.lineTo(3.4, 10); p.quadraticCurveTo(7.4, 7, 7, -1); p.closePath(); }, { shade: P.bodyShade, light: P.bodyLight, sx: 2, sy: 2, lx: 1, ly: 1.2, line: 0.8 });
    penBlob(g, P.body, 0, -5, 8.6, 7.6, 0, { shade: P.bodyShade, light: P.bodyLight, sx: 2, sy: 2.4, lx: 1.1, ly: 1.7, line: 0.9 });
    penFill(g, '#1d1038', p => { p.moveTo(0, -4.4); p.quadraticCurveTo(4, -9.4, 7.4, -7.8); p.quadraticCurveTo(7, -2.6, 1.6, -2.4); p.lineTo(-1.6, -2.4); p.quadraticCurveTo(-7, -2.6, -7.4, -7.8); p.quadraticCurveTo(-4, -9.4, 0, -4.4); p.closePath(); });
    // 벌린 입과 송곳니
    penFill(g, '#3a0c26', p => { p.ellipse(0, 0.4, 3.6, 2, 0, 0, TAU); });
    for (const s of SM_SIDES) penSpike(g, s * 2, -0.8, Math.PI / 2, 4.4, 1.1, 0, SM_BONE, { line: 0.4 });
  }, 1.8, 0.9, P.halo);
}

// ───────────── 별벌레: 떨어진 별을 통째로 등에 진 딱정벌레. 자세 0 걷기 · 1 별 부르기(앞을 들고 별이 커진다) ─────────────
const SM_STAR = Object.freeze({ shell: '#4c56c0', shellShade: '#252b72', shellLight: '#8f9cff', head: '#6a50b8', headShade: '#35266e', leg: '#8a78e0', star: '#ffd84a', starShade: '#e48a1e', starLight: '#fffbd8', halo: PEN_FOE });
const smBugTilt = pose => (pose === 1 ? -0.3 : 0);
const smBugBob = (pose, f) => (pose === 1 ? 0 : -Math.abs(Math.sin(smPhase(f))) * 1.2);
export function smStarbugEye(pose, f) {
  const a = smBugTilt(pose);
  const x = 19.4;
  const y = -10.6;
  return [Math.cos(a) * x - Math.sin(a) * y - (pose === 1 ? 2 : 0), Math.sin(a) * x + Math.cos(a) * y + smBugBob(pose, f) - 0.4];
}
function smStarPath(p, x, y, r, inner, a) {
  for (let i = 0; i < 10; i++) {
    const q = a + (i / 10) * TAU - Math.PI / 2;
    const rr = i % 2 ? r * inner : r;
    if (i) p.lineTo(x + Math.cos(q) * rr, y + Math.sin(q) * rr);
    else p.moveTo(x + Math.cos(q) * rr, y + Math.sin(q) * rr);
  }
  p.closePath();
}
export function mbDrawStarbug(g, pose, f) {
  const P = SM_STAR;
  const ph = smPhase(f);
  penShadow(g, 21, 5.4, 0.4);
  penFigure(g, () => {
    // 다리 셋(번갈아)
    for (let i = 0; i < 3; i++) {
      const k = Math.sin(ph + (i % 2) * Math.PI);
      const x = -11 + i * 10.4;
      const lift = pose === 1 && i === 2 ? 7 : Math.max(0, k) * 2.6;
      penLimb(g, P.leg, 2.7, p => { p.moveTo(x, -8); p.lineTo(x + 3 + k * 1.4, -4.4 - lift * 0.4); p.lineTo(x + 2 + k * 3, -0.8 - lift); }, { inner: 0.6 });
    }
    g.save();
    g.translate(pose === 1 ? -2 : 0, smBugBob(pose, f));
    g.rotate(smBugTilt(pose));
    // 등딱지: 둥근 반구
    penPart(g, P.shell, p => { p.moveTo(-21, -7); p.quadraticCurveTo(-23, -31, -2, -32); p.quadraticCurveTo(15, -31, 16, -8); p.quadraticCurveTo(-2, -2.4, -21, -7); p.closePath(); }, {
      shade: P.shellShade, light: P.shellLight, sx: 3.4, sy: 4, lx: 1.8, ly: 2.6, line: 1,
      inside: c => { c.strokeStyle = 'rgba(20,22,74,0.7)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-22, -11.4); c.quadraticCurveTo(-3, -6, 16, -12); c.stroke(); c.fillStyle = 'rgba(190,200,255,0.75)'; for (const [x, y, r] of [[-15, -17, 1.6], [9, -24, 1.3], [-14, -25, 1], [10.6, -15.6, 1.1]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } },
    });
    // 머리와 턱
    penBlob(g, P.head, 18, -10.6, 7.8, 7.2, 0, { shade: P.headShade, light: '#a48cf0', sx: 1.8, sy: 2.2, lx: 1.1, ly: 1.6, line: 0.9 });
    penFill(g, '#1a1040', p => { p.ellipse(19.8, -11, 4.6, 3.6, 0.05, 0, TAU); });
    penSpike(g, 22.6, -7, 0.5, 6.4, 1.9, -2.4, SM_BONE, { line: 0.5 });
    // 더듬이 끝의 작은 별
    const sway = Math.sin(ph) * 1.2;
    for (const [x, y, ex, ey] of [[16, -16, 17 + sway, -30], [20, -15.6, 28 + sway, -27]]) {
      penLimb(g, P.headShade, 1.5, p => { p.moveTo(x, y); p.quadraticCurveTo(x + 1, y - 8, ex, ey); }, { inner: 0.4 });
      penPart(g, P.star, p => smStarPath(p, ex, ey, 3.6, 0.5, 0.2), { light: P.starLight, lx: 0.5, ly: 0.7, line: 0.6 });
    }
    // 등에 박힌 별
    const grow = pose === 1 ? 1.22 + Math.sin(ph * 2) * 0.06 : 1 + Math.sin(ph) * 0.03;
    penGlow(g, -3, -31, 27 * grow, '#ffe07a', pose === 1 ? 0.75 : 0.45);
    penPart(g, penBall(g, -3, -31, 15, ['#fffde8', P.star, P.star, P.starShade]), p => smStarPath(p, -3, -30.6, 16.6 * grow, 0.52, -0.12), { shade: P.starShade, light: P.starLight, sx: 1.8, sy: 2, lx: 1.2, ly: 1.6, line: 1.1 });
    penOnly(() => { penDot(g, 'rgba(255,255,255,0.95)', -7.4, -35, 2.6, 1.5, -0.6); });
    g.restore();
  }, 2, 1, P.halo);
}

// ───────────── 거미 알: 실에 감긴 주머니. 자세 0 갓 낳은 알 · 1 곧 깨질 알(금이 가고 안에서 눈이 비친다) ─────────────
export function mbDrawSpiderEgg(g, pose, f) {
  const ph = smPhase(f);
  const puff = 1 + Math.sin(ph) * (pose === 1 ? 0.05 : 0.02);
  penShadow(g, 16, 4.4, 0.42);
  // 땅에 친 실
  penOnly(() => { g.strokeStyle = 'rgba(226,222,246,0.75)'; g.lineWidth = 1.3; g.beginPath(); for (const [x, y] of [[-22, 0.4], [-15, 3.6], [15, 3.6], [22, 0.2]]) { g.moveTo(x * 0.3, -11); g.lineTo(x, y); } g.stroke(); });
  penFigure(g, () => {
    g.save();
    g.scale(2 - puff, puff);
    penPart(g, penBall(g, 0, -17, 17, ['#ffffff', '#efe6ff', '#cbb6ee', '#8a6cc4']), p => { p.moveTo(0, -36); p.bezierCurveTo(11, -35, 15.4, -21, 13.4, -10); p.quadraticCurveTo(10, 0, 0, 0.6); p.quadraticCurveTo(-10, 0, -13.4, -10); p.bezierCurveTo(-15.4, -21, -11, -35, 0, -36); p.closePath(); }, {
      shade: '#8f70c6', light: '#ffffff', sx: 2.6, sy: 2.6, lx: 1.2, ly: 1.8, line: 1,
      inside: c => {
        // 속에 비치는 새끼
        c.fillStyle = 'rgba(66,32,110,0.55)';
        for (const [x, y, r] of [[-4.6, -13, 4.6], [5, -18, 4], [-2, -24, 3.2], [4.4, -8, 3.4]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
        c.fillStyle = pose === 1 ? '#ff4a66' : '#e08aa8';
        for (const [x, y] of [[-6, -13.4], [-3.4, -13.4], [3.8, -18.4], [6.2, -18.4], [3.4, -8.2], [5.6, -8.2]]) { c.beginPath(); c.arc(x, y, pose === 1 ? 1.15 : 0.8, 0, TAU); c.fill(); }
        c.strokeStyle = 'rgba(255,255,255,0.85)';
        c.lineWidth = 1.5;
        c.beginPath();
        for (const y of [-29, -21, -5]) { c.moveTo(-16, y + 2); c.quadraticCurveTo(0, y + 7, 16, y - 1); }
        c.stroke();
      },
    });
    if (pose === 1) penLine(g, '#3c1f66', 1.7, p => { p.moveTo(-3, -35); p.lineTo(1, -30); p.lineTo(-3.4, -26); p.lineTo(1.6, -21); p.moveTo(1, -30); p.lineTo(6, -28); });
    // 꼭지 매듭
    penLimb(g, '#efe6ff', 2, p => { p.moveTo(-3.4, -36.4); p.quadraticCurveTo(0, -39.6, 3.4, -36.4); p.moveTo(0, -37); p.lineTo(-1.6, -41.6); }, { inner: 0.6 });
    g.restore();
  }, 1.8, 0.9, PEN_FOE);
}
