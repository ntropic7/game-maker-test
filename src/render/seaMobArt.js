// v0.38 갯마을 바다의 적과 함지박 그림(굽는 것만. 판에 놓는 일은 seaMobFx.js). 재료는 pen.js: 굵은 먹선 · 두 톤 명암 · 제 색 테.
//   위에서 본 것(가는 쪽으로 몸을 돌린다, 주둥이가 위): 상어 · 바다뱀 · 불가사리   앞에서 본 것(오른쪽을 본다): 소라게 · 초롱아귀 · 복어
//   돌게 · 문어 · 해파리는 shoreMobArt.js, 날치 떼는 fishArt.js의 그림을 쓴다. f = 0~8(한 번 도는 몸짓)
import { TAU } from '../core/math.js';
import { PEN_INK, penBlob, penCurve, penDot, penFigure, penFill, penGlow, penLimb, penLine, penOnly, penPart, penSpike } from './pen.js';

const SM_BONE = Object.freeze(['#c08a3c', '#f2d48a', '#fff6d6']);
const SM_SIDES = Object.freeze([-1, 1]);
const smPhase = f => (f / 8) * TAU;
const smMix = (a, b, k) => a + (b - a) * k;

// ───────────── 상어 ───────────── 코 -42 ~ 꼬리 46. pose 1 = 달려들 때(눈이 붉고 이가 보인다)
const SM_SHARK = Object.freeze([
  Object.freeze({ body: '#5a7798', shade: '#2c3f60', light: '#a9c6e2', fin: '#4a6484', belly: '#e4edf2', eye: '#ffd84a', halo: '#6f94c4' }),
  Object.freeze({ body: '#6f86a6', shade: '#3b3358', light: '#d2e0f2', fin: '#5b6488', belly: '#fff2ee', eye: '#ff4a3c', halo: '#ff8a7a' }),
]);
export function smShark(g, f = 0, pose = 0) {
  const P = SM_SHARK[pose];
  const ph = smPhase(f);
  const sway = t => Math.sin(ph - t * 2.6) * (pose ? 4.6 : 7) * t ** 1.5; // t 0 코 ~ 1 꼬리
  const wide = t => (t < 0.32 ? 13.4 * Math.sin(Math.min(1, t / 0.32) * Math.PI * 0.5) ** 0.72 : smMix(13.4, 2.4, ((t - 0.32) / 0.68) ** 0.92));
  const at = t => [sway(t), -42 + t * 74];
  const n = 12;
  const side = s => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); const [x, y] = at(t); return [x + s * wide(t), y]; });
  penFigure(g, () => {
    // 꼬리지느러미 · 가슴지느러미
    const [tx, ty] = at(1);
    const bend = Math.cos(ph - 2.6) * (pose ? 0.2 : 0.34);
    g.save();
    g.translate(tx, ty - 3);
    g.rotate(bend);
    penPart(g, P.fin, p => { p.moveTo(-3, -4); p.quadraticCurveTo(-7, 8, -19, 19); p.quadraticCurveTo(-7, 15, 0, 9); p.quadraticCurveTo(7, 15, 19, 19); p.quadraticCurveTo(7, 8, 3, -4); p.closePath(); }, { shade: P.shade, light: P.light, sx: 1.6, sy: 2, lx: 1, ly: 1.4 });
    g.restore();
    for (const s of SM_SIDES) {
      const [x, y] = at(0.36);
      const flap = Math.sin(ph + (s > 0 ? 0 : 0.6)) * 1.8;
      penPart(g, P.fin, p => { p.moveTo(x + s * 9, y - 6); p.quadraticCurveTo(x + s * 21, y - 2, x + s * (32 + flap), y + 17); p.quadraticCurveTo(x + s * 19, y + 11, x + s * 8, y + 10); p.closePath(); }, { shade: P.shade, light: P.light, sx: 1.6, sy: 2.4, lx: 1, ly: 1.6 });
      const [x2, y2] = at(0.7);
      penPart(g, P.fin, p => { p.moveTo(x2 + s * 4, y2 - 3); p.lineTo(x2 + s * 14, y2 + 9); p.lineTo(x2 + s * 3, y2 + 6); p.closePath(); }, { shade: P.shade });
    }
    penPart(g, P.body, p => penCurve(p, [[0, -44], ...side(1).slice(1), ...side(-1).slice(1).reverse()]), {
      shade: P.shade, light: P.light, sx: 4, sy: 1.6, lx: 2.4, ly: 1.4, line: 1,
      inside: c => {
        c.strokeStyle = 'rgba(24,30,58,0.7)';
        c.lineWidth = 1.3;
        for (let i = 0; i < 3; i++) for (const s of SM_SIDES) { const [x, y] = at(0.3 + i * 0.045); c.beginPath(); c.moveTo(x + s * 6.4, y); c.quadraticCurveTo(x + s * 9.4, y + 2, x + s * 11.6, y + 0.4); c.stroke(); }
        c.fillStyle = P.belly; // 옆구리로 비치는 흰 배
        c.globalAlpha = 0.55;
        c.beginPath(); c.ellipse(-9, -10, 2.4, 13, 0.12, 0, TAU); c.fill();
        c.globalAlpha = 1;
      },
    });
    // 등지느러미
    const [dx, dy] = at(0.5);
    penPart(g, P.fin, p => { p.moveTo(dx - 2.6, dy + 10); p.quadraticCurveTo(dx - 3.4, dy - 8, dx + 5, dy - 13); p.quadraticCurveTo(dx + 4, dy, dx + 3.4, dy + 10); p.closePath(); }, { shade: P.shade, light: P.light, sx: 1.6, sy: 0.4, lx: 1, ly: 1 });
    if (pose) { // 벌린 입
      penFill(g, '#6a1430', p => { p.moveTo(-8, -37); p.quadraticCurveTo(0, -49, 8, -37); p.quadraticCurveTo(0, -33, -8, -37); });
      for (let i = 0; i < 5; i++) penSpike(g, -6 + i * 3, -38.6 - (i === 2 ? 3 : i % 4 ? 2 : 0), Math.PI / 2, 4.2, 1.2, 0, ['#c8ccd8', '#ffffff', '#ffffff'], { line: 0.4 });
    }
    for (const s of SM_SIDES) { penBlob(g, PEN_INK, s * 7.4 + sway(0.14), -29, 2.9, 3.3, 0, { line: 0.4 }); penDot(g, P.eye, s * 7.6 + sway(0.14), -29.4, 1.8, 2.2); }
  }, 2.1, 1, P.halo);
}

