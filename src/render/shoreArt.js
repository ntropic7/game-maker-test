// 갯마을의 사물: 작은 배 · 돛배 · 해송. 갯마을 이야기 그림(storyShoreArt.js) · 시작 화면(titleArt.js) · 새벽과 결과 그림이 쓴다.
// 붓과 색은 propArt.js와 같다(먹선 · 두 톤 · 빛은 왼쪽 위). 원점은 발밑 가운데, 월드 단위. 그림일 뿐이라 부딪히지 않는다.
import { TAU } from '../core/math.js';
import { penBlob, penFigure, penGlow, penHash, penLimb, penPart, penShadow } from './pen.js';

const SA_WOOD = Object.freeze({ base: '#8a5f45', light: '#c4946a', shade: '#523628' });
const SA_GREY = Object.freeze({ base: '#8d8a8e', light: '#c4c2c8', shade: '#55525e' }); // 바닷바람에 바랜 나무
const SA_ROPE = Object.freeze({ base: '#c2a673', light: '#ecd9a6', shade: '#86693f' });
const SA_HULL = Object.freeze([
  { base: '#8a5f45', light: '#c4946a', shade: '#523628', band: '#4f8fa4' },
  { base: '#77606a', light: '#ad949c', shade: '#483a48', band: '#d9a04a' },
  { base: '#6d6a58', light: '#a6a284', shade: '#413f3c', band: '#c06a58' },
]);

