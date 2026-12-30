// v0.36 무기고: 피오 · 다올 · 도담 전용 무기의 생김새. 붓은 armoryPen.js, 굽고 놓는 일은 armoryArt.js가 한다.
// 피오: 탄환 · 장총(저격) · 빛의 창 · 연쇄 구슬 · 별(성좌) · 수호신 / 다올: 은침 · 사슬 올가미 · 그물추 · 송골매 · 봉황 · 연꽃 · 꽃잎
// 도담: 포탑과 공성포(받침 · 포신) · 토템 · 대장군 · 철갑병 · 거신 · 바위 · 태산 · 충차 · 기관차와 짐칸
// 그림 단위와 방향은 armoryArt.js와 같다. 서 있는 것(토템 · 대장군 · 철갑병 · 거신 · 태산)은 발밑이 그림 아래쪽이다(AR_FOOT).
import { TAU } from '../core/math.js';
import { penHash } from './pen.js';
import { liDisc, liRgba } from './lightArt.js';
import { arBody, arDot, arGem, arGlowLine, arInside, arLin, arLine, arOval, arPoly, arRad } from './armoryPen.js';

// 서 있는 것의 발밑이 가운데에서 얼마나 아래에 있는가(그림 단위)
export const AR_FOOT = Object.freeze({ gunBase: 52, siegeBase: 62, totem: 140, general: 176, knight: 118, titan: 160, boulder: 78, mountain: 168, guardian: 170 });

