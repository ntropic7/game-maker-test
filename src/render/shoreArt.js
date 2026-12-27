// v0.33 갯마을의 사물(설계 docs/design/afterlight-v033-road-and-bosses.md §5): 배 · 돛배 · 해송 · 당집 · 갈매기 바위 · 조개 무지 · 건조대 · 그물 · 물레 · 소금 더미 · 돌탑 · 말뚝 · 갯바위 · 갈대 · 항아리.
// 섬마다 하나씩 다른 것이 서 있어 "소금밭 쪽", "큰 배 쪽"처럼 어디쯤인지 알 수 있다(과수원 placeArt.js와 같은 뜻).
// 붓과 색은 propArt.js와 같다(먹선 · 두 톤 · 빛은 왼쪽 위). 원점은 발밑 가운데, 월드 단위. 그림일 뿐이라 부딪히지 않는다.
import { TAU } from '../core/math.js';
import { penBlob, penCurve, penDot, penFigure, penFill, penGlow, penHash, penLimb, penLine, penOnly, penPart, penShadow } from './pen.js';

const SA_WOOD = Object.freeze({ base: '#8a5f45', light: '#c4946a', shade: '#523628' });
const SA_GREY = Object.freeze({ base: '#8d8a8e', light: '#c4c2c8', shade: '#55525e' }); // 바닷바람에 바랜 나무
const SA_ROCK = Object.freeze({ base: '#6f7790', light: '#aab4cc', shade: '#434963' });
const SA_ROPE = Object.freeze({ base: '#c2a673', light: '#ecd9a6', shade: '#86693f' });
const SA_TILE = Object.freeze({ base: '#46597e', light: '#89a0c6', shade: '#293350' });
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
// ── 나룻배 ── v0.33 떠내려온 배(core/driftBoat.js). 사람이 안에 서므로 두 장으로 나눈다: part 0 배 안쪽과 뒤쪽 뱃전 · 등롱 장대, part 1 앞쪽 옆구리.
// 뱃머리는 오른쪽. SA_FERRY_SEATS = 여덟 사람이 서는 자리(발밑, 뒷줄 넷 다음 앞줄 넷)
export const SA_FERRY_SEATS = Object.freeze([[-34, -20], [-12, -19], [11, -20], [33, -23], [-45, -11], [-22, -9], [1, -9], [24, -11]].map(Object.freeze));
const SA_FERRY = Object.freeze({ w: 66, h: 27 });
export function saFerry(g, part = 0) {
  const { w, h } = SA_FERRY;
  const H = SA_HULL[0];
  // 가까운 뱃전의 선. 앞 · 뒤 두 장이 같은 선에서 만난다
  const rim = p => p.quadraticCurveTo(-w * 0.1, -h * 0.36, w * 1.08, -h * 1.3);
  if (part === 0) {
    penShadow(g, w * 0.98, 11, 0.4, 3, 2);
    penFigure(g, () => {
      // 뒤쪽 등롱 장대
      penLimb(g, SA_WOOD.base, 3, p => { p.moveTo(-w * 0.86, -h * 0.9); p.quadraticCurveTo(-w * 0.92, -h * 2.2, -w * 0.84, -h * 3.05); }, { inner: 0.8, light: SA_WOOD.light });
      penLimb(g, SA_WOOD.shade, 1.7, p => { p.moveTo(-w * 0.84, -h * 3.0); p.lineTo(-w * 0.62, -h * 3.02); }, { inner: 0.4 });
      penPart(g, H.shade, p => {
        p.moveTo(-w, -h * 0.84);
        p.quadraticCurveTo(-w * 0.4, -h * 1.16, w * 0.2, -h * 1.1);
        p.quadraticCurveTo(w * 0.7, -h * 1.12, w * 1.08, -h * 1.5);
        p.lineTo(w * 1.08, -h * 1.3);
        p.quadraticCurveTo(w * 0.1, h * 0.1, -w, -h * 0.84);
        p.closePath();
      }, { shade: '#382420', light: H.base, sx: 0, sy: 6, lx: 0, ly: 1.6 });
      penBlob(g, '#f0b64a', -w * 0.62, -h * 2.74, 6.4, 7.6, 0, { shade: '#c97a22', light: '#fff0b8', sx: 2, sy: 2, inside: c => { c.strokeStyle = 'rgba(140,72,24,0.65)'; c.lineWidth = 0.8; for (const k of [-3, 0, 3]) { c.beginPath(); c.ellipse(-w * 0.62, -h * 2.74, Math.abs(k) + 1.4, 7.4, 0, 0, TAU); c.stroke(); } } });
    }, 2.2);
    return;
  }
  penFigure(g, () => {
    penPart(g, H.base, p => {
      p.moveTo(-w, -h * 0.84);
      rim(p);
      p.quadraticCurveTo(w * 0.96, -h * 0.34, w * 0.62, 1);
      p.quadraticCurveTo(0, h * 0.2, -w * 0.8, 0.6);
      p.quadraticCurveTo(-w * 0.98, -h * 0.26, -w, -h * 0.84);
      p.closePath();
    }, {
      shade: H.shade, light: H.light, sx: 6, sy: 5, lx: 1.6, ly: 2,
      inside: c => {
        c.strokeStyle = H.band;
        c.lineWidth = 4.4;
        c.beginPath(); c.moveTo(-w, -h * 0.72); c.quadraticCurveTo(-w * 0.1, -h * 0.24, w * 1.08, -h * 1.17); c.stroke();
        c.strokeStyle = H.shade;
        c.lineWidth = 1.2;
        for (const k of [0.34, 0.1]) { c.beginPath(); c.moveTo(-w, -h * (k + 0.1)); c.quadraticCurveTo(-w * 0.1, -h * (k - 0.24), w, -h * (k + 0.46)); c.stroke(); }
        // 덧댄 널판과 못
        c.fillStyle = H.light; c.fillRect(-w * 0.34, -h * 0.36, 17, 8);
        c.fillStyle = H.shade; for (const x of [-w * 0.34 + 2, -w * 0.34 + 14]) c.fillRect(x, -h * 0.36 + 3, 1.6, 1.6);
        c.fillStyle = 'rgba(214,220,226,0.75)';
        for (let i = 0; i < 11; i++) { c.beginPath(); c.arc(-w * 0.72 + i * w * 0.14, -0.6 - penHash(i, w) * 3, 0.9 + penHash(i, 3) * 0.8, 0, TAU); c.fill(); }
      },
    });
    // 뱃전의 굵은 나무
    penLimb(g, SA_WOOD.light, 3.2, p => { p.moveTo(-w, -h * 0.84); rim(p); }, { inner: 1, light: '#e2b98a' });
    // 뱃머리에 감긴 밧줄
    penLimb(g, SA_ROPE.base, 2.2, p => { p.moveTo(w * 0.84, -h * 1.0); p.quadraticCurveTo(w * 0.9, -h * 0.6, w * 0.8, -h * 0.42); }, { inner: 0.6, light: SA_ROPE.light });
  }, 2.2);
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

// ── 당집 ── 바다에 나가는 사람들이 비는 작은 기와집. 금줄과 색 천
export function saShrine(g) {
  penShadow(g, 46, 10, 0.46, 5, 1);
  penFigure(g, () => {
    penPart(g, SA_ROCK.base, p => { p.moveTo(-40, 1); p.lineTo(-37, -9); p.lineTo(37, -9); p.lineTo(40, 1); p.closePath(); }, { shade: SA_ROCK.shade, light: SA_ROCK.light, sx: 0, sy: 3, lx: 0, ly: 1.6, inside: c => { c.strokeStyle = SA_ROCK.shade; c.lineWidth = 1; c.beginPath(); for (const x of [-26, -10, 6, 22]) { c.moveTo(x, -9); c.lineTo(x + 1, 1); } c.stroke(); } });
    penPart(g, '#d2c4b4', p => { p.rect(-29, -42, 58, 34); }, { shade: '#8f7f88', light: '#f4e8d6', sx: 6, sy: 0, lx: 1.6, ly: 0 });
    // 두 짝 문: 안에서 촛불이 샌다
    for (const x of [-12, 0]) penPart(g, '#8c4a42', p => { p.rect(x, -37, 12, 28); }, { shade: '#582c30', light: '#c07a62', sx: 2, sy: 0, lx: 1, ly: 1, inside: c => { c.fillStyle = '#ffdc8a'; for (let r = 0; r < 3; r++) for (let i = 0; i < 2; i++) c.fillRect(x + 2.2 + i * 4.4, -34.4 + r * 5, 3, 3.4); } });
    penGlow(g, 0, -28, 22, '#ffb84a', 0.38);
    for (const x of [-29, 25]) penPart(g, '#9c5044', p => { p.rect(x, -43, 4.4, 35); }, { shade: '#622c30', light: '#d08a6c', sx: 1.8, sy: 0, lx: 1, ly: 0 });
    penPart(g, '#4f9a86', p => { p.rect(-33, -47, 66, 5); }, { shade: '#2b6660', light: '#8fd0b8', sx: 0, sy: 1.6, lx: 0, ly: 1 });
    penPart(g, SA_TILE.base, p => { p.moveTo(-49, -45); p.quadraticCurveTo(-34, -49, -25, -66); p.quadraticCurveTo(-22, -73, -16, -73); p.lineTo(16, -73); p.quadraticCurveTo(22, -73, 25, -66); p.quadraticCurveTo(34, -49, 49, -45); p.quadraticCurveTo(48, -41, 40, -41); p.quadraticCurveTo(0, -48, -40, -41); p.quadraticCurveTo(-48, -41, -49, -45); p.closePath(); }, {
      shade: SA_TILE.shade, light: SA_TILE.light, sx: 7, sy: 3, lx: 1.4, ly: 2,
      inside: c => { c.lineWidth = 1.4; for (let i = -7; i <= 7; i++) { c.strokeStyle = i % 2 ? SA_TILE.shade : 'rgba(142,162,198,0.6)'; c.beginPath(); c.moveTo(i * 2.2, -73); c.quadraticCurveTo(i * 3.6, -58, i * 5.8, -41); c.stroke(); } },
    });
    penPart(g, '#33406a', p => { p.moveTo(-20, -72); p.quadraticCurveTo(-18, -79, -13, -77); p.lineTo(13, -77); p.quadraticCurveTo(18, -79, 20, -72); p.closePath(); }, { shade: '#1e2648', light: SA_TILE.light, sx: 2, sy: 1.6 });
    // 금줄: 새끼줄에 흰 종이와 색 천
    penLimb(g, SA_ROPE.base, 3, p => { p.moveTo(-28, -39); p.quadraticCurveTo(0, -30, 28, -39); }, { inner: 0.7, light: SA_ROPE.light });
    for (const [x, y, c] of [[-19, -36, '#f4f0e6'], [-9, -34, '#6fb0c6'], [2, -33.4, '#f4f0e6'], [12, -34.4, '#e0a850'], [21, -36.6, '#f4f0e6']]) penPart(g, c, p => { p.moveTo(x - 1.9, y); p.lineTo(x + 1.9, y); p.lineTo(x + 1.4, y + 10); p.lineTo(x - 0.4, y + 7); p.lineTo(x - 2, y + 10); p.closePath(); }, { line: 0.6 });
  }, 2.1);
}

// ── 갈매기 바위 ── variant 0 큰 바위 둘과 갈매기, 1 넓적한 바위
export function saCrag(g, variant = 0) {
  penShadow(g, variant ? 36 : 44, 10, 0.46, 6, 1);
  const rock = (pts, k) => penPart(g, SA_ROCK.base, p => penCurve(p, pts), {
    shade: SA_ROCK.shade, light: SA_ROCK.light, sx: 9 * k, sy: 4, lx: 2, ly: 2.4,
    inside: c => {
      c.strokeStyle = SA_ROCK.shade; c.lineWidth = 1.5; c.beginPath();
      const [x, y] = pts[2]; c.moveTo(x + 2, y + 4); c.lineTo(x + 7 * k, y + 24 * k); c.lineTo(x + 2, y + 40 * k); c.moveTo(x + 7 * k, y + 24 * k); c.lineTo(x + 18 * k, y + 32 * k); c.stroke();
      // 물이 드는 높이까지는 따개비와 해초
      c.fillStyle = 'rgba(58,84,82,0.85)'; c.fillRect(-60, -9, 120, 12);
      c.fillStyle = 'rgba(222,226,232,0.8)'; for (let i = 0; i < 22; i++) { c.beginPath(); c.arc(-44 + i * 4.2, -10 + penHash(i, k) * 5, 0.8 + penHash(i, 9) * 0.9, 0, TAU); c.fill(); }
    },
  });
  penFigure(g, () => {
    if (variant) {
      rock([[-38, 1], [-34, -18], [-16, -30], [10, -27], [31, -17], [38, 1, 1]], 0.7);
      return;
    }
    rock([[4, 1], [6, -34], [18, -58], [31, -52], [42, -22], [45, 1, 1]], 0.9);
    rock([[-42, 1], [-38, -40], [-22, -76], [-6, -80], [8, -44], [16, 1, 1]], 1);
    // 앉은 갈매기 둘
    for (const [x, y, s] of [[-15, -80, 1], [24, -57, -1]]) {
      g.save(); g.translate(x, y); g.scale(s, 1);
      penLine(g, '#d99a4a', 1.2, p => { p.moveTo(-1, 0); p.lineTo(-1, -4); p.moveTo(2, 0); p.lineTo(2, -4); });
      penPart(g, '#f0f2f6', p => { p.moveTo(-11, -7); p.quadraticCurveTo(-4, -2, 4, -4); p.quadraticCurveTo(9, -6, 8, -13); p.quadraticCurveTo(7, -18, 2.6, -16.6); p.quadraticCurveTo(0, -15, 0, -11); p.quadraticCurveTo(-5, -11, -11, -7); p.closePath(); }, { shade: '#a9b2c6', sx: 1.8, sy: 1.8 });
      penPart(g, '#7d8aa6', p => { p.moveTo(-12, -7.6); p.quadraticCurveTo(-4, -12, 3, -8); p.quadraticCurveTo(-3, -4, -12, -7.6); p.closePath(); }, { shade: '#505c7a', sx: 1, sy: 1, line: 0.7 });
      penPart(g, '#e8a040', p => { p.moveTo(7.6, -14.6); p.lineTo(12.6, -12.8); p.lineTo(7.6, -12); p.closePath(); }, { line: 0.6 });
      penDot(g, '#1a1424', 5.4, -14.4, 0.9);
      g.restore();
    }
  }, 2.3);
}

// ── 조개 무지 ── 까먹은 조개껍데기를 쌓은 더미
export function saMound(g, variant = 0) {
  const k = variant ? 0.62 : 1;
  penShadow(g, 40 * k, 9 * k, 0.42, 3, 1);
  g.save();
  g.scale(k, k);
  penFigure(g, () => {
    penPart(g, '#c3b8c2', p => { p.moveTo(-40, 1); p.quadraticCurveTo(-30, -14, -14, -26); p.quadraticCurveTo(-2, -36, 10, -26); p.quadraticCurveTo(30, -14, 40, 1); p.quadraticCurveTo(0, 5, -40, 1); p.closePath(); }, {
      shade: '#857a90', light: '#f0e8ec', sx: 10, sy: 4, lx: 2, ly: 2,
      inside: c => {
        for (let i = 0; i < 74; i++) {
          const x = -36 + penHash(i, 1) * 72;
          const y = -1 - penHash(i, 2) * 30;
          const r = 2 + penHash(i, 4) * 2.8;
          const a = penHash(i, 6) * TAU;
          c.fillStyle = ['#efe6ea', '#d9c6cf', '#b7a7bb', '#f7f1f0'][i % 4];
          c.strokeStyle = 'rgba(96,80,108,0.7)';
          c.lineWidth = 0.7;
          c.beginPath(); c.arc(x, y, r, a, a + Math.PI * 1.25); c.closePath(); c.fill(); c.stroke();
        }
      },
    });
    penLimb(g, SA_WOOD.base, 2.6, p => { p.moveTo(16, -10); p.lineTo(30, -40); }, { inner: 0.6, light: SA_WOOD.light }); // 꽂아 둔 호미
    penPart(g, '#8b93a8', p => { p.moveTo(27, -39); p.quadraticCurveTo(37, -48, 41, -38); p.quadraticCurveTo(35, -38, 32, -34); p.closePath(); }, { shade: '#4f566c', light: '#d2d8e6', sx: 1.4, sy: 1 });
  }, 2);
  g.restore();
}

// ── 생선 건조대 ── 줄에 꿴 물고기
export function saRack(g) {
  penShadow(g, 34, 6, 0.36, 2, 0.6);
  penFigure(g, () => {
    for (const x of [-27, 27]) penLimb(g, SA_GREY.base, 3, p => { p.moveTo(x - 6, 0); p.lineTo(x + 1, -44); p.moveTo(x + 7, 0); p.lineTo(x - 1, -44); }, { inner: 0.7, light: SA_GREY.light });
    for (const y of [-40, -23]) penLimb(g, SA_GREY.base, 2.6, p => { p.moveTo(-33, y); p.quadraticCurveTo(0, y + 2.4, 33, y); }, { inner: 0.6, light: SA_GREY.light });
    for (const [row, y0] of [[0, -39], [1, -22]]) for (let i = 0; i < 6; i++) {
      const x = -23 + i * 9.2 + row * 1.6;
      penPart(g, i % 3 === 1 ? '#c7a07a' : '#9fb2c6', p => { p.moveTo(x, y0); p.quadraticCurveTo(x + 4, y0 + 4, x + 1.4, y0 + 11); p.lineTo(x + 3.4, y0 + 15); p.lineTo(x - 3.4, y0 + 15); p.lineTo(x - 1.4, y0 + 11); p.quadraticCurveTo(x - 4, y0 + 4, x, y0); p.closePath(); }, { shade: i % 3 === 1 ? '#80603f' : '#5d6d88', light: '#eaf1f6', sx: 1.3, sy: 1, lx: 0.7, ly: 0.7, line: 0.7 });
      penDot(g, '#241a2c', x - 0.4, y0 + 3.4, 0.6);
    }
  }, 1.7);
}
// ── 그물 걸이 ── 장대 셋에 널어 말리는 그물과 부표
export function saNetrack(g) {
  penShadow(g, 44, 7, 0.36, 2, 0.6);
  penFigure(g, () => {
    for (const x of [-40, 0, 40]) penLimb(g, SA_WOOD.base, 3.4, p => { p.moveTo(x, 1); p.lineTo(x + 1, -56); }, { inner: 0.8, light: SA_WOOD.light });
    const net = p => { p.moveTo(-40, -53); p.quadraticCurveTo(-20, -42, 0, -53); p.quadraticCurveTo(20, -42, 40, -53); p.quadraticCurveTo(44, -30, 37, -13); p.quadraticCurveTo(18, -4, 2, -12); p.quadraticCurveTo(-18, -4, -38, -14); p.quadraticCurveTo(-34, -34, -40, -53); p.closePath(); };
    penPart(g, 'rgba(94,136,140,0.5)', net, {
      line: 1.2, ink: 'rgba(28,44,52,0.9)',
      inside: c => { c.strokeStyle = 'rgba(168,206,200,0.85)'; c.lineWidth = 0.9; c.beginPath(); for (let i = -16; i <= 16; i++) { c.moveTo(i * 6 - 26, -60); c.lineTo(i * 6 + 26, 0); c.moveTo(i * 6 + 26, -60); c.lineTo(i * 6 - 26, 0); } c.stroke(); },
    });
    for (let i = 0; i < 9; i++) { const x = -38 + i * 9.5; const s = (x + 40) % 40; penBlob(g, i % 2 ? '#d98a5a' : '#ece0ce', x, -52 + Math.sin((s / 40) * Math.PI) * 8.4, 2.7, 2.3, 0, { shade: i % 2 ? '#94502e' : '#a596a0', light: '#fff4e2', sx: 0.8, sy: 0.8, line: 0.6 }); }
  }, 1.8);
}
// ── 무자위 ── 바닷물을 퍼 올리는 물레
export function saWheel(g) {
  penShadow(g, 34, 7, 0.4, 3, 1);
  penFigure(g, () => {
    penPart(g, SA_WOOD.base, p => { p.moveTo(-34, 0); p.lineTo(-30, -7); p.lineTo(34, -7); p.lineTo(36, 0); p.closePath(); }, { shade: SA_WOOD.shade, light: SA_WOOD.light, sx: 0, sy: 2, lx: 0, ly: 1.4 });
    for (const x of [-15, 15]) penLimb(g, SA_WOOD.base, 3.2, p => { p.moveTo(x * 1.3, -5); p.lineTo(0, -30); }, { inner: 0.7, light: SA_WOOD.light });
    penPart(g, SA_WOOD.shade, p => { p.arc(0, -30, 26, 0, TAU); p.arc(0, -30, 21, 0, TAU, true); p.closePath(); }, { shade: '#3c2620', light: SA_WOOD.light, sx: 2, sy: 2, lx: 1.2, ly: 1.4 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      penLimb(g, SA_WOOD.base, 2.2, p => { p.moveTo(0, -30); p.lineTo(Math.cos(a) * 24, -30 + Math.sin(a) * 24); }, { inner: 0.6, light: SA_WOOD.light });
      g.save(); g.translate(Math.cos(a) * 26, -30 + Math.sin(a) * 26); g.rotate(a);
      penPart(g, '#b98a5c', p => { p.rect(-3, -7, 5.4, 14); }, { shade: SA_WOOD.shade, light: '#e6c08c', sx: 1.4, sy: 2, line: 0.7 });
      g.restore();
    }
    penBlob(g, '#e2a848', 0, -30, 4.4, 4.4, 0, { shade: '#96601f', light: '#ffe9a8', sx: 1.2, sy: 1.3 });
    // 떨어지는 물
    penOnly(() => { g.strokeStyle = 'rgba(176,222,240,0.8)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(26, -22); g.quadraticCurveTo(32, -12, 31, -4); g.moveTo(23, -14); g.quadraticCurveTo(27, -8, 27, -3); g.stroke(); });
  }, 2);
}
// ── 소금 더미 ── variant 0 큰 더미와 고무래, 1 작은 더미
export function saSaltpile(g, variant = 0) {
  const k = variant ? 0.66 : 1;
  penShadow(g, 25 * k, 6 * k, 0.38, 2, 0.6);
  g.save();
  g.scale(k, k);
  penFigure(g, () => {
    penPart(g, '#dfe6ef', p => { p.moveTo(-25, 1); p.quadraticCurveTo(-14, -14, -4, -29); p.quadraticCurveTo(0, -34, 5, -29); p.quadraticCurveTo(14, -14, 25, 1); p.quadraticCurveTo(0, 5, -25, 1); p.closePath(); }, {
      shade: '#98a4c0', light: '#ffffff', sx: 9, sy: 3, lx: 2, ly: 1.6,
      inside: c => { c.fillStyle = '#ffffff'; for (let i = 0; i < 16; i++) { c.beginPath(); c.arc(-18 + penHash(i, 2) * 34, -2 - penHash(i, 5) * 22, 0.7 + penHash(i, 7) * 0.8, 0, TAU); c.fill(); } },
    });
    if (!variant) {
      penLimb(g, SA_WOOD.base, 2.4, p => { p.moveTo(8, -6); p.lineTo(24, -46); }, { inner: 0.6, light: SA_WOOD.light });
      penPart(g, SA_WOOD.light, p => { p.moveTo(14, -48); p.lineTo(33, -41); p.lineTo(31.4, -37); p.lineTo(12.6, -44); p.closePath(); }, { shade: SA_WOOD.base, sx: 1.2, sy: 1 });
    }
  }, 1.9);
  g.restore();
}
// ── 돌탑 ── 비는 마음으로 하나씩 올린 돌
export function saCairn(g, variant = 0) {
  const n = variant ? 4 : 6;
  penShadow(g, 17, 5, 0.4, 2, 0.6);
  penFigure(g, () => {
    let y = 0;
    for (let i = 0; i < n; i++) {
      const w = (14 - i * 1.9) * (variant ? 0.9 : 1);
      const h = 5.2 - i * 0.42;
      penBlob(g, i % 2 ? '#7f87a0' : SA_ROCK.base, Math.sin(i * 2.4 + variant) * 1.6, y - h, w, h, 0, { shade: SA_ROCK.shade, light: SA_ROCK.light, sx: 3, sy: 2, lx: 1, ly: 1.3 });
      y -= h * 1.62;
    }
    penLine(g, '#5d8a6e', 1.6, p => { p.moveTo(-12, -2); p.quadraticCurveTo(-7, 1, -2, 0); });
  }, 1.8);
}
// ── 말뚝 ── 갯벌에 박은 말뚝. variant 1은 그물을 두른 셋
export function saStake(g, variant = 0) {
  if (variant) {
    penShadow(g, 30, 4, 0.3, 1, 0.4);
    penFigure(g, () => {
      for (const [x, h] of [[-28, 27], [0, 31], [28, 26]]) penLimb(g, SA_GREY.shade, 3.2, p => { p.moveTo(x, 1); p.lineTo(x + 1, -h); }, { inner: 0.7, light: SA_GREY.base });
      penPart(g, 'rgba(84,120,126,0.42)', p => { p.moveTo(-28, -23); p.quadraticCurveTo(-14, -17, 0, -26); p.quadraticCurveTo(14, -17, 28, -22); p.lineTo(28, -2); p.quadraticCurveTo(0, 2, -28, -2); p.closePath(); }, { line: 0.9, ink: 'rgba(28,44,52,0.8)', inside: c => { c.strokeStyle = 'rgba(150,190,190,0.75)'; c.lineWidth = 0.8; c.beginPath(); for (let i = -9; i <= 9; i++) { c.moveTo(i * 6 - 14, -30); c.lineTo(i * 6 + 14, 2); c.moveTo(i * 6 + 14, -30); c.lineTo(i * 6 - 14, 2); } c.stroke(); } });
    }, 1.6);
    return;
  }
  penShadow(g, 7, 2.6, 0.34);
  penFigure(g, () => {
    penLimb(g, SA_GREY.shade, 5, p => { p.moveTo(0, 0.6); p.lineTo(1.4, -28); }, { inner: 0.8, light: SA_GREY.base, cap: 'butt' });
    penBlob(g, SA_GREY.light, 1.4, -28, 2.6, 1.2, 0, { line: 0.6 });
    penLimb(g, SA_ROPE.base, 2, p => { p.moveTo(-2.6, -18); p.quadraticCurveTo(1, -15.4, 4, -18.4); p.moveTo(-2.4, -15); p.quadraticCurveTo(1, -12.6, 4, -15.4); }, { inner: 0.4 });
    penFill(g, '#4d6a54', p => { p.moveTo(-3, 0); p.quadraticCurveTo(-3.4, -7, 0, -8); p.quadraticCurveTo(4, -7, 3.4, 0); p.closePath(); });
  }, 1.6);
}
// ── 갯바위 ── 따개비와 해초가 붙은 낮은 바위
export function saTiderock(g, variant = 0) {
  const k = 0.8 + (variant % 3) * 0.24;
  penShadow(g, 17 * k, 5 * k, 0.4, 2, 0.6);
  g.save();
  g.scale(variant % 2 ? -k : k, k);
  penFigure(g, () => {
    penPart(g, '#5d6480', p => penCurve(p, [[-16, 1], [-14, -8], [-5, -14], [7, -12], [15, -5], [17, 1, 1]]), {
      shade: '#383d58', light: '#929bb8', sx: 4, sy: 3, lx: 1.2, ly: 1.6,
      inside: c => {
        c.fillStyle = '#4d6a54'; c.beginPath(); c.moveTo(-18, 3); c.quadraticCurveTo(-12, -6, -5, -3); c.quadraticCurveTo(2, -7, 8, -2); c.quadraticCurveTo(14, -4, 19, 3); c.closePath(); c.fill();
        c.fillStyle = '#dfe2ea'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(-11 + penHash(i, k) * 22, -5 - penHash(i, 3) * 6, 0.9 + penHash(i, 8) * 0.7, 0, TAU); c.fill(); }
      },
    });
  }, 1.7);
  g.restore();
}
// ── 갈대 ── 섬 가장자리의 키 큰 갈대 포기
export function saReeds(g, variant = 0) {
  penShadow(g, 13, 3.6, 0.32, 1, 0.4);
  penFigure(g, () => {
    const n = 7 + (variant % 3);
    for (let i = 0; i < n; i++) {
      const x = -11 + (i / (n - 1)) * 22;
      const h = 22 + penHash(i, variant) * 17;
      const lean = (penHash(i, variant + 4) - 0.4) * 12;
      penLimb(g, i % 2 ? '#8b8a5a' : '#a9a56c', 1.9, p => { p.moveTo(x, 0.6); p.quadraticCurveTo(x + lean * 0.2, -h * 0.6, x + lean, -h); }, { inner: 0.4 });
      if (i % 2 === 0) penPart(g, '#c9a98a', p => { p.ellipse(x + lean * 1.12, -h - 3, 2.2, 6, lean * 0.03, 0, TAU); p.closePath(); }, { shade: '#8a6a58', light: '#efd9be', sx: 0.9, sy: 1, line: 0.6 });
    }
  }, 1.3);
}
// ── 젓갈 항아리 ── 옹기 셋
export function saJars(g) {
  penShadow(g, 27, 6, 0.4, 2, 0.8);
  penFigure(g, () => {
    for (const [x, y, k] of [[4, -3, 1.08], [-15, 0, 0.86], [19, 1, 0.72]]) {
      g.save(); g.translate(x, y); g.scale(k, k);
      penPart(g, '#8a5648', p => { p.moveTo(-7, 0); p.quadraticCurveTo(-14, -12, -8, -23); p.lineTo(8, -23); p.quadraticCurveTo(14, -12, 7, 0); p.quadraticCurveTo(0, 2.6, -7, 0); p.closePath(); }, { shade: '#4d2c30', light: '#c48a70', sx: 4, sy: 1.4, lx: 1.4, ly: 1, inside: c => { c.strokeStyle = 'rgba(232,190,150,0.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-12, -14); c.quadraticCurveTo(0, -10.6, 12, -14); c.stroke(); } });
      penPart(g, '#a4705c', p => { p.ellipse(0, -23, 9.4, 3.2, 0, 0, TAU); p.closePath(); }, { shade: '#6b4038', light: '#d8a58a', sx: 1, sy: 1 });
      penPart(g, '#8d6a5a', p => { p.ellipse(0, -25, 7.2, 2.6, 0, Math.PI, TAU); p.quadraticCurveTo(0, -22.4, -7.2, -25); p.closePath(); }, { shade: '#5a3c36', light: '#cda288', sx: 1, sy: 0.6 });
      penDot(g, '#5a3c36', 0, -28, 1.6, 1.1);
      g.restore();
    }
  }, 1.8);
}
// ── 떠내려온 항아리 하나 ── 천으로 덮고 끈으로 묶었다(core/tide.js jars)
export function saJar(g) {
  penShadow(g, 13, 4.4, 0.4, 1.5, 0.8);
  penFigure(g, () => {
    penPart(g, '#a5664e', p => { p.moveTo(-6.6, 0); p.quadraticCurveTo(-15, -11, -8.4, -22); p.lineTo(8.4, -22); p.quadraticCurveTo(15, -11, 6.6, 0); p.quadraticCurveTo(0, 2.4, -6.6, 0); p.closePath(); }, {
      shade: '#5d3230', light: '#e0a27c', sx: 3.4, sy: 1.6, lx: 1.6, ly: 1.2,
      inside: c => { c.strokeStyle = 'rgba(70,34,32,0.7)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-14, -12.4); c.quadraticCurveTo(0, -9.4, 14, -12.4); c.stroke(); },
    });
    penPart(g, '#efe2c4', p => { p.moveTo(-9.8, -19.6); p.quadraticCurveTo(-9.4, -28, 0, -28.6); p.quadraticCurveTo(9.4, -28, 9.8, -19.6); p.quadraticCurveTo(6, -17, 3.4, -19.6); p.quadraticCurveTo(0, -16.6, -3.4, -19.6); p.quadraticCurveTo(-6, -17, -9.8, -19.6); p.closePath(); }, { shade: '#b39b74', light: '#fffaea', sx: 2.4, sy: 1.4, lx: 1, ly: 1 });
    penLimb(g, '#3f7f9a', 2, p => { p.moveTo(-9, -21.6); p.quadraticCurveTo(0, -18.8, 9, -21.6); }, { inner: 0.5, light: '#8fd0de' });
  }, 1.9);
}
// ── 통발 ── 대나무 통발과 부표
export function saPots(g) {
  penShadow(g, 20, 5, 0.36, 2, 0.6);
  penFigure(g, () => {
    for (const [x, y, k] of [[-7, 0, 1], [11, 1, 0.8]]) {
      penPart(g, '#a08a5c', p => { p.moveTo(x - 9 * k, y); p.quadraticCurveTo(x - 10 * k, y - 15 * k, x, y - 16 * k); p.quadraticCurveTo(x + 10 * k, y - 15 * k, x + 9 * k, y); p.quadraticCurveTo(x, y + 2, x - 9 * k, y); p.closePath(); }, { shade: '#64513a', light: '#dcc890', sx: 2.6, sy: 1, lx: 1, ly: 1, inside: c => { c.strokeStyle = '#64513a'; c.lineWidth = 0.9; c.beginPath(); for (let i = -4; i <= 4; i++) { c.moveTo(x + i * 2.4 * k, y - 17 * k); c.lineTo(x + i * 2.2 * k, y + 2); } for (const q of [5, 10]) { c.moveTo(x - 10 * k, y - q * k); c.lineTo(x + 10 * k, y - q * k); } c.stroke(); } });
      penBlob(g, '#2b2436', x, y - 6 * k, 3.4 * k, 3.6 * k, 0, { line: 0.6 });
    }
    penBlob(g, '#d98a5a', 1.4, -2.6, 4, 3.6, 0, { shade: '#94502e', light: '#ffc79a', sx: 1.1, sy: 1.1, lx: 0.8, ly: 0.9 });
  }, 1.6);
}

// ── 진주조개(줍는 것) ── 부채꼴 흰 조개. 몹 조개(어둡고 이빨이 있다)와 헷갈리지 않게 밝고 눈이 없다. open = 다 꺼내 먹은 빈 껍데기
export function saPearlShell(g, open = false) {
  penShadow(g, 15, 5, 0.42, 1, 1);
  penFigure(g, () => {
    const fan = (y0, r, squash, tone) => penPart(g, tone[0], p => {
      const n = 7;
      p.moveTo(-3.6, y0);
      for (let i = 0; i <= n; i++) { const a = Math.PI * (1.06 - (i / n) * 1.12); const x = -Math.cos(a) * -r; const q0 = Math.PI * (1.06 - ((i - 0.5) / n) * 1.12); if (i) p.quadraticCurveTo(Math.cos(q0) * r * 1.14, y0 - Math.sin(q0) * r * 1.14 * squash, x, y0 - Math.sin(a) * r * squash); else p.lineTo(x, y0 - Math.sin(a) * r * squash); }
      p.lineTo(3.6, y0);
      p.closePath();
    }, { shade: tone[1], light: tone[2], sx: 2.4, sy: 2, lx: 1.2, ly: 1.6, inside: c => { c.strokeStyle = tone[3]; c.lineWidth = 1.1; c.beginPath(); for (let i = 0; i <= 7; i++) { const a = Math.PI * (1.02 - (i / 7) * 1.04); c.moveTo(Math.cos(a) * 3, y0 - Math.sin(a) * 3); c.lineTo(Math.cos(a) * r * 1.05, y0 - Math.sin(a) * r * 1.05 * squash); } c.stroke(); } });
    if (open) {
      fan(-3, 14, 0.86, ['#cbb7c6', '#8d7a92', '#efe4ea', 'rgba(120,96,130,0.55)']);
      penPart(g, '#e9dce4', p => { p.moveTo(-14, -3); p.quadraticCurveTo(0, 7, 14, -3); p.quadraticCurveTo(0, 0.6, -14, -3); p.closePath(); }, { shade: '#a08ea6', sx: 1.6, sy: 1.6 });
      return;
    }
    penPart(g, '#cdb8c6', p => { p.moveTo(-14, -4); p.quadraticCurveTo(0, 7.4, 14, -4); p.closePath(); }, { shade: '#8d7a92', sx: 2, sy: 1.6 });
    fan(-2, 15, 0.9, ['#f0dfe4', '#b796b0', '#fffafa', 'rgba(168,126,156,0.6)']);
    penPart(g, '#e6cdd8', p => { p.moveTo(-6, -1); p.lineTo(-7.4, 3); p.lineTo(7.4, 3); p.lineTo(6, -1); p.closePath(); }, { shade: '#a888a4', light: '#fff6f8', sx: 1.4, sy: 1 });
  }, 1.9);
  penOnly(() => { if (!open) { g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.ellipse(-6, -10.6, 2.6, 1.3, -0.6, 0, TAU); g.fill(); } });
}
// 물에 뜬 사람이 붙잡은 나무토막
export function saDriftwood(g) {
  penFigure(g, () => {
    penPart(g, SA_WOOD.base, p => { p.moveTo(-15, -3.4); p.quadraticCurveTo(0, -5.8, 14, -3.4); p.quadraticCurveTo(17, 0, 14, 3.2); p.quadraticCurveTo(0, 5, -15, 3.2); p.quadraticCurveTo(-18, 0, -15, -3.4); p.closePath(); }, { shade: SA_WOOD.shade, light: SA_WOOD.light, sx: 2, sy: 2.4, lx: 1, ly: 1.4 });
    penBlob(g, '#d0a878', 13.4, 0, 2.4, 3.2, 0, { shade: '#9a7250', light: '#f2d6a8', sx: 0.6, sy: 0.8, line: 0.7 });
  }, 1.6);
}
