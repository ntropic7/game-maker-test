// v0.36 무기고: 무기 한 자루 한 자루의 생김새(설계 docs/design/afterlight-v036-arsenal.md §2).
// 오너 테스트 #13 "무기이름 디자인등 성능 구림 · 무슨 소독차가뭐냐" → 하얀 빛 스티커였던 무기를 어두운 쇠에 빛나는 날을 세운 물건으로 다시 그린다.
// 판 안 · 카드 · 가방 · 대장간 · 무기고가 모두 이 그림 하나를 쓴다: 카드에서 본 것이 그대로 떨어진다.
// 그림 단위: 가운데가 원점, 무기 반지름이 100. 방향이 있는 것은 오른쪽(+x)을 본다(망치 · 바위처럼 떨어지는 것은 아래가 땅).
// look = 대장간에서 벼린 모습 0 쇠 · 1 은빛 · 2 흑금. 빛 색(color)은 속성에서 온다.
import { TAU } from '../core/math.js';
import { penHash } from './pen.js';
import { liCanvas, liDisc, liRgba } from './lightArt.js';
import { vxPalette } from './vfxArt.js';

const AR_PX = 1.3; // 그림 단위 1 = 굽는 화소
const arCache = new Map();

// 쇠붙이 색: ink 먹선 · lo 그늘 · mid 몸 · hi 빛 · top 날 끝 · trim 장식 셋
const AR_METAL = Object.freeze([
  Object.freeze({ ink: '#0c1022', lo: '#252e4c', mid: '#5b6c96', hi: '#a9bbe2', top: '#f3f8ff', trim: Object.freeze(['#5a3412', '#b87a2c', '#f2cf84']) }),
  Object.freeze({ ink: '#08172c', lo: '#235083', mid: '#66a6e4', hi: '#c2e8ff', top: '#ffffff', trim: Object.freeze(['#1f4a78', '#7fd2ff', '#ffffff']) }),
  Object.freeze({ ink: '#120818', lo: '#1a1226', mid: '#3b2a52', hi: '#8a6cb4', top: '#ffe9a8', trim: Object.freeze(['#7a3f08', '#ffb52c', '#fff3b8']) }),
]);

// ── 붓 ──
function arLin(g, x0, y0, x1, y1, ...stops) {
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((color, i) => grad.addColorStop(stops.length < 2 ? 0 : i / (stops.length - 1), color));
  return grad;
}
function arRad(g, x, y, r, ...stops) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach((color, i) => grad.addColorStop(stops.length < 2 ? 0 : i / (stops.length - 1), color));
  return grad;
}
// 먹선을 두른 몸
function arBody(g, draw, fill, ink, line = 4.5) {
  g.beginPath();
  draw(g);
  if (line > 0) {
    g.strokeStyle = ink;
    g.lineWidth = line * 2;
    g.stroke();
  }
  g.fillStyle = fill;
  g.fill();
}
const arPoly = (...pts) => p => { for (let i = 0; i < pts.length; i += 2) p[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]); p.closePath(); };
const arDot = (x, y, r) => p => { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); };
const arOval = (x, y, rx, ry, a = 0) => p => p.ellipse(x, y, rx, ry, a, 0, TAU);
function arLine(g, color, width, ...pts) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]);
  g.stroke();
}
// 안쪽에만 칠한다
function arInside(g, draw, paint) {
  g.save();
  g.beginPath();
  draw(g);
  g.clip();
  paint(g);
  g.restore();
}
// 빛나는 보석 · 심지
function arGem(g, x, y, r, E) {
  arBody(g, arDot(x, y, r), arRad(g, x - r * 0.2, y - r * 0.25, r * 1.1, '#ffffff', E[3], E[2], E[1]), E[0], 2.4);
}
// 빛 줄(홈에 흐르는 힘)
function arGlowLine(g, E, width, ...pts) {
  arLine(g, liRgba(E[2], 0.5), width * 2.6, ...pts);
  arLine(g, E[3], width * 1.3, ...pts);
  arLine(g, '#ffffff', width * 0.6, ...pts);
}

