// v0.31 넓어진 마을의 눈에 띄는 자리(오너 테스트 #10 "맵은 좀더 크게하면 좋을것같고"): 풍차 · 당산나무 · 정자 · 우물 · 장터 천막 · 수레 · 짚단 · 돌담 · 솟대.
// 맵만 키우면 어디를 가도 같은 풀밭이다. 구역마다 하나씩 서 있어 "풍차 쪽", "정자 쪽"처럼 어디쯤인지 알 수 있게 한다.
// 붓과 색은 propArt.js와 같다(먹선 · 두 톤 · 빛은 왼쪽 위). 원점은 발밑 가운데, 월드 단위. 모두 그림일 뿐이라 부딪히지 않는다.
// 풍차 날개만 따로 구워 렌더러가 굴대(PL_HUB)에서 돌린다.
import { TAU } from '../core/math.js';
import { penBlob, penDot, penFigure, penFill, penGlow, penLimb, penLine, penOnly, penPart, penShadow } from './pen.js';

const PL_WOOD = Object.freeze({ base: '#8f6242', light: '#c4925f', shade: '#573625' });
const PL_STONE = Object.freeze({ base: '#8b92aa', light: '#ccd4e6', shade: '#535a78' });
const PL_WALL = Object.freeze({ base: '#cfbfb2', light: '#f6ead8', shade: '#8f7f8c' });
const PL_TILE = Object.freeze({ base: '#4d5d80', light: '#8ea2c6', shade: '#2c3654' });
const PL_STRAW = Object.freeze({ base: '#b9995c', light: '#e6cf92', shade: '#7a5f3a' });
const PL_CLOTH = Object.freeze([['#c95b4c', '#863644', '#f0967a'], ['#4f8fa4', '#2c5a72', '#9ad0dc']]);

export const PL_HUB = Object.freeze({ x: 0, y: -98 }); // 풍차 굴대
export const PL_SAIL = 60; // 날개 길이