// ───────────── 바다뱀 ───────────── 검고 흰 띠. pose 1 = 등딱지를 문 모습(입을 벌리지 않고 몸이 조인다)
const SM_EEL = Object.freeze({ body: '#efe2b4', shade: '#a88a6a', light: '#fffbe2', band: '#3b2c58', head: '#4a3870', headShade: '#251a44', headLight: '#9c86d8', halo: '#8a70c8' });
export function smEel(g, f = 0, pose = 0) {
  const P = SM_EEL;
  const ph = smPhase(f);
  const long = 104;
  const at = t => [Math.sin(ph - t * 6.4) * (pose ? 5 : 3 + 12 * Math.min(1, t * 1.5)) * (t < 0.06 ? 0.4 : 1), -40 + t * long * (pose ? 0.84 : 1)];
  const wide = t => (t < 0.8 ? 7.4 - t * 2.4 : smMix(5.5, 0.8, ((t - 0.8) / 0.2) ** 1.3));
  const n = 24;
  const rim = s => Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const [x, y] = at(t);
    const [x1, y1] = at(Math.min(1, t + 0.01));
    const d = Math.hypot(x1 - x, y1 - y) || 1;
    return [x + s * wide(t) * ((y1 - y) / d || 1), y - s * wide(t) * ((x1 - x) / d)];
  });
  const body = p => penCurve(p, [...rim(1), ...rim(-1).reverse()]);
  penFigure(g, () => {
    penPart(g, P.body, body, {
      shade: P.shade, light: P.light, sx: 2.4, sy: 1.4, lx: 1.4, ly: 0.8, line: 1,
      inside: c => {
        c.strokeStyle = P.band;
        c.lineWidth = 6.4;
        c.lineCap = 'butt';
        for (let i = 0; i < 9; i++) {
          const t = 0.14 + i * 0.095;
          const [x, y] = at(t);
          const [x1, y1] = at(t + 0.01);
          const d = Math.hypot(x1 - x, y1 - y) || 1;
          c.beginPath(); c.moveTo(x - ((y1 - y) / d) * 12, y + ((x1 - x) / d) * 12); c.lineTo(x + ((y1 - y) / d) * 12, y - ((x1 - x) / d) * 12); c.stroke();
        }
        c.lineCap = 'round';
      },
    });
    // 납작한 꼬리지느러미
    const [tx, ty] = at(0.97);
    penPart(g, P.head, p => { p.moveTo(tx - 1.4, ty - 8); p.quadraticCurveTo(tx - 7, ty + 4, tx, ty + 11); p.quadraticCurveTo(tx + 7, ty + 4, tx + 1.4, ty - 8); p.closePath(); }, { shade: P.headShade, light: P.headLight });
    // 머리: 세모꼴에 볼이 부풀었다
    const [hx, hy] = at(0);
    penPart(g, P.head, p => penCurve(p, [[hx, hy - 13], [hx + 6.6, hy - 6], [hx + 9.6, hy + 3], [hx + 5.4, hy + 10], [hx, hy + 11], [hx - 5.4, hy + 10], [hx - 9.6, hy + 3], [hx - 6.6, hy - 6]]), { shade: P.headShade, light: P.headLight, sx: 2.6, sy: 1.6, lx: 1.6, ly: 1.4, line: 1 });
    for (const s of SM_SIDES) { // 독니와 눈
      penSpike(g, hx + s * 3, hy - 10, -Math.PI / 2 + s * 0.24, 6.6, 1.3, 0, ['#c8ccd8', '#ffffff', '#ffffff'], { line: 0.5 });
      penBlob(g, PEN_INK, hx + s * 5.6, hy - 1, 2.7, 3.3, s * 0.3, { line: 0.4 });
      penDot(g, '#8dff6a', hx + s * 5.8, hy - 1.4, 1.7, 2.2, s * 0.3);
    }
  }, 2, 1, P.halo);
}