// ── 그리기 목록 ── [너비, 높이, 그리기(g, M 쇠, E 빛, look)]
const AR_PAINT = {
  // 대검: 넓은 양날. 가운데 홈으로 빛이 흐른다
  swatter: [250, 124, (g, M, E, look) => {
    const blade = arPoly(-52, -20, 40, -27, 74, -23, 118, 0, 74, 23, 40, 27, -52, 20, -44, 0);
    arBody(g, blade, M.mid, M.ink, 5);
    arInside(g, blade, () => {
      g.fillStyle = arLin(g, 0, -27, 0, 0, M.top, M.hi, M.mid);
      g.fillRect(-60, -30, 190, 30);
      g.fillStyle = arLin(g, 0, 0, 0, 27, M.mid, M.lo, M.hi);
      g.fillRect(-60, 0, 190, 30);
      g.fillStyle = liRgba(M.top, 0.9);
      g.beginPath(); arPoly(-52, -20, 40, -27, 74, -23, 118, 0, 72, -17, 40, -20, -52, -14)(g); g.fill();
      g.fillStyle = liRgba(M.lo, 0.55);
      for (const x of [-22, 6, 34]) { g.beginPath(); arPoly(x, 8, x + 18, 7, x + 11, 22, x - 6, 21)(g); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); arPoly(50, -30, 64, -30, 40, 30, 26, 30)(g); g.fill();
    });
    arGlowLine(g, E, 4.4, -44, 0, 84, 0);
    if (look) for (const x of [-30, -4, 22]) arGlowLine(g, E, 1.9, x, -10, x + 11, 0, x, 10);
    // 코등이: 양쪽으로 뻗은 날개
    arBody(g, arPoly(-66, -11, -60, -44, -40, -54, -48, -16, -38, 0, -48, 16, -40, 54, -60, 44, -66, 11), arLin(g, 0, -54, 0, 54, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4);
    if (look > 1) for (const s of [-1, 1]) arBody(g, arPoly(-44, s * 50, -14, s * 42, -42, s * 30), s < 0 ? M.trim[1] : M.trim[0], M.ink, 3);
    arBody(g, p => p.roundRect(-104, -8, 42, 16, 4), arLin(g, 0, -8, 0, 8, '#6a4a6a', '#33233f'), M.ink, 4);
    for (const x of [-98, -88, -78]) arLine(g, M.trim[1], 3, x, -7, x + 5, 7);
    arBody(g, arDot(-108, 0, 11), arRad(g, -111, -4, 13, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4);
    arGem(g, -54, 0, 10, E);
  }],
  // 천검의 칼: 가늘고 곧다. 빛으로 된 날
  blade: [232, 62, (g, M, E, look) => {
    const blade = arPoly(-44, -7.5, 78, -8.5, 108, 0, 78, 8.5, -44, 7.5);
    arBody(g, blade, arLin(g, 0, -9, 0, 9, M.top, M.hi, M.mid, M.hi), M.ink, 4);
    arInside(g, blade, () => {
      g.fillStyle = arLin(g, -44, 0, 108, 0, liRgba(E[2], 0.05), liRgba(E[2], 0.75), liRgba(E[3], 0.95));
      g.fillRect(-44, 0, 160, 10);
    });
    arGlowLine(g, E, 2.2, -34, 0, 88, 0);
    arBody(g, arPoly(-54, -6, -50, -22, -42, -22, -42, 22, -50, 22, -54, 6), arLin(g, 0, -22, 0, 22, M.trim[2], M.trim[1], M.trim[0]), M.ink, 3.4);
    if (look) arGem(g, -47, 0, 5.5, E);
    arBody(g, p => p.roundRect(-88, -5, 34, 10, 3), '#3a2a48', M.ink, 3.4);
    arBody(g, arDot(-92, 0, 6.5), M.trim[1], M.ink, 3.2);
    arLine(g, E[2], 4, -98, 0, -108, 7, -112, 2);
  }],
  // 톱날: 열네 이빨이 한쪽으로 휘었다
  top: [226, 226, (g, M, E, look) => {
    const n = look > 1 ? 10 : 12;
    const teeth = p => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const b = ((i + 0.62) / n) * TAU;
        const c = ((i + 1) / n) * TAU;
        if (!i) p.moveTo(Math.cos(a) * 74, Math.sin(a) * 74);
        p.quadraticCurveTo(Math.cos((a + b) / 2) * 90, Math.sin((a + b) / 2) * 90, Math.cos(b) * (look > 1 ? 106 : 102), Math.sin(b) * (look > 1 ? 106 : 102));
        p.lineTo(Math.cos(c) * 74, Math.sin(c) * 74);
      }
      p.closePath();
    };
    arBody(g, teeth, arRad(g, 0, 0, 104, M.lo, M.lo, M.mid, M.hi, M.top), M.ink, 5);
    arInside(g, teeth, () => {
      for (let i = 0; i < 3; i++) { // 갈린 결: 빛이 세 갈래로 비친다
        g.fillStyle = liRgba(M.top, 0.42);
        g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 112, i * (TAU / 3) + 0.2, i * (TAU / 3) + 0.62); g.closePath(); g.fill();
      }
    });
    arBody(g, arDot(0, 0, 50), arRad(g, -14, -16, 66, M.hi, M.mid, M.lo), M.ink, 4);
    for (let i = 0; i < 4; i++) {
      const a = i * (TAU / 4) + 0.4;
      arBody(g, arDot(Math.cos(a) * 34, Math.sin(a) * 34, 8), M.ink, M.trim[1], 1.8);
    }
    g.strokeStyle = liRgba(E[2], 0.9); g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 62, 0, TAU); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.8; g.stroke();
    arGem(g, 0, 0, 17, E);
  }],
  // 수리검: 굽은 날 넷
  boomerang: [222, 222, (g, M, E, look) => {
    for (let i = 0; i < 4; i++) {
      g.save();
      g.rotate(i * (TAU / 4));
      const wing = p => { p.moveTo(-6, -16); p.quadraticCurveTo(30, -44, 104, -22); p.quadraticCurveTo(66, -2, 40, 20); p.quadraticCurveTo(24, 26, 6, 20); p.closePath(); };
      arBody(g, wing, arLin(g, 20, -40, 44, 22, M.top, M.hi, M.mid, M.lo), M.ink, 5);
      arInside(g, wing, () => {
        g.fillStyle = liRgba(M.lo, 0.7);
        g.beginPath(); g.moveTo(-6, 0); g.quadraticCurveTo(40, -14, 104, -22); g.quadraticCurveTo(66, -2, 40, 20); g.lineTo(0, 26); g.closePath(); g.fill();
      });
      arGlowLine(g, E, 2.4, 22, -8, 78, -18);
      if (look > 1) arBody(g, arPoly(46, 12, 74, 22, 52, -2), M.trim[1], M.ink, 3);
      g.restore();
    }
    arBody(g, arDot(0, 0, 27), arRad(g, -8, -9, 34, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4.4);
    arGem(g, 0, 0, 13, E);
  }],
  // 월광: 커다란 초승달 칼날. 바깥이 빛나는 날, 안쪽이 쇠 등이다
  moon: [250, 270, (g, M, E, look) => {
    const outer = p => { p.moveTo(-84, -122); p.bezierCurveTo(24, -128, 98, -66, 98, 0); p.bezierCurveTo(98, 66, 24, 128, -84, 122); };
    const moon = p => { outer(p); p.bezierCurveTo(-10, 92, 34, 52, 34, 0); p.bezierCurveTo(34, -52, -10, -92, -84, -122); p.closePath(); };
    arBody(g, moon, arLin(g, 0, 0, 98, 0, E[1], E[2], E[3], '#ffffff'), E[0], 4);
    arInside(g, moon, () => {
      // 쇠 등: 안쪽을 따라 어둡게
      g.strokeStyle = M.lo; g.lineWidth = 34; g.beginPath(); g.moveTo(-84, 122); g.bezierCurveTo(-10, 92, 34, 52, 34, 0); g.bezierCurveTo(34, -52, -10, -92, -84, -122); g.stroke();
      g.strokeStyle = M.mid; g.lineWidth = 20; g.stroke();
      g.strokeStyle = liRgba(M.hi, 0.9); g.lineWidth = 6; g.stroke();
      // 날 끝: 하얗게 섰다
      g.strokeStyle = '#ffffff'; g.lineWidth = 15; g.beginPath(); outer(g); g.stroke();
      g.strokeStyle = liRgba(E[4], 0.9); g.lineWidth = 3; g.beginPath(); g.moveTo(-60, -112); g.bezierCurveTo(30, -110, 78, -58, 78, 0); g.bezierCurveTo(78, 58, 30, 110, -60, 112); g.stroke();
    });
    for (const s of [-1, 1]) arBody(g, arPoly(26, s * 40, -8, s * 44, 14, s * 60), M.trim[1], M.ink, 3.4);
    arBody(g, arPoly(36, -17, 6, 0, 36, 17), M.trim[1], M.ink, 3.6);
    arGem(g, 47, 0, look ? 11 : 8, E);
  }],
  // 칼바퀴: 굵은 테에 날 여덟
  hoop: [226, 226, (g, M, E, look) => {
    const n = 8;
    for (let i = 0; i < n; i++) {
      g.save();
      g.rotate((i / n) * TAU);
      arBody(g, p => { p.moveTo(64, -16); p.quadraticCurveTo(88, -14, 106, 8); p.quadraticCurveTo(84, 12, 64, 16); p.closePath(); }, arLin(g, 64, -14, 80, 14, M.top, M.hi, M.lo), M.ink, 4);
      g.restore();
    }
    g.lineCap = 'butt';
    g.strokeStyle = M.ink; g.lineWidth = 34; g.beginPath(); g.arc(0, 0, 60, 0, TAU); g.stroke();
    g.strokeStyle = arLin(g, -50, -60, 50, 60, M.hi, M.mid, M.lo); g.lineWidth = 25; g.stroke();
    g.strokeStyle = liRgba(M.top, 0.8); g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 69, 3.5, 5.4); g.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      arLine(g, M.ink, 15, 0, 0, Math.cos(a) * 50, Math.sin(a) * 50);
      arLine(g, M.mid, 8, 0, 0, Math.cos(a) * 50, Math.sin(a) * 50);
    }
    g.strokeStyle = liRgba(E[2], 0.85); g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 60, 0, TAU); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 2.8; g.stroke();
    arBody(g, arDot(0, 0, 21), arRad(g, -6, -7, 26, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4);
    arGem(g, 0, 0, look ? 12 : 9, E);
    g.lineCap = 'round';
  }],
  // 철퇴: 가시 쇠공
  flail: [214, 214, (g, M, E, look) => {
    const n = look > 1 ? 10 : 9;
    for (let i = 0; i < n; i++) {
      g.save();
      g.rotate((i / n) * TAU + 0.2);
      arBody(g, arPoly(50, -17, 100, 0, 50, 17), arLin(g, 50, -14, 62, 14, M.top, M.hi, M.lo), M.ink, 4.4);
      if (look) arLine(g, liRgba(E[2], 0.9), 3, 62, 0, 92, 0);
      g.restore();
    }
    arBody(g, arDot(0, 0, 63), arRad(g, -22, -26, 96, M.hi, M.mid, M.lo, M.ink), M.ink, 5);
    g.strokeStyle = liRgba(E[2], 0.8); g.lineWidth = 7; g.beginPath(); g.ellipse(0, 4, 58, 20, 0.25, 0, TAU); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 2.2; g.stroke();
    for (const [x, y, s] of [[-20, -24, 1], [22, -14, 0.9], [-4, 26, 0.95]]) {
      arBody(g, arPoly(x - 13 * s, y + 7 * s, x - 3 * s, y - 17 * s, x + 14 * s, y + 5 * s, x, y + 13 * s), arLin(g, x - 10, y - 12, x + 10, y + 10, M.top, M.hi, M.lo), M.ink, 3);
    }
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.ellipse(-30, -38, 11, 6, -0.7, 0, TAU); g.fill();
  }],
  // 천벌의 망치: 자루가 위로, 머리가 아래로. 땅을 치는 면이 y = 84
  hammer: [260, 330, (g, M, E, look) => {
    g.translate(0, 62);
    arBody(g, p => p.roundRect(-13, -214, 26, 168, 8), arLin(g, -13, 0, 13, 0, '#7a5a7c', '#4a3358', '#241730'), M.ink, 5);
    for (let y = -204; y < -62; y += 20) arLine(g, M.trim[1], 5, -12, y, 12, y + 11);
    arBody(g, arDot(0, -218, 17), arRad(g, -6, -224, 20, M.trim[2], M.trim[1], M.trim[0]), M.ink, 5);
    const head = arPoly(-108, -52, -84, -66, 84, -66, 108, -52, 108, 20, 84, 36, -84, 36, -108, 20);
    arBody(g, head, M.mid, M.ink, 7);
    arInside(g, head, () => {
      g.fillStyle = arLin(g, 0, -66, 0, 36, M.top, M.hi, M.mid, M.lo, M.lo); g.fillRect(-110, -68, 220, 106);
      g.fillStyle = liRgba(M.ink, 0.45); g.beginPath(); arPoly(-110, 0, -84, 36, -110, 40)(g); arPoly(110, 0, 84, 36, 110, 40)(g); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); arPoly(-60, -66, -30, -66, -62, 36, -92, 36)(g); g.fill();
    });
    for (const s of [-1, 1]) arBody(g, arPoly(s * 64, -72, s * 90, -72, s * 90, 42, s * 64, 42), arLin(g, 0, -72, 0, 42, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4);
    // 가운데 새겨진 벼락 문양
    arBody(g, arDot(0, -15, 34), arRad(g, 0, -15, 36, M.lo, M.ink), M.trim[1], 3.5);
    g.save(); g.translate(0, -15); g.scale(1.12, 1.12);
    arBody(g, arPoly(5, -25, -14, 3, -2, 3, -6, 25, 15, -5, 3, -5), arLin(g, 0, -25, 0, 25, '#ffffff', E[3], E[2]), E[0], 2.4);
    g.restore();
    if (look) for (const s of [-1, 1]) arGem(g, s * 77, -15, 9, E);
  }],
  // 백호의 얼굴: 정면으로 울부짖는다. 이마에 王 무늬
  tiger: [280, 270, (g, M, E) => {
    const ink = '#0f1530';
    const fur = p => { // 볼털이 불꽃처럼 뻗는다
      p.moveTo(-46, -84); p.lineTo(-78, -124); p.lineTo(-96, -70); p.lineTo(-126, -56); p.lineTo(-102, -34); p.lineTo(-134, -6); p.lineTo(-100, 6); p.lineTo(-124, 44); p.lineTo(-84, 42); p.lineTo(-92, 84); p.lineTo(-56, 72); p.lineTo(-46, 112); p.lineTo(-20, 104); p.lineTo(0, 124);
      p.lineTo(20, 104); p.lineTo(46, 112); p.lineTo(56, 72); p.lineTo(92, 84); p.lineTo(84, 42); p.lineTo(124, 44); p.lineTo(100, 6); p.lineTo(134, -6); p.lineTo(102, -34); p.lineTo(126, -56); p.lineTo(96, -70); p.lineTo(78, -124); p.lineTo(46, -84); p.quadraticCurveTo(0, -100, -46, -84); p.closePath();
    };
    arBody(g, fur, arRad(g, 0, -20, 140, '#ffffff', '#f4f8ff', '#cfdcf6', E[3], E[2]), ink, 5.5);
    for (const s of [-1, 1]) arBody(g, arPoly(s * 66, -84, s * 77, -108, s * 86, -76), E[2], ink, 2.5);
    g.fillStyle = ink;
    for (const s of [-1, 1]) {
      for (const pts of [[s * 30, -90, s * 34, -66, s * 46, -84], [s * 112, -52, s * 68, -46, s * 100, -32], [s * 122, -6, s * 74, -14, s * 98, 8], [s * 116, 42, s * 70, 14, s * 84, 40], [s * 90, 80, s * 58, 36, s * 58, 72]]) { g.beginPath(); arPoly(...pts)(g); g.fill(); }
    }
    // 이마의 王
    for (const [y, w, t] of [[-88, 17, 7], [-73, 13, 6], [-58, 19, 7]]) { g.beginPath(); arPoly(-w, y - t * 0.2, 0, y - t * 0.6, w, y - t * 0.2, w - 4, y + t * 0.5, 0, y + t * 0.4, -w + 4, y + t * 0.5)(g); g.fill(); }
    g.beginPath(); arPoly(-3.4, -90, 3.4, -90, 5, -54, 0, -42, -5, -54)(g); g.fill();
    // 콧등 주름
    for (const s of [-1, 1]) { arLine(g, liRgba(ink, 0.7), 4, s * 9, -18, s * 17, -6); arLine(g, liRgba(ink, 0.55), 3.4, s * 8, -8, s * 15, 3); }
    // 눈: 눈썹 밑에서 치켜뜬 빛
    for (const s of [-1, 1]) {
      const eye = p => { p.moveTo(s * 18, -20); p.lineTo(s * 40, -40); p.lineTo(s * 74, -46); p.quadraticCurveTo(s * 58, -14, s * 18, -20); p.closePath(); };
      arBody(g, eye, arRad(g, s * 44, -30, 28, '#ffffff', '#ffffff', E[3], E[2]), ink, 5);
      g.fillStyle = ink; g.beginPath(); g.ellipse(s * 44, -30, 2.8, 8, s * 0.2, 0, TAU); g.fill();
      g.beginPath(); arPoly(s * 8, -24, s * 40, -52, s * 84, -58, s * 78, -44, s * 42, -40, s * 16, -20)(g); g.fill();
    }
    // 코 · 벌린 입 · 송곳니
    arBody(g, arPoly(-17, 4, 17, 4, 6, 18, -6, 18), arLin(g, 0, 4, 0, 18, '#ffb7c8', '#a83e6c'), ink, 3);
    const mouth = p => { p.moveTo(-50, 30); p.lineTo(-20, 22); p.lineTo(0, 28); p.lineTo(20, 22); p.lineTo(50, 30); p.quadraticCurveTo(48, 84, 0, 104); p.quadraticCurveTo(-48, 84, -50, 30); p.closePath(); };
    arBody(g, mouth, arRad(g, 0, 66, 52, '#ffffff', E[3], E[2], E[1], '#1a1030'), ink, 4.5);
    for (const s of [-1, 1]) {
      arBody(g, p => { p.moveTo(s * 42, 28); p.lineTo(s * 20, 24); p.quadraticCurveTo(s * 32, 48, s * 27, 66); p.quadraticCurveTo(s * 42, 50, s * 42, 28); p.closePath(); }, '#ffffff', ink, 2.6);
      arBody(g, arPoly(s * 32, 88, s * 14, 98, s * 21, 66), '#ffffff', ink, 2.6);
    }
    for (const x of [-10, 0, 10]) { g.fillStyle = '#ffffff'; g.beginPath(); arPoly(x - 4.4, 25, x + 4.4, 25, x, 36)(g); g.fill(); }
  }],
  // 중력구: 빛을 삼키는 검은 구슬
  bubble: [226, 226, (g, M, E, look) => {
    g.save(); g.rotate(-0.5);
    g.strokeStyle = liRgba(E[2], 0.9); g.lineWidth = 8; g.beginPath(); g.ellipse(0, 0, 104, 32, 0, Math.PI, TAU); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 2.6; g.stroke();
    g.restore();
    liDisc(g, 0, 0, 86, [[0, '#05030f'], [0.62, '#0a0720'], [0.8, liRgba(E[1], 1)], [0.92, E[3]], [1, liRgba(E[2], 0)]]);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 70, 3.5, 5.1); g.stroke();
    for (let i = 0; i < 9; i++) { const a = i * 2.4; const d = 20 + (i % 3) * 14; g.fillStyle = i % 2 ? '#ffffff' : E[3]; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 1.8 + (i % 2), 0, TAU); g.fill(); }
    g.save(); g.rotate(-0.5);
    g.strokeStyle = E[3]; g.lineWidth = 9; g.beginPath(); g.ellipse(0, 0, 104, 32, 0, 0.1, Math.PI - 0.1); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 3.4; g.stroke();
    g.restore();
    if (look) for (const a of [0.7, 3.9]) arBody(g, arDot(Math.cos(a) * 92, Math.sin(a) * 70, 9), E[4], E[0], 2.5);
  }],
  // 지뢰: 위에서 본 쇠 접시. 누름쇠 여섯
  landmine: [214, 200, (g, M, E, look) => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.26;
      g.save(); g.translate(0, 4); g.rotate(a);
      arBody(g, p => p.roundRect(56, -12, 40, 24, 6), arLin(g, 0, -12, 0, 12, M.hi, M.mid, M.lo), M.ink, 4.5);
      if (look) arGlowLine(g, E, 2, 72, 0, 90, 0);
      g.restore();
    }
    arBody(g, arOval(0, 10, 74, 66), M.lo, M.ink, 5);
    arBody(g, arOval(0, 0, 74, 64), arRad(g, -22, -26, 104, M.hi, M.mid, M.lo), M.ink, 0);
    g.strokeStyle = M.trim[1]; g.lineWidth = 6; g.beginPath(); g.ellipse(0, 0, 56, 47, 0, 0, TAU); g.stroke();
    g.strokeStyle = liRgba(M.top, 0.8); g.lineWidth = 3; g.beginPath(); g.ellipse(0, 0, 68, 58, 0, 3.5, 5.3); g.stroke();
    arBody(g, arOval(0, 0, 36, 30), arRad(g, 0, 0, 38, '#1c1430', '#0c0a1c'), M.ink, 3.5);
    arGem(g, 0, -2, 20, E);
  }],
  // 추적탄: 날개 달린 빛 탄두
  firefly: [226, 96, (g, M, E, look) => {
    for (const s of [-1, 1]) {
      arBody(g, arPoly(-44, s * 12, -82, s * 40, -58, s * 40, -8, s * 15), arLin(g, -82, 0, -8, 0, M.trim[0], M.trim[1], M.trim[2]), M.ink, 4);
      if (look) arBody(g, arPoly(6, s * 14, -8, s * 32, 8, s * 32, 30, s * 14), M.trim[1], M.ink, 3.4);
    }
    const shell = p => { p.moveTo(-62, -17); p.lineTo(38, -19); p.quadraticCurveTo(82, -14, 106, 0); p.quadraticCurveTo(82, 14, 38, 19); p.lineTo(-62, 17); p.closePath(); };
    arBody(g, shell, arLin(g, 0, -19, 0, 19, M.top, M.hi, M.mid, M.lo), M.ink, 4.6);
    arInside(g, shell, () => { g.fillStyle = arLin(g, 34, 0, 106, 0, E[2], E[3], '#ffffff'); g.fillRect(40, -22, 80, 44); g.fillStyle = M.ink; g.fillRect(34, -22, 5, 44); g.fillRect(-44, -22, 4, 44); });
    arGlowLine(g, E, 3, -34, 0, 26, 0);
    arBody(g, arPoly(-62, -12, -74, -9, -74, 9, -62, 12), M.lo, M.ink, 3.4);
  }],
  // 신기전: 화약통이 달린 큰 화살
  arrow: [240, 74, (g, M, E) => {
    arBody(g, p => p.roundRect(-92, -3.6, 150, 7.2, 3), arLin(g, 0, -4, 0, 4, '#f0c890', '#8a5a2c'), M.ink, 3);
    for (const s of [-1, 1]) arBody(g, p => { p.moveTo(-62, s * 3); p.lineTo(-84, s * 21); p.lineTo(-110, s * 21); p.lineTo(-94, s * 3); p.closePath(); }, arLin(g, -110, 0, -62, 0, E[1], E[2], E[3]), M.ink, 3);
    arBody(g, p => p.roundRect(-34, -13, 62, 26, 8), arLin(g, 0, -13, 0, 13, '#fff2cc', '#e0a24a', '#8a4a1c'), M.ink, 3.6);
    arLine(g, M.ink, 3, -20, -12, -20, 12); arLine(g, M.ink, 3, 14, -12, 14, 12);
    arBody(g, arPoly(50, -21, 112, 0, 50, 21, 60, 0), arLin(g, 0, -20, 0, 20, M.top, M.hi, M.mid, M.lo), M.ink, 3.8);
    arGlowLine(g, E, 2, 62, 0, 100, 0);
  }],
  // 위성: 쇠고리를 두른 작은 달
  orbit: [226, 226, (g, M, E, look) => {
    arBody(g, arDot(0, 0, 66), arRad(g, -24, -26, 104, '#ffffff', E[3], E[2], E[1], E[0]), M.ink, 5);
    arInside(g, arDot(0, 0, 66), () => {
      for (const [x, y, r] of [[-24, 14, 15], [20, -22, 11], [26, 26, 17], [-8, -40, 9], [-44, -14, 8]]) { g.fillStyle = liRgba(E[1], 0.6); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = liRgba(E[4], 0.55); g.beginPath(); g.arc(x + r * 0.2, y + r * 0.24, r * 0.76, 0, TAU); g.fill(); }
      g.fillStyle = liRgba(E[0], 0.4); g.beginPath(); g.arc(0, 0, 70, 0, TAU); g.arc(-20, -20, 72, 0, TAU, true); g.fill();
    });
    g.save(); g.rotate(-0.42);
    g.strokeStyle = M.ink; g.lineWidth = 22; g.beginPath(); g.ellipse(0, 0, 98, 28, 0, -0.16, Math.PI + 0.16); g.stroke();
    g.strokeStyle = arLin(g, -98, 0, 98, 0, M.hi, M.top, M.mid, M.top, M.hi); g.lineWidth = 13; g.stroke();
    if (look) { g.strokeStyle = E[3]; g.lineWidth = 3.5; g.stroke(); }
    g.restore();
  }],
  // 행성: 띠를 두르고 고리를 찬 큰 별
  planet: [300, 236, (g, M, E) => {
    const ring = (from, to) => {
      g.save(); g.rotate(-0.3);
      for (const [rx, ry, w, c] of [[136, 34, 13, liRgba(E[1], 0.95)], [136, 34, 6, E[3]], [116, 28, 7, liRgba(E[2], 0.85)], [150, 38, 3, '#ffffff']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, from, to); g.stroke(); }
      g.restore();
    };
    ring(Math.PI, TAU);
    arBody(g, arDot(0, 0, 84), E[2], E[0], 4);
    arInside(g, arDot(0, 0, 84), () => {
      g.save(); g.rotate(-0.3);
      const bands = [E[3], E[2], E[4], E[1], E[3], E[2], E[1], E[4], E[2]];
      bands.forEach((c, i) => { // 구름 띠: 물결친다
        const y = -88 + i * 20;
        g.fillStyle = c; g.beginPath(); g.moveTo(-96, y);
        for (let k = 0; k <= 8; k++) g.lineTo(-96 + k * 24, y + Math.sin(k * 1.3 + i * 2) * 4);
        g.lineTo(96, y + 26); g.lineTo(-96, y + 26); g.closePath(); g.fill();
      });
      g.fillStyle = E[1]; g.beginPath(); g.ellipse(26, 22, 24, 12, 0, 0, TAU); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(24, 20, 14, 6, 0, 0, TAU); g.fill();
      g.restore();
      g.fillStyle = arRad(g, -34, -38, 150, 'rgba(255,255,255,0.6)', 'rgba(255,255,255,0.05)', liRgba(E[0], 0.55), liRgba(E[0], 0.95)); g.fillRect(-90, -90, 180, 180);
    });
    ring(0.02, Math.PI - 0.02);
  }],
  // 운석: 갈라진 틈으로 빛이 새는 바위
  meteor: [220, 214, (g, M, E, look) => {
    const rock = p => { const n = 11; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const r = 84 + (penHash(i, 7) - 0.5) * 34; p[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } p.closePath(); };
    arBody(g, rock, arRad(g, 34, 30, 150, '#8a7688', '#4e3f58', '#241a30'), '#0e0a18', 6);
    arInside(g, rock, () => {
      g.fillStyle = 'rgba(255,244,230,0.24)'; g.beginPath(); arPoly(-90, -60, 6, -96, 34, -44, -24, -20, -60, 6)(g); g.fill();
      g.fillStyle = 'rgba(12,6,20,0.5)'; g.beginPath(); arPoly(90, 20, 40, 34, 14, 90, 90, 90)(g); g.fill();
      for (const pts of [[-86, 8, -44, 12, -14, -14, 20, -2, 50, -34, 92, -30], [-14, -14, -28, -56, -10, -92], [20, -2, 26, 40, 4, 92], [-44, 12, -56, 56, -40, 84]]) arGlowLine(g, E, look ? 5.6 : 4.2, ...pts);
    });
    // 앞(오른쪽)이 달아올랐다
    arInside(g, rock, () => { g.fillStyle = arLin(g, 20, 0, 98, 0, liRgba(E[2], 0), liRgba(E[2], 0.85), '#ffffff'); g.fillRect(10, -110, 110, 220); });
  }],
};
const AR_IDS = Object.freeze(Object.keys(AR_PAINT));