// ── 풍차 ── 돌 받침 · 회벽 몸통 · 보랏빛 고깔 지붕. 날개는 plSails
export function plWindmill(g) {
  penShadow(g, 38, 9, 0.46, 6, 1);
  penFigure(g, () => {
    // 몸통: 위로 좁아진다
    const body = p => { p.moveTo(-27, -12); p.quadraticCurveTo(-21, -52, -17, -88); p.lineTo(17, -88); p.quadraticCurveTo(21, -52, 27, -12); p.quadraticCurveTo(0, -6, -27, -12); p.closePath(); };
    penPart(g, PL_WALL.base, body, {
      shade: PL_WALL.shade, light: PL_WALL.light, sx: 9, sy: 0, lx: 2.2, ly: 0,
      inside: c => {
        c.strokeStyle = 'rgba(120,96,116,0.55)';
        c.lineWidth = 1;
        c.beginPath();
        for (const [x, y] of [[-17, -30], [8, -24], [-12, -58], [6, -70], [13, -44], [-14, -78]]) { c.moveTo(x, y); c.lineTo(x + 6, y + 0.6); c.lineTo(x + 6, y + 3.4); }
        c.stroke();
      },
    });
    // 나무 뼈대 두 줄
    for (const [y, w] of [[-44, 21.6], [-86, 17.4]]) penPart(g, PL_WOOD.base, p => { p.moveTo(-w, y); p.quadraticCurveTo(0, y + 4, w, y); p.lineTo(w, y - 3.4); p.quadraticCurveTo(0, y + 0.6, -w, y - 3.4); p.closePath(); }, { shade: PL_WOOD.shade, light: PL_WOOD.light, sx: 5, sy: 0.8, lx: 0, ly: 0.8, line: 0.6 });
    // 돌 받침
    penPart(g, PL_STONE.base, p => { p.moveTo(-31, 0); p.quadraticCurveTo(-31, -10, -28, -16); p.quadraticCurveTo(0, -10, 28, -16); p.quadraticCurveTo(31, -10, 31, 0); p.quadraticCurveTo(0, 6, -31, 0); p.closePath(); }, {
      shade: PL_STONE.shade, light: PL_STONE.light, sx: 7, sy: 2, lx: 1.4, ly: 1.8,
      inside: c => { c.strokeStyle = PL_STONE.shade; c.lineWidth = 1; c.beginPath(); for (const [x, y] of [[-24, -7], [-12, -4], [3, -3], [16, -5]]) { c.moveTo(x, y); c.lineTo(x + 9, y + 0.8); } for (const [x, y] of [[-17, -13], [-4, -11], [10, -11]]) { c.moveTo(x, y); c.lineTo(x, y + 8); } c.stroke(); },
    });
    // 문과 창(불이 켜져 있다)
    penPart(g, '#8a5a3c', p => { p.moveTo(-7, 0.4); p.lineTo(-7, -18); p.quadraticCurveTo(-7, -27, 0, -27); p.quadraticCurveTo(7, -27, 7, -18); p.lineTo(7, 0.4); p.closePath(); }, { shade: '#4e3022', light: '#c08a5a', sx: 3, sy: 0, lx: 1.2, ly: 1.2, inside: c => { c.strokeStyle = '#4e3022'; c.lineWidth = 0.9; c.beginPath(); for (const x of [-2.4, 2.4]) { c.moveTo(x, 0); c.lineTo(x, -27); } c.stroke(); } });
    penDot(g, '#f2c65a', 4, -11, 1.1);
    penPart(g, PL_STONE.light, p => { p.arc(0, -63, 7.4, 0, TAU); p.closePath(); }, { shade: PL_STONE.base, sx: 1.6, sy: 1.6 });
    penPart(g, '#ffc95e', p => { p.arc(0, -63, 5, 0, TAU); p.closePath(); }, { line: 0.7, inside: c => { c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(-1, -63.6, 2.8, 0, TAU); c.fill(); } });
    penLine(g, '#6a4634', 1, p => { p.moveTo(0, -68); p.lineTo(0, -58); p.moveTo(-5, -63); p.lineTo(5, -63); });
    penGlow(g, 0, -63, 16, '#ffb84a', 0.42);
    // 고깔 지붕
    penPart(g, '#8a609a', p => { p.moveTo(-24, -87); p.quadraticCurveTo(-12, -100, -2.6, -127); p.quadraticCurveTo(0, -131, 2.6, -127); p.quadraticCurveTo(12, -100, 24, -87); p.quadraticCurveTo(0, -79, -24, -87); p.closePath(); }, {
      shade: '#54386a', light: '#c298cc', sx: 7, sy: 2, lx: 1.8, ly: 2,
      inside: c => {
        c.strokeStyle = '#54386a';
        c.lineWidth = 1.1;
        c.globalAlpha = 0.8;
        for (let row = 0; row < 5; row++) for (let i = -4; i <= 4; i++) { const y = -88 - row * 7.6; const x = i * 6.6 + (row % 2) * 3.3; c.beginPath(); c.arc(x, y + 3 - Math.abs(x) * 0.08, 3.3, 0.1, Math.PI - 0.1); c.stroke(); }
        c.globalAlpha = 1;
      },
    });
    // 굴대
    penBlob(g, PL_WOOD.base, PL_HUB.x, PL_HUB.y, 5.4, 5.4, 0, { shade: PL_WOOD.shade, light: PL_WOOD.light, sx: 1.6, sy: 1.8 });
  }, 2.2);
}
// 풍차 날개 넷(굴대가 원점). 천을 씌운 나무 살
export function plSails(g) {
  penFigure(g, () => {
    for (let i = 0; i < 4; i++) {
      g.save();
      g.rotate((i / 4) * TAU);
      penPart(g, '#e2d6c4', p => { p.moveTo(3, -13); p.lineTo(16, -15); p.lineTo(18, -PL_SAIL + 3); p.lineTo(3, -PL_SAIL); p.closePath(); }, { shade: '#a393a0', light: '#fffaf0', sx: 3, sy: 0, lx: 1.2, ly: 1.2, line: 0.8 });
      penLine(g, 'rgba(110,84,92,0.8)', 1.1, p => { for (const y of [-24, -34, -44]) { p.moveTo(3, y); p.lineTo(17, y - 0.6); } p.moveTo(10, -14); p.lineTo(10.6, -PL_SAIL + 2); });
      penLimb(g, PL_WOOD.base, 3, p => { p.moveTo(0, 0); p.lineTo(1, -PL_SAIL - 2); }, { inner: 0.6, light: PL_WOOD.light });
      g.restore();
    }
    penBlob(g, '#e2a848', 0, 0, 4.4, 4.4, 0, { shade: '#96601f', light: '#ffe9a8', sx: 1.3, sy: 1.4 });
  }, 1.9);
}