// 선체: 뱃머리가 오른쪽으로 들린 납작한 배. 안이 들여다보인다
function saHull(g, H, w, h) {
  penPart(g, H.shade, p => { p.moveTo(-w, -h * 0.95); p.quadraticCurveTo(-w * 0.2, -h * 0.55, w * 1.06, -h * 1.42); p.quadraticCurveTo(w * 0.3, -h * 0.98, -w, -h * 0.95); p.closePath(); }, { line: 0.7 });
  penPart(g, H.base, p => {
    p.moveTo(-w, -h * 0.95);
    p.quadraticCurveTo(-w * 0.1, -h * 0.42, w * 1.08, -h * 1.44);
    p.quadraticCurveTo(w * 0.94, -h * 0.4, w * 0.6, -0.4);
    p.quadraticCurveTo(0, h * 0.16, -w * 0.78, -0.6);
    p.quadraticCurveTo(-w * 0.96, -h * 0.3, -w, -h * 0.95);
    p.closePath();
  }, {
    shade: H.shade, light: H.light, sx: 5, sy: 4, lx: 1.4, ly: 1.8,
    inside: c => {
      c.strokeStyle = H.band;
      c.lineWidth = 3.4;
      c.beginPath(); c.moveTo(-w, -h * 0.84); c.quadraticCurveTo(-w * 0.1, -h * 0.3, w * 1.08, -h * 1.3); c.stroke();
      c.strokeStyle = H.shade;
      c.lineWidth = 1.1;
      for (const k of [0.36, 0.12]) { c.beginPath(); c.moveTo(-w, -h * (k + 0.12)); c.quadraticCurveTo(-w * 0.1, -h * (k - 0.22), w, -h * (k + 0.52)); c.stroke(); }
      // 바닥에 붙은 따개비와 물때
      c.fillStyle = 'rgba(214,220,226,0.75)';
      for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(-w * 0.7 + i * w * 0.16, -1.6 - penHash(i, w) * 3, 0.9 + penHash(i, 3) * 0.7, 0, TAU); c.fill(); }
    },
  });
}
// ── 작은 배 ── variant 0 바로 놓인 배, 1 갯벌에 기운 배, 2 모래에 엎어 둔 배
export function saBoat(g, variant = 0) {
  const H = SA_HULL[variant % 3];
  if (variant === 2) {
    penShadow(g, 36, 8, 0.44, 4, 1);
    penFigure(g, () => {
      for (const x of [-20, 18]) penPart(g, SA_WOOD.base, p => { p.rect(x - 2, -9, 4, 10); }, { shade: SA_WOOD.shade, sx: 1.4, sy: 0 });
      penPart(g, H.base, p => { p.moveTo(-36, -6); p.quadraticCurveTo(-28, -25, -4, -27); p.quadraticCurveTo(24, -28, 39, -8); p.quadraticCurveTo(0, -1, -36, -6); p.closePath(); }, {
        shade: H.shade, light: H.light, sx: 6, sy: 4, lx: 1.4, ly: 2.2,
        inside: c => { c.strokeStyle = H.shade; c.lineWidth = 1.1; for (const y of [-10, -15, -20]) { c.beginPath(); c.moveTo(-35, y + 2); c.quadraticCurveTo(0, y - 4, 38, y + 1); c.stroke(); } c.fillStyle = 'rgba(214,220,226,0.7)'; for (let i = 0; i < 8; i++) { c.beginPath(); c.arc(-24 + i * 7, -12 - penHash(i, 5) * 9, 1.1, 0, TAU); c.fill(); } },
      });
      penLimb(g, SA_WOOD.shade, 3, p => { p.moveTo(-34, -7); p.quadraticCurveTo(0, -2, 38, -9); }, { inner: 0.6, light: H.light });
    }, 2);
    return;
  }
  penShadow(g, 40, 8, 0.44, 3, 1);
  g.save();
  if (variant === 1) g.rotate(-0.13);
  penFigure(g, () => {
    // 노와 그물 뭉치가 안에 실려 있다
    penLimb(g, SA_GREY.base, 2.2, p => { p.moveTo(-26, -13); p.lineTo(26, -33); }, { inner: 0.6, light: SA_GREY.light });
    penBlob(g, '#5f8a86', -8, -15, 12, 6.4, 0, { shade: '#355452', light: '#95c0b4', sx: 3, sy: 2, inside: c => { c.strokeStyle = '#355452'; c.lineWidth = 0.8; for (let i = -4; i <= 4; i++) { c.beginPath(); c.moveTo(-8 + i * 3.6, -23); c.lineTo(-12 + i * 3.6, -7); c.moveTo(-14 + i * 3.6, -23); c.lineTo(-6 + i * 3.6, -7); c.stroke(); } } });
    for (const x of [-14, -3, 6]) penBlob(g, '#d98a5a', x, -20.4 + Math.abs(x) * 0.08, 2.3, 2.1, 0, { shade: '#94502e', light: '#ffc79a', sx: 0.7, sy: 0.8, line: 0.6 });
    saHull(g, H, 38, 17);
    // 밧줄과 닻
    penLimb(g, SA_ROPE.base, 1.5, p => { p.moveTo(39, -22); p.quadraticCurveTo(48, -10, 54, 0); }, { inner: 0.4 });
  }, 2.1);
  g.restore();
}
// ── 돛배 ── 누런 돛을 반쯤 내린 큰 배. 남쪽 섬의 표지
export function saMast(g) {
  const H = SA_HULL[0];
  penShadow(g, 54, 10, 0.46, 4, 1);
  g.save();
  g.rotate(-0.045);
  penFigure(g, () => {
    penLimb(g, SA_WOOD.base, 4.6, p => { p.moveTo(-2, -20); p.lineTo(4, -132); }, { inner: 0.9, light: SA_WOOD.light });
    penLimb(g, SA_ROPE.base, 1.2, p => { p.moveTo(4, -130); p.lineTo(-50, -20); p.moveTo(4, -130); p.lineTo(56, -30); }, { inner: 0.3 });
    // 돛: 대나무 살이 가로지른 누런 천
    const sail = p => { p.moveTo(-32, -112); p.quadraticCurveTo(2, -120, 38, -122); p.quadraticCurveTo(48, -86, 40, -46); p.quadraticCurveTo(4, -34, -34, -42); p.quadraticCurveTo(-22, -78, -32, -112); p.closePath(); };
    penPart(g, '#b98a4e', sail, {
      shade: '#7c5530', light: '#e6c285', sx: 11, sy: 4, lx: 2, ly: 2,
      inside: c => {
        c.strokeStyle = 'rgba(96,62,36,0.75)';
        c.lineWidth = 1.6;
        for (const y of [-100, -84, -68, -54]) { c.beginPath(); c.moveTo(-36, y); c.quadraticCurveTo(4, y - 5, 48, y - 6); c.stroke(); }
        c.fillStyle = '#d8b077'; c.fillRect(8, -80, 13, 12); // 기운 자리
        c.strokeStyle = '#7c5530'; c.lineWidth = 0.9; c.setLineDash([2, 1.6]); c.strokeRect(8, -80, 13, 12); c.setLineDash([]);
      },
    });
    for (const [x0, y0, x1, y1] of [[-34, -113, 40, -123], [-36, -41, 42, -45]]) penLimb(g, SA_WOOD.light, 2.6, p => { p.moveTo(x0, y0); p.lineTo(x1, y1); }, { inner: 0.6 });
    penPart(g, '#4f8fa4', p => { p.moveTo(4, -133); p.lineTo(26, -138); p.lineTo(21, -132); p.lineTo(27, -126); p.lineTo(4, -128); p.closePath(); }, { shade: '#2c5a72', light: '#9ad0dc', sx: 2, sy: 1.6 });
    saHull(g, H, 52, 23);
    // 뱃머리에 매단 등
    penLimb(g, SA_WOOD.shade, 2, p => { p.moveTo(52, -32); p.lineTo(60, -44); }, { inner: 0.4 });
    penPart(g, '#ffc55a', p => { p.ellipse(60, -38, 4, 5, 0, 0, TAU); p.closePath(); }, { shade: '#d8782e', light: '#fff2c0', sx: 1.2, sy: 1.2, line: 0.7 });
    penGlow(g, 60, -38, 17, '#ffb84a', 0.5);
  }, 2.3);
  g.restore();
}