// ───────────── 불가사리 ───────────── 가운데가 원점, 위에서 본 몸(헤엄칠 때는 판에서 빙글빙글 돌린다)
const SM_STAR = Object.freeze({ body: '#e8653f', shade: '#8c2238', light: '#ffc08a', dot: '#ffe6b0', dotDark: '#a83a34', mouth: '#4a0f24', halo: '#ff9a6a' });
export function smStar(g, f = 0, pose = 0) {
  const P = SM_STAR;
  const ph = smPhase(f);
  const pts = [];
  const arms = [];
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i / 5) * TAU + Math.sin(ph + i * 1.7) * (pose ? 0.05 : 0.13);
    const len = 21 + Math.sin(ph + i * 2.1) * (pose ? 0.8 : 1.8);
    arms.push([a, len]);
    pts.push([Math.cos(a - 0.24) * len * 0.84, Math.sin(a - 0.24) * len * 0.84], [Math.cos(a) * len, Math.sin(a) * len], [Math.cos(a + 0.24) * len * 0.84, Math.sin(a + 0.24) * len * 0.84]);
    const mid = a + TAU / 10;
    pts.push([Math.cos(mid) * 9.4, Math.sin(mid) * 9.4]);
  }
  penFigure(g, () => {
    penPart(g, P.body, p => penCurve(p, pts), {
      shade: P.shade, light: P.light, sx: 2.6, sy: 3, lx: 1.5, ly: 1.8, line: 1,
      inside: c => {
        for (const [a, len] of arms) for (const [k, r] of [[0.3, 1.7], [0.5, 1.8], [0.68, 1.5], [0.85, 1.1]]) {
          const x = Math.cos(a) * len * k;
          const y = Math.sin(a) * len * k;
          c.fillStyle = P.dotDark; c.beginPath(); c.arc(x + 0.5, y + 0.7, r, 0, TAU); c.fill();
          c.fillStyle = P.dot; c.beginPath(); c.arc(x, y, r * 0.9, 0, TAU); c.fill();
        }
      },
    });
    if (pose) { // 유리를 갉는 둥근 입
      const gape = 5 + Math.sin(ph * 2) * 0.9;
      penPart(g, P.mouth, p => p.ellipse(0, 0.6, gape, gape, 0, 0, TAU), { line: 0.9 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; penSpike(g, Math.cos(a) * gape, 0.6 + Math.sin(a) * gape, a + Math.PI, 3.2, 1.1, 0, SM_BONE, { line: 0.3 }); }
    } else for (const s of SM_SIDES) { penBlob(g, PEN_INK, s * 3.4, -1.4, 2.3, 2.9, s * -0.2, { line: 0.3 }); penDot(g, '#fff2a0', s * 3.4, -1.8, 1.2, 1.6); }
  }, 1.9, 1, P.halo);
}

// ───────────── 복어 ───────────── pose 0 = 헤엄(가시를 눕혔다) · 1 = 부풀어 터지기 직전
const SM_PUFF = Object.freeze({ body: '#ffb23e', shade: '#c8602a', light: '#ffe79a', belly: '#fff3d4', spot: '#a8502c', fin: '#ff8a3a', finShade: '#b84a2a', halo: '#ffca70' });
export function smPuffer(g, f = 0, pose = 0) {
  const P = SM_PUFF;
  const ph = smPhase(f);
  const r = pose ? 21 + Math.sin(ph * 2) * 0.8 : 13.4;
  const y0 = -r * 0.72;
  penFigure(g, () => {
    // 꼬리와 옆지느러미
    const flap = Math.sin(ph * 2) * 0.3;
    for (const s of SM_SIDES) {
      g.save();
      g.translate(s * r * 0.92, y0 + 1);
      g.rotate(s * (0.2 + flap));
      penPart(g, P.fin, p => { p.moveTo(-s * 3, -4); p.quadraticCurveTo(s * 8, -9, s * 12, -4); p.quadraticCurveTo(s * 9, 1, s * 11, 5); p.quadraticCurveTo(s * 5, 6, -s * 3, 4); p.closePath(); }, { shade: P.finShade, light: P.light });
      g.restore();
    }
    const spikes = pose ? 20 : 13;
    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * TAU + 0.12;
      penSpike(g, Math.cos(a) * r * 0.93, y0 + Math.sin(a) * r * 0.9, a, pose ? 10 : 5, pose ? 2.6 : 1.9, 0, SM_BONE, { line: 0.6 });
    }
    penBlob(g, P.body, 0, y0, r, r * 0.95, 0, {
      shade: P.shade, light: P.light, sx: 3, sy: 4, lx: 2, ly: 2.6, line: 1,
      inside: c => {
        c.fillStyle = P.belly;
        c.beginPath(); c.ellipse(0, y0 + r * 0.56, r * 0.8, r * 0.52, 0, 0, TAU); c.fill();
        c.fillStyle = P.spot;
        c.globalAlpha = 0.75;
        for (const [x, y, q] of [[-0.55, -0.62, 0.15], [0.1, -0.78, 0.13], [0.6, -0.5, 0.15], [-0.2, -0.45, 0.09], [0.36, -0.68, 0.08]]) { c.beginPath(); c.ellipse(x * r, y0 + y * r, q * r, q * r * 0.8, 0, 0, TAU); c.fill(); }
        c.globalAlpha = 1;
      },
    });
    for (const s of SM_SIDES) {
      penBlob(g, '#ffffff', s * r * 0.44, y0 - r * 0.14, r * 0.27, r * 0.29, 0, { line: 0.9, shade: '#c9d2e0', sx: 0.8, sy: 1 });
      penDot(g, PEN_INK, s * r * (pose ? 0.42 : 0.4), y0 - r * 0.1, r * (pose ? 0.1 : 0.14));
      if (pose) penLine(g, PEN_INK, 2, p => { p.moveTo(s * r * 0.16, y0 - r * 0.36); p.lineTo(s * r * 0.72, y0 - r * 0.52); });
    }
    penPart(g, '#8c2238', p => p.ellipse(0, y0 + r * 0.34, r * (pose ? 0.13 : 0.2), r * 0.13, 0, 0, TAU), { line: 1 });
    if (pose) for (const s of SM_SIDES) penBlob(g, '#ff8a6a', s * r * 0.62, y0 + r * 0.24, r * 0.15, r * 0.1, 0, { line: 0 });
  }, 1.9, 1, P.halo);
}