// ── 당산나무 ── 마을에서 가장 크고 오래된 나무. 줄기에 새끼줄과 흰 종이, 발치에 돌무더기
export function plElder(g) {
  const C = { base: '#3f8a63', light: '#86c98a', shade: '#235a4e' };
  penShadow(g, 62, 14, 0.46, 8, 2);
  penFigure(g, () => {
    // 뿌리와 줄기
    penPart(g, '#7c5440', p => {
      p.moveTo(-33, 3); p.quadraticCurveTo(-20, -3, -16, -18); p.quadraticCurveTo(-17, -40, -26, -62); p.lineTo(-14, -68); p.quadraticCurveTo(-6, -52, 0, -50); p.quadraticCurveTo(7, -54, 14, -72);
      p.lineTo(26, -64); p.quadraticCurveTo(17, -42, 16, -18); p.quadraticCurveTo(20, -3, 35, 3); p.quadraticCurveTo(20, 1, 12, 6); p.quadraticCurveTo(2, 1, -8, 6); p.quadraticCurveTo(-18, 1, -33, 3); p.closePath();
    }, {
      shade: '#46302e', light: '#a97c5a', sx: 9, sy: 1, lx: 2.2, ly: 0.6,
      inside: c => { c.strokeStyle = '#573a30'; c.lineWidth = 1.5; c.beginPath(); for (const x of [-8, 0, 8]) { c.moveTo(x, 2); c.quadraticCurveTo(x + 2, -20, x - 1, -46); } c.stroke(); c.fillStyle = '#3c2828'; c.beginPath(); c.ellipse(3, -15, 4, 6, 0.1, 0, TAU); c.fill(); },
    });
    // 수관: 커다란 송이 여럿
    const list = [[-46, -74, 22], [46, -76, 22], [-30, -100, 25], [30, -102, 25], [0, -118, 27], [0, -84, 28], [-18, -72, 20], [20, -72, 20], [-56, -92, 15], [57, -93, 15]];
    const lobes = (p, dx = 0, dy = 0) => { for (const [x, y, r] of list) { p.moveTo(x + dx + r, y + dy); p.arc(x + dx, y + dy, r, 0, TAU); } };
    penPart(g, C.shade, p => lobes(p), {
      line: 0,
      inside: c => {
        c.fillStyle = C.base; c.beginPath(); lobes(c, -5, -7); c.fill();
        for (const [x, y, r] of [[-50, -84, 13], [-34, -110, 15], [-5, -130, 16], [27, -114, 14], [44, -86, 12], [-6, -96, 14], [-22, -80, 10], [22, -84, 10]]) {
          c.fillStyle = C.light; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
          c.fillStyle = C.base; c.beginPath(); c.arc(x + r * 0.24, y + r * 0.34, r * 1.02, 0, TAU); c.fill();
        }
        c.lineCap = 'round';
        c.lineWidth = 1.5;
        for (let i = 0; i < 30; i++) {
          const [x, y, r] = list[i % list.length];
          const a = i * 2.39;
          const d = r * (0.2 + ((i * 7) % 10) * 0.06);
          c.strokeStyle = i % 3 ? C.shade : C.light;
          c.globalAlpha = 0.6;
          c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 3.2, Math.PI * 1.05, Math.PI * 1.75); c.stroke();
        }
        c.globalAlpha = 1;
      },
    });
    // 새끼줄과 흰 종이, 색 천
    penLimb(g, PL_STRAW.base, 4.6, p => { p.moveTo(-16.6, -26); p.quadraticCurveTo(0, -18, 16.6, -26); }, { inner: 0.8, light: PL_STRAW.light });
    penOnly(() => { g.strokeStyle = PL_STRAW.shade; g.lineWidth = 1; g.beginPath(); for (let i = -5; i <= 5; i++) { const x = i * 2.9; const y = -22 - (x * x) * 0.013; g.moveTo(x - 1.4, y + 2); g.lineTo(x + 1.4, y - 2.2); } g.stroke(); });
    for (const [x, y, c] of [[-11, -20.6, '#f4f0e6'], [-4, -18.6, '#d8644e'], [3.4, -18.4, '#f4f0e6'], [10.4, -20.4, '#4f8fa4']]) penPart(g, c, p => { p.moveTo(x - 1.8, y); p.lineTo(x + 1.8, y); p.lineTo(x + 0.6, y + 4.6); p.lineTo(x + 2.4, y + 4.6); p.lineTo(x - 0.2, y + 10.4); p.lineTo(x - 1.4, y + 5.6); p.closePath(); }, { line: 0.6 });
    // 돌무더기
    for (const [x, y, rx, ry, tone] of [[26, 0, 7.4, 4, 0], [36, 1.4, 6, 3.4, 1], [30.6, -5, 5.6, 3.2, 1], [31, -9.6, 3.8, 2.4, 0]]) penBlob(g, tone ? '#7f879f' : PL_STONE.base, x, y, rx, ry, 0, { shade: PL_STONE.shade, light: PL_STONE.light, sx: 1.6, sy: 1.4, lx: 0.9, ly: 1, line: 0.8 });
  }, 2.3);
}