// ── 해송 ── 바닷바람에 한쪽으로 휜 소나무. 잎은 납작한 구름 여러 장
const SA_PINES = Object.freeze([
  { trunk: [[0, 0], [-5, -26], [6, -50], [24, -72]], w: 6.4, pads: [[26, -80, 27, 11], [4, -62, 20, 8.6], [40, -64, 17, 7], [12, -92, 16, 7.4]] },
  { trunk: [[0, 0], [6, -22], [-4, -44], [-20, -62]], w: 5.8, pads: [[-22, -70, 25, 10], [-2, -54, 17, 7.4], [-36, -56, 15, 6.4], [-10, -82, 15, 7]] },
  { trunk: [[0, 0], [-2, -20], [3, -36], [10, -48]], w: 5, pads: [[11, -56, 21, 9], [-6, -44, 14, 6.4], [16, -68, 12, 6]] },
]);
export function saSeaPine(g, variant = 0) {
  const T = SA_PINES[variant % 3];
  penShadow(g, 24, 7, 0.42, 6, 1);
  penFigure(g, () => {
    const [a, b, c, d] = T.trunk;
    const trunk = p => { p.moveTo(a[0], a[1] + 1); p.bezierCurveTo(b[0], b[1], c[0], c[1], d[0], d[1]); };
    penPart(g, '#8a5a48', p => { p.moveTo(-T.w * 1.9, 1); p.quadraticCurveTo(-T.w * 0.6, -3, -T.w * 0.5, -12); p.lineTo(T.w * 0.5, -12); p.quadraticCurveTo(T.w * 0.6, -3, T.w * 2, 1); p.quadraticCurveTo(0, -1, -T.w * 1.9, 1); p.closePath(); }, { shade: '#50322f', light: '#bb8264', sx: 2.4, sy: 0.6 });
    penLimb(g, '#8a5a48', T.w, trunk, { inner: 0.9, light: '#bb8264' });
    for (const [x, y] of T.pads.slice(1)) penLimb(g, '#6d463a', 2.4, p => { const k = 0.55; p.moveTo(c[0] * k + d[0] * (1 - k), c[1] * k + d[1] * (1 - k)); p.lineTo(x, y + 3); }, { inner: 0.6 });
    for (const [x, y, rx, ry] of [...T.pads].sort((q, r) => r[1] - q[1])) {
      const pad = (o, dx = 0, dy = 0) => { const n = 7; o.moveTo(x - rx + dx, y + ry * 0.5 + dy); for (let i = 0; i < n; i++) { const x0 = x - rx + (i / n) * rx * 2; const x1 = x - rx + ((i + 1) / n) * rx * 2; const top = y - ry * Math.sin(((i + 0.5) / n) * Math.PI) * 1.5; o.quadraticCurveTo((x0 + x1) / 2 + dx, top - ry * 0.5 + dy, x1 + dx, y - ry * Math.sin(((i + 1) / n) * Math.PI) * 0.8 + (i === n - 1 ? ry * 0.5 : 0) + dy); } o.quadraticCurveTo(x + dx, y + ry * 1.1 + dy, x - rx + dx, y + ry * 0.5 + dy); o.closePath(); };
      penPart(g, '#2f6e5e', p => pad(p), {
        shade: '#1c4648', light: '#6fb489', sx: 3, sy: 4, lx: 1.2, ly: 2.2,
        inside: q => { q.strokeStyle = '#8cc99a'; q.globalAlpha = 0.6; q.lineWidth = 1; for (let i = 0; i < 9; i++) { const px = x - rx * 0.8 + penHash(i, x) * rx * 1.5; const py = y - ry * 0.7 + penHash(i, y) * ry * 1.1; q.beginPath(); q.moveTo(px - 2.4, py + 1); q.lineTo(px, py - 2); q.lineTo(px + 2.4, py + 1); q.stroke(); } q.globalAlpha = 1; },
      });
    }
  }, 2);
}
