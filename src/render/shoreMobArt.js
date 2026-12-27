// v0.33 갯마을 몹 그림. 맡은 일은 과수원 몹과 같고(enemy.kind) 모습만 이 마을 것이다(enemy.look, config SHORE_LOOKS).
//   농게(나방 자리) · 짱뚱어(꼬리물이) · 소라게(잿덩이) · 불가사리(빛갉이) · 가시조개(밤송이) · 갈매기(부엉이) · 문어(밤거미) · 해파리(도깨비불) · 갯가재(멧돼지)
// mobArt.js의 몹과 같은 재료로 그린다(굵은 먹선 · 두 톤 명암 · 금빛 뼈 · 제 색 테). 멀리서도 갈리는 윤곽을 하나씩 준다:
//   농게 = 제 몸만 한 흰 집게 하나, 짱뚱어 = 등에 돛, 소라게 = 뾰족한 소라 집, 불가사리 = 다섯 팔, 조개 = 이빨처럼 맞물린 입, 문어 = 둥근 머리와 말린 다리, 갯가재 = 망치 두 개
// 원점은 발밑 가운데이고 오른쪽을 본다(갈매기는 몸 한가운데). f는 0~8. 자세 번호는 자리를 물려준 몹과 같다(조개 · 해파리만 제 것).
import { TAU } from '../core/math.js';
import { penFigure, penPart, penBlob, penLimb, penOnly, penSide, penDot, penLine, penFill, penShadow, penSpike, penGlow, penCurve, penHash } from './pen.js';

const SB_BONE = Object.freeze(['#c08a3c', '#f2d48a', '#fff6d6']);
const SB_SIDES = Object.freeze([-1, 1]);
const sbPhase = f => (f / 8) * TAU;
const sbMix = (a, b, k) => a + (b - a) * k;

// ───────────── 농게: 제 몸만 한 흰 집게를 흔들며 옆걸음으로 온다. 자세 0 ─────────────
const SB_CRAB = Object.freeze({ shell: '#c25a55', shade: '#6a2742', light: '#f39a7c', leg: '#a24654', claw: '#ffe6bd', clawShade: '#d08c5c', clawLight: '#fffbe6', halo: '#a05a62' });
const sbCrabBob = f => -Math.abs(Math.sin(sbPhase(f))) * 1.5;
export const mbCrabEye = f => [0.6, -27.4 + sbCrabBob(f)];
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