// ── 정자 ── 기와지붕 아래 마루. 네 기둥 사이가 비어 뒤가 보인다
export function plPavilion(g) {
  penShadow(g, 56, 12, 0.46, 5, 2);
  penFigure(g, () => {
    // 뒤 기둥
    for (const x of [-28, 28]) penPart(g, '#7a4234', p => { p.rect(x - 2, -56, 4, 44); }, { shade: '#4c2626', sx: 1.4, sy: 0, line: 0.6 });
    // 마루
    penPart(g, PL_WOOD.base, p => { p.moveTo(-46, -13); p.lineTo(-38, -20); p.lineTo(38, -20); p.lineTo(46, -13); p.closePath(); }, { shade: PL_WOOD.shade, light: PL_WOOD.light, sx: 0, sy: 1.6, lx: 0, ly: 1.2, inside: c => { c.strokeStyle = PL_WOOD.shade; c.lineWidth = 0.9; c.beginPath(); for (let i = -4; i <= 4; i++) { c.moveTo(i * 8.6, -20); c.lineTo(i * 10.4, -13); } c.stroke(); } });
    penPart(g, PL_WOOD.shade, p => { p.rect(-46, -13.4, 92, 5.6); }, { shade: '#3c2620', light: PL_WOOD.base, sx: 0, sy: 1.6, lx: 0, ly: 1.4 });
    // 주춧돌과 앞 기둥
    for (const x of [-40, -14, 14, 40]) penPart(g, PL_STONE.base, p => { p.moveTo(x - 5, 1.4); p.lineTo(x - 4, -8); p.lineTo(x + 4, -8); p.lineTo(x + 5, 1.4); p.closePath(); }, { shade: PL_STONE.shade, light: PL_STONE.light, sx: 2, sy: 1, lx: 1, ly: 1 });
    for (const x of [-40, 40]) penPart(g, '#a4513e', p => { p.rect(x - 2.8, -58, 5.6, 46); }, { shade: '#662c2c', light: '#dc8a68', sx: 2.2, sy: 0, lx: 1.1, ly: 0 });
    // 난간
    penPart(g, '#a4513e', p => { p.rect(-40, -26, 80, 2.8); }, { shade: '#662c2c', light: '#dc8a68', sx: 0, sy: 1, lx: 0, ly: 0.8, line: 0.7 });
    for (const x of [-26, -13, 0, 13, 26]) penPart(g, '#a4513e', p => { p.rect(x - 1.1, -24, 2.2, 8); }, { shade: '#662c2c', sx: 0.9, sy: 0, line: 0.5 });
    // 처마 밑 단청 띠
    penPart(g, '#4f9a86', p => { p.rect(-43, -61, 86, 5.4); }, { shade: '#2b6660', light: '#8fd0b8', sx: 0, sy: 1.8, lx: 0, ly: 1, inside: c => { for (let i = -5; i <= 5; i++) { c.fillStyle = i % 2 ? '#e8b85a' : '#d8644e'; c.fillRect(i * 7.8 - 1.8, -60, 3.6, 3.4); } } });
    // 기와지붕: 처마 끝이 들린다
    penPart(g, PL_TILE.base, p => { p.moveTo(-62, -63); p.quadraticCurveTo(-46, -62, -34, -72); p.quadraticCurveTo(-22, -84, -16, -92); p.lineTo(16, -92); p.quadraticCurveTo(22, -84, 34, -72); p.quadraticCurveTo(46, -62, 62, -63); p.quadraticCurveTo(52, -56, 42, -57); p.quadraticCurveTo(0, -61, -42, -57); p.quadraticCurveTo(-52, -56, -62, -63); p.closePath(); }, {
      shade: PL_TILE.shade, light: PL_TILE.light, sx: 8, sy: 3, lx: 1.4, ly: 2,
      inside: c => {
        // 기왓골: 용마루에서 처마로 내려오는 줄
        c.lineWidth = 1.5;
        for (let i = -8; i <= 8; i++) { c.strokeStyle = i % 2 ? PL_TILE.shade : 'rgba(142,162,198,0.6)'; c.beginPath(); c.moveTo(i * 2.1, -92); c.quadraticCurveTo(i * 3.4, -76, i * 6.4, -55); c.stroke(); }
      },
    });
    penPart(g, '#39466a', p => { p.moveTo(-20, -91); p.quadraticCurveTo(-18, -98, -13, -96); p.lineTo(13, -96); p.quadraticCurveTo(18, -98, 20, -91); p.closePath(); }, { shade: '#20284a', light: PL_TILE.light, sx: 2, sy: 1.2, lx: 0.8, ly: 1.2 });
    // 처마에 매단 등
    for (const x of [-40, 40]) { penPart(g, '#ffc55a', p => { p.ellipse(x, -47, 4, 4.8, 0, 0, TAU); p.closePath(); }, { shade: '#d8782e', light: '#fff2c0', sx: 1.2, sy: 1.2, line: 0.7 }); penGlow(g, x, -47, 14, '#ffb84a', 0.5); }
  }, 2.2);
}