// 깃 한 장: (x, y)에서 a쪽으로 뻗는 칼날 같은 깃. 가운데에 깃대가 있다
function ahPlume(g, x, y, a, len, w, fill, ink, line = 3, rib = null) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  arBody(g, p => { p.moveTo(-2, -w * 0.3); p.quadraticCurveTo(len * 0.5, -w * 0.95, len, 0); p.quadraticCurveTo(len * 0.62, w * 0.6, -2, w * 0.34); p.closePath(); }, fill, ink, line);
  if (rib) arLine(g, rib, Math.max(1.4, w * 0.09), len * 0.08, 0, len * 0.86, 0);
  g.restore();
}
// 찰갑: 줄마다 어긋난 작은 쇳조각
function ahScales(g, x0, y0, x1, y1, w, h, a, b, ink) {
  for (let row = 0, y = y0; y < y1; row++, y += h) {
    for (let x = x0 - (row % 2 ? w / 2 : 0); x < x1; x += w) {
      g.fillStyle = arLin(g, 0, y, 0, y + h * 1.2, a, b);
      g.beginPath(); g.roundRect(x + 0.8, y, w - 1.6, h * 1.24, [1, 1, w * 0.36, w * 0.36]); g.fill();
      g.strokeStyle = ink; g.lineWidth = 1.6; g.stroke();
    }
  }
}
export const AR_HERO = {
  // ───────── 피오 ─────────
  // 탄환: 놋쇠 몸에 빛 탄두
  bullet: [214, 92, (g, M, E, look) => {
    const shell = p => { p.moveTo(-68, -21); p.lineTo(16, -23); p.quadraticCurveTo(68, -21, 102, 0); p.quadraticCurveTo(68, 21, 16, 23); p.lineTo(-68, 21); p.closePath(); };
    arBody(g, shell, arLin(g, 0, -23, 0, 23, M.trim[2], M.trim[1], M.trim[0]), M.ink, 5);
    arInside(g, shell, () => {
      g.fillStyle = arLin(g, 12, 0, 102, 0, E[1], E[2], E[3], '#ffffff'); g.fillRect(14, -26, 100, 52);
      g.fillStyle = M.ink; g.fillRect(8, -26, 6, 52);
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(-68, -16, 150, 6);
      g.fillStyle = liRgba(M.ink, 0.35); g.fillRect(-68, 11, 76, 14);
    });
    arBody(g, p => p.roundRect(-86, -25, 17, 50, 4), arLin(g, 0, -25, 0, 25, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4);
    arGlowLine(g, E, look ? 4 : 3, -52, 0, -6, 0);
  }],
  // 저격: 긴 총열과 조준경
  rifle: [300, 118, (g, M, E, look) => {
    // 개머리판
    arBody(g, arPoly(-58, -10, -92, -13, -138, -6, -142, 28, -118, 30, -84, 12, -58, 14), arLin(g, 0, -12, 0, 30, '#8a5a3c', '#5a3626', '#33202a'), M.ink, 4.6);
    arLine(g, liRgba('#ffd9a0', 0.4), 3, -132, 0, -92, -7);
    // 총열: 끝에 불꽃막이
    arBody(g, p => p.roundRect(14, -7.5, 112, 15, 4), arLin(g, 0, -8, 0, 8, M.top, M.hi, M.mid, M.lo), M.ink, 4);
    arBody(g, p => p.roundRect(112, -12, 26, 24, 4), arLin(g, 0, -12, 0, 12, M.hi, M.mid, M.lo), M.ink, 4);
    for (const x of [119, 128]) { g.fillStyle = M.ink; g.fillRect(x, -6, 4, 12); }
    // 몸통 · 손잡이 · 탄창
    arBody(g, arPoly(-44, 12, -30, 12, -40, 44, -58, 40), arLin(g, 0, 12, 0, 44, '#6a4430', '#33202a'), M.ink, 4);
    arBody(g, arPoly(-14, 12, 12, 12, 8, 40, -10, 40), arLin(g, 0, 12, 0, 40, M.mid, M.lo), M.ink, 4);
    arBody(g, arPoly(-62, -14, 20, -14, 34, -9, 34, 11, 14, 16, -62, 14), arLin(g, 0, -14, 0, 16, M.hi, M.mid, M.lo), M.ink, 4.6);
    arBody(g, p => p.roundRect(30, -11, 44, 22, 5), arLin(g, 0, -11, 0, 11, M.trim[2], M.trim[1], M.trim[0]), M.ink, 3.6);
    arGlowLine(g, E, look ? 3.6 : 2.6, -50, 0, 18, 0);
    if (look) arGlowLine(g, E, 1.8, 80, 0, 108, 0);
    // 조준경
    for (const x of [-34, 4]) arBody(g, p => p.rect(x, -28, 8, 14), M.lo, M.ink, 3);
    arBody(g, p => p.roundRect(-52, -46, 78, 20, 7), arLin(g, 0, -46, 0, -26, M.top, M.mid, M.lo), M.ink, 4);
    arBody(g, p => p.roundRect(20, -50, 14, 28, 5), arLin(g, 20, 0, 34, 0, E[2], E[3], '#ffffff'), M.ink, 3.6);
  }],
  // 빛의 창: 잎 모양 창날에 날개 둘. 빛 끈이 뒤로 흩날린다
  spear: [340, 128, (g, M, E, look) => {
    for (const s of [-1, 1]) { // 빛 끈
      const band = p => { p.moveTo(30, s * 4); p.bezierCurveTo(-4, s * 40, -46, s * 14, -96, s * 46); p.bezierCurveTo(-50, s * 34, -18, s * 58, 30, s * 12); p.closePath(); };
      arBody(g, band, arLin(g, 30, 0, -96, 0, E[3], E[2], liRgba(E[1], 0.4)), liRgba(E[0], 0.8), 2.4);
    }
    arBody(g, p => p.roundRect(-154, -5.5, 196, 11, 4), arLin(g, 0, -6, 0, 6, M.hi, M.mid, M.lo), M.ink, 4);
    for (const x of [-120, -84, -48, -12]) arBody(g, p => p.roundRect(x, -8, 13, 16, 3), M.trim[1], M.ink, 2.4);
    arBody(g, arPoly(-154, -8, -172 + 6, 0, -154, 8), M.trim[1], M.ink, 3);
    for (const s of [-1, 1]) arBody(g, p => { p.moveTo(34, s * 6); p.quadraticCurveTo(22, s * 34, -8, s * 54); p.quadraticCurveTo(44, s * 50, 70, s * 18); p.closePath(); }, arLin(g, 0, s * 54, 40, s * 6, M.top, M.hi, M.mid), M.ink, 4);
    const head = p => { p.moveTo(36, 0); p.quadraticCurveTo(50, -34, 80, -30); p.quadraticCurveTo(118, -22, 160, 0); p.quadraticCurveTo(118, 22, 80, 30); p.quadraticCurveTo(50, 34, 36, 0); p.closePath(); };
    arBody(g, head, arLin(g, 0, -30, 0, 30, '#ffffff', E[3], E[2], E[1]), M.ink, 5);
    arInside(g, head, () => {
      g.fillStyle = '#ffffff'; g.beginPath(); arPoly(60, 0, 82, -13, 160, 0, 82, 5)(g); g.fill();
      g.fillStyle = liRgba(E[1], 0.55); g.beginPath(); arPoly(40, 4, 82, 12, 160, 0, 84, 34, 40, 34)(g); g.fill();
    });
    arGlowLine(g, E, look ? 4 : 3, 54, 0, 138, 0);
    arGem(g, 38, 0, look ? 13 : 11, E);
  }],
  // 연쇄 구슬: 번쩍이는 심을 쇠 발톱 셋이 움켜쥐고 돈다
  chainorb: [232, 232, (g, M, E, look) => {
    liDisc(g, 0, 0, 84, [[0, liRgba(E[2], 0.9)], [0.62, liRgba(E[2], 0.5)], [1, liRgba(E[2], 0)]]);
    for (let i = 0; i < 3; i++) {
      g.save();
      g.rotate((i / 3) * TAU);
      const claw = p => { p.moveTo(-30, -52); p.quadraticCurveTo(38, -92, 104, -18); p.quadraticCurveTo(52, -44, 8, -34); p.closePath(); };
      arBody(g, claw, arLin(g, 0, -86, 40, -24, M.top, M.hi, M.mid, M.lo), M.ink, 5);
      if (look) arGlowLine(g, E, 2, 4, -54, 66, -42);
      arBody(g, arDot(-22, -47, 12), arRad(g, -26, -51, 14, M.trim[2], M.trim[1], M.trim[0]), M.ink, 3.6);
      g.restore();
    }
    arBody(g, arDot(0, 0, 40), arRad(g, -8, -10, 46, '#ffffff', '#ffffff', E[3], E[2], E[1]), M.ink, 4.4);
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) { // 튀는 전기
      const a = (i / 3) * TAU + 0.9;
      const at = (r, d) => [Math.cos(a + d) * r, Math.sin(a + d) * r];
      arGlowLine(g, E, 2.6, ...at(38, 0), ...at(58, 0.22), ...at(66, -0.16), ...at(92, 0.08));
    }
  }],
  // 별: 깎은 면이 번갈아 빛나는 다섯 모 별
  star: [236, 236, (g, M, E, look) => {
    const at = (i, r) => { const a = -Math.PI / 2 + (i / 10) * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; };
    const outer = p => { for (let i = 0; i < 10; i++) { const [x, y] = at(i, i % 2 ? 46 : 108); p[i ? 'lineTo' : 'moveTo'](x, y); } p.closePath(); };
    arBody(g, outer, E[2], M.ink, 6);
    for (let i = 0; i < 10; i++) { // 뾰족한 곳마다 밝은 면과 어두운 면
      const tip = i % 2 ? i + 1 : i;
      const [x0, y0] = at(tip % 10, 108);
      const [x1, y1] = at(i % 2 ? i : i + 1, 46);
      g.fillStyle = i % 2 ? arLin(g, 0, 0, x0, y0, '#ffffff', E[3], E[3]) : arLin(g, 0, 0, x0, y0, E[3], E[2], E[1]);
      g.beginPath(); arPoly(0, 0, x0, y0, x1, y1)(g); g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2.6; g.lineJoin = 'round'; g.beginPath(); outer(g); g.stroke();
    if (look) for (let i = 1; i < 10; i += 2) { const [x, y] = at(i, 54); arGem(g, x, y, 7, { 0: M.ink, 1: M.trim[0], 2: M.trim[1], 3: M.trim[2] }); }
    arBody(g, arDot(0, 0, 19), arRad(g, 0, 0, 20, '#ffffff', '#ffffff', E[3]), E[1], 3);
  }],
  // 수호신: 빛의 몸에 찰갑을 두른 장수. 허리 아래는 빛으로 흩어진다(칼은 따로 든다)
  guardian: [380, 430, (g, M, E, look) => {
    // 두른 천
    arBody(g, p => { p.moveTo(-70, -66); p.quadraticCurveTo(-160, 20, -168, 176); p.lineTo(-118, 134); p.lineTo(-92, 190); p.lineTo(-48, 140); p.lineTo(0, 196); p.lineTo(48, 140); p.lineTo(92, 190); p.lineTo(118, 134); p.lineTo(168, 176); p.quadraticCurveTo(160, 20, 70, -66); p.closePath(); }, arLin(g, 0, -70, 0, 190, E[1], E[2], liRgba(E[1], 0.25)), E[0], 5);
    g.fillStyle = liRgba(E[0], 0.35);
    for (const s of [-1, 1]) { g.beginPath(); arPoly(s * 60, 0, s * 128, 176, s * 96, 170)(g); g.fill(); }
    // 치마 갑옷
    arBody(g, p => { p.moveTo(-54, 40); p.lineTo(54, 40); p.lineTo(84, 150); p.lineTo(30, 168); p.lineTo(0, 150); p.lineTo(-30, 168); p.lineTo(-84, 150); p.closePath(); }, M.mid, M.ink, 5);
    arInside(g, p => { p.moveTo(-54, 40); p.lineTo(54, 40); p.lineTo(84, 150); p.lineTo(30, 168); p.lineTo(0, 150); p.lineTo(-30, 168); p.lineTo(-84, 150); p.closePath(); }, () => ahScales(g, -90, 50, 90, 170, 20, 18, M.hi, M.lo, M.ink));
    // 팔
    for (const s of [-1, 1]) {
      arBody(g, p => { p.moveTo(s * 72, -46); p.quadraticCurveTo(s * 128, -20, s * 116, 44); p.lineTo(s * 84, 46); p.quadraticCurveTo(s * 84, 0, s * 58, -14); p.closePath(); }, arLin(g, s * 60, 0, s * 124, 0, M.lo, M.mid, M.hi), M.ink, 5);
      arBody(g, p => p.roundRect(s * 100 - 21, 34, 42, 40, 12), arLin(g, 0, 34, 0, 74, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4.6);
    }
    // 몸통
    const chest = arPoly(-70, -62, 70, -62, 58, 34, 0, 60, -58, 34);
    arBody(g, chest, M.mid, M.ink, 5);
    arInside(g, chest, () => {
      ahScales(g, -74, -30, 74, 60, 18, 15, M.hi, M.lo, M.ink);
      g.fillStyle = arLin(g, 0, -64, 0, -24, M.top, M.hi, M.mid); g.beginPath(); arPoly(-80, -64, 80, -64, 40, -22, 0, -10, -40, -22)(g); g.fill();
      arLine(g, M.ink, 4, -80, -64, -40, -22, 0, -10, 40, -22, 80, -64);
    });
    arBody(g, p => p.roundRect(-62, 30, 124, 20, 6), arLin(g, 0, 30, 0, 50, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4);
    arGem(g, 0, 40, 14, E);
    arGem(g, 0, -34, look ? 15 : 12, E);
    // 어깨: 짐승 얼굴 같은 쇠
    for (const s of [-1, 1]) {
      const pad = p => { p.moveTo(s * 44, -76); p.quadraticCurveTo(s * 96, -108, s * 134, -58); p.lineTo(s * 148, -26); p.lineTo(s * 116, -34); p.lineTo(s * 104, -8); p.lineTo(s * 82, -32); p.lineTo(s * 58, -20); p.closePath(); };
      arBody(g, pad, arLin(g, s * 60, -100, s * 110, -10, M.top, M.hi, M.mid, M.lo), M.ink, 5);
      arLine(g, M.trim[1], 5, s * 52, -70, s * 92, -88, s * 126, -52);
      arGem(g, s * 92, -56, 10, E);
      if (look) arBody(g, arPoly(s * 104, -88, s * 136, -124, s * 126, -70), arLin(g, s * 104, 0, s * 136, 0, M.trim[1], M.trim[2]), M.ink, 4);
    }
    // 투구: 볼가리개 · 뿔 · 붉지 않은 술
    arBody(g, p => { p.moveTo(-8, -176); p.quadraticCurveTo(-44, -206, -70, -186); p.quadraticCurveTo(-34, -186, -6, -160); p.closePath(); }, arLin(g, -70, 0, 0, 0, liRgba(E[2], 0.7), E[3], '#ffffff'), E[0], 3);
    arBody(g, p => { p.moveTo(-50, -98); p.quadraticCurveTo(-56, -160, 0, -168); p.quadraticCurveTo(56, -160, 50, -98); p.lineTo(60, -62); p.lineTo(30, -56); p.lineTo(-30, -56); p.lineTo(-60, -62); p.closePath(); }, arLin(g, -40, -168, 40, -56, M.top, M.hi, M.mid, M.lo), M.ink, 5);
    arBody(g, arPoly(-40, -100, 40, -100, 32, -62, 0, -48, -32, -62), arRad(g, 0, -84, 48, '#1c1636', '#0a0818'), M.ink, 4);
    for (const s of [-1, 1]) {
      arBody(g, p => { p.moveTo(s * 6, -84); p.lineTo(s * 32, -96); p.lineTo(s * 28, -80); p.quadraticCurveTo(s * 18, -74, s * 6, -84); p.closePath(); }, arRad(g, s * 18, -86, 18, '#ffffff', '#ffffff', E[3]), E[1], 3);
      arBody(g, p => { p.moveTo(s * 34, -124); p.quadraticCurveTo(s * 74, -132, s * 78, -178); p.quadraticCurveTo(s * 50, -160, s * 26, -146); p.closePath(); }, arLin(g, s * 30, 0, s * 78, 0, M.trim[0], M.trim[1], M.trim[2]), M.ink, 4.6);
    }
    arBody(g, p => { p.moveTo(-52, -102); p.quadraticCurveTo(0, -132, 52, -102); p.lineTo(46, -92); p.quadraticCurveTo(0, -116, -46, -92); p.closePath(); }, arLin(g, 0, -128, 0, -94, M.trim[2], M.trim[1]), M.ink, 3.6);
    arGem(g, 0, -120, 11, E);
    arBody(g, arPoly(-5, -164, 0, -200, 5, -164), M.trim[1], M.ink, 3.6);
    // 허리 아래는 빛으로 흩어진다
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = arLin(g, 0, 70, 0, 196, 'rgba(0,0,0,0)', 'rgba(0,0,0,0.5)', 'rgba(0,0,0,1)');
    g.fillRect(-200, 70, 400, 160);
    g.globalCompositeOperation = 'source-over';
  }],

  // ───────── 다올 ─────────
  // 은침: 귀에 실이 걸린 긴 바늘
  needle: [244, 46, (g, M, E, look) => {
    arLine(g, liRgba(E[2], 0.9), 4, -86, 0, -104, -11, -118, 6);
    const pin = p => { p.moveTo(118, 0); p.quadraticCurveTo(40, -6.5, -72, -8.5); p.quadraticCurveTo(-98, -8, -98, 0); p.quadraticCurveTo(-98, 8, -72, 8.5); p.quadraticCurveTo(40, 6.5, 118, 0); p.closePath(); };
    arBody(g, pin, arLin(g, 0, -8, 0, 8, '#ffffff', M.top, M.hi, M.mid), M.ink, 4);
    arBody(g, arOval(-78, 0, 11, 3.6), E[1], M.ink, 1.8);
    arGlowLine(g, E, look ? 2.8 : 1.8, -48, 0, 100, 0);
    if (look > 1) for (const x of [-54, -44, -34]) arBody(g, p => p.roundRect(x, -9, 5, 18, 2), M.trim[1], M.ink, 1.8);
  }],
  // 사슬 올가미: 안쪽으로 갈고리가 선 사슬 고리
  snare: [246, 216, (g, M, E, look) => {
    const n = 18;
    const at = (i, r) => { const a = (i / n) * TAU; return [Math.cos(a) * r, Math.sin(a) * r * 0.86, Math.atan2(Math.cos(a) * 0.86, -Math.sin(a))]; };
    g.strokeStyle = liRgba(E[2], 0.55); g.lineWidth = 16; g.beginPath(); g.ellipse(0, 0, 98, 84, 0, 0, TAU); g.stroke();
    for (let i = 0; i < n; i += 3) { // 갈고리
      const [x, y] = at(i, 92);
      const d = Math.hypot(x, y);
      const ux = -x / d;
      const uy = -y / d;
      arBody(g, arPoly(x - uy * 9, y + ux * 9, x + ux * 34 - uy * 2, y + uy * 34 + ux * 2, x + uy * 9, y - ux * 9), arLin(g, x, y, x + ux * 34, y + uy * 34, M.hi, M.top), M.ink, 3.4);
    }
    for (let i = 0; i < n; i++) {
      const [x, y, a] = at(i, 98);
      g.save();
      g.translate(x, y);
      g.rotate(a);
      if (i % 2) arBody(g, p => p.roundRect(-20, -5, 40, 10, 5), arLin(g, 0, -5, 0, 5, M.top, M.mid, M.lo), M.ink, 3.2);
      else {
        g.strokeStyle = M.ink; g.lineWidth = 15; g.beginPath(); g.roundRect(-16, -8, 32, 16, 8); g.stroke();
        g.strokeStyle = look > 1 ? M.trim[1] : M.hi; g.lineWidth = 7.4; g.stroke();
        g.strokeStyle = M.top; g.lineWidth = 2; g.stroke();
      }
      g.restore();
    }
    if (look) for (let i = 1; i < n; i += 6) { const [x, y] = at(i, 98); arGem(g, x, y, 8, E); }
  }],
  // 그물추: 그물 마디를 땅에 박는 쇠
  hook: [150, 150, (g, M, E) => {
    for (let i = 0; i < 4; i++) {
      g.save();
      g.rotate((i / 4) * TAU + Math.PI / 4);
      arBody(g, p => { p.moveTo(20, -13); p.quadraticCurveTo(48, -20, 72, 0); p.quadraticCurveTo(48, 4, 20, 13); p.closePath(); }, arLin(g, 20, -12, 40, 14, M.top, M.hi, M.lo), M.ink, 4.6);
      g.restore();
    }
    arBody(g, arDot(0, 0, 31), arRad(g, -10, -11, 40, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4.6);
    arGem(g, 0, 0, 18, E);
  }],
  // 송골매: 위에서 본 모습(오른쪽으로 난다). 날개 끝이 칼날이다
  falcon: [240, 300, (g, M, E, look) => {
    const ink = M.ink;
    const back = arLin(g, -60, 0, 60, 0, M.lo, M.mid);
    // 꽁지
    for (const a of [2.86, 3.42, 3.0, 3.28, 3.1416]) ahPlume(g, -40, 0, a, 70, 20, arLin(g, 0, 0, 70, 0, M.lo, M.mid, M.hi), ink, 3.2, liRgba(E[3], 0.8));
    for (const s of [-1, 1]) {
      // 첫째 날개깃: 손목에서 부챗살로
      for (let i = 0; i < 6; i++) ahPlume(g, 26 - i * 5, s * (74 - i * 3), s * (1.72 + i * 0.2), 74 - i * 5, 21, arLin(g, 0, 0, 74, 0, M.mid, M.hi, i < 3 ? E[3] : M.hi), ink, 3.2, liRgba(E[3], 0.85));
      // 둘째 날개깃: 팔에서 뒤로
      for (let i = 0; i < 5; i++) ahPlume(g, 14 - i * 1.5, s * (62 - i * 11), s * (2.72 + i * 0.06), 58 - i * 3, 19, arLin(g, 0, 0, 58, 0, M.lo, M.mid, M.hi), ink, 3, null);
      // 팔: 앞 날
      const arm = p => { p.moveTo(34, s * 12); p.quadraticCurveTo(56, s * 40, 38, s * 84); p.quadraticCurveTo(18, s * 84, 8, s * 60); p.quadraticCurveTo(4, s * 30, 4, s * 12); p.closePath(); };
      arBody(g, arm, arLin(g, 4, 0, 52, 0, M.lo, M.mid, M.hi, M.top), ink, 4);
      arGlowLine(g, E, look ? 3 : 2.2, 36, s * 24, 42, s * 46, 32, s * 74);
    }
    // 몸 · 머리 · 부리
    arBody(g, p => { p.moveTo(-54, 0); p.quadraticCurveTo(-20, -24, 34, -20); p.quadraticCurveTo(72, -20, 82, 0); p.quadraticCurveTo(72, 20, 34, 20); p.quadraticCurveTo(-20, 24, -54, 0); p.closePath(); }, back, ink, 4.4);
    arBody(g, arDot(66, 0, 19), arRad(g, 60, -5, 26, M.top, M.hi, M.mid), ink, 4);
    arBody(g, p => { p.moveTo(80, -9); p.quadraticCurveTo(100, -7, 106, 1); p.quadraticCurveTo(96, 9, 80, 9); p.closePath(); }, arLin(g, 80, -8, 100, 8, M.trim[2], M.trim[1], M.trim[0]), ink, 3.6);
    for (const s of [-1, 1]) arBody(g, arOval(73, s * 9, 5, 3.4, s * 0.4), '#ffffff', E[1], 2);
    arGlowLine(g, E, 3, -40, 0, 44, 0);
  }],
  // 봉황: 위에서 본 모습. 깃이 세 겹이고 긴 꽁지에 눈 무늬가 있다
  phoenix: [480, 540, (g, M, E, look) => {
    const ink = E[0];
    const lit = (len, a, b, c) => arLin(g, 0, 0, len, 0, a, b, c);
    // 긴 꽁지 다섯
    for (const [a, len] of [[2.74, 168], [3.54, 168], [2.93, 196], [3.35, 196], [3.1416, 214]]) {
      ahPlume(g, -44, 0, a, len, 26, lit(len, E[1], E[2], E[3]), ink, 4, '#ffffff');
      const x = -44 + Math.cos(a) * len * 0.82;
      const y = Math.sin(a) * len * 0.82;
      g.save(); g.translate(x, y); g.rotate(a);
      arBody(g, arOval(0, 0, 25, 15), arRad(g, 0, 0, 26, E[4], E[3], E[2]), ink, 3.6);
      arBody(g, arOval(2, 0, 12, 7.4), E[1], '#ffffff', 2.4);
      g.restore();
    }
    for (const s of [-1, 1]) {
      // 바깥 깃(가장 길다) → 가운데 → 안쪽
      for (let i = 0; i < 8; i++) ahPlume(g, 34 - i * 9, s * (124 - i * 5), s * (1.5 + i * 0.185), 128 - i * 7, 32, lit(120, E[1], E[2], i < 5 ? '#ffffff' : E[3]), ink, 4, liRgba('#ffffff', 0.75));
      for (let i = 0; i < 7; i++) ahPlume(g, 22 - i * 4, s * (104 - i * 14), s * (2.5 + i * 0.08), 96 - i * 5, 30, lit(96, E[1], E[2], E[3]), ink, 3.8, null);
      for (let i = 0; i < 6; i++) ahPlume(g, 32 - i * 3, s * (96 - i * 14), s * (2.36 + i * 0.1), 56, 26, lit(56, E[2], E[3], E[4]), ink, 3.4, null);
      const arm = p => { p.moveTo(56, s * 16); p.quadraticCurveTo(92, s * 62, 56, s * 134); p.quadraticCurveTo(26, s * 128, 18, s * 92); p.quadraticCurveTo(10, s * 48, 6, s * 14); p.closePath(); };
      arBody(g, arm, arLin(g, 6, 0, 84, 0, E[1], E[2], E[3], '#ffffff'), ink, 5);
      arLine(g, M.trim[1], 8, 58, s * 26, 72, s * 66, 52, s * 122);
      arLine(g, M.trim[2], 3, 58, s * 26, 72, s * 66, 52, s * 122);
      if (look) for (const [x, y] of [[64, 40], [70, 70], [60, 104]]) arGem(g, x, s * y, 7, E);
    }
    // 몸 · 머리 · 볏
    const body = p => { p.moveTo(-70, 0); p.quadraticCurveTo(-26, -38, 40, -30); p.quadraticCurveTo(84, -28, 100, 0); p.quadraticCurveTo(84, 28, 40, 30); p.quadraticCurveTo(-26, 38, -70, 0); p.closePath(); };
    arBody(g, body, arLin(g, -70, 0, 100, 0, E[1], E[2], E[3]), ink, 5);
    arInside(g, body, () => { for (let i = 0; i < 7; i++) { g.strokeStyle = liRgba(E[0], 0.4); g.lineWidth = 3; g.beginPath(); g.arc(-60 + i * 20, 0, 34, -0.9, 0.9); g.stroke(); } });
    for (const a of [2.5, 3.78, 2.84, 3.44, 3.1416]) ahPlume(g, 92, 0, a, 62, 14, lit(62, M.trim[1], M.trim[2], '#ffffff'), M.ink, 3, null);
    arBody(g, arDot(102, 0, 24), arRad(g, 96, -6, 32, '#ffffff', E[4], E[3], E[2]), ink, 4.6);
    arBody(g, p => { p.moveTo(120, -11); p.quadraticCurveTo(146, -9, 156, 1); p.quadraticCurveTo(142, 11, 120, 11); p.closePath(); }, arLin(g, 120, -10, 148, 10, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4);
    for (const s of [-1, 1]) { arBody(g, arOval(110, s * 11, 6.4, 4.2, s * 0.4), '#1a1030', '#ffffff', 2); }
  }],
  // 연꽃: 위에서 본 세 겹 꽃잎
  lotus: [252, 252, (g, M, E, look) => {
    const ring = (n, r, w, turn, a, b, c) => {
      for (let i = 0; i < n; i++) {
        g.save();
        g.rotate((i / n) * TAU + turn);
        const petal = p => { p.moveTo(r * 0.16, 0); p.bezierCurveTo(r * 0.34, -w * 1.1, r * 0.74, -w, r, 0); p.bezierCurveTo(r * 0.74, w, r * 0.34, w * 1.1, r * 0.16, 0); p.closePath(); };
        arBody(g, petal, arLin(g, r * 0.16, 0, r, 0, a, b, c), E[0], 3.4);
        arLine(g, liRgba('#ffffff', 0.55), 2.4, r * 0.4, 0, r * 0.86, 0);
        g.restore();
      }
    };
    ring(12, 110, 27, 0, E[1], E[1], E[2]);
    ring(10, 86, 24, 0.31, E[1], E[2], E[3]);
    ring(8, 62, 20, 0.1, E[2], E[3], '#ffffff');
    ring(6, 38, 14, 0.4, E[3], '#ffffff', '#ffffff');
    arBody(g, arDot(0, 0, 14), arRad(g, 0, 0, 15, '#ffffff', M.trim[2], M.trim[1]), M.trim[0], 3);
    if (look) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; arGem(g, Math.cos(a) * 106, Math.sin(a) * 106, 5.4, { 0: M.ink, 1: M.trim[0], 2: M.trim[1], 3: M.trim[2] }); }
  }],
  // 꽃잎 칼날
  petal: [220, 110, (g, M, E) => {
    const petal = p => { p.moveTo(-92, 0); p.bezierCurveTo(-50, -52, 44, -50, 104, 0); p.bezierCurveTo(44, 40, -50, 44, -92, 0); p.closePath(); };
    arBody(g, petal, arLin(g, -92, 0, 104, 0, E[1], E[2], E[3], '#ffffff'), E[0], 4.6);
    arInside(g, petal, () => { g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.moveTo(-60, -10); g.bezierCurveTo(-20, -44, 44, -44, 104, 0); g.bezierCurveTo(40, -26, -20, -22, -60, -10); g.closePath(); g.fill(); });
    arLine(g, liRgba('#ffffff', 0.85), 4, -58, 3, 80, 0);
  }],

  // ───────── 도담 ─────────
  // 포탑 받침: 여섯 모 쇠 단
  gunBase: [214, 130, (g, M, E, look) => {
    for (const s of [-1, 1]) arBody(g, arPoly(s * 50, 4, s * 100, 34, s * 100, 52, s * 74, 52, s * 40, 34), arLin(g, 0, 0, 0, 52, M.hi, M.mid, M.lo), M.ink, 5);
    arBody(g, arPoly(-70, -14, 70, -14, 86, 14, 70, 50, -70, 50, -86, 14), arLin(g, 0, -14, 0, 50, M.mid, M.lo, M.ink), M.ink, 5.5);
    arBody(g, arOval(0, -14, 72, 25), arLin(g, 0, -38, 0, 10, M.top, M.hi, M.mid), M.ink, 5);
    arBody(g, arOval(0, -16, 46, 15), M.lo, M.ink, 3.6);
    arGlowLine(g, E, 3.4, -62, 18, -36, 26, 36, 26, 62, 18);
    for (const x of [-50, 50]) arBody(g, arDot(x, 38, 6), M.trim[1], M.ink, 2.6);
    if (look) arGem(g, 0, 24, 11, E);
  }],
  // 포탑 포신: 쌍열
  gun: [236, 136, (g, M, E, look) => {
    for (const s of [-1, 1]) {
      arBody(g, p => p.roundRect(8, s * 20 - 12, 88, 24, 5), arLin(g, 0, s * 20 - 12, 0, s * 20 + 12, M.top, M.hi, M.mid, M.lo), M.ink, 5);
      arBody(g, p => p.roundRect(84, s * 20 - 16, 22, 32, 5), arLin(g, 0, s * 20 - 16, 0, s * 20 + 16, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4.6);
      arGlowLine(g, E, look ? 3.6 : 2.4, 20, s * 20, 74, s * 20);
    }
    const hull = arPoly(-84, -30, -50, -46, 14, -44, 34, -24, 34, 24, 14, 44, -50, 46, -84, 30);
    arBody(g, hull, arLin(g, 0, -46, 0, 46, M.hi, M.mid, M.lo), M.ink, 5.5);
    arInside(g, hull, () => { g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); arPoly(-84, -30, -50, -46, 14, -44, 20, -34, -46, -34, -78, -20)(g); g.fill(); g.fillStyle = M.trim[1]; g.fillRect(-46, -50, 9, 100); });
    arBody(g, p => p.roundRect(-104, -17, 26, 34, 6), arLin(g, 0, -17, 0, 17, M.mid, M.lo), M.ink, 4.6);
    arGem(g, -8, 0, look ? 19 : 16, E);
  }],
  // 공성포 받침: 쇠바퀴 달린 포가
  siegeBase: [290, 160, (g, M, E, look) => {
    arBody(g, arPoly(-128, 10, -96, -26, 96, -26, 128, 10, 112, 40, -112, 40), arLin(g, 0, -26, 0, 40, '#8a5a44', '#5a3630', '#2c1c28'), M.ink, 6);
    arBody(g, arPoly(-116, 0, 116, 0, 112, 14, -112, 14), arLin(g, 0, 0, 0, 14, M.trim[2], M.trim[1]), M.ink, 3.6);
    for (const x of [-82, 82]) {
      for (let i = 0; i < 8; i++) { g.save(); g.translate(x, 26); g.rotate((i / 8) * TAU); arBody(g, arPoly(34, -9, 47, 0, 34, 9), M.hi, M.ink, 3); g.restore(); }
      arBody(g, arDot(x, 26, 37), arRad(g, x - 10, 14, 52, M.hi, M.mid, M.lo), M.ink, 5);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; arLine(g, M.ink, 7, x, 26, x + Math.cos(a) * 32, 26 + Math.sin(a) * 32); }
      arGem(g, x, 26, look ? 13 : 11, E);
    }
    for (const x of [-34, 0, 34]) arBody(g, arDot(x, 27, 6), M.trim[1], M.ink, 2.6);
  }],
  // 공성포 포신: 용이 입을 벌렸다
  siege: [330, 200, (g, M, E, look) => {
    // 뒤쪽 화약통
    arBody(g, p => p.roundRect(-150, -34, 44, 68, 12), arLin(g, 0, -34, 0, 34, M.trim[2], M.trim[1], M.trim[0]), M.ink, 5.5);
    const tube = arPoly(-112, -46, 40, -40, 40, 40, -112, 46);
    arBody(g, tube, arLin(g, 0, -46, 0, 46, M.top, M.hi, M.mid, M.lo, M.lo), M.ink, 6);
    for (const x of [-94, -44, 6]) arBody(g, p => p.roundRect(x, -51, 16, 102, 5), arLin(g, 0, -50, 0, 50, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4.4);
    arGlowLine(g, E, 4.4, -70, 0, -50, 0); arGlowLine(g, E, 4.4, -20, 0, 0, 0);
    // 용의 머리: 위턱 · 아래턱 사이로 빛이 끓는다
    arBody(g, arPoly(34, -30, 148, -30, 148, 30, 34, 30), arLin(g, 34, 0, 148, 0, E[1], E[2], E[3], '#ffffff'), M.ink, 4);
    const jaw = s => p => { p.moveTo(26, s * 10); p.lineTo(26, s * 58); p.quadraticCurveTo(70, s * 74, 104, s * 54); p.quadraticCurveTo(134, s * 58, 160, s * 40); p.lineTo(152, s * 26); p.quadraticCurveTo(110, s * 34, 84, s * 22); p.quadraticCurveTo(56, s * 12, 26, s * 10); p.closePath(); };
    for (const s of [1, -1]) {
      for (const [x, y] of [[96, 25], [116, 29], [136, 28]]) arBody(g, arPoly(x - 8, s * (y + 4), x + 9, s * (y + 4), x + 3, s * (y - 17)), '#ffffff', M.ink, 3);
      arBody(g, jaw(s), s < 0 ? arLin(g, 0, -70, 0, -10, M.top, M.hi, M.mid) : arLin(g, 0, 10, 0, 70, M.mid, M.lo), M.ink, 5.5);
    }
    // 눈 · 뿔 · 갈기
    arBody(g, p => { p.moveTo(66, -44); p.lineTo(94, -52); p.lineTo(88, -38); p.closePath(); }, arRad(g, 82, -45, 14, '#ffffff', E[3], E[2]), M.ink, 3.4);
    arBody(g, p => { p.moveTo(52, -60); p.quadraticCurveTo(26, -92, -34, -92); p.quadraticCurveTo(4, -76, 24, -52); p.closePath(); }, arLin(g, -34, 0, 52, 0, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4.8);
    arBody(g, p => { p.moveTo(74, -64); p.quadraticCurveTo(62, -84, 32, -90); p.quadraticCurveTo(48, -72, 52, -60); p.closePath(); }, M.trim[1], M.ink, 4);
    arBody(g, arDot(142, -46, 7), M.lo, M.ink, 3);
    if (look) arGem(g, 46, -40, 9, E);
  }],
  // 토템: 새긴 얼굴이 셋 겹친 돌기둥
  totem: [190, 310, (g, M, E, look) => {
    const stone = ['#c9b49a', '#8f7466', '#4c3a48'];
    const faces = [[-128, 74, 42], [-48, 82, 48], [40, 92, 56]];
    // 날개
    for (const s of [-1, 1]) arBody(g, p => { p.moveTo(s * 34, -98); p.lineTo(s * 88, -132); p.lineTo(s * 80, -106); p.lineTo(s * 92, -94); p.lineTo(s * 74, -82); p.lineTo(s * 78, -64); p.lineTo(s * 34, -58); p.closePath(); }, arLin(g, s * 34, 0, s * 92, 0, M.trim[0], M.trim[1], M.trim[2]), M.ink, 5);
    faces.forEach(([y, h, w], i) => {
      const block = p => p.roundRect(-w, y, w * 2, h + 6, 13);
      arBody(g, block, arLin(g, -w, 0, w, 0, stone[0], stone[1], stone[2]), M.ink, 6);
      arInside(g, block, () => {
        g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(-w, y, w * 2, 8);
        g.fillStyle = 'rgba(20,10,30,0.4)'; g.fillRect(-w, y + h - 6, w * 2, 14);
      });
      const e = y + h * 0.36;
      for (const s of [-1, 1]) {
        arBody(g, arPoly(s * 7, e + 4, s * (w * 0.74), e - 13, s * (w * 0.68), e + 9, s * 12, e + 12), arRad(g, s * w * 0.4, e, w * 0.44, '#ffffff', E[3], E[2]), M.ink, 4);
        arLine(g, M.ink, 7, s * 4, e - 1, s * (w * 0.84), e - 20);
      }
      const m = y + h * 0.76;
      arBody(g, arPoly(-w * 0.66, m - 9, w * 0.66, m - 9, w * 0.5, m + 11, -w * 0.5, m + 11), i === 1 ? arLin(g, 0, m - 9, 0, m + 11, E[2], E[3]) : '#1c1230', M.ink, 4);
      for (let k = -2; k <= 2; k++) { g.fillStyle = '#fff6e6'; g.beginPath(); arPoly(k * w * 0.25 - 5, m - 8, k * w * 0.25 + 5, m - 8, k * w * 0.25, m + 4)(g); g.fill(); }
    });
    // 꼭대기 불그릇
    arBody(g, arPoly(-36, -128, 36, -128, 26, -112, -26, -112), arLin(g, 0, -128, 0, -112, M.trim[2], M.trim[1]), M.ink, 4.6);
    arGem(g, 0, -138, look ? 14 : 11, E);
    if (look) for (const s of [-1, 1]) arGlowLine(g, E, 3, s * 48, 62, s * 44, 120);
  }],
  // 대장군: 언월도를 짚고 선 돌 장수
  general: [360, 430, (g, M, E, look) => {
    const stone = ['#e2dccf', '#a39a9c', '#5c5468', '#2f2840'];
    // 언월도: 오른손에 짚었다
    arBody(g, p => p.roundRect(116, -120, 13, 296, 5), arLin(g, 116, 0, 129, 0, '#b98a5a', '#5a3428'), M.ink, 5);
    arBody(g, p => { p.moveTo(114, -112); p.lineTo(110, -168); p.quadraticCurveTo(108, -206, 84, -212); p.quadraticCurveTo(140, -216, 158, -164); p.quadraticCurveTo(166, -132, 132, -112); p.closePath(); }, arLin(g, 90, 0, 160, 0, M.mid, M.hi, M.top, '#ffffff'), M.ink, 5.5);
    arGlowLine(g, E, 4, 122, -124, 126, -160, 116, -192);
    arBody(g, p => p.roundRect(108, -122, 29, 16, 4), M.trim[1], M.ink, 4);
    // 다리
    for (const s of [-1, 1]) {
      arBody(g, arPoly(s * 8, 84, s * 62, 84, s * 72, 158, s * 80, 176, s * 6, 176, s * 10, 150), arLin(g, 0, 84, 0, 176, stone[1], stone[2], stone[3]), M.ink, 6);
      arBody(g, arPoly(s * 10, 104, s * 60, 104, s * 64, 142, s * 12, 142), arLin(g, 0, 104, 0, 142, M.hi, M.mid, M.lo), M.ink, 4);
    }
    // 치마 갑옷
    const skirt = arPoly(-66, 34, 66, 34, 86, 112, 28, 122, 0, 108, -28, 122, -86, 112);
    arBody(g, skirt, stone[1], M.ink, 6);
    arInside(g, skirt, () => ahScales(g, -90, 40, 90, 124, 22, 18, stone[0], stone[2], stone[3]));
    // 팔
    arBody(g, p => { p.moveTo(-70, -56); p.quadraticCurveTo(-130, -30, -112, 48); p.lineTo(-76, 52); p.quadraticCurveTo(-86, 2, -56, -14); p.closePath(); }, arLin(g, -124, 0, -60, 0, stone[0], stone[1], stone[2]), M.ink, 6);
    arBody(g, p => p.roundRect(-118, 38, 48, 44, 13), arLin(g, 0, 38, 0, 82, stone[0], stone[2]), M.ink, 5.5);
    arBody(g, p => { p.moveTo(70, -56); p.quadraticCurveTo(140, -50, 140, 6); p.lineTo(104, 14); p.quadraticCurveTo(100, -10, 58, -10); p.closePath(); }, arLin(g, 60, 0, 140, 0, stone[1], stone[2], stone[3]), M.ink, 6);
    // 몸통
    const chest = arPoly(-80, -72, 80, -72, 66, 34, 0, 50, -66, 34);
    arBody(g, chest, stone[1], M.ink, 6);
    arInside(g, chest, () => {
      ahScales(g, -84, -26, 84, 50, 20, 16, stone[0], stone[2], stone[3]);
      g.fillStyle = arLin(g, 0, -74, 0, -14, stone[0], stone[1], stone[2]); g.beginPath(); arPoly(-90, -76, 90, -76, 50, -22, 0, -8, -50, -22)(g); g.fill();
      arLine(g, stone[3], 4, -90, -70, -50, -22, 0, -8, 50, -22, 90, -70);
    });
    arBody(g, p => p.roundRect(-70, 28, 140, 22, 7), arLin(g, 0, 28, 0, 50, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4.6);
    arGem(g, 0, 39, 15, E);
    // 가슴의 금 간 틈으로 빛이 샌다
    arGlowLine(g, E, look ? 5 : 3.6, -46, -50, -20, -36, -26, -12, 4, 4, -2, 24);
    arGlowLine(g, E, look ? 4 : 2.8, 4, 4, 34, -12, 52, -4);
    // 어깨
    for (const s of [-1, 1]) {
      arBody(g, p => { p.moveTo(s * 46, -88); p.quadraticCurveTo(s * 110, -118, s * 146, -62); p.lineTo(s * 142, -22); p.lineTo(s * 108, -34); p.lineTo(s * 84, -14); p.lineTo(s * 60, -34); p.closePath(); }, arLin(g, s * 50, -110, s * 120, -14, stone[0], stone[1], stone[2]), M.ink, 6);
      arLine(g, M.trim[1], 6, s * 56, -80, s * 100, -98, s * 136, -58);
      arGem(g, s * 100, -62, 11, E);
    }
    // 투구와 얼굴: 부릅뜬 눈 · 긴 수염
    arBody(g, p => { p.moveTo(-58, -108); p.quadraticCurveTo(-62, -182, 0, -190); p.quadraticCurveTo(62, -182, 58, -108); p.lineTo(66, -62); p.lineTo(-66, -62); p.closePath(); }, arLin(g, -50, -190, 50, -62, stone[0], stone[1], stone[2]), M.ink, 6);
    arBody(g, p => p.roundRect(-46, -122, 92, 66, 12), arLin(g, 0, -122, 0, -56, stone[0], stone[1], stone[2]), M.ink, 4.6);
    for (const s of [-1, 1]) {
      arBody(g, arOval(s * 21, -98, 13, 10), arRad(g, s * 21, -98, 14, '#ffffff', '#ffffff', E[3], E[2]), M.ink, 4);
      g.fillStyle = M.ink; g.beginPath(); g.arc(s * 20, -97, 3.6, 0, TAU); g.fill();
      arLine(g, M.ink, 8, s * 6, -106, s * 38, -122);
      arBody(g, p => { p.moveTo(s * 50, -150); p.quadraticCurveTo(s * 92, -156, s * 96, -200); p.quadraticCurveTo(s * 64, -184, s * 38, -172); p.closePath(); }, arLin(g, s * 40, 0, s * 96, 0, M.trim[0], M.trim[1], M.trim[2]), M.ink, 5);
    }
    arBody(g, arPoly(-8, -98, 8, -98, 13, -78, -13, -78), stone[1], M.ink, 3);
    arBody(g, arPoly(-28, -74, 28, -74, 20, -60, -20, -60), '#1c1230', M.ink, 3.4);
    for (let k = -2; k <= 2; k++) { g.fillStyle = '#ffffff'; g.fillRect(k * 10 - 4, -73, 8, 7); }
    arBody(g, p => { p.moveTo(-60, -124); p.quadraticCurveTo(0, -152, 60, -124); p.lineTo(56, -112); p.quadraticCurveTo(0, -138, -56, -112); p.closePath(); }, arLin(g, 0, -148, 0, -112, M.trim[2], M.trim[1]), M.ink, 4);
    arGem(g, 0, -140, look ? 14 : 11, E);
    arBody(g, arPoly(-7, -186, 0, -212, 7, -186), M.trim[1], M.ink, 4);
  }],
  // 철갑병: 큰 방패를 앞세운 병사
  knight: [220, 270, (g, M, E, look) => {
    for (const s of [-1, 1]) arBody(g, arPoly(s * 6, 60, s * 38, 60, s * 42, 104, s * 50, 118, s * 6, 118), arLin(g, 0, 60, 0, 118, M.mid, M.lo), M.ink, 5.5);
    arBody(g, arPoly(-48, -34, 48, -34, 44, 66, -44, 66), arLin(g, -48, 0, 48, 0, M.hi, M.mid, M.lo), M.ink, 5.5);
    arInside(g, arPoly(-48, -34, 48, -34, 44, 66, -44, 66), () => ahScales(g, -50, 6, 50, 66, 17, 15, M.hi, M.lo, M.ink));
    // 오른팔과 철퇴
    arBody(g, p => p.roundRect(56, -10, 26, 52, 11), arLin(g, 56, 0, 82, 0, M.mid, M.lo), M.ink, 5);
    arBody(g, p => p.roundRect(66, -84, 9, 92, 4), '#7a4a34', M.ink, 4);
    for (let i = 0; i < 7; i++) { g.save(); g.translate(70, -92); g.rotate((i / 7) * TAU); arBody(g, arPoly(14, -6, 28, 0, 14, 6), M.top, M.ink, 3); g.restore(); }
    arBody(g, arDot(70, -92, 17), arRad(g, 64, -98, 24, M.top, M.hi, M.lo), M.ink, 4);
    // 어깨
    for (const s of [-1, 1]) arBody(g, arOval(s * 54, -28, 25, 20), arRad(g, s * 48, -36, 32, M.top, M.hi, M.mid, M.lo), M.ink, 5);
    // 투구: 눈틈이 빛난다
    arBody(g, p => { p.moveTo(-36, -52); p.quadraticCurveTo(-40, -112, 0, -116); p.quadraticCurveTo(40, -112, 36, -52); p.quadraticCurveTo(0, -36, -36, -52); p.closePath(); }, arLin(g, -34, -112, 34, -44, M.top, M.hi, M.mid, M.lo), M.ink, 5.5);
    arBody(g, arPoly(-28, -84, 28, -84, 24, -68, -24, -68), '#0c0a1c', M.ink, 3.4);
    for (const s of [-1, 1]) arBody(g, arPoly(s * 5, -77, s * 22, -82, s * 20, -72), arRad(g, s * 14, -77, 10, '#ffffff', E[3], E[2]), E[1], 2);
    arLine(g, M.ink, 4, 0, -66, 0, -46);
    arBody(g, p => { p.moveTo(-6, -114); p.quadraticCurveTo(-22, -140, -46, -132); p.quadraticCurveTo(-26, -122, -12, -108); p.closePath(); }, arLin(g, -46, 0, 0, 0, E[2], E[3]), E[0], 3);
    // 방패
    const shield = p => { p.moveTo(-92, -30); p.lineTo(-36, -42); p.lineTo(20, -30); p.lineTo(16, 46); p.quadraticCurveTo(0, 88, -36, 104); p.quadraticCurveTo(-72, 88, -88, 46); p.closePath(); };
    arBody(g, shield, arLin(g, -92, -40, 20, 100, M.top, M.hi, M.mid, M.lo), M.ink, 6);
    arInside(g, shield, () => { g.strokeStyle = M.trim[1]; g.lineWidth = 15; g.beginPath(); shield(g); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); arPoly(-80, -40, -52, -44, -78, 80, -96, 40)(g); g.fill(); });
    arGlowLine(g, E, look ? 4.6 : 3.4, -36, -14, -36, 78);
    arGlowLine(g, E, look ? 4.6 : 3.4, -66, 16, -6, 16);
    arGem(g, -36, 16, look ? 17 : 14, E);
  }],
  // 거신: 산 같은 쇠몸. 가슴의 심이 끓고 두 주먹이 땅에 닿는다
  titan: [400, 400, (g, M, E, look) => {
    // 다리
    for (const s of [-1, 1]) {
      arBody(g, arPoly(s * 14, 70, s * 74, 66, s * 88, 142, s * 100, 160, s * 12, 160, s * 16, 136), arLin(g, 0, 66, 0, 160, M.mid, M.lo, M.ink), M.ink, 6.5);
      arBody(g, arPoly(s * 18, 92, s * 76, 88, s * 82, 124, s * 20, 126), arLin(g, 0, 88, 0, 126, M.hi, M.mid), M.ink, 4.4);
    }
    // 등 굴뚝
    for (const s of [-1, 1]) arBody(g, arPoly(s * 40, -110, s * 46, -172, s * 74, -172, s * 80, -104), arLin(g, s * 40, 0, s * 80, 0, M.mid, M.lo), M.ink, 5.5);
    for (const s of [-1, 1]) arBody(g, arOval(s * 60, -172, 15, 6), arRad(g, s * 60, -172, 15, '#ffffff', E[3], E[2]), M.ink, 4);
    // 몸통
    const trunk = p => { p.moveTo(-104, -98); p.quadraticCurveTo(0, -134, 104, -98); p.lineTo(80, 40); p.lineTo(40, 78); p.lineTo(-40, 78); p.lineTo(-80, 40); p.closePath(); };
    arBody(g, trunk, arLin(g, -80, -120, 70, 80, M.top, M.hi, M.mid, M.lo), M.ink, 7);
    arInside(g, trunk, () => {
      g.fillStyle = liRgba(M.ink, 0.3); g.beginPath(); arPoly(-110, 44, 110, 44, 60, 84, -60, 84)(g); g.fill();
      arLine(g, M.ink, 5, -92, -34, -40, -20); arLine(g, M.ink, 5, 92, -34, 40, -20); arLine(g, M.ink, 5, -40, 40, 40, 40);
      for (const [x, y] of [[-84, -72], [84, -72], [-66, 22], [66, 22]]) arBody(g, arDot(x, y, 7), M.trim[1], M.ink, 3);
    });
    // 가슴의 심
    arBody(g, arDot(0, -18, 40), M.lo, M.ink, 6);
    arBody(g, arDot(0, -18, 31), arRad(g, -5, -24, 34, '#ffffff', '#ffffff', E[3], E[2], E[1]), M.trim[1], 5);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; arLine(g, M.ink, 6, Math.cos(a) * 24, -18 + Math.sin(a) * 24, Math.cos(a) * 38, -18 + Math.sin(a) * 38); }
    // 머리: 낮게 박혔다
    arBody(g, p => { p.moveTo(-40, -96); p.lineTo(-34, -142); p.lineTo(0, -156); p.lineTo(34, -142); p.lineTo(40, -96); p.quadraticCurveTo(0, -80, -40, -96); p.closePath(); }, arLin(g, -30, -156, 30, -90, M.top, M.hi, M.mid, M.lo), M.ink, 6);
    arBody(g, arPoly(-30, -128, 30, -128, 25, -108, -25, -108), '#0c0a1c', M.ink, 3.6);
    for (const s of [-1, 1]) arBody(g, arPoly(s * 5, -118, s * 25, -125, s * 22, -111), arRad(g, s * 15, -118, 12, '#ffffff', '#ffffff', E[3]), E[1], 2.4);
    for (const s of [-1, 1]) arBody(g, p => { p.moveTo(s * 32, -132); p.quadraticCurveTo(s * 62, -146, s * 62, -186); p.quadraticCurveTo(s * 40, -166, s * 22, -150); p.closePath(); }, arLin(g, s * 24, 0, s * 62, 0, M.trim[0], M.trim[1], M.trim[2]), M.ink, 4.8);
    // 어깨 · 팔 · 주먹
    for (const s of [-1, 1]) {
      arBody(g, arPoly(s * 100, -50, s * 150, -46, s * 158, 40, s * 108, 44), arLin(g, s * 100, 0, s * 158, 0, M.mid, M.lo), M.ink, 6);
      arGlowLine(g, E, 3.6, s * 128, -26, s * 132, 26);
      const fist = p => { p.moveTo(s * 94, 34); p.lineTo(s * 162, 30); p.lineTo(s * 182, 62); p.lineTo(s * 176, 118); p.lineTo(s * 144, 134); p.lineTo(s * 98, 128); p.lineTo(s * 86, 84); p.closePath(); };
      arBody(g, fist, arLin(g, s * 90, 34, s * 176, 130, M.top, M.hi, M.mid, M.lo), M.ink, 7);
      for (const y of [66, 88, 110]) arLine(g, M.ink, 5, s * 92, y, s * 118, y + 1);
      arBody(g, arPoly(s * 126, 42, s * 164, 44, s * 170, 66, s * 128, 64), M.trim[1], M.ink, 4);
      const pad = p => { p.moveTo(s * 62, -112); p.quadraticCurveTo(s * 134, -150, s * 178, -84); p.lineTo(s * 176, -40); p.quadraticCurveTo(s * 128, -20, s * 84, -46); p.closePath(); };
      arBody(g, pad, arLin(g, s * 70, -140, s * 160, -30, M.top, M.hi, M.mid, M.lo), M.ink, 7);
      arLine(g, M.trim[1], 8, s * 74, -104, s * 126, -126, s * 168, -80);
      arGem(g, s * 126, -78, look ? 16 : 13, E);
      if (look > 1) for (const x of [110, 146]) arBody(g, arPoly(s * (x - 10), -122 + (x - 110) * 0.6, s * (x + 6), -160 + (x - 110) * 0.6, s * (x + 12), -112 + (x - 110) * 0.7), M.trim[2], M.ink, 4);
    }
  }],
  // 바위: 깎인 면이 큰 돌덩이. 아래가 뾰족해 박힌다
  boulder: [236, 226, (g, M, E, look) => {
    const rock = arPoly(-58, -94, 24, -104, 82, -70, 104, -8, 74, 58, 22, 92, -18, 96, -74, 62, -104, 2, -92, -56);
    arBody(g, rock, '#8a8296', '#120d1e', 7);
    arInside(g, rock, () => {
      const face = (color, ...pts) => { g.fillStyle = color; g.beginPath(); arPoly(...pts)(g); g.fill(); };
      face('#cfc7d2', -58, -94, 24, -104, 6, -44, -48, -34);
      face('#b3aabb', 24, -104, 82, -70, 60, -18, 6, -44);
      face('#e6dfe4', -92, -56, -58, -94, -48, -34, -104, 2);
      face('#9a90a6', -104, 2, -48, -34, -26, 28, -74, 62);
      face('#7c7289', -48, -34, 6, -44, 60, -18, 30, 40, -26, 28);
      face('#5d5470', 60, -18, 104, -8, 74, 58, 30, 40);
      face('#4a4160', -26, 28, 30, 40, 22, 92, -18, 96, -74, 62);
      face('#3a3150', 30, 40, 74, 58, 22, 92);
      face(M.trim[1], 0, 0, 0, 0);
    });
    arGlowLine(g, E, look ? 6 : 4.2, -92, -14, -50, -8, -30, 22, 10, 14, 34, 46, 62, 54);
    arGlowLine(g, E, look ? 5 : 3.4, 10, 14, 24, -18, 58, -36);
    if (look) for (const [x, y] of [[-66, -52], [40, -78], [76, 12]]) { arBody(g, arPoly(x - 9, y + 8, x, y - 26, x + 9, y + 8), arLin(g, 0, y - 26, 0, y + 8, '#ffffff', E[2]), M.ink, 3); }
  }],
  // 태산: 구름을 두른 봉우리. 갈라진 틈으로 빛이 흐른다
  mountain: [470, 440, (g, M, E, look) => {
    const peak = arPoly(-222, 168, -176, 74, -150, 92, -112, -26, -82, 0, -34, -152, -8, -196, 22, -160, 50, -62, 78, -88, 122, 30, 150, 8, 196, 104, 222, 168);
    arBody(g, peak, arLin(g, 0, -196, 0, 168, '#a79fb8', '#6e6488', '#433a5e', '#2a2340'), '#120d1e', 8);
    arInside(g, peak, () => {
      const face = (color, ...pts) => { g.fillStyle = color; g.beginPath(); arPoly(...pts)(g); g.fill(); };
      // 왼쪽 밝은 면 · 오른쪽 어두운 면
      face('rgba(214,206,226,0.55)', -8, -196, -34, -152, -82, 0, -112, -26, -150, 92, -120, 168, -40, 168, -14, 20, -26, -60);
      face('rgba(20,12,40,0.45)', -8, -196, 22, -160, 50, -62, 78, -88, 122, 30, 150, 8, 196, 104, 222, 168, 60, 168, 40, 40, 14, -40);
      face('rgba(255,255,255,0.18)', -176, 74, -150, 92, -160, 168, -222, 168);
      for (const pts of [[-60, 168, -44, 80, -70, 40, -52, -20], [96, 168, 84, 96, 108, 60], [-128, 168, -116, 110, -132, 76], [20, 168, 8, 110, 26, 60]]) arLine(g, 'rgba(18,10,36,0.6)', 6, ...pts);
      // 눈 덮인 꼭대기
      face('#ffffff', -8, -200, -40, -140, -26, -118, -14, -132, 0, -104, 12, -126, 26, -112, 34, -124, 22, -166);
      face('#dfe8ff', -8, -200, 0, -104, 12, -126, 26, -112, 34, -124, 22, -166);
      face('#ffffff', -112, -30, -124, 14, -108, 6, -98, 22, -82, 0);
      face('#dfe8ff', 78, -92, 58, -44, 74, -50, 88, -34, 98, -40);
    });
    arGlowLine(g, E, look ? 8 : 6, -8, -92, -20, -40, 8, 0, -12, 52, 12, 96, 0, 160);
    arGlowLine(g, E, look ? 6 : 4.4, 8, 0, 48, 30, 60, 78, 92, 110);
    arGlowLine(g, E, look ? 6 : 4.4, -12, 52, -58, 80, -78, 128);
    // 두른 구름
    for (const [x, y, r] of [[-196, 150, 34], [-150, 162, 40], [-96, 154, 34], [-44, 166, 38], [14, 156, 34], [66, 166, 40], [122, 154, 36], [170, 164, 38], [208, 154, 26]]) arBody(g, arOval(x, y, r, r * 0.62), arLin(g, 0, y - r * 0.6, 0, y + r * 0.6, '#ffffff', E[4], E[3]), liRgba(E[0], 0.75), 3);
    for (const [x, y, r] of [[-168, 158, 32], [-70, 166, 34], [40, 168, 34], [146, 166, 32]]) { g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x, y, r, r * 0.5, 0, 0, TAU); g.fill(); }
  }],
  // 충차: 쇠 뿔을 앞세운 전차(위에서 본 모습)
  ram: [280, 190, (g, M, E, look) => {
    for (const x of [-66, 26]) for (const s of [-1, 1]) {
      arBody(g, p => p.roundRect(x - 24, s * 62 - 13, 48, 26, 8), arLin(g, 0, s * 62 - 13, 0, s * 62 + 13, '#7a5240', '#3a2430'), M.ink, 5);
      for (const k of [-14, 0, 14]) arLine(g, M.ink, 4, x + k, s * 62 - 11, x + k, s * 62 + 11);
      arBody(g, arPoly(x - 8, s * 74, x + 8, s * 74, x, s * 92), M.top, M.ink, 3.4);
    }
    // 지붕: 쇠판을 겹쳐 덮었다
    const roof = arPoly(-112, -50, 56, -54, 76, 0, 56, 54, -112, 50);
    arBody(g, roof, arLin(g, 0, -54, 0, 54, M.hi, M.mid, M.lo), M.ink, 6);
    arInside(g, roof, () => {
      for (const x of [-84, -48, -12, 24]) { arLine(g, M.ink, 5, x, -60, x + 12, 0, x, 60); arLine(g, liRgba(M.top, 0.5), 2.4, x + 5, -60, x + 17, 0, x + 5, 60); }
      g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(-120, -56, 220, 26);
    });
    arBody(g, p => p.roundRect(-116, -9, 180, 18, 6), arLin(g, 0, -9, 0, 9, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4.4);
    // 뿔 달린 머리
    for (const s of [-1, 1]) arBody(g, p => { p.moveTo(66, s * 24); p.quadraticCurveTo(62, s * 66, 112, s * 62); p.quadraticCurveTo(128, s * 58, 132, s * 38); p.quadraticCurveTo(110, s * 50, 96, s * 22); p.closePath(); }, arLin(g, 66, s * 66, 120, s * 20, M.trim[2], M.trim[1], M.trim[0]), M.ink, 5);
    arBody(g, arPoly(52, -28, 96, -30, 130, 0, 96, 30, 52, 28), arLin(g, 0, -30, 0, 30, M.top, M.hi, M.mid, M.lo), M.ink, 6);
    for (const s of [-1, 1]) arBody(g, arPoly(86, s * 8, 104, s * 10, 94, s * 20), '#ffffff', E[1], 3);
    arGlowLine(g, E, look ? 4.4 : 3.2, -98, -28, 30, -30);
    arGlowLine(g, E, look ? 4.4 : 3.2, -98, 28, 30, 30);
    arGem(g, 62, 0, look ? 14 : 11, E);
  }],
  // 기관차: 앞에 쟁기날을 단 쇳덩이(위에서 본 모습)
  loco: [340, 200, (g, M, E, look) => {
    for (const x of [-96, -44, 8, 60]) for (const s of [-1, 1]) arBody(g, p => p.roundRect(x - 20, s * 60 - 14, 40, 28, 9), arLin(g, 0, s * 60 - 14, 0, s * 60 + 14, M.mid, M.lo), M.ink, 5);
    for (const s of [-1, 1]) { arBody(g, p => p.roundRect(-104, s * 60 - 5, 176, 10, 5), M.trim[1], M.ink, 3.6); }
    // 운전실
    arBody(g, p => p.roundRect(-140, -58, 74, 116, 10), arLin(g, 0, -58, 0, 58, M.hi, M.mid, M.lo), M.ink, 6);
    arBody(g, p => p.roundRect(-126, -42, 46, 84, 7), arLin(g, -126, 0, -80, 0, E[1], E[2], E[3]), M.ink, 4.6);
    // 보일러
    const boiler = p => { p.moveTo(-68, -46); p.lineTo(82, -46); p.quadraticCurveTo(112, -44, 118, 0); p.quadraticCurveTo(112, 44, 82, 46); p.lineTo(-68, 46); p.closePath(); };
    arBody(g, boiler, arLin(g, 0, -46, 0, 46, M.top, M.hi, M.mid, M.lo, M.lo), M.ink, 6.5);
    arInside(g, boiler, () => { for (const x of [-42, 2, 46]) { g.fillStyle = M.ink; g.fillRect(x, -50, 16, 100); g.fillStyle = arLin(g, 0, -46, 0, 46, M.trim[2], M.trim[1], M.trim[0]); g.fillRect(x + 3, -50, 10, 100); } });
    // 굴뚝 · 김 구멍
    arBody(g, arDot(76, 0, 23), arRad(g, 70, -6, 28, M.hi, M.mid, M.lo), M.ink, 5);
    arBody(g, arDot(76, 0, 14), arRad(g, 76, 0, 15, '#ffffff', E[3], E[2], E[1]), M.ink, 3.6);
    arGem(g, 28, 0, 11, E);
    arGem(g, -18, 0, 11, E);
    // 쟁기날: 앞의 것을 양옆으로 가른다
    const plow = p => { p.moveTo(100, -66); p.quadraticCurveTo(122, -34, 164, 0); p.quadraticCurveTo(122, 34, 100, 66); p.lineTo(94, 40); p.quadraticCurveTo(108, 0, 94, -40); p.closePath(); };
    arBody(g, plow, arLin(g, 0, -66, 0, 66, M.top, '#ffffff', M.hi, M.mid), M.ink, 6);
    for (const s of [-1, 1]) arLine(g, M.ink, 4, 106, s * 20, 138, s * 8, 106, s * 42, 122, s * 34);
    for (const s of [-1, 1]) arBody(g, arDot(112, s * 27, 10), arRad(g, 112, s * 27, 11, '#ffffff', '#ffffff', E[3]), M.ink, 4);
    if (look) for (const s of [-1, 1]) arGlowLine(g, E, 3.6, -60, s * 34, 78, s * 34);
  }],
  // 짐칸: 빛을 실은 쇠 상자
  wagon: [270, 180, (g, M, E, look) => {
    for (const x of [-64, 0, 64]) for (const s of [-1, 1]) arBody(g, p => p.roundRect(x - 19, s * 56 - 12, 38, 24, 8), arLin(g, 0, s * 56 - 12, 0, s * 56 + 12, M.mid, M.lo), M.ink, 4.6);
    arBody(g, p => p.roundRect(98, -7, 28, 14, 4), M.lo, M.ink, 4);
    arBody(g, p => p.roundRect(-104, -52, 208, 104, 12), arLin(g, 0, -52, 0, 52, M.hi, M.mid, M.lo), M.ink, 6);
    arBody(g, p => p.roundRect(-86, -35, 172, 70, 8), '#120c22', M.ink, 4);
    const rock = [[-60, -8, 24], [-22, 12, 27], [18, -10, 26], [56, 10, 24], [-42, 18, 15], [38, 22, 14], [-2, -22, 14]];
    for (const [x, y, r] of rock) arBody(g, p => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + penHash(r, i); const d = r * (0.82 + penHash(x, i) * 0.3); p[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d); } p.closePath(); }, arRad(g, x - r * 0.3, y - r * 0.3, r * 1.4, '#ffffff', E[3], E[2], E[1]), E[0], 3);
    for (const x of [-96, 84]) for (const y of [-42, 32]) arBody(g, arDot(x + 6, y + 5, 5.5), M.trim[1], M.ink, 2.6);
    if (look) { arLine(g, M.trim[1], 5, -88, -44, 88, -44); arLine(g, M.trim[1], 5, -88, 44, 88, 44); }
  }],
};