// ───────────── 소라게 ───────────── 집채만 한 소라를 이고 온다. pose 1 = 들이받으려고 집게를 치켜든다
const SM_HERM = Object.freeze({ shell: '#d8c3a4', shellShade: '#84697a', shellLight: '#fff3d6', band: '#a8687a', leg: '#d07a4a', legDark: '#8a4236', legLight: '#ffc08a', claw: '#e2874c', clawShade: '#97463a', clawLight: '#ffd29a', weed: '#5f9a5a', halo: '#8f7a80' });
function smClaw(g, s, open, P) {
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
export function smHermit(g, f = 0, pose = 0) {
  const P = SM_HERM;
  const ph = smPhase(f);
  const up = pose === 1 ? -3 : -Math.abs(Math.sin(ph)) * 1.6;
  const rock = pose === 1 ? -0.1 : Math.sin(ph) * 0.045;
  g.translate(-7, 0);
  penFigure(g, () => {
    for (let i = 0; i < 3; i++) {
      const sw = pose === 1 ? 0 : Math.sin(ph + i * 2.1 + 1.4) * 3;
      const lift = pose === 1 ? 0 : Math.max(0, Math.cos(ph + i * 2.1 + 1.4)) * 3;
      penLimb(g, P.legDark, 5, p => { p.moveTo(2 + i * 6, -16 + up); p.quadraticCurveTo(-8 + i * 14, -22 + up, -14 + i * 15 + sw, -2.4 - lift); }, { inner: 0.8 });
    }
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
    for (const [x, y, a, l] of [[-9.4, -27, -1.9, 11], [3, -27, -1.52, 12.4], [15.4, -21.6, -1.04, 11], [-24.4, -16, -2.9, 8.4], [-24, -3, 2.94, 8]]) penSpike(g, x, y, a, l, 3.6, 1, SM_BONE, { line: 0.7 });
    for (const [x, y, r] of [[-11, -2, 3.4], [-5.6, 3.6, 2.6], [-15.6, 4.4, 2.4]]) { penBlob(g, '#c9c3c6', x, y, r, r * 0.86, 0, { shade: '#7f7788', sx: 0.9, sy: 1.2, line: 0.7 }); penDot(g, '#2c2134', x - 0.2, y - 0.4, r * 0.42, r * 0.34); }
    penLimb(g, P.weed, 2.6, p => { p.moveTo(4, -26); p.quadraticCurveTo(-1, -19, 2.6, -12 + Math.sin(ph) * 1.4); p.moveTo(7.6, -25.4); p.quadraticCurveTo(5.4, -19, 8.8, -15 + Math.sin(ph + 1) * 1.4); }, { inner: 0.6, light: '#a5d68c' });
    penPart(g, '#2c1628', p => { p.ellipse(15, 4.4, 13, 13.6, 0.36, 0, TAU); }, { line: 1.2 });
    penLine(g, P.shellLight, 2, p => { p.ellipse(15, 4.4, 13.4, 14, 0.36, Math.PI * 0.9, Math.PI * 1.7); });
    g.restore();
    for (const [x, y] of [[16.4, -34.4], [26.8, -34.4]]) penLimb(g, P.leg, 4, p => { p.moveTo(smMix(18, x, 0.4), -20 + up); p.quadraticCurveTo(x - 1, -28 + up, x, y + up); }, { inner: 0.8, light: P.legLight });
    penPart(g, P.leg, p => { p.moveTo(6, -24 + up); p.quadraticCurveTo(20, -30 + up, 30, -20 + up); p.quadraticCurveTo(30, -10 + up, 20, -8 + up); p.quadraticCurveTo(8, -9 + up, 6, -24 + up); p.closePath(); }, { shade: P.legDark, light: P.legLight, sx: 2.6, sy: 3.4, lx: 1.4, ly: 2, line: 1 });
    for (const [x, y] of [[16.4, -34.4], [26.8, -34.4]]) { penBlob(g, '#2a1020', x, y + up, 4, 4, 0, { line: 0.8 }); penDot(g, '#ffd84a', x + 0.8, y + up - 0.4, 2, 2.2); }
    penFill(g, '#42121c', p => { p.ellipse(24, -14 + up, 5, 3, 0.1, 0, TAU); });
    for (const x of [21.4, 24.4, 27.2]) penSpike(g, x, -16 + up, Math.PI / 2 - 0.1, 5, 1.4, 0, SM_BONE, { line: 0.5 });
    const an = Math.sin(ph) * 2.4;
    penLimb(g, P.legDark, 1.6, p => { p.moveTo(28, -22 + up); p.quadraticCurveTo(40, -36 + an, 47, -31 + an); p.moveTo(28, -20 + up); p.quadraticCurveTo(42, -24 - an, 50, -17 - an); }, { inner: 0.4 });
    for (let i = 0; i < 2; i++) {
      const sw = pose === 1 ? 0 : Math.sin(ph + i * 2.4) * 3.6;
      const lift = pose === 1 ? 0 : Math.max(0, Math.cos(ph + i * 2.4)) * 3.4;
      penLimb(g, P.leg, 5.6, p => { p.moveTo(10 + i * 7, -14 + up); p.quadraticCurveTo(6 + i * 16, -20 + up, 3 + i * 17 + sw, -2 - lift); }, { inner: 0.9, light: P.legLight });
    }
    const [ex, ey, cx, cy, a, open] = pose === 1 ? [38, -30, 36, -48 + Math.sin(ph) * 0.8, -1.5, 0.5] : [35, -10 + up, 33, -13 + up + Math.sin(ph) * 1.2, 0.14, 0.24];
    penLimb(g, P.leg, 7, p => { p.moveTo(23, -15 + up); p.quadraticCurveTo(ex + 4, ey + 3, cx, cy); }, { inner: 1, light: P.legLight });
    g.save();
    g.translate(cx, cy);
    g.rotate(a);
    smClaw(g, 1.42, open, P);
    g.restore();
  }, 2.3, 1, P.halo);
}

// ───────────── 초롱아귀(우두머리) ───────────── 몸의 절반이 입이다. pose 1 = 입을 쩍 벌린다. 이마의 낚싯대와 가짜 등불은 판에서 그린다(smLure)
const SM_ANGL = Object.freeze({ body: '#5b4480', shade: '#2a1a4a', light: '#a78ad8', belly: '#8f7a9c', bellyShade: '#4d3a68', fin: '#c2566a', finShade: '#6a2450', finLight: '#ffa08a', mouth: '#2a0820', gum: '#a8325a', wart: '#7d62a8', halo: '#8e6cd0' });
export const SM_ROD = Object.freeze([14, -66]); // 낚싯대가 솟는 이마
export function smAngler(g, f = 0, pose = 0) {
  const P = SM_ANGL;
  const ph = smPhase(f);
  const up = Math.sin(ph) * 1.4;
  const gape = pose ? 23 : 8 + Math.sin(ph) * 1.4; // 턱이 벌어진 만큼
  penFigure(g, () => {
    // 꼬리
    g.save();
    g.translate(-40, -26 + up);
    g.rotate(Math.sin(ph) * 0.24);
    penPart(g, P.fin, p => { p.moveTo(6, -8); p.quadraticCurveTo(-14, -16, -27, -25); p.quadraticCurveTo(-21, -9, -28, 0); p.quadraticCurveTo(-20, 5, -24, 19); p.quadraticCurveTo(-10, 12, 6, 8); p.closePath(); }, { shade: P.finShade, light: P.finLight, inside: c => { c.strokeStyle = 'rgba(88,16,56,0.6)'; c.lineWidth = 1.4; for (const y of [-14, -4, 4, 11]) { c.beginPath(); c.moveTo(4, y * 0.3); c.lineTo(-23, y * 1.3); c.stroke(); } } });
    g.restore();
    // 등지느러미: 가시가 선 부채
    penPart(g, P.fin, p => { p.moveTo(-34, -46 + up); p.quadraticCurveTo(-32, -72 + up, -23, -76 + up); p.lineTo(-19, -66 + up); p.lineTo(-10, -80 + up); p.lineTo(-6, -67 + up); p.lineTo(3, -76 + up); p.quadraticCurveTo(6, -62 + up, 4, -52 + up); p.closePath(); }, { shade: P.finShade, light: P.finLight });
    // 몸
    penPart(g, P.body, p => penCurve(p, [[-44, -26 + up], [-36, -50 + up], [-12, -64 + up], [16, -64 + up], [36, -50 + up], [44, -36 + up], [36, -24 + up], [22, -8 + up], [-6, 0 + up], [-30, -7 + up]]), {
      shade: P.shade, light: P.light, sx: 5, sy: 6, lx: 2.6, ly: 3.4, line: 1.1,
      inside: c => {
        c.fillStyle = P.belly;
        c.beginPath(); c.ellipse(-2, 2 + up, 34, 15, 0, 0, TAU); c.fill();
        c.fillStyle = P.wart;
        for (const [x, y, r] of [[-28, -40, 4], [-18, -52, 3], [-34, -26, 3], [-8, -56, 2.6], [-22, -30, 2.4], [2, -58, 2]]) { c.beginPath(); c.arc(x, y + up, r, 0, TAU); c.fill(); }
      },
    });
    // 입: 위턱 아래로 까만 속, 아래턱이 앞으로 나온다
    penPart(g, P.mouth, p => { p.moveTo(-12, -30 + up); p.quadraticCurveTo(14, -40 + up, 45, -34 + up); p.quadraticCurveTo(48, -30 + up + gape, 36, -24 + up + gape); p.quadraticCurveTo(8, -14 + up + gape * 0.9, -12, -30 + up); p.closePath(); }, { line: 1.2, inside: c => { c.fillStyle = P.gum; c.beginPath(); c.ellipse(10, -20 + up + gape * 0.7, 17, 6, -0.1, 0, TAU); c.fill(); } });
    penPart(g, P.body, p => { p.moveTo(-14, -31 + up); p.quadraticCurveTo(-4, -15 + up + gape * 0.86, 18, -13 + up + gape); p.quadraticCurveTo(39, -14 + up + gape, 48, -30 + up + gape * 0.7); p.quadraticCurveTo(46, -10 + up + gape, 24, -3 + up + gape * 0.8); p.quadraticCurveTo(-8, 1 + up + gape * 0.4, -20, -20 + up); p.closePath(); }, { shade: P.shade, light: P.light, sx: 2, sy: 5, lx: 1.6, ly: 2, line: 1 });
    for (let i = 0; i < 7; i++) { // 윗니
      const t = i / 6;
      const x = -4 + t * 45;
      const y = -33.4 - Math.sin(t * 2.6) * 3.4 + up;
      penSpike(g, x, y, Math.PI / 2 + (t - 0.5) * 0.2, i % 2 ? 16 : 11, 2.4, i % 2 ? 1.4 : 0.6, SM_BONE, { line: 0.7 });
    }
    for (let i = 0; i < 6; i++) { // 아랫니
      const t = i / 5;
      const x = 2 + t * 41;
      const y = -14.6 + up + gape * (0.9 + t * 0.02) - Math.abs(t - 0.5) * 6 - t * t * 7;
      penSpike(g, x, y, -Math.PI / 2 + 0.14, i % 2 ? 12 : 18, 2.6, -1, SM_BONE, { line: 0.7 });
    }
    // 가슴지느러미
    g.save();
    g.translate(-16, -12 + up);
    g.rotate(0.3 + Math.sin(ph) * 0.3);
    penPart(g, P.fin, p => { p.moveTo(4, -7); p.quadraticCurveTo(-12, -6, -24, 6); p.quadraticCurveTo(-16, 8, -15, 15); p.quadraticCurveTo(-6, 11, 0, 14); p.quadraticCurveTo(6, 6, 4, -7); p.closePath(); }, { shade: P.finShade, light: P.finLight });
    g.restore();
    // 눈: 작고 매섭다
    penBlob(g, P.shade, 14, -48 + up, 9.4, 8.4, 0, { line: 0.6 });
    penBlob(g, '#fff0a0', 15, -47 + up, 6.4, 6.2, 0, { line: 0.8, shade: '#d99a3a', sx: 1, sy: 1.4 });
    penDot(g, PEN_INK, 17, -46.4 + up, 1.9, 4);
    penPart(g, P.body, p => { p.moveTo(2, -54 + up); p.quadraticCurveTo(14, -61 + up, 27, -47 + up); p.quadraticCurveTo(14, -53 + up, 2, -54 + up); p.closePath(); }, { light: P.light, lx: 0.8, ly: 1.2 });
    // 낚싯대가 솟는 혹
    penBlob(g, P.body, SM_ROD[0], SM_ROD[1] + 2 + up, 5, 4.4, 0, { shade: P.shade, light: P.light });
  }, 2.4, 1.2, P.halo);
}
// 가짜 등불: 사람이 켜 둔 종이 등처럼 생겼다. 가운데가 원점
export function smLure(g) {
  penGlow(g, 0, 0, 30, '#ffb84a', 0.9);
  penFigure(g, () => {
    penBlob(g, '#ffcf6a', 0, 0, 8.4, 9.4, 0, { shade: '#e07a3a', light: '#fff6c8', sx: 1.8, sy: 2, lx: 1.4, ly: 1.8 });
    penPart(g, '#7a3a4a', p => { p.rect(-4.6, -11.4, 9.2, 3.2); p.closePath(); }, { line: 0.7 });
    penPart(g, '#7a3a4a', p => { p.rect(-3.8, 8, 7.6, 2.8); p.closePath(); }, { line: 0.7 });
  }, 1.6);
  penLine(g, 'rgba(168,72,40,0.6)', 0.9, p => { for (const x of [-4.4, 0, 4.4]) { p.moveTo(x * 0.7, -8.4); p.quadraticCurveTo(x * 1.5, 0, x * 0.7, 8.4); } });
  penDot(g, '#ffffff', -2.2, -2.6, 2, 2.8);
  for (const s of SM_SIDES) penLine(g, '#c2566a', 1.4, p => { p.moveTo(s * 1.6, 10.6); p.quadraticCurveTo(s * 3, 15, s * 1.2, 19); });
}

// ───────────── 함지박 ───────────── 물에 뜬 사람이 탄다. 뒤쪽 테 → 사람 → 앞쪽 몸통 순서로 그린다. k = 결의 무늬
const SM_WOOD = Object.freeze({ body: '#a9693c', shade: '#6b3a26', light: '#dfa364', rim: '#c98a52', inside: '#4f2c20' });
export function smTubBack(g) {
  const P = SM_WOOD;
  penFigure(g, () => penPart(g, P.rim, p => p.ellipse(0, -9, 20, 9.4, 0, 0, TAU), { shade: P.shade, light: P.light }), 1.8);
  penFill(g, P.inside, p => p.ellipse(0, -8.4, 16.6, 7, 0, 0, TAU));
}
export function smTubFront(g, k = 0) {
  const P = SM_WOOD;
  penFigure(g, () => {
    penPart(g, P.body, p => { p.moveTo(-20, -9); p.quadraticCurveTo(-18.4, 5, -9, 7.6); p.quadraticCurveTo(0, 9.6, 9, 7.6); p.quadraticCurveTo(18.4, 5, 20, -9); p.quadraticCurveTo(10, 0.6, 0, 0.6); p.quadraticCurveTo(-10, 0.6, -20, -9); p.closePath(); }, {
      shade: P.shade, light: P.light, sx: 4, sy: 2.4, lx: 1.4, ly: 1.4, line: 1,
      inside: c => { c.strokeStyle = 'rgba(78,38,22,0.55)'; c.lineWidth = 1.2; for (const x of [-11, -4 + k, 5 - k, 12]) { c.beginPath(); c.moveTo(x, -4); c.quadraticCurveTo(x * 0.96, 3, x * 0.8, 9); c.stroke(); } },
    });
  }, 1.8);
  penLine(g, P.light, 1.4, p => { p.moveTo(-18.4, -6.6); p.quadraticCurveTo(-9, 1.8, 0, 1.8); p.quadraticCurveTo(9, 1.8, 18.4, -6.6); });
  // 두 귀(손잡이)
  for (const s of SM_SIDES) penFigure(g, () => penLimb(g, P.rim, 3, p => { p.moveTo(s * 18.4, -6); p.quadraticCurveTo(s * 25, -5, s * 20, -0.4); }, { inner: 0.7, light: P.light }), 1.3);
}
// 함지박에 꽂은 작은 등불: 멀리서도 사람인 줄 안다
export function smTubLamp(g) {
  penFigure(g, () => penLimb(g, '#7a4a2c', 1.8, p => { p.moveTo(0, 0); p.lineTo(0, -21); p.lineTo(6, -23); }, { inner: 0.4 }), 1.2);
  penGlow(g, 7, -16, 16, '#ffcf6a', 0.95);
  penFigure(g, () => penBlob(g, '#ffd97a', 7, -16.4, 3.6, 4.4, 0, { light: '#fffbe0', shade: '#e08a3a' }), 1.2);
  penOnly(() => penDot(g, '#ffffff', 6.2, -17.4, 1));
}

// ───────────── 뒤집힌 배 ───────────── 바닥을 드러내고 떠 있는 나무배. 둘레에 사람들이 함지박을 대고 매달린다
export function smHull(g) {
  const P = Object.freeze({ body: '#7d5038', shade: '#46281f', light: '#b98356', keel: '#5a3426' });
  const hull = p => { p.moveTo(-58, -4); p.quadraticCurveTo(-56, -22, -34, -28); p.quadraticCurveTo(4, -36, 38, -25); p.quadraticCurveTo(57, -17, 64, -1); p.quadraticCurveTo(52, 13, 28, 18); p.quadraticCurveTo(-6, 24, -40, 17); p.quadraticCurveTo(-57, 11, -58, -4); p.closePath(); };
  penFigure(g, () => {
    penPart(g, P.body, hull, {
      shade: P.shade, light: P.light, sx: 3, sy: 9, lx: 2, ly: 3, line: 1.2,
      inside: c => {
        c.lineCap = 'round';
        // 널의 이음: 바닥을 따라 휘어 뱃머리로 모인다
        for (const [k, w] of [[-0.62, 1.4], [-0.3, 1.5], [0.32, 1.7], [0.66, 1.7]]) {
          c.strokeStyle = 'rgba(48,22,16,0.62)';
          c.lineWidth = w;
          c.beginPath(); c.moveTo(-58, -4 + k * 18); c.quadraticCurveTo(0, -5 + k * 34, 62, -2 + k * 3); c.stroke();
        }
        c.strokeStyle = 'rgba(48,22,16,0.5)';
        c.lineWidth = 1.2;
        for (const [x, y] of [[-30, -20], [8, -23], [34, -12], [-12, -9], [20, 3], [-38, 4], [-4, 12]]) { c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x + 1.4, y + 4); c.stroke(); }
        // 이끼와 물때
        c.fillStyle = 'rgba(70,130,98,0.55)';
        for (const [x, y, rx, ry] of [[-42, 9, 14, 6], [-10, 17, 17, 5], [34, 12, 15, 5], [46, -14, 9, 4]]) { c.beginPath(); c.ellipse(x, y, rx, ry, 0.1, 0, TAU); c.fill(); }
      },
    });
    // 용골: 등뼈처럼 솟은 줄
    penLimb(g, P.keel, 5, p => { p.moveTo(-55, -7); p.quadraticCurveTo(2, -13, 61, -3); }, { inner: 1, light: P.light });
    // 뚫린 구멍
    penFill(g, '#1d0f14', p => { p.moveTo(-28, -22); p.lineTo(-19, -26); p.lineTo(-13, -20); p.lineTo(-4, -22); p.lineTo(-7, -14); p.lineTo(-17, -11); p.lineTo(-22, -15); p.lineTo(-31, -14); p.closePath(); });
    // 부러진 키
    penPart(g, P.body, p => { p.moveTo(-54, -9); p.lineTo(-68, -15); p.lineTo(-70, -2); p.lineTo(-56, 1); p.closePath(); }, { shade: P.shade, light: P.light });
  }, 2.6, 1.2, '#9a7a5a');
  // 따개비
  for (const [x, y, r] of [[14, 11, 2.6], [20, 13.4, 2], [9, 14.4, 1.8], [-46, -9, 2.2], [40, -19, 1.9]]) { penBlob(g, '#d9d2c2', x, y, r, r * 0.86, 0, { line: 0.7, shade: '#8f877c' }); penDot(g, '#4a3a3a', x, y - 0.3, r * 0.34); }
}