// ── 우물 ── 돌 테 · 작은 지붕 · 두레박
export function plWell(g) {
  penShadow(g, 25, 7, 0.44, 3, 1);
  penFigure(g, () => {
    for (const x of [-15, 15]) penPart(g, PL_WOOD.base, p => { p.rect(x - 1.9, -46, 3.8, 36); }, { shade: PL_WOOD.shade, light: PL_WOOD.light, sx: 1.4, sy: 0, lx: 0.9, ly: 0 });
    penLimb(g, PL_WOOD.shade, 3, p => { p.moveTo(-15, -36); p.lineTo(15, -36); }, { inner: 0.6 });
    penLimb(g, PL_STRAW.base, 1.3, p => { p.moveTo(2, -36); p.lineTo(2, -25); }, { inner: 0.3 });
    penPart(g, PL_WOOD.base, p => { p.moveTo(-3, -25); p.lineTo(7, -25); p.lineTo(5.6, -16); p.lineTo(-1.6, -16); p.closePath(); }, { shade: PL_WOOD.shade, light: PL_WOOD.light, sx: 2, sy: 0.6, lx: 0.9, ly: 0.8 });
    // 물이 비치는 안쪽 → 돌 테
    penPart(g, PL_STONE.base, p => { p.moveTo(-21, -13); p.lineTo(-22, 0); p.quadraticCurveTo(0, 8, 22, 0); p.lineTo(21, -13); p.closePath(); }, { shade: PL_STONE.shade, light: PL_STONE.light, sx: 6, sy: 1.6, lx: 1.4, ly: 0, inside: c => { c.strokeStyle = PL_STONE.shade; c.lineWidth = 1.1; c.beginPath(); c.moveTo(-22, -5); c.quadraticCurveTo(0, 2, 22, -5); for (const [x, y] of [[-12, -10], [0, -8], [12, -10], [-6, -2], [7, -2], [-17, -4]]) { c.moveTo(x, y); c.lineTo(x + 0.6, y + 6); } c.stroke(); } });
    penPart(g, PL_STONE.light, p => { p.ellipse(0, -13, 21.6, 6, 0, 0, TAU); p.closePath(); }, { shade: PL_STONE.base, sx: 2, sy: 1.6 });
    penPart(g, '#1f3550', p => { p.ellipse(0, -13, 15.4, 3.8, 0, 0, TAU); p.closePath(); }, { line: 0.8, inside: c => { c.fillStyle = '#6fb4d8'; c.beginPath(); c.ellipse(-3, -11.8, 7, 1.4, 0, 0, TAU); c.fill(); } });
    // 짚 지붕
    penPart(g, PL_STRAW.base, p => { p.moveTo(-25, -41); p.quadraticCurveTo(-14, -48, -5, -61); p.quadraticCurveTo(0, -64, 5, -61); p.quadraticCurveTo(14, -48, 25, -41); p.quadraticCurveTo(0, -37, -25, -41); p.closePath(); }, { shade: PL_STRAW.shade, light: PL_STRAW.light, sx: 5, sy: 2, lx: 1.4, ly: 1.6, inside: c => { c.strokeStyle = PL_STRAW.shade; c.lineWidth = 1; c.beginPath(); for (let i = -5; i <= 5; i++) { c.moveTo(i * 1, -60); c.quadraticCurveTo(i * 2.6, -50, i * 4.4, -40); } c.stroke(); } });
  }, 2);
}