// ───────────── 짱뚱어: 톡톡 튀는 물고기. 자세 0 튀기(f = 뜬 때부터) · 1 노리기 · 2 달려들기 ─────────────
const SB_SKIP = Object.freeze({ body: '#5d8d92', shade: '#294a5c', light: '#a6dccb', belly: '#ecdfae', fin: '#5a62c8', finShade: '#2e2f7c', finLight: '#9fa8ff', spot: '#9ff2ff', gum: '#7a1f3e', halo: '#5a8f98' });
const SB_SKIP_AIR = 0.55; // config SHORE_MOBS.skipper.air와 같은 값: 한 번 튀는 동안 떠 있는 몫
function sbSkipBody(pose, f) {
  if (pose === 1) return { y: -12.4 + Math.sin(sbPhase(f)) * 0.6, a: -0.34, squash: 1.04, open: 0.9, sail: 1.16, lift: 0 };
  if (pose === 2) return { y: -14, a: 0, squash: 0.9, open: 1, sail: 0.62, lift: 4 };
  const k = f / 8 / SB_SKIP_AIR;
  if (k < 1) return { y: -10.6 - 4 * k * (1 - k) * 15, a: sbMix(-0.42, 0.36, k), squash: 0.96, open: 0, sail: 1, lift: 4 * k * (1 - k) * 15 };
  const land = (k - 1) / (1 / SB_SKIP_AIR - 1); // 내려앉아 눌렸다가 다시 움츠린다
  return { y: -9 - Math.sin(land * Math.PI) * 0.8, a: sbMix(0.1, -0.16, land), squash: 1.12 - 0.06 * Math.sin(land * Math.PI), open: 0, sail: 0.8, lift: 0 };
}
export function mbSkipperEye(pose, f) {
  const b = sbSkipBody(pose, f);
  const x = 11.8;
  const y = -13.4;
  return [Math.cos(b.a) * x - Math.sin(b.a) * y, b.y + Math.sin(b.a) * x + Math.cos(b.a) * y];
}
export function mbDrawSkipper(g, pose, f) {
  const P = SB_SKIP;
  const ph = sbPhase(f);
  const b = sbSkipBody(pose, f);
  penShadow(g, 17 - b.lift * 0.3, 4 - b.lift * 0.08, 0.38 - b.lift * 0.008, 0, 0);
  g.translate(0, b.y);
  g.rotate(b.a);
  g.scale(2 - b.squash, b.squash === 1 ? 1 : 2 - b.squash > 1 ? 0.96 : 1);
  const tail = Math.sin(ph * (pose === 2 ? 2 : 1)) * (pose === 1 ? 5 : 3);
  penFigure(g, () => {
    // 꼬리지느러미
    penPart(g, P.fin, p => { p.moveTo(-19, -2); p.quadraticCurveTo(-27, -9 + tail, -35, -7.6 + tail); p.quadraticCurveTo(-31.6, tail, -34, 6.6 + tail); p.quadraticCurveTo(-26, 6 + tail, -19, 2.4); p.closePath(); }, {
      shade: P.finShade, light: P.finLight, sx: 1.6, sy: 2.4, lx: 1, ly: 1.4, line: 0.8,
      inside: c => { c.strokeStyle = 'rgba(28,26,86,0.6)'; c.lineWidth = 1; c.beginPath(); for (const y of [-4.4, 0, 4]) { c.moveTo(-20, y * 0.3); c.lineTo(-34, y * 1.4 + tail); } c.stroke(); },
    });
    // 뒤쪽 가슴지느러미
    penPart(g, P.finShade, p => { p.moveTo(6, 4); p.quadraticCurveTo(12, 8, 13.4 + Math.sin(ph) * 2, 13); p.quadraticCurveTo(7, 13, 3, 8); p.closePath(); }, { line: 0.7 });
    // 등의 돛: 살 다섯에 톱니진 막
    const h = b.sail;
    penPart(g, P.fin, p => {
      p.moveTo(7.6, -8);
      p.lineTo(7.4, -20 * h - 3);
      p.quadraticCurveTo(4.4, -17 * h - 3, 2.6, -25 * h - 3);
      p.quadraticCurveTo(0, -18.6 * h - 3, -3.4, -23.6 * h - 3);
      p.quadraticCurveTo(-4.6, -15.6 * h - 3, -9, -17.6 * h - 3);
      p.quadraticCurveTo(-8.4, -11 * h - 2, -11.4, -9.6);
      p.lineTo(-8.6, -6);
      p.closePath();
    }, {
      shade: P.finShade, light: P.finLight, sx: 1.8, sy: 2.6, lx: 1, ly: 1.6, line: 0.9,
      inside: c => {
        c.strokeStyle = 'rgba(28,26,86,0.7)';
        c.lineWidth = 1.2;
        c.beginPath();
        for (const [x0, x1, y1] of [[6.4, 7.2, -22], [3, 2.6, -27], [-1, -3.2, -25], [-5, -8.8, -19]]) { c.moveTo(x0, -7); c.lineTo(x1, y1 * h - 2); }
        c.stroke();
        c.fillStyle = P.spot;
        for (const [x, y] of [[5.2, -13], [0.8, -17], [-1.4, -11.4], [-5.6, -14.4], [4.2, -18.6]]) { c.beginPath(); c.arc(x, y * h - 1, 1.25, 0, TAU); c.fill(); }
      },
    });
    // 몸: 머리가 크고 꼬리로 갈수록 가늘다
    penPart(g, P.body, p => { penCurve(p, [[19.6, -1.6], [16.6, -8], [8, -10.4], [-5, -8.4], [-15, -5], [-21.4, -2], [-21.4, 2], [-13, 4.8], [-1, 7.6], [10, 8], [17.6, 4.8]]); }, {
      shade: P.shade, light: P.light, sx: 1.8, sy: 4, lx: 1, ly: 1.8, line: 0.9,
      inside: c => {
        c.fillStyle = P.belly;
        c.beginPath();
        c.ellipse(5, 8.4, 17, 4.4, 0.03, 0, TAU);
        c.fill();
        c.fillStyle = P.spot;
        for (const [x, y, r] of [[1, -5, 1.3], [-5, -2.6, 1.1], [-10, -3.4, 1.1], [-3, 1.4, 1], [-14.6, -0.6, 0.9], [4.6, -1.4, 1]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
      },
    });
    // 입: 다물면 한일자로 처진 입, 벌리면 톱니
    if (b.open) {
      const o = b.open;
      penPart(g, P.gum, p => { p.moveTo(8, 1.6); p.quadraticCurveTo(15, -4.4 * o, 22.4, -4.4 * o); p.quadraticCurveTo(20, 1.6, 21.4, 7 * o); p.quadraticCurveTo(14, 8 * o, 8, 1.6); p.closePath(); }, { line: 0.9 });
      for (const [x, y] of [[13.4, -1.9 * o], [17, -3.2 * o], [20.6, -4 * o]]) penSpike(g, x, y, Math.PI / 2 + 0.1, 3.8, 1.2, 0, SB_BONE, { line: 0.4 });
      for (const [x, y] of [[13.8, 5 * o], [17.4, 6.2 * o]]) penSpike(g, x, y, -Math.PI / 2 - 0.1, 3.4, 1.1, 0, SB_BONE, { line: 0.4 });
    } else {
      penLine(g, 'rgba(24,18,34,0.92)', 1.6, p => { p.moveTo(19.4, 1); p.quadraticCurveTo(14, 1.6, 9.4, 4.2); });
      for (const x of [12.6, 16]) penSpike(g, x, 2.2 - (x - 12.6) * 0.18, Math.PI / 2, 2.6, 0.9, 0, SB_BONE, { line: 0.3 });
    }
    // 머리 위로 튀어나온 두 눈
    penBlob(g, P.body, 8.8, -11.6, 4, 4, 0, { shade: P.shade, light: P.light, sx: 1.2, sy: 1.6, lx: 0.8, ly: 1, line: 0.8 });
    penBlob(g, P.body, 14.6, -10.8, 3.8, 3.9, 0, { shade: P.shade, light: P.light, sx: 1.2, sy: 1.6, lx: 0.8, ly: 1, line: 0.8 });
    penDot(g, '#160c22', 9.4, -12.6, 2.7, 2.5);
    penDot(g, '#160c22', 14.6, -11.9, 2.6, 2.4);
    // 앞쪽 가슴지느러미: 팔처럼 땅을 짚는다
    const reach = pose === 2 ? -5 : Math.sin(ph) * 2.4;
    penLimb(g, P.body, 4, p => { p.moveTo(1, 5); p.lineTo(-1 + reach * 0.6, 10); }, { inner: 0.7 });
    penPart(g, P.fin, p => { p.moveTo(-3 + reach * 0.6, 8.6); p.quadraticCurveTo(-8 + reach, 12, -7.4 + reach, 15.4); p.quadraticCurveTo(0 + reach, 17, 5 + reach, 14); p.quadraticCurveTo(3, 10, 1.6 + reach * 0.6, 8.6); p.closePath(); }, { shade: P.finShade, light: P.finLight, sx: 1.2, sy: 1.6, lx: 0.8, ly: 1, line: 0.8 });
  }, 1.9, 0.9, P.halo);
}

// ───────────── 소라게: 소라 집을 진 큰 놈. 자세 0 걷기 · 1 내려찍기 예고(집게를 머리 위로) ─────────────
const SB_HERM = Object.freeze({ shell: '#d8c3a4', shellShade: '#84697a', shellLight: '#fff3d6', band: '#a8687a', leg: '#d07a4a', legDark: '#8a4236', legLight: '#ffc08a', claw: '#e2874c', clawShade: '#97463a', clawLight: '#ffd29a', weed: '#5f9a5a', halo: '#8f7a80' });
export function mbHermitEye(pose, f) {
  const up = pose === 1 ? -3 : -Math.abs(Math.sin(sbPhase(f))) * 1.6;
  return [14.6, -34.4 + up];
}
export function mbDrawHermit(g, pose, f) {
  const P = SB_HERM;
  const ph = sbPhase(f);
  const step = Math.abs(Math.sin(ph));
  const up = pose === 1 ? -3 : -step * 1.6;
  const rock = pose === 1 ? -0.1 : Math.sin(ph) * 0.045; // 집이 뒤뚱거린다
  g.translate(-7, 0); // 집게까지 넣고 보면 무게가 오른쪽으로 쏠린다
  penShadow(g, 31, 7, 0.42);
  penFigure(g, () => {
    // 뒤쪽 다리
    for (let i = 0; i < 3; i++) {
      const sw = pose === 1 ? 0 : Math.sin(ph + i * 2.1 + 1.4) * 3;
      const lift = pose === 1 ? 0 : Math.max(0, Math.cos(ph + i * 2.1 + 1.4)) * 3;
      penLimb(g, P.legDark, 5, p => { p.moveTo(2 + i * 6, -16 + up); p.quadraticCurveTo(-8 + i * 14, -22 + up, -14 + i * 15 + sw, -2.4 - lift); }, { inner: 0.8 });
    }
    // 소라 집: 큰 몸통 고리 → 뒤로 갈수록 작아지는 고리 셋 → 뾰족한 끝
    g.save();
    g.translate(-4, -22 + up);
    g.rotate(rock);
    const ring = (x, y, rx, ry, rot, k) => penBlob(g, P.shell, x, y, rx, ry, rot, {
      shade: P.shellShade, light: P.shellLight, sx: 4.4 * k, sy: 5.4 * k, lx: 1.8 * k, ly: 2.6 * k, line: 1,
      inside: c => { c.strokeStyle = P.band; c.globalAlpha = 0.72; c.lineWidth = 3 * k; for (const q of [0.5, 0.86]) { c.beginPath(); c.ellipse(x + rx * 0.5, y + ry * 0.42, rx * q * 1.3, ry * q * 1.24, rot, Math.PI * 0.86, Math.PI * 1.72); c.stroke(); } c.globalAlpha = 1; },
    });
    penSpike(g, -26, -33, -2.36, 15, 5.4, 1.4, [P.shellShade, P.shell, P.shellLight], { line: 0.9 });
    ring(-24, -29, 9.4, 8.4, 0.78, 0.6);
    ring(-16, -21, 15, 13, 0.7, 0.8);
    ring(-1.6, -8, 25, 21, 0.44, 1);
    // 등줄기의 뿔
    for (const [x, y, a, l] of [[-9.4, -27, -1.9, 11], [3, -27, -1.52, 12.4], [15.4, -21.6, -1.04, 11], [-24.4, -16, -2.9, 8.4], [-24, -3, 2.94, 8]]) penSpike(g, x, y, a, l, 3.6, 1, SB_BONE, { line: 0.7 });
    // 따개비와 해초
    for (const [x, y, r] of [[-11, -2, 3.4], [-5.6, 3.6, 2.6], [-15.6, 4.4, 2.4]]) { penBlob(g, '#c9c3c6', x, y, r, r * 0.86, 0, { shade: '#7f7788', sx: 0.9, sy: 1.2, line: 0.7 }); penDot(g, '#2c2134', x - 0.2, y - 0.4, r * 0.42, r * 0.34); }
    penLimb(g, P.weed, 2.6, p => { p.moveTo(4, -26); p.quadraticCurveTo(-1, -19, 2.6, -12 + Math.sin(ph) * 1.4); p.moveTo(7.6, -25.4); p.quadraticCurveTo(5.4, -19, 8.8, -15 + Math.sin(ph + 1) * 1.4); }, { inner: 0.6, light: '#a5d68c' });
    // 집 어귀: 어두운 구멍
    penPart(g, '#2c1628', p => { p.ellipse(15, 4.4, 13, 13.6, 0.36, 0, TAU); }, { line: 1.2 });
    penLine(g, P.shellLight, 2, p => { p.ellipse(15, 4.4, 13.4, 14, 0.36, Math.PI * 0.9, Math.PI * 1.7); });
    g.restore();
    // 눈자루와 머리
    for (const [x, y] of [[16.4, -34.4], [26.8, -34.4]]) penLimb(g, P.leg, 4, p => { p.moveTo(sbMix(18, x, 0.4), -20 + up); p.quadraticCurveTo(x - 1, -28 + up, x, y + up); }, { inner: 0.8, light: P.legLight });
    penPart(g, P.leg, p => { p.moveTo(6, -24 + up); p.quadraticCurveTo(20, -30 + up, 30, -20 + up); p.quadraticCurveTo(30, -10 + up, 20, -8 + up); p.quadraticCurveTo(8, -9 + up, 6, -24 + up); p.closePath(); }, { shade: P.legDark, light: P.legLight, sx: 2.6, sy: 3.4, lx: 1.4, ly: 2, line: 1 });
    for (const [x, y] of [[16.4, -34.4], [26.8, -34.4]]) penBlob(g, '#2a1020', x, y + up, 4, 4, 0, { line: 0.8 });
    // 입수염과 이
    penFill(g, '#42121c', p => { p.ellipse(24, -14 + up, 5, 3, 0.1, 0, TAU); });
    for (const x of [21.4, 24.4, 27.2]) penSpike(g, x, -16 + up, Math.PI / 2 - 0.1, 5, 1.4, 0, SB_BONE, { line: 0.5 });
    const an = Math.sin(ph) * 2.4;
    penLimb(g, P.legDark, 1.6, p => { p.moveTo(28, -22 + up); p.quadraticCurveTo(40, -36 + an, 47, -31 + an); p.moveTo(28, -20 + up); p.quadraticCurveTo(42, -24 - an, 50, -17 - an); }, { inner: 0.4 });
    // 앞쪽 다리
    for (let i = 0; i < 2; i++) {
      const sw = pose === 1 ? 0 : Math.sin(ph + i * 2.4) * 3.6;
      const lift = pose === 1 ? 0 : Math.max(0, Math.cos(ph + i * 2.4)) * 3.4;
      penLimb(g, P.leg, 5.6, p => { p.moveTo(10 + i * 7, -14 + up); p.quadraticCurveTo(6 + i * 16, -20 + up, 3 + i * 17 + sw, -2 - lift); }, { inner: 0.9, light: P.legLight });
    }
    // 큰 집게: 걸을 때는 앞에 늘어뜨리고, 예고 때는 머리 위로 치켜든다
    const [ex, ey, cx, cy, a, open] = pose === 1 ? [38, -30, 36, -48 + Math.sin(ph) * 0.8, -1.5, 0.5] : [35, -10 + up, 33, -13 + up + Math.sin(ph) * 1.2, 0.14, 0.24];
    penLimb(g, P.leg, 7, p => { p.moveTo(23, -15 + up); p.quadraticCurveTo(ex + 4, ey + 3, cx, cy); }, { inner: 1, light: P.legLight });
    g.save();
    g.translate(cx, cy);
    g.rotate(a);
    sbClaw(g, 1.42, open, { claw: P.claw, clawShade: P.clawShade, clawLight: P.clawLight });
    g.restore();
  }, 2.3, 1, P.halo);
}

// ───────────── 불가사리: 등대에 붙어 불빛을 갉는다. 자세 0 걷기 · 1 갉기 ─────────────
const SB_STAR = Object.freeze({ body: '#8d63d6', shade: '#452a86', light: '#c9a8ff', dot: '#ffdf9a', dotDark: '#c98a4a', mouth: '#2c0d3a', halo: '#7a5cc0' });
export function mbStarPose(pose, f) {
  const ph = sbPhase(f);
  if (pose === 1) return { x: 2 + Math.sin(ph * 2) * 0.9, y: -16.4, turn: 0.2 + Math.sin(ph * 2) * 0.05, ph };
  return { x: Math.sin(ph) * 1.8, y: -15 - Math.abs(Math.cos(ph)) * 1.8, turn: Math.sin(ph) * 0.2, ph };
}
export const mbStarfishEye = (pose, f) => { const s = mbStarPose(pose, f); return [s.x + 1.2, s.y - 4.4]; };
export function mbDrawStarfish(g, pose, f) {
  const P = SB_STAR;
  const s = mbStarPose(pose, f);
  penShadow(g, 13, 3.6, 0.38);
  // 팔 다섯: 위 하나 · 옆 둘 · 다리 둘. 갉을 때는 옆 팔이 앞(등대)으로 감긴다
  const arms = [];
  for (let i = 0; i < 5; i++) {
    let a = -Math.PI / 2 + (i / 5) * TAU + s.turn;
    let len = 18.6;
    if (pose === 1) {
      if (i === 1) { a = -0.36 + Math.sin(s.ph * 2) * 0.1; len = 20; }
      if (i === 2) { a = 0.72; len = 18; }
      if (i === 4) a = Math.PI + 0.3;
    } else if (i === 2 || i === 3) len = 17 + Math.sin(s.ph + (i === 2 ? 0 : Math.PI)) * 2.4;
    else a += Math.sin(s.ph + i) * 0.12;
    arms.push([a, len]);
  }
  const pts = [];
  arms.forEach(([a, len], i) => {
    const next = i < 4 ? arms[i + 1][0] : arms[0][0] + TAU;
    const w = 0.24;
    pts.push([s.x + Math.cos(a - w) * len * 0.84, s.y + Math.sin(a - w) * len * 0.84], [s.x + Math.cos(a) * len, s.y + Math.sin(a) * len], [s.x + Math.cos(a + w) * len * 0.84, s.y + Math.sin(a + w) * len * 0.84]);
    const mid = (a + next) / 2;
    pts.push([s.x + Math.cos(mid) * 8.6, s.y + Math.sin(mid) * 8.6]);
  });
  penFigure(g, () => {
    penPart(g, P.body, p => { penCurve(p, pts); }, {
      shade: P.shade, light: P.light, sx: 2.6, sy: 3, lx: 1.4, ly: 1.7, line: 1,
      inside: c => {
        // 팔마다 돌기 줄
        for (const [a, len] of arms) for (const [k, r] of [[0.52, 1.6], [0.7, 1.35], [0.86, 1]]) {
          const x = s.x + Math.cos(a) * len * k;
          const y = s.y + Math.sin(a) * len * k;
          c.fillStyle = P.dotDark;
          c.beginPath();
          c.arc(x + 0.4, y + 0.6, r, 0, TAU);
          c.fill();
          c.fillStyle = P.dot;
          c.beginPath();
          c.arc(x, y, r * 0.9, 0, TAU);
          c.fill();
        }
      },
    });
    // 둥근 입: 안으로 난 이빨
    const my = s.y + 3.2;
    const gape = pose === 1 ? 4.4 + Math.sin(s.ph * 2) * 0.8 : 3.4;
    penPart(g, P.mouth, p => { p.ellipse(s.x + 1, my, gape * 1.16, gape, 0, 0, TAU); }, { line: 0.9 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3;
      penSpike(g, s.x + 1 + Math.cos(a) * gape * 1.1, my + Math.sin(a) * gape * 0.96, a + Math.PI, 2.9, 1, 0, SB_BONE, { line: 0.3 });
    }
    penFill(g, '#24104a', p => { p.ellipse(s.x + 1.2, s.y - 4.4, 6.4, 2.9, 0, 0, TAU); });
  }, 1.8, 0.9, P.halo);
}

// ───────────── 가시조개: 자세 0 다묾 · 1 벌리는 중(f = 벌린 만큼) · 2 벌린 채 ─────────────
// 줍는 조개(밝은 부채 모양)와 헷갈리지 않게 어두운 껍데기 · 뿔 · 맞물린 이빨 · 안에서 노려보는 눈을 준다
const SB_CLAM = Object.freeze({ shell: '#4d5aa0', shade: '#232a5c', light: '#93a4ee', rim: '#cfd6f6', rimShade: '#7d86bc', flesh: '#e8739a', fleshShade: '#97305e', fleshLight: '#ffb6c8', deep: '#2a0c26', halo: '#5a68b4' });
export const mbClamGape = (pose, f) => (pose === 2 ? 1 : pose === 1 ? Math.min(1, f / 7) : 0.02 + Math.max(0, Math.sin(sbPhase(f))) * 0.05);
export const mbClamEye = (pose, f) => { const o = mbClamGape(pose, f); return [0, -14 - o * 6.4]; };
// 조개의 입 가운데(진주가 맺히는 자리)
export const mbClamMouth = (pose, f) => -12 - mbClamGape(pose, f) * 3;
const SB_CLAM_X = Object.freeze([-22, -14.6, -7.4, 0, 7.4, 14.6, 22]); // 이빨이 맞물리는 골
export function mbDrawClam(g, pose, f) {
  const P = SB_CLAM;
  const ph = sbPhase(f);
  const o = mbClamGape(pose, f);
  const hinge = -12.6;
  const top = hinge - o * 15; // 위 껍데기 밑변
  const tall = sbMix(18.6, 13.4, o); // 벌릴수록 뒤로 젖혀져 납작해 보인다
  penShadow(g, 25, 6, 0.42);
  const upper = p => {
    p.moveTo(-23.4, top + 1);
    p.quadraticCurveTo(-23, top - tall * 0.86, -9, top - tall);
    p.quadraticCurveTo(0, top - tall * 1.12, 9, top - tall);
    p.quadraticCurveTo(23, top - tall * 0.86, 23.4, top + 1);
    for (let i = 5; i >= 0; i--) { const x = (SB_CLAM_X[i] + SB_CLAM_X[i + 1]) / 2; p.lineTo(x, top + 5.2); p.lineTo(SB_CLAM_X[i], top + (i ? -0.6 : 1)); }
    p.closePath();
  };
  const lower = p => {
    p.moveTo(-23.4, hinge + 1);
    for (let i = 0; i < 6; i++) { const x = (SB_CLAM_X[i] + SB_CLAM_X[i + 1]) / 2; p.lineTo(x, hinge + 5.6); p.lineTo(SB_CLAM_X[i + 1], hinge + (i < 5 ? -0.4 : 1)); }
    p.quadraticCurveTo(22, -1.6, 9, -0.6);
    p.quadraticCurveTo(0, 0.4, -9, -0.6);
    p.quadraticCurveTo(-22, -1.6, -23.4, hinge + 1);
    p.closePath();
  };
  const ridges = (c, y0, y1, lean) => { c.strokeStyle = 'rgba(20,24,60,0.7)'; c.lineWidth = 1.5; c.beginPath(); for (const x of [-15, -8, 0, 8, 15]) { c.moveTo(x, y0); c.quadraticCurveTo(x * lean, (y0 + y1) / 2, x * lean * 0.62, y1); } c.stroke(); };
  penFigure(g, () => {
    // 벌린 속: 어두운 목구멍 → 주름진 살 → 혀
    if (o > 0.12) {
      penPart(g, P.deep, p => { p.moveTo(-22, hinge + 2); p.quadraticCurveTo(-21, top - 5, 0, top - 6); p.quadraticCurveTo(21, top - 5, 22, hinge + 2); p.quadraticCurveTo(0, hinge + 9, -22, hinge + 2); p.closePath(); }, { line: 0.9 });
      const wob = Math.sin(ph) * 0.7;
      penPart(g, P.flesh, p => {
        p.moveTo(-20, hinge + 3.4);
        for (let i = 0; i < 7; i++) { const x = -20 + (i + 0.5) * 5.72; p.quadraticCurveTo(x - 1.6, hinge - 4.6 * o + (i % 2 ? wob : -wob), x + 2.86, hinge - 0.4 * o); }
        p.quadraticCurveTo(16, hinge + 9, 0, hinge + 9);
        p.quadraticCurveTo(-16, hinge + 9, -20, hinge + 3.4);
        p.closePath();
      }, { shade: P.fleshShade, light: P.fleshLight, sx: 1.6, sy: 2.6, lx: 0.9, ly: 1.5, line: 0.8 });
    } else penOnly(() => { g.fillStyle = P.deep; g.fillRect(-20, hinge - 2.4, 40, 8); });
    // 아래 껍데기
    penPart(g, P.shell, lower, { shade: P.shade, light: P.rim, sx: 2.6, sy: 3.4, lx: 0.6, ly: 1.9, line: 1, inside: c => ridges(c, hinge + 4, 1, 0.9) });
    // 위 껍데기와 등의 뿔
    for (const [x, k, l] of [[-15.6, 0.66, 8], [-8, 0.92, 10], [0, 1, 11.6], [8, 0.92, 10], [15.6, 0.66, 8]]) penSpike(g, x, top - tall * k + 1.4, -Math.PI / 2 + x * 0.034, l, 2.7, x * 0.07, SB_BONE, { line: 0.6 });
    penPart(g, P.shell, upper, {
      shade: P.shade, light: P.light, sx: 3.4, sy: 3, lx: 1.8, ly: 2.6, line: 1,
      inside: c => {
        ridges(c, top + 3, top - tall * 1.2, 0.94);
        c.fillStyle = P.rim;
        c.beginPath();
        c.moveTo(-24, top + 1);
        for (let i = 0; i < 6; i++) { const x = (SB_CLAM_X[i] + SB_CLAM_X[i + 1]) / 2; c.lineTo(x, top + 5.2); c.lineTo(SB_CLAM_X[i + 1], top - 0.6); }
        for (let i = 5; i >= 0; i--) { const x = (SB_CLAM_X[i] + SB_CLAM_X[i + 1]) / 2; c.lineTo(x, top + 1.6); c.lineTo(SB_CLAM_X[i], top - 3.8); }
        c.closePath();
        c.fill();
      },
    });
  }, 2, 1, P.halo);
}

// ───────────── 갈매기: 주민을 채 가는 놈. 원점은 몸 한가운데, 앞모습에 고개만 오른쪽 ─────────────
const SB_GULL = Object.freeze({ body: '#e6ebf7', shade: '#8f9cc4', light: '#ffffff', wing: '#8f9ecb', wingShade: '#4e5a8c', wingLight: '#cbd6f7', tip: '#2b2c4c', beak: '#ffb52e', beakShade: '#c4701a', leg: '#ef8f3a', halo: '#8492c0' });
export const MB_GULL_EYE = Object.freeze([5.4, -14.2]);
export function mbDrawGull(g, pose, f) {
  const P = SB_GULL;
  const flap = Math.sin(sbPhase(f));
  penFigure(g, () => {
    // 꽁지
    penPart(g, P.wing, p => { p.moveTo(-6, 6); p.lineTo(-9.6, 18); p.lineTo(-3.4, 15.6); p.lineTo(0, 19.4); p.lineTo(3.4, 15.6); p.lineTo(9.6, 18); p.lineTo(6, 6); p.closePath(); }, { shade: P.wingShade, sx: 1.6, sy: 2, line: 0.9 });
    for (const s of SB_SIDES) penSide(g, s, () => {
      // 좁고 긴 날개: 팔목에서 꺾이고 끝은 검다
      const wx = 18;
      const wy = -8 - flap * 10; // 팔목
      const tx = 42 - Math.abs(flap) * 5;
      const ty = 1 - flap * 15 + 4; // 끝
      const wing = p => {
        p.moveTo(4, -6);
        p.quadraticCurveTo(10, wy - 1, wx, wy);
        p.quadraticCurveTo(tx - 12, wy + (ty - wy) * 0.2, tx, ty);
        p.lineTo(tx - 7, ty + 3.4);
        p.lineTo(tx - 9.4, ty + 6.4);
        p.lineTo(tx - 14.4, ty + 5.4);
        p.lineTo(tx - 17.6, ty + 8);
        p.quadraticCurveTo(12, 6 - flap * 3, 5, 6);
        p.closePath();
      };
      penPart(g, P.wing, wing, {
        shade: P.wingShade, light: P.wingLight, sx: 2, sy: 4, lx: 1, ly: 2.6, line: 1,
        inside: c => {
          c.fillStyle = P.tip;
          c.beginPath();
          c.moveTo(tx - 13, wy - 12);
          c.lineTo(tx + 6, wy - 12);
          c.lineTo(tx + 6, ty + 12);
          c.lineTo(tx - 10, ty + 12);
          c.closePath();
          c.fill();
          c.strokeStyle = 'rgba(48,56,104,0.75)';
          c.lineWidth = 1.1;
          c.beginPath();
          for (const x of [10, 16, 22]) { c.moveTo(x, wy + 6); c.quadraticCurveTo(x + 1, 2 - flap * 5, x - 2, 9 - flap * 4); }
          c.stroke();
        },
      });
    });
    // 발톱 진 발
    for (const x of [-4.6, 4.6]) {
      penLimb(g, P.leg, 2.4, p => { p.moveTo(x, 8); p.lineTo(x * 1.1, 14.4); }, { inner: 0.6 });
      for (const a of [2.2, 1.57, 0.94]) penSpike(g, x * 1.1, 14, a, 6.4, 1.3, 0.6, SB_BONE, { line: 0.5 });
    }
    // 몸
    penPart(g, P.body, p => { p.moveTo(-8.6, -7); p.quadraticCurveTo(-11, 4, -5, 11); p.quadraticCurveTo(0, 14, 5, 11); p.quadraticCurveTo(11, 4, 8.6, -7); p.quadraticCurveTo(0, -13, -8.6, -7); p.closePath(); }, {
      shade: P.shade, light: P.light, sx: 3, sy: 3, lx: 1.4, ly: 1.6, line: 1,
      inside: c => { c.strokeStyle = 'rgba(126,140,186,0.8)'; c.lineWidth = 1.2; c.beginPath(); for (const [x, y] of [[-4, 0], [2, 0], [-1, 4], [5, 4], [-5, 7], [1, 8]]) { c.moveTo(x - 2, y); c.quadraticCurveTo(x, y + 2, x + 2, y); } c.stroke(); },
    });
    // 머리: 오른쪽을 보고, 부리는 갈고리
    penBlob(g, P.body, 2.4, -14.4, 9.2, 8.4, 0.1, { shade: P.shade, light: P.light, sx: 2.2, sy: 2.6, lx: 1.2, ly: 1.6, line: 1 });
    // 뒤통수 깃
    for (const [x, y, a] of [[-6, -18, -2.7], [-6.4, -14, 3.1]]) penSpike(g, x, y, a, 6, 1.8, 0.8, P.body, { line: 0.6 });
    penPart(g, P.beak, p => { p.moveTo(8.4, -17.4); p.quadraticCurveTo(17, -18.4, 22, -13); p.quadraticCurveTo(23.4, -9.6, 21.4, -7.4); p.quadraticCurveTo(20.4, -11, 16, -11.4); p.lineTo(8.6, -11.6); p.closePath(); }, { shade: P.beakShade, light: '#ffe39a', sx: 1.2, sy: 1.8, lx: 0.8, ly: 1.1, line: 0.9 });
    penPart(g, P.beakShade, p => { p.moveTo(8.6, -11.6); p.lineTo(17, -11); p.quadraticCurveTo(14, -7.6, 8, -8.4); p.closePath(); }, { line: 0.8 });
    // 노려보는 눈썹
    penFill(g, '#3a3f66', p => { p.moveTo(-3.6, -19); p.lineTo(9.8, -15.4); p.lineTo(9, -12.4); p.quadraticCurveTo(2, -11.4, -2.4, -14.2); p.closePath(); });
    penPart(g, P.tip, p => { p.moveTo(-4.4, -20.4); p.lineTo(10.8, -16.4); p.lineTo(9.8, -14.6); p.lineTo(-4, -17.6); p.closePath(); }, { line: 0.4 });
  }, 1.9, 0.9, P.halo);
}

// ───────────── 문어: 먹물을 뱉는다. 자세 0 걷기 · 1 겨누기(머리가 부푼다) · 2 뱉기(머리가 눌린다) ─────────────
const SB_OCTO = Object.freeze({ body: '#c4527e', shade: '#631f56', light: '#ff9cb4', sucker: '#ffd9cf', spot: '#8e2f68', mouth: '#2a0a2c', halo: '#a04c7c' });
const sbOctoHead = (pose, f) => (pose === 1 ? { ry: 16.4, rx: 15.4, y: -26 } : pose === 2 ? { ry: 11, rx: 16, y: -20 } : { ry: 14.4 + Math.sin(sbPhase(f)) * 0.6, rx: 13.4, y: -24 + Math.sin(sbPhase(f)) * 0.8 });
export const mbOctoEye = (pose, f) => { const h = sbOctoHead(pose, f); return [0, h.y + h.ry * 0.54]; };
export function mbDrawOcto(g, pose, f) {
  const P = SB_OCTO;
  const ph = sbPhase(f);
  const h = sbOctoHead(pose, f);
  penShadow(g, 21, 5, 0.4);
  // 다리 하나: 뿌리 → 바깥으로 내려와 → 끝이 말린다
  const leg = (s, i, near) => {
    const w = Math.sin(ph + i * 1.7 + (s > 0 ? 0 : 0.9));
    const spread = pose === 2 ? 1.14 : pose === 1 ? 0.86 : 1;
    const [kx, ky, fx, fy] = [[9, -13, 15, -1.4], [15, -13.4, 23, -4.4], [17.4, -17.4, 25, -12]][i];
    const lift = Math.max(0, w) * 2.4;
    const x = s * fx * spread + w * 1.6;
    const y = fy - lift;
    penLimb(g, near ? P.body : P.shade, [6, 5.2, 4.4][i], p => {
      p.moveTo(s * (3 + i * 2.4), -11);
      p.quadraticCurveTo(s * kx * spread, ky, x, y);
      p.quadraticCurveTo(x + s * 6.6, y + 1.6, x + s * 6, y - 4);
      p.quadraticCurveTo(x + s * 4.6, y - 6.4, x + s * 2.6, y - 4.2);
    }, { inner: 0.8, light: near ? P.light : undefined });
    if (near) penOnly(() => { for (const [k, r] of [[0.45, 1.25], [0.7, 1.1], [0.95, 0.9]]) penDot(g, P.sucker, sbMix(s * kx * spread, x, k), sbMix(ky, y, k) + 2.2, r); });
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
    const my = h.y + h.ry * (pose === 0 ? 0.98 : 1.04);
    const mr = pose === 2 ? 4.6 : pose === 1 ? 2.6 : 3;
    penBlob(g, P.light, 0, my, mr + 1.7, (mr + 1.7) * 0.86, 0, { shade: P.shade, sx: 1.2, sy: 1.6, line: 0.8 });
    penFill(g, P.mouth, p => { p.ellipse(0, my, mr, mr * 0.8, 0, 0, TAU); });
    if (pose === 2) penOnly(() => { for (const [x, y, r] of [[0, 6.4, 2.4], [-4.4, 8, 1.4], [4.8, 7.4, 1.6]]) penDot(g, '#1c0c30', x, my + y + Math.sin(ph) * 1.2, r); });
  }, 1.9, 0.9, P.halo);
}

// ───────────── 해파리: 자세 0 떠다님 · 1 전기를 모음 · 2 말라 퍼짐 ─────────────
const SB_JELLY = Object.freeze({ bell: '#b56be0', shade: '#5f2c98', light: '#f2c4ff', rim: '#ffb0e6', limb: '#d490f2', organ: '#ff8ad0', halo: '#9a5ad0' });
export const mbJellyEye = (pose, f) => (pose === 2 ? [0, -7.4] : [0, -29.4 + Math.sin(sbPhase(f)) * 1.6]);
export function mbDrawJelly(g, pose, f) {
  const P = SB_JELLY;
  const ph = sbPhase(f);
  if (pose === 2) {
    // 물이 빠져 갯벌에 퍼진 모습
    penShadow(g, 20, 5, 0.34);
    penFigure(g, () => {
      for (const [x, y, b] of [[-22, -1, 3], [-13, 2, -2], [12, 2.4, 2], [23, -0.6, -3]]) penLimb(g, P.limb, 2.6, p => { p.moveTo(x * 0.3, -3); p.quadraticCurveTo(x * 0.7, y + b, x, y); }, { inner: 0.6 });
      penPart(g, P.bell, p => { p.moveTo(-17, -3); p.quadraticCurveTo(-15, -13, 0, -13.4 - Math.sin(ph) * 0.8); p.quadraticCurveTo(15, -13, 17, -3); p.quadraticCurveTo(0, 1.6, -17, -3); p.closePath(); }, { shade: P.shade, light: P.light, sx: 2.2, sy: 2.4, lx: 1.4, ly: 1.7, line: 0.9 });
      penFill(g, '#3a145c', p => { p.ellipse(0, -7.4, 8, 2.8, 0, 0, TAU); });
    }, 1.7, 0.9, P.halo);
    return;
  }
  const beat = Math.sin(ph); // 1 = 갓을 폈다, -1 = 오므렸다
  const cy = -30 + beat * 1.6;
  const rx = 16.4 + beat * 1.8;
  const ry = 13.4 - beat * 1.4;
  const hot = pose === 1;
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
  if (hot) {
    // 전기: 갓 둘레로 튀는 불꽃
    penGlow(g, 0, cy, 26, '#ffd0ff', 0.7);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + Math.floor(f) * 1.3;
      const r = 17 + penHash(i, Math.floor(f)) * 5;
      const x = Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * 0.86;
      penLine(g, '#fff4ff', 1.5, p => { p.moveTo(x, y); p.lineTo(x + Math.cos(a + 0.7) * 5, y + Math.sin(a + 0.7) * 5); p.lineTo(x + Math.cos(a - 0.2) * 9, y + Math.sin(a - 0.2) * 9); });
    }
  }
}

// ───────────── 갯가재: 망치 주먹으로 들이받는다. 자세 0 걷기 · 1 겨누기(주먹을 당긴다) · 2 돌진 · 3 숨 고르기 ─────────────
const SB_MANT = Object.freeze({ shell: '#4f9c86', shade: '#1f4c5a', light: '#aeeec0', trim: '#f0a45a', trimShade: '#a85a34', belly: '#d8c78e', leg: '#7a5aa8', legDark: '#432e6e', fan: '#e07ab0', fanShade: '#8a3a78', halo: '#4f9488' });
function sbMantisBody(pose, f) {
  const ph = sbPhase(f);
  if (pose === 1) return { lift: 3, arch: 8, x: -4, bob: Math.sin(ph) * 0.5 };
  if (pose === 2) return { lift: 2, arch: -1, x: 2, bob: Math.sin(ph * 2) * 1 };
  if (pose === 3) return { lift: -4, arch: 1, x: 0, bob: Math.sin(ph) * 0.8 };
  return { lift: 0, arch: 3, x: 0, bob: -Math.abs(Math.sin(ph)) * 1.4 };
}
export function mbMantisEye(pose, f) {
  const b = sbMantisBody(pose, f);
  return [24.6 + b.x, -33 - b.lift + b.bob];
}
export function mbDrawMantis(g, pose, f) {
  const P = SB_MANT;
  const ph = sbPhase(f);
  const b = sbMantisBody(pose, f);
  const base = -18 - b.lift + b.bob;
  penShadow(g, 34, 6.4, 0.42, -2);
  // 마디: 꼬리(왼쪽) → 가슴(오른쪽)
  const at = i => { const k = i / 5; return [-27 + k * 38 + b.x * k, base + 3 - Math.sin(k * Math.PI) * b.arch - k * 4]; };
  const legs = near => {
    for (let i = 0; i < 4; i++) {
      const [x, y] = at(i + 0.9);
      const speed = pose === 2 ? 2 : 1;
      const sw = pose === 1 || pose === 3 ? 0 : Math.sin(ph * speed + i * 1.6 + (near ? 0 : 1.7)) * 3.4;
      const lift = pose === 1 || pose === 3 ? 0 : Math.max(0, Math.cos(ph * speed + i * 1.6 + (near ? 0 : 1.7))) * 2.6;
      penLimb(g, near ? P.leg : P.legDark, 3, p => { p.moveTo(x, y + 6); p.lineTo(x + 2.4 + sw * 0.4, y + 11); p.lineTo(x + sw, -1 - lift); }, { inner: 0.6 });
    }
  };
  // 망치 팔: 어깨 → 팔꿈치 → 주먹
  const arm = near => {
    const [sx, sy] = [15 + b.x, base - 4];
    const jit = pose === 1 ? Math.sin(ph * 2) * 0.8 : 0;
    const [ex, ey, hx, hy, r] = pose === 1 ? [19, -9, 6, -12, 8] : pose === 2 ? [30, -4, 43, -8, 8.4] : pose === 3 ? [27, 6, 34, 13, 7.6] : [31, 8, 33, -1 + Math.sin(ph) * 1.4, 7.2];
    const d = near ? 0 : 4.6;
    const X = (hx + sx - 15) + d + jit;
    const Y = base - 4 + hy - (near ? 0 : 3);
    penLimb(g, near ? P.shell : P.shade, 5.6, p => { p.moveTo(sx + d, sy); p.quadraticCurveTo(ex + b.x + d, sy + ey, X, Y); }, { inner: 0.9, light: near ? P.light : undefined });
    penBlob(g, SB_BONE[1], X + (pose === 2 ? 2 : 1), Y, r, r * 0.86, 0, { shade: SB_BONE[0], light: SB_BONE[2], sx: 2, sy: 2.4, lx: 1.1, ly: 1.5, line: 1 });
    penLine(g, 'rgba(110,64,20,0.7)', 1.2, p => { p.arc(X + 1.4, Y, r * 0.52, -0.6, 1.2); });
  };
  penFigure(g, () => {
    legs(false);
    arm(false);
    // 꼬리 부채
    const [tx, ty] = at(0);
    for (const [a, l] of [[2.5, 15], [2.95, 18], [3.4, 17], [3.85, 13]]) {
      const w = Math.sin(ph + a) * 0.05;
      penPart(g, P.fan, p => { const c = Math.cos(a + w); const s = Math.sin(a + w); p.moveTo(tx + 3, ty); p.quadraticCurveTo(tx + c * l * 0.6 - s * 5, ty + s * l * 0.6 + c * 5, tx + c * l, ty + s * l); p.quadraticCurveTo(tx + c * l * 0.6 + s * 5, ty + s * l * 0.6 - c * 5, tx + 3, ty); p.closePath(); }, { shade: P.fanShade, light: '#ffc2dc', sx: 1.4, sy: 1.8, lx: 0.8, ly: 1.1, line: 0.8 });
    }
    // 몸 마디: 뒤에서 앞으로 겹쳐 놓는다
    for (let i = 0; i <= 5; i++) {
      const [x, y] = at(i);
      const r = 9 + i * 0.75;
      penPart(g, P.shell, p => { p.moveTo(x - 6, y + 7); p.quadraticCurveTo(x - 9.4, y - r, x + 2, y - r); p.quadraticCurveTo(x + 9, y - r * 0.6, x + 8, y + 7); p.quadraticCurveTo(x + 1, y + 9.6, x - 6, y + 7); p.closePath(); }, {
        shade: P.shade, light: P.light, sx: 2, sy: 4.4, lx: 1.1, ly: 2.2, line: 0.9,
        inside: c => { c.strokeStyle = P.trim; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x + 2, y - r - 1); c.quadraticCurveTo(x + 8, y - r * 0.5, x + 7, y + 9); c.stroke(); c.fillStyle = P.belly; c.beginPath(); c.ellipse(x, y + 9.4, 10, 3, 0, 0, TAU); c.fill(); },
      });
      if (i % 2) penSpike(g, x - 1, y - r + 1.4, -2.1, 5.4, 1.8, 0.8, SB_BONE, { line: 0.5 });
    }
    legs(true);
    // 머리 방패와 뿔
    const hx = 17 + b.x;
    const hy = base - 5;
    penPart(g, P.shell, p => { p.moveTo(hx - 9, hy - 7); p.quadraticCurveTo(hx + 1, hy - 14, hx + 9, hy - 7); p.quadraticCurveTo(hx + 14, hy, hx + 8, hy + 7); p.quadraticCurveTo(hx - 2, hy + 10, hx - 9, hy + 5); p.closePath(); }, { shade: P.shade, light: P.light, sx: 2.4, sy: 3.4, lx: 1.4, ly: 2, line: 1, inside: c => { c.strokeStyle = P.trim; c.lineWidth = 2; c.beginPath(); c.moveTo(hx - 6, hy - 6); c.quadraticCurveTo(hx + 1, hy - 1, hx - 4, hy + 6); c.stroke(); } });
    // 눈자루 둘(큰 눈)
    const ey = -33 - b.lift + b.bob;
    for (const x of [20.4 + b.x, 28.8 + b.x]) { penLimb(g, P.leg, 3, p => { p.moveTo(sbMix(hx + 4, x, 0.4), hy - 7); p.lineTo(x, ey); }, { inner: 0.6 }); penBlob(g, '#241038', x, ey, 4.4, 3.9, -0.2, { line: 0.8 }); }
    // 더듬이
    const an = Math.sin(ph) * 2.6;
    penLimb(g, P.trimShade, 1.6, p => { p.moveTo(hx + 9, hy - 4); if (pose === 2) { p.quadraticCurveTo(hx + 6, hy - 24, hx - 18, hy - 26 + an); p.moveTo(hx + 9, hy - 2); p.quadraticCurveTo(hx + 10, hy - 20, hx - 10, hy - 33 - an); } else { p.quadraticCurveTo(hx + 20, hy - 22 + an, hx + 27, hy - 20 + an); p.moveTo(hx + 9, hy - 2); p.quadraticCurveTo(hx + 22, hy - 12 - an, hx + 30, hy - 7 - an); } }, { inner: 0.4 });
    arm(true);
  }, 2.1, 1, P.halo);
}