// 굽기: 몸을 그린 뒤 둘레에 빛 번짐을 입힌다
function arBake(id, color, look) {
  const key = `${id}|${color}|${look}`;
  let out = arCache.get(key);
  if (out) return out;
  const [w, h, paint] = AR_PAINT[id];
  const E = vxPalette(color);
  const glow = 26;
  const W = (w + glow * 2) * AR_PX;
  const H = (h + glow * 2) * AR_PX;
  const body = liCanvas(W, H);
  const b = body.getContext('2d');
  b.lineJoin = 'round';
  b.lineCap = 'round';
  b.scale(AR_PX, AR_PX);
  b.translate(w / 2 + glow, h / 2 + glow);
  paint(b, AR_METAL[look], E, look);
  out = liCanvas(W, H);
  const g = out.getContext('2d');
  const far = W + 60;
  g.shadowColor = liRgba(E[2], 0.95);
  g.shadowOffsetX = far;
  g.shadowBlur = glow * 0.8 * AR_PX;
  g.drawImage(body, -far, 0);
  g.shadowBlur = glow * 0.3 * AR_PX;
  g.globalAlpha = 0.8;
  g.drawImage(body, -far, 0);
  g.globalAlpha = 1;
  g.shadowColor = 'transparent';
  g.shadowOffsetX = 0;
  g.drawImage(body, 0, 0);
  out.arW = (w + glow * 2) / 100;
  out.arH = (h + glow * 2) / 100;
  arCache.set(key, out);
  return out;
}
export const arHas = id => Boolean(AR_PAINT[id]);
export const arIds = () => AR_IDS;
export const arSprite = (id, color = 'light', look = 0) => arBake(id, color, look);
// 놓기: r = 무기 반지름(그림 단위 100이 r이 된다), a = 돌린 각
export function arPut(g, id, x, y, r, a = 0, color = 'light', look = 0, sx = 1, sy = 1) {
  const sprite = arBake(id, color, look);
  const w = sprite.arW * r;
  const h = sprite.arH * r;
  if (!a && sx === 1 && sy === 1) { g.drawImage(sprite, x - w / 2, y - h / 2, w, h); return; }
  g.save();
  g.translate(x, y);
  if (a) g.rotate(a);
  if (sx !== 1 || sy !== 1) g.scale(sx, sy);
  g.drawImage(sprite, -w / 2, -h / 2, w, h);
  g.restore();
}