// ── 장터 천막 ── 줄무늬 차양 아래 과일 · 항아리. variant 0 붉은 천, 1 푸른 천
export function plStall(g, variant = 0) {
  const [base, shade, light] = PL_CLOTH[variant % 2];
  penShadow(g, 36, 8, 0.44, 4, 1);
  penFigure(g, () => {
    for (const x of [-28, 28]) penPart(g, PL_WOOD.base, p => { p.rect(x - 1.8, -48, 3.6, 48.6); }, { shade: PL_WOOD.shade, light: PL_WOOD.light, sx: 1.4, sy: 0, lx: 0.8, ly: 0 });
    // 진열대
    penPart(g, PL_WOOD.base, p => { p.rect(-31, -20, 62, 20); }, { shade: PL_WOOD.shade, light: PL_WOOD.light, sx: 4, sy: 1.6, lx: 1.2, ly: 1.2, inside: c => { c.strokeStyle = PL_WOOD.shade; c.lineWidth = 1; c.beginPath(); for (const x of [-18, -5, 8, 20]) { c.moveTo(x, -20); c.lineTo(x, 0); } c.stroke(); } });
    penPart(g, PL_WOOD.light, p => { p.rect(-33, -23.4, 66, 5); }, { shade: PL_WOOD.base, sx: 0, sy: 1.8 });
    const goods = variant % 2 ? [['#d9a04a', '#8a5a24', '#ffe0a0'], ['#8a6cae', '#54386a', '#c9b0e4']] : [['#c2627a', '#7e3350', '#f2a8ae'], ['#7aa860', '#44683c', '#b8dc90']];
    for (let i = 0; i < 9; i++) { const c = goods[i < 5 ? 0 : 1]; const x = (i < 5 ? -23 + (i % 3) * 6 : 7 + ((i - 5) % 3) * 6.4) + (i % 5 > 2 ? 3 : 0); const y = -25.6 - (i % 5 > 2 ? 4.4 : 0); penBlob(g, c[0], x, y, 3.2, 3, 0, { shade: c[1], light: c[2], sx: 0.9, sy: 1.1, lx: 0.7, ly: 0.8, line: 0.7 }); }
    // 차양: 줄무늬와 물결 밑단
    const cloth = p => { p.moveTo(-30, -58); p.lineTo(30, -58); p.lineTo(38, -41); for (let i = 0; i < 6; i++) { const x = 38 - i * 12.667; p.quadraticCurveTo(x - 6.3, -33.6, x - 12.667, -41); } p.closePath(); };
    penPart(g, '#ece0ce', cloth, {
      shade: '#a897a4', light: '#fffaf0', sx: 4, sy: 1.6, lx: 1.2, ly: 1.4,
      inside: c => { for (let i = 0; i < 3; i++) { const x0 = -30 + i * 20; const x1 = -38 + i * 25.33; c.fillStyle = base; c.beginPath(); c.moveTo(x0, -59); c.lineTo(x0 + 10, -59); c.lineTo(x1 + 12.667, -30); c.lineTo(x1, -30); c.closePath(); c.fill(); c.fillStyle = shade; c.beginPath(); c.moveTo(x1 + 1, -40); c.lineTo(x1 + 12.4, -40); c.lineTo(x1 + 12.667, -32); c.lineTo(x1, -32); c.closePath(); c.fill(); c.fillStyle = light; c.fillRect(x0 + 0.6, -58, 8.6, 1.8); } },
    });
    penPart(g, '#ffc55a', p => { p.ellipse(0, -33, 4, 4.6, 0, 0, TAU); p.closePath(); }, { shade: '#d8782e', light: '#fff2c0', sx: 1.2, sy: 1.2, line: 0.7 });
    penGlow(g, 0, -33, 14, '#ffb84a', 0.5);
  }, 2);
}