// ───────────── 난파선 조각 ───────────── 무쇠집게가 등에 진 배: 들린 뱃머리와 드러난 갈비뼈, 부러진 돛대에 걸린 찢긴 돛. 밑동 가운데가 (0, 0)
export function smWreck(g) {
  const P = Object.freeze({ body: '#74513c', shade: '#38241e', light: '#b48a5e', rib: '#8c6a4c', pale: '#e0c094', sail: '#9d9484', sailLo: '#5b5349', sailHi: '#d2cab6' });
  const hull = p => {
    p.moveTo(-126, -108); p.quadraticCurveTo(-104, -34, -46, 4); p.quadraticCurveTo(14, 34, 74, 20);
    p.lineTo(62, 4); p.lineTo(86, -6); p.lineTo(68, -22); p.lineTo(96, -38); p.lineTo(80, -50);
    p.quadraticCurveTo(4, -44, -66, -92); p.quadraticCurveTo(-98, -112, -126, -108); p.closePath();
  };
  penFigure(g, () => {
    // 돛대 · 활대 · 찢긴 돛
    penLimb(g, P.rib, 14, p => { p.moveTo(-14, -30); p.lineTo(20, -226); }, { inner: 1.4, light: P.light, cap: 'butt' });
    penPart(g, P.pale, p => { p.moveTo(12, -222); p.lineTo(15, -246); p.lineTo(20, -231); p.lineTo(25, -252); p.lineTo(28, -224); p.closePath(); }, { shade: P.rib, sx: 3, sy: 0 });
    penPart(g, P.sail, p => {
      p.moveTo(-74, -166); p.quadraticCurveTo(10, -176, 104, -200); p.quadraticCurveTo(98, -168, 108, -128);
      p.lineTo(92, -140); p.lineTo(84, -104); p.lineTo(66, -132); p.lineTo(50, -92); p.lineTo(30, -122); p.lineTo(16, -106); p.lineTo(-2, -138); p.lineTo(-20, -98); p.lineTo(-36, -128); p.lineTo(-62, -112); p.quadraticCurveTo(-60, -140, -74, -166); p.closePath();
    }, {
      shade: P.sailLo, light: P.sailHi, sx: 6, sy: 9, lx: 2, ly: 4, line: 1.4,
      inside: c => {
        c.strokeStyle = 'rgba(62,54,48,0.5)';
        c.lineWidth = 2;
        for (const x of [-46, -14, 40, 74]) { c.beginPath(); c.moveTo(x, -190); c.quadraticCurveTo(x + 5, -150, x - 2, -100); c.stroke(); }
        c.fillStyle = 'rgba(38,30,34,0.62)'; // 뚫린 구멍
        c.beginPath(); c.ellipse(-34, -146, 9, 6, 0.4, 0, TAU); c.fill();
        c.beginPath(); c.ellipse(62, -164, 12, 7, -0.3, 0, TAU); c.fill();
      },
    });
    penLimb(g, P.rib, 9, p => { p.moveTo(-86, -163); p.lineTo(116, -203); }, { inner: 1.3, light: P.light });
    // 드러난 갈비뼈: 부러진 오른쪽
    for (const [x0, y0, cx, cy, x1, y1, w] of [[52, 6, 118, -4, 128, -66, 9], [44, -4, 104, -26, 104, -92, 8.4], [30, -14, 74, -40, 72, -98, 7.6]]) penLimb(g, P.rib, w, p => { p.moveTo(x0, y0); p.quadraticCurveTo(cx, cy, x1, y1); }, { inner: 1.3, light: P.light });
    // 뱃머리
    penPart(g, P.body, hull, {
      shade: P.shade, light: P.light, sx: 5, sy: 16, lx: 3, ly: 5, line: 1.5,
      inside: c => {
        c.lineCap = 'round';
        c.strokeStyle = 'rgba(44,24,20,0.66)';
        c.lineWidth = 2.4;
        for (const k of [0.24, 0.48, 0.74]) { c.beginPath(); c.moveTo(-124, -106 + k * 8); c.quadraticCurveTo(-60 + k * 14, -70 + k * 96, 92, -46 + k * 70); c.stroke(); }
        c.lineWidth = 1.7;
        for (const [x, y] of [[-78, -72], [-44, -52], [-6, -40], [36, -32], [-60, -44], [-20, -18], [24, -8], [52, -22], [-32, -8], [10, 14]]) { c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x + 3, y + 6); c.stroke(); }
        c.fillStyle = 'rgba(74,132,100,0.55)';
        for (const [x, y, rx, ry] of [[-48, 2, 26, 8], [16, 24, 34, 9], [-84, -48, 16, 8]]) { c.beginPath(); c.ellipse(x, y, rx, ry, 0.35, 0, TAU); c.fill(); }
      },
    });
    // 뱃전: 밝은 테
    penLimb(g, P.light, 6, p => { p.moveTo(-128, -110); p.quadraticCurveTo(-96, -114, -64, -94); p.quadraticCurveTo(4, -46, 80, -52); }, { inner: 1.2, light: P.pale });
    penFill(g, '#1c0f15', p => { p.moveTo(-30, -36); p.lineTo(-16, -40); p.lineTo(-8, -30); p.lineTo(6, -32); p.lineTo(0, -18); p.lineTo(-14, -14); p.lineTo(-22, -20); p.lineTo(-36, -20); p.closePath(); });
  }, 3.4, 1.4, '#a5876a');
  // 늘어진 밧줄과 물풀
  penLine(g, '#3a2a26', 3, p => { p.moveTo(18, -214); p.quadraticCurveTo(-64, -150, -118, -110); p.moveTo(100, -198); p.quadraticCurveTo(116, -150, 104, -92); });
  for (const [x, y, l] of [[-70, -164, 30], [-92, -78, 34], [44, 18, 24], [-18, 20, 26]]) penLimb(g, '#3f7a5a', 4, p => { p.moveTo(x, y); p.quadraticCurveTo(x + 7, y + l * 0.5, x - 3, y + l); }, { inner: 1, light: '#74b088' });
  for (const [x, y, r] of [[-26, 10, 4.6], [-16, 15, 3.6], [32, 22, 4.2], [42, 18, 3], [-98, -84, 3.8]]) { penBlob(g, '#d9d2c2', x, y, r, r * 0.86, 0, { line: 0.9, shade: '#8f877c' }); penDot(g, '#4a3a3a', x, y - 0.4, r * 0.34); }
}