// ── 수레 ── 짚과 호박을 실은 손수레
export function plWagon(g) {
  penShadow(g, 34, 7, 0.44, 3, 1);
  penFigure(g, () => {
    penLimb(g, PL_WOOD.base, 3, p => { p.moveTo(22, -13); p.lineTo(42, -4); }, { inner: 0.7, light: PL_WOOD.light });
    // 실은 것
    penPart(g, PL_STRAW.base, p => { p.moveTo(-27, -21); p.quadraticCurveTo(-26, -39, -10, -39); p.quadraticCurveTo(4, -40, 8, -21); p.closePath(); }, { shade: PL_STRAW.shade, light: PL_STRAW.light, sx: 4, sy: 1, lx: 1.4, ly: 1.8, inside: c => { c.strokeStyle = PL_STRAW.shade; c.lineWidth = 1; c.beginPath(); for (let i = 0; i < 9; i++) { const x = -24 + i * 3.6; c.moveTo(x, -23); c.lineTo(x + (i % 2 ? 3 : -2), -34 + (i % 3)); } c.stroke(); } });
    for (const [x, r] of [[13, 7.4], [22, 5.6]]) penBlob(g, '#c98443', x, -26 - (r - 5.6) * 0.8, r, r * 0.8, 0, { shade: '#7e4a2a', light: '#f0ba78', sx: 1.8, sy: 1.6, lx: 1, ly: 1.2, inside: c => { c.strokeStyle = '#7e4a2a'; c.lineWidth = 0.9; c.beginPath(); c.ellipse(x, -26, r * 0.4, r * 0.8, 0, 0, TAU); c.stroke(); } });
    // 짐칸
    penPart(g, PL_WOOD.base, p => { p.moveTo(-31, -23); p.lineTo(29, -23); p.lineTo(26, -10); p.lineTo(-28, -10); p.closePath(); }, { shade: PL_WOOD.shade, light: PL_WOOD.light, sx: 3, sy: 1.6, lx: 1, ly: 1.4, inside: c => { c.strokeStyle = PL_WOOD.shade; c.lineWidth = 1; c.beginPath(); c.moveTo(-30, -16.4); c.lineTo(28, -16.4); for (const x of [-15, 0, 14]) { c.moveTo(x, -23); c.lineTo(x, -10); } c.stroke(); } });
    // 바퀴
    for (const x of [-16, 14]) {
      penPart(g, PL_WOOD.shade, p => { p.arc(x, -8.4, 9.4, 0, TAU); p.closePath(); }, { shade: '#3c2620', light: PL_WOOD.base, sx: 1.4, sy: 1.4, lx: 1, ly: 1 });
      penBlob(g, '#2b3a40', x, -8.4, 6, 6, 0, { line: 0.7 });
      penLimb(g, PL_WOOD.base, 1.5, p => { for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI + 0.3; p.moveTo(x - Math.cos(a) * 6.6, -8.4 - Math.sin(a) * 6.6); p.lineTo(x + Math.cos(a) * 6.6, -8.4 + Math.sin(a) * 6.6); } }, { inner: 0.4 });
      penBlob(g, '#e2a848', x, -8.4, 1.9, 1.9, 0, { line: 0.6 });
    }
  }, 1.9);
}

// ── 짚단 ── variant 0 둥글게 쌓은 낟가리, 1 묶음 셋
export function plHay(g, variant = 0) {
  penShadow(g, variant ? 21 : 24, 6.4, 0.42, 3, 1);
  penFigure(g, () => {
    if (variant) {
      for (const [x, y, t] of [[-11, 0, -0.16], [11, 0, 0.18], [0, 1.4, 0.02]]) {
        g.save(); g.translate(x, y); g.rotate(t);
        penPart(g, PL_STRAW.base, p => { p.moveTo(-10, 0); p.quadraticCurveTo(-4, -12, -9, -26); p.quadraticCurveTo(0, -31, 9, -26); p.quadraticCurveTo(4, -12, 10, 0); p.quadraticCurveTo(0, 3, -10, 0); p.closePath(); }, { shade: PL_STRAW.shade, light: PL_STRAW.light, sx: 3, sy: 0.6, lx: 1.2, ly: 0.6, inside: c => { c.strokeStyle = PL_STRAW.shade; c.lineWidth = 0.9; c.beginPath(); for (const k of [-6, -2, 2, 6]) { c.moveTo(k, 1); c.quadraticCurveTo(k * 0.5, -12, k, -27); } c.stroke(); } });
        penLimb(g, '#8a5a3c', 2, p => { p.moveTo(-5.4, -13); p.quadraticCurveTo(0, -11.4, 5.4, -13); }, { inner: 0.5 });
        g.restore();
      }
      return;
    }
    penPart(g, PL_STRAW.base, p => { p.moveTo(-22, 0); p.quadraticCurveTo(-24, -18, -15, -30); p.quadraticCurveTo(-8, -43, 0, -46); p.quadraticCurveTo(8, -43, 15, -30); p.quadraticCurveTo(24, -18, 22, 0); p.quadraticCurveTo(0, 5, -22, 0); p.closePath(); }, {
      shade: PL_STRAW.shade, light: PL_STRAW.light, sx: 7, sy: 1.6, lx: 1.8, ly: 1.6,
      inside: c => { c.strokeStyle = PL_STRAW.shade; c.lineWidth = 1.1; for (const y of [-8, -19, -30]) { c.beginPath(); for (let i = -5; i <= 5; i++) { const x = i * 4.2; c.moveTo(x, y); c.lineTo(x * 0.94, y - 7 - (i % 2)); } c.stroke(); } },
    });
    penLimb(g, '#8a5a3c', 1.8, p => { p.moveTo(-18.6, -22); p.quadraticCurveTo(0, -17, 18.6, -22); }, { inner: 0.4 });
    penPart(g, PL_STRAW.light, p => { p.moveTo(-6, -40); p.quadraticCurveTo(-4, -52, 0, -55); p.quadraticCurveTo(4, -52, 6, -40); p.quadraticCurveTo(0, -37, -6, -40); p.closePath(); }, { shade: PL_STRAW.base, sx: 2, sy: 1, line: 0.7 });
  }, 1.8);
}

// ── 돌담 ── 기와를 얹은 낮은 담 한 토막(폭 44)
export function plWall(g, variant = 0) {
  penShadow(g, 25, 4.4, 0.4, 2, 0.6);
  penFigure(g, () => {
    penPart(g, '#a08e84', p => { p.rect(-22, -17, 44, 17.6); }, {
      shade: '#6a5a60', light: '#ccb9a8', sx: 0, sy: 3, lx: 0, ly: 1,
      inside: c => { for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { c.fillStyle = (i + r + variant) % 3 ? '#8b92aa' : '#747d98'; c.beginPath(); c.ellipse(-19 + i * 7.8 + (r % 2) * 3.6, -13.4 + r * 5.4, 3.4, 2.1, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(204,212,230,0.6)'; c.beginPath(); c.ellipse(-19.8 + i * 7.8 + (r % 2) * 3.6, -14.2 + r * 5.4, 1.7, 0.8, 0, 0, TAU); c.fill(); } },
    });
    penPart(g, PL_TILE.base, p => { p.moveTo(-26, -15); p.lineTo(-22, -23); p.lineTo(22, -23); p.lineTo(26, -15); p.closePath(); }, { shade: PL_TILE.shade, light: PL_TILE.light, sx: 0, sy: 2.4, lx: 0, ly: 1.4, inside: c => { c.strokeStyle = PL_TILE.shade; c.lineWidth = 1.2; c.beginPath(); for (let i = -4; i <= 4; i++) { c.moveTo(i * 4.8, -23); c.lineTo(i * 5.6, -15); } c.stroke(); } });
  }, 1.8);
}

// ── 솟대 ── 마을 들머리에 세우는 나무 오리. 길이 숲으로 나가는 자리에 둘씩
export function plPole(g, variant = 0) {
  const tall = variant ? 50 : 62;
  const s = variant ? -1 : 1;
  penShadow(g, 7, 2.6, 0.36);
  penFigure(g, () => {
    penPart(g, PL_WOOD.base, p => { p.moveTo(-2.2, 0.6); p.lineTo(-1.4, -tall); p.lineTo(1.4, -tall); p.lineTo(2.2, 0.6); p.closePath(); }, { shade: PL_WOOD.shade, light: PL_WOOD.light, sx: 1.3, sy: 0, lx: 0.8, ly: 0 });
    g.save();
    g.translate(0, -tall);
    g.scale(s, 1);
    penPart(g, '#a87c52', p => { p.moveTo(-13, -5); p.quadraticCurveTo(-6, 1.4, 4, 0); p.quadraticCurveTo(9, -1.4, 9.4, -8); p.quadraticCurveTo(9.6, -14, 14, -13.6); p.lineTo(18.6, -11.6); p.quadraticCurveTo(15.4, -10.4, 13.4, -9); p.quadraticCurveTo(12.4, 2.6, 2, 3.6); p.quadraticCurveTo(-9, 4, -13, -5); p.closePath(); }, { shade: '#6c4428', light: '#e0b884', sx: 2, sy: 1.8, lx: 1, ly: 1.2 });
    penDot(g, '#2b1a1a', 13, -12, 0.9);
    penLine(g, '#6c4428', 1, p => { p.moveTo(-8, -1.6); p.quadraticCurveTo(-1, 1, 5, -2); });
    g.restore();
    penPart(g, '#f4f0e6', p => { p.moveTo(-2, -tall * 0.62); p.lineTo(2, -tall * 0.62); p.lineTo(1.4, -tall * 0.62 + 9); p.lineTo(-0.4, -tall * 0.62 + 6); p.lineTo(-2.2, -tall * 0.62 + 9); p.closePath(); }, { line: 0.6 });
    penFill(g, '#d8644e', p => { p.rect(-2, -tall * 0.62 - 2.6, 4, 2.6); });
  }, 1.6);
}
