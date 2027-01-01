// v0.39 셋의 길에 맞춰 새로 만든 무기의 생김새(움직임 core/newTools.js · core/rigTools.js, 판 위에 놓는 일은 newArmsFx.js).
// 그림 단위와 방향은 armoryArt.js와 같다: 반지름 100, 오른쪽(+x)을 본다. 서 있는 것은 NV_FOOT만큼 아래가 발밑이다.
// 도담의 것은 나무 · 쇠 · 무쇠솥처럼 마을에서 만들 법한 물건으로 그린다. 총이나 탱크가 아니라 마을을 지키는 기계다.
import { TAU, clamp } from '../core/math.js';
import { arBody, arDot, arGem, arGlowLine, arInside, arLin, arLine, arOval, arPoly, arRad } from './armoryPen.js';
import { liCanvas, liDisc, liRgba } from './lightArt.js';
import { penHash } from './pen.js';
import { vxBoomFrames, vxPalette } from './vfxArt.js';

export const NV_FOOT = Object.freeze({ catabase: 74, millbase: 124, bowbase: 54, coilpost: 140, stake: 88, rampart: 128, drum: 84, furnace: 134, beacon: 156 });

const NV_WOOD = Object.freeze(['#e2a866', '#a86a38', '#6a3c20', '#3a2014']);
const NV_BRICK = Object.freeze(['#f2ede2', '#c9c0b4', '#8d8296', '#4c4462']);
const nvPlank = (g, x0, y0, x1, y1, w, M) => { // 나무 기둥 하나
  const a = Math.atan2(y1 - y0, x1 - x0);
  const len = Math.hypot(x1 - x0, y1 - y0);
  g.save();
  g.translate(x0, y0);
  g.rotate(a);
  arBody(g, p => p.roundRect(-3, -w / 2, len + 6, w, w * 0.25), arLin(g, 0, -w / 2, 0, w / 2, NV_WOOD[0], NV_WOOD[1], NV_WOOD[2]), M.ink, 4.4);
  arLine(g, liRgba(NV_WOOD[3], 0.5), 1.6, 8, w * 0.1, len * 0.6, w * 0.06);
  g.restore();
};
const nvBand = (g, x, y, w, h, M, r = 4) => arBody(g, p => p.roundRect(x, y, w, h, r), arLin(g, x, y, x, y + h, M.top, M.hi, M.mid, M.lo), M.ink, 4);
const nvGold = (g, x, y, w, h, M, r = 4) => arBody(g, p => p.roundRect(x, y, w, h, r), arLin(g, x, y, x, y + h, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4);

export const NV_PAINT = {
  // ───────── 피오 ─────────
  // 연발탄: 총신 여섯 줄이 도는 총. 아래에 탄통
  gatgun: [330, 176, (g, M, E, look) => {
    arBody(g, arDot(-40, 42, 36), arRad(g, -52, 28, 52, M.trim[2], M.trim[1], M.trim[0]), M.ink, 5);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; g.fillStyle = i % 2 ? M.ink : E[3]; g.beginPath(); g.arc(-40 + Math.cos(a) * 22, 42 + Math.sin(a) * 22, 5.4, 0, TAU); g.fill(); }
    for (const [y, h, k] of [[-28, 14, 0], [28, 14, 0], [-14, 17, 1], [14, 17, 1], [0, 19, 2]]) arBody(g, p => p.roundRect(0, y - h / 2, 138, h, 4), arLin(g, 0, y - h / 2, 0, y + h / 2, k === 2 ? M.top : M.hi, M.mid, M.lo), M.ink, 4.2);
    for (const x of [30, 84]) nvGold(g, x, -41, 15, 82, M, 5);
    nvBand(g, 126, -42, 20, 84, M, 6);
    for (const y of [-27, 0, 27]) { g.fillStyle = M.ink; g.beginPath(); g.ellipse(147, y, 4, 8, 0, 0, TAU); g.fill(); g.fillStyle = E[3]; g.beginPath(); g.ellipse(147, y, 2, 4.6, 0, 0, TAU); g.fill(); }
    const hull = arPoly(-122, -24, -96, -46, 2, -48, 22, -35, 22, 35, 2, 48, -96, 46, -122, 24);
    arBody(g, hull, arLin(g, 0, -48, 0, 48, M.hi, M.mid, M.lo), M.ink, 5.5);
    arInside(g, hull, () => { g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); arPoly(-122, -24, -96, -46, 2, -48, 10, -38, -90, -35, -114, -16)(g); g.fill(); g.fillStyle = M.trim[1]; g.fillRect(-74, -52, 9, 104); });
    arBody(g, p => p.roundRect(-150, -15, 34, 30, 7), arLin(g, 0, -15, 0, 15, NV_WOOD[0], NV_WOOD[1], NV_WOOD[2]), M.ink, 4.6);
    arGlowLine(g, E, look ? 4.2 : 3, -54, -18, -8, -18);
    arGem(g, -28, 4, look ? 20 : 17, E);
  }],
  // 탄막의 빛탄: 길게 뻗은 빛 한 줄기. v0.40 머리의 둥근 테를 뺐다: 테를 두른 구슬이 둥글게 퍼지면 적 탄으로 읽혔다(오너 테스트 #16)
  pellet: [226, 96, (g, M, E) => {
    g.fillStyle = arLin(g, -110, 0, 96, 0, liRgba(E[2], 0), liRgba(E[2], 0.5), liRgba(E[3], 0.85));
    g.beginPath(); g.moveTo(-110, 0); g.quadraticCurveTo(10, -30, 70, -17); g.quadraticCurveTo(100, 0, 70, 17); g.quadraticCurveTo(10, 30, -110, 0); g.fill();
    g.fillStyle = arLin(g, -60, 0, 90, 0, 'rgba(255,255,255,0)', '#ffffff', '#ffffff');
    g.beginPath(); g.moveTo(-60, 0); g.quadraticCurveTo(20, -13, 76, -7); g.quadraticCurveTo(92, 0, 76, 7); g.quadraticCurveTo(20, 13, -60, 0); g.fill();
  }],
  // 고리탄 아이콘: 사방에 날을 세운 빛 구슬
  ringorb: [196, 196, (g, M, E, look) => {
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; g.save(); g.rotate(a); arBody(g, arPoly(34, -22, 88, 0, 34, 22), arLin(g, 30, 0, 88, 0, M.mid, M.hi, M.top), M.ink, 4.4); g.restore(); }
    arBody(g, arDot(0, 0, 50), arRad(g, -14, -16, 68, '#ffffff', E[3], E[2], E[1]), M.ink, 5);
    g.strokeStyle = M.trim[1]; g.lineWidth = look ? 9 : 7; g.beginPath(); g.arc(0, 0, 41, 0, TAU); g.stroke();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(-8, -10, 17, 0, TAU); g.fill();
  }],
  // 판에서 날아가는 고리탄: 테 없이 번지는 빛 구슬과 네 갈래 빛살(같은 까닭)
  ringbead: [196, 196, (g, M, E) => {
    g.fillStyle = arRad(g, 0, 0, 92, liRgba(E[3], 0.95), liRgba(E[2], 0.5), liRgba(E[2], 0.14), liRgba(E[2], 0));
    g.beginPath(); g.arc(0, 0, 92, 0, TAU); g.fill();
    g.fillStyle = liRgba(E[3], 0.9);
    for (let i = 0; i < 4; i++) { g.save(); g.rotate((i / 4) * TAU); g.beginPath(); g.moveTo(8, -13); g.lineTo(74, 0); g.lineTo(8, 13); g.closePath(); g.fill(); g.restore(); }
    g.fillStyle = arRad(g, 0, 0, 34, '#ffffff', '#ffffff', liRgba(E[3], 0.9), liRgba(E[3], 0));
    g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.fill();
  }],
  // 유탄: 쇠 몸통에 날개 넷
  lob: [224, 176, (g, M, E, look) => {
    for (const s of [-1, 1]) arBody(g, arPoly(-54, s * 14, -104, s * 52, -94, s * 74, -28, s * 42), arLin(g, -100, 0, -30, 0, M.trim[0], M.trim[1], M.trim[2]), M.ink, 4.6);
    nvBand(g, -86, -15, 30, 30, M, 6);
    arBody(g, arOval(14, 0, 82, 58), arRad(g, -8, -26, 108, M.top, M.hi, M.mid, M.lo), M.ink, 5.5);
    arInside(g, arOval(14, 0, 82, 58), () => { g.fillStyle = M.trim[1]; g.fillRect(-22, -70, 15, 140); g.fillStyle = arLin(g, 42, 0, 98, 0, E[2], E[3], '#ffffff'); g.fillRect(50, -70, 60, 140); g.fillStyle = M.ink; g.fillRect(44, -70, 5, 140); });
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 7; g.beginPath(); g.ellipse(14, 0, 64, 42, 0, 3.7, 4.9); g.stroke();
    if (look) arGem(g, 16, 2, 14, E);
  }],
  // 융단폭격의 폭탄: 길쭉한 쇳덩이, 코가 달아올랐다
  bigbomb: [330, 190, (g, M, E, look) => {
    for (const s of [-1, 1]) arBody(g, arPoly(-92, s * 18, -154, s * 66, -142, s * 84, -58, s * 46), arLin(g, -150, 0, -60, 0, M.trim[0], M.trim[1], M.trim[2]), M.ink, 5.5);
    arBody(g, arPoly(-132, -14, -96, -14, -96, 14, -132, 14), M.lo, M.ink, 5);
    const body = p => { p.moveTo(-108, -22); p.bezierCurveTo(-60, -72, 62, -78, 148, 0); p.bezierCurveTo(62, 78, -60, 72, -108, 22); p.closePath(); };
    arBody(g, body, arLin(g, 0, -66, 0, 66, M.top, M.hi, M.mid, M.lo, M.lo), M.ink, 6.5);
    arInside(g, body, () => {
      for (const x of [-62, 8]) { g.fillStyle = M.trim[1]; g.fillRect(x, -90, 15, 180); g.fillStyle = liRgba(M.trim[2], 0.9); g.fillRect(x + 2, -90, 4, 180); }
      g.fillStyle = arLin(g, 54, 0, 150, 0, E[1], E[2], E[3], '#ffffff'); g.fillRect(58, -90, 110, 180); g.fillStyle = M.ink; g.fillRect(50, -90, 8, 180);
      g.fillStyle = 'rgba(255,255,255,0.34)'; g.beginPath(); g.ellipse(-20, -44, 96, 13, -0.04, 0, TAU); g.fill();
    });
    arGem(g, -22, 2, look ? 21 : 17, E);
  }],

  // ───────── 다올 ─────────
  // 가위 한쪽: 원점이 축, 날은 오른쪽 위로 가고 손잡이 고리는 왼쪽 아래. 뒤집어(sy = -1) 두 쪽을 겹친다
  shear: [330, 176, (g, M, E, look) => {
    g.strokeStyle = M.ink; g.lineWidth = 27; g.beginPath(); g.ellipse(-112, 44, 33, 26, 0.3, 0, TAU); g.stroke();
    g.strokeStyle = arLin(g, -140, 10, -90, 80, M.trim[2], M.trim[1], M.trim[0]); g.lineWidth = 17; g.stroke();
    arBody(g, p => { p.moveTo(-90, 22); p.quadraticCurveTo(-40, 0, 2, -24); p.lineTo(10, 12); p.quadraticCurveTo(-40, 30, -78, 44); p.closePath(); }, arLin(g, -90, 40, 0, -10, M.trim[0], M.trim[1], M.trim[2]), M.ink, 5);
    const blade = p => { p.moveTo(-10, -28); p.quadraticCurveTo(40, -46, 92, -34); p.quadraticCurveTo(136, -22, 162, 4); p.lineTo(-4, 10); p.closePath(); };
    arBody(g, blade, arLin(g, 0, -42, 0, 10, M.mid, M.hi, M.top), M.ink, 5);
    arInside(g, blade, () => { g.fillStyle = liRgba(M.lo, 0.55); g.beginPath(); arPoly(-10, -30, 92, -46, 118, -28, 30, -18, -4, -12)(g); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); arPoly(0, 10, 162, 4, 140, -8, 0, 0)(g); g.fill(); });
    arGlowLine(g, E, look ? 4 : 2.6, 14, -17, 104, -22);
    arGem(g, 0, -4, look ? 19 : 16, E);
  }],
  // 단죄의 날 한쪽: 축은 왼쪽 끝(-270), 날 끝은 오른쪽. 하늘에서 내려오는 것이라 빛이 날을 따라 흐른다
  judge: [640, 250, (g, M, E, look) => {
    const blade = p => { p.moveTo(-282, -62); p.bezierCurveTo(-180, -108, 20, -104, 180, -66); p.quadraticCurveTo(262, -42, 306, 4); p.lineTo(-262, 14); p.closePath(); };
    arBody(g, blade, arLin(g, 0, -100, 0, 14, M.mid, M.hi, M.top), M.ink, 8);
    arInside(g, blade, () => {
      g.fillStyle = arLin(g, 0, -100, 0, -44, M.ink, M.lo, M.mid); g.beginPath(); g.moveTo(-290, -110); g.lineTo(300, -110); g.lineTo(230, -40); g.bezierCurveTo(60, -80, -140, -70, -290, -34); g.closePath(); g.fill();
      g.fillStyle = arLin(g, 0, -22, 0, 14, liRgba(E[3], 0), E[3], '#ffffff'); g.beginPath(); arPoly(-262, 14, 306, 4, 240, -26, -262, -14)(g); g.fill();
      for (let i = 0; i < 6; i++) arLine(g, liRgba(M.trim[1], 0.95), 5, -190 + i * 66, -72 - Math.sin(i * 0.6) * 10, -166 + i * 66, -46);
    });
    arGlowLine(g, E, look ? 7 : 5.4, -210, -38, -60, -52, 100, -46, 220, -22);
    arBody(g, p => { p.moveTo(-300, -40); p.lineTo(-250, -72); p.lineTo(-224, -6); p.lineTo(-262, 34); p.closePath(); }, arLin(g, -300, 0, -224, 0, M.trim[0], M.trim[1], M.trim[2]), M.ink, 6);
    arGem(g, -268, -14, look ? 32 : 28, E);
  }],

  // ───────── 도담 ─────────
  // 투석기 받침: 통나무 틀에 쇠바퀴 넷. 오른쪽을 보고 선다
  catabase: [290, 176, (g, M, E, look) => {
    nvPlank(g, -112, 34, 112, 34, 22, M);
    nvPlank(g, -58, 30, 4, -66, 19, M);
    nvPlank(g, 74, 30, 12, -66, 19, M);
    nvPlank(g, -46, -8, 62, -8, 13, M);
    nvGold(g, -9, -82, 34, 27, M, 7);
    for (const x of [-84, 84]) {
      arBody(g, arDot(x, 46, 28), arRad(g, x - 8, 36, 40, NV_WOOD[0], NV_WOOD[1], NV_WOOD[2]), M.ink, 5);
      g.strokeStyle = M.hi; g.lineWidth = 6; g.beginPath(); g.arc(x, 46, 24, 0, TAU); g.stroke();
      for (let i = 0; i < 3; i++) { const a = i * 1.047 + 0.4; arLine(g, M.ink, 4.4, x - Math.cos(a) * 20, 46 - Math.sin(a) * 20, x + Math.cos(a) * 20, 46 + Math.sin(a) * 20); }
      arBody(g, arDot(x, 46, 8), M.trim[1], M.ink, 3);
    }
    arGem(g, 8, -68, look ? 13 : 11, E);
    if (look) arGlowLine(g, E, 3, -40, 34, 56, 34);
  }],
  // 투석기 팔: 축은 왼쪽(-78), 끝에 바위를 담는 그릇
  cataarm: [330, 130, (g, M, E) => {
    nvPlank(g, -128, 0, 96, 0, 21, M);
    for (const x of [-96, -30, 36]) nvBand(g, x, -14, 13, 28, M, 4);
    arBody(g, p => { p.moveTo(74, -32); p.quadraticCurveTo(108, 34, 146, -32); p.lineTo(130, 18); p.quadraticCurveTo(108, 40, 88, 18); p.closePath(); }, arLin(g, 0, -30, 0, 36, M.hi, M.mid, M.lo), M.ink, 5);
    arBody(g, arDot(-124, 0, 24), arRad(g, -132, -8, 34, M.hi, M.mid, M.lo), M.ink, 5);
    arGem(g, -124, 0, 9, E);
  }],
  // 풍차 탑: 나무 탑에 기와 지붕
  millbase: [196, 268, (g, M, E, look) => {
    const tower = arPoly(-42, -56, 42, -56, 66, 122, -66, 122);
    arBody(g, tower, arLin(g, -60, 0, 60, 0, NV_WOOD[0], NV_WOOD[1], NV_WOOD[2]), M.ink, 6);
    arInside(g, tower, () => {
      for (const y of [-26, 6, 38, 70, 102]) arLine(g, liRgba(NV_WOOD[3], 0.62), 3.6, -80, y, 80, y);
      g.fillStyle = 'rgba(20,10,30,0.34)'; g.fillRect(22, -60, 60, 200);
    });
    arBody(g, p => { p.moveTo(-20, 122); p.lineTo(-20, 84); p.quadraticCurveTo(0, 62, 20, 84); p.lineTo(20, 122); p.closePath(); }, '#1c1426', M.ink, 4);
    g.fillStyle = E[3]; g.fillRect(-9, 28, 18, 20); g.strokeStyle = M.ink; g.lineWidth = 4; g.strokeRect(-9, 28, 18, 20);
    arBody(g, p => { p.moveTo(-72, -50); p.quadraticCurveTo(-34, -66, 0, -116); p.quadraticCurveTo(34, -66, 72, -50); p.lineTo(46, -38); p.lineTo(-46, -38); p.closePath(); }, arLin(g, 0, -110, 0, -38, '#6a86c8', '#3c4f8c', '#212c58'), M.ink, 5.5);
    nvGold(g, -7, -128, 14, 18, M, 6);
    nvBand(g, -62, 112, 124, 14, M, 5);
    if (look) arGlowLine(g, E, 3, -50, 90, -38, 0);
  }],
  // 풍차 날개: 굽은 쇠날 넷에 천을 댔다
  millsail: [330, 330, (g, M, E, look) => {
    for (let i = 0; i < 4; i++) {
      g.save();
      g.rotate((i / 4) * TAU);
      const sail = p => { p.moveTo(16, -8); p.lineTo(132, -20); p.quadraticCurveTo(160, 14, 128, 50); p.quadraticCurveTo(76, 40, 22, 14); p.closePath(); };
      arBody(g, sail, arLin(g, 0, -16, 0, 50, '#fffaf0', '#e8dcc8', '#b4a4a8'), M.ink, 5);
      arInside(g, sail, () => { for (const x of [48, 78, 108]) arLine(g, liRgba(M.lo, 0.4), 3, x, -30, x + 8, 60); g.fillStyle = liRgba(E[2], 0.5); g.beginPath(); arPoly(22, 14, 76, 40, 128, 50, 140, 30, 70, 20)(g); g.fill(); });
      arBody(g, p => { p.moveTo(8, -14); p.lineTo(136, -30); p.quadraticCurveTo(166, -14, 158, 12); p.lineTo(132, -14); p.lineTo(10, 2); p.closePath(); }, arLin(g, 0, -30, 0, 4, M.top, M.hi, M.mid), M.ink, 4.6);
      if (look) arGlowLine(g, E, 3, 40, -14, 126, -23);
      g.restore();
    }
    arBody(g, arDot(0, 0, 27), arRad(g, -8, -9, 38, M.trim[2], M.trim[1], M.trim[0]), M.ink, 5);
    arGem(g, 0, 0, 12, E);
  }],
  // 쇠뇌 받침: 세 발 받침대
  bowbase: [210, 128, (g, M, E, look) => {
    nvPlank(g, 0, -18, -78, 46, 18, M);
    nvPlank(g, 0, -18, 78, 46, 18, M);
    nvPlank(g, 0, -20, 0, 52, 19, M);
    arBody(g, arOval(0, -24, 42, 21), arLin(g, 0, -45, 0, -3, M.top, M.hi, M.mid), M.ink, 5);
    arBody(g, arOval(0, -26, 22, 10), M.lo, M.ink, 3);
    if (look) arGem(g, 0, 8, 10, E);
  }],
  // 쇠뇌: 쇠를 덧댄 큰 활이 몸통에 얹혔다
  crossbow: [300, 330, (g, M, E, look) => {
    for (const s of [-1, 1]) {
      const limb = p => { p.moveTo(56, s * 10); p.bezierCurveTo(72, s * 64, 40, s * 116, -22, s * 146); p.lineTo(-34, s * 130); p.bezierCurveTo(8, s * 104, 26, s * 60, 24, s * 14); p.closePath(); };
      arBody(g, limb, arLin(g, 0, s * 10, 0, s * 146, NV_WOOD[1], NV_WOOD[0], NV_WOOD[2]), M.ink, 5.5);
      arBody(g, p => { p.moveTo(-14, s * 156); p.lineTo(-44, s * 130); p.lineTo(-24, s * 120); p.lineTo(6, s * 132); p.closePath(); }, arLin(g, -40, 0, 0, 0, M.mid, M.top), M.ink, 4.4);
      nvGold(g, 36, s > 0 ? 44 : -64, 26, 20, M, 5);
    }
    arBody(g, p => p.roundRect(-118, -18, 218, 36, 9), arLin(g, 0, -18, 0, 18, NV_WOOD[0], NV_WOOD[1], NV_WOOD[2]), M.ink, 5.5);
    nvBand(g, 42, -26, 38, 52, M, 7);
    nvBand(g, -84, -23, 22, 46, M, 6);
    arLine(g, M.ink, 8, -100, 0, 96, 0);
    arLine(g, liRgba(E[3], 0.9), 3, -96, 0, 92, 0);
    arGem(g, 60, 0, look ? 17 : 14, E);
  }],
  // 쇠뇌 화살: 굵은 쇠촉
  bolt: [330, 90, (g, M, E) => {
    arBody(g, p => p.roundRect(-130, -7, 200, 14, 4), arLin(g, 0, -7, 0, 7, NV_WOOD[0], NV_WOOD[1], NV_WOOD[2]), M.ink, 4.4);
    for (const s of [-1, 1]) arBody(g, arPoly(-92, s * 6, -126, s * 33, -152, s * 33, -130, s * 6), arLin(g, -150, 0, -92, 0, E[1], E[2], E[3]), M.ink, 4.4);
    nvGold(g, 46, -13, 20, 26, M, 4);
    arBody(g, arPoly(62, -30, 152, 0, 62, 30, 82, 0), arLin(g, 0, -30, 0, 30, M.top, M.hi, M.mid, M.lo), M.ink, 5);
    arGlowLine(g, E, 2.6, 84, 0, 138, 0);
  }],
  // 천궁: 하늘의 큰 활. 시위는 판 위에서 그린다(끝점 (-42, ±262))
  skybow: [270, 580, (g, M, E, look) => {
    for (const s of [-1, 1]) {
      const limb = p => { p.moveTo(94, 0); p.bezierCurveTo(104, s * 84, 74, s * 190, -40, s * 272); p.lineTo(-62, s * 252); p.bezierCurveTo(16, s * 176, 44, s * 84, 42, 0); p.closePath(); };
      arBody(g, limb, arLin(g, 0, 0, 0, s * 270, M.mid, M.hi, M.top, M.trim[1]), M.ink, 7);
      arInside(g, limb, () => { g.strokeStyle = liRgba('#ffffff', 0.6); g.lineWidth = 6; g.beginPath(); g.moveTo(88, 0); g.bezierCurveTo(98, s * 84, 66, s * 186, -44, s * 264); g.stroke(); });
      for (const [x, y, r] of [[74, 74, 0.1], [54, 146, 0.42], [14, 208, 0.7]]) { g.save(); g.translate(x, s * y); g.rotate(s * r); nvGold(g, -30, -8, 54, 16, M, 5); g.restore(); }
      arGlowLine(g, E, look ? 6 : 4.6, 68, s * 16, 64, s * 100, 26, s * 180);
      arBody(g, arPoly(-40, s * 272, -84, s * 270, -62, s * 244), M.trim[2], M.ink, 5);
      // 줌통 위아래로 편 날개
      arBody(g, p => { p.moveTo(84, s * 18); p.quadraticCurveTo(126, s * 50, 122, s * 108); p.quadraticCurveTo(96, s * 84, 72, s * 62); p.closePath(); }, arLin(g, 70, 0, 126, 0, M.trim[0], M.trim[1], M.trim[2]), M.ink, 5);
    }
    arBody(g, p => p.roundRect(46, -34, 50, 68, 12), arLin(g, 46, 0, 96, 0, M.trim[0], M.trim[1], M.trim[2]), M.ink, 6);
    arGem(g, 72, 0, look ? 25 : 21, E);
  }],
  // 벼락탑: 쇠탑 끝에 번개를 머금은 구슬
  coilpost: [176, 306, (g, M, E, look) => {
    arBody(g, arPoly(-54, 138, -40, 104, 40, 104, 54, 138), arLin(g, 0, 104, 0, 138, M.hi, M.mid, M.lo), M.ink, 6);
    const mast = arPoly(-27, 110, 27, 110, 13, -60, -13, -60);
    arBody(g, mast, arLin(g, -27, 0, 27, 0, M.hi, M.mid, M.lo), M.ink, 5.5);
    arInside(g, mast, () => { for (const y of [76, 32, -12]) { arLine(g, M.ink, 4, -30, y + 22, 30, y - 16); arLine(g, M.ink, 4, -30, y - 16, 30, y + 22); } });
    [[70, 46], [22, 40], [-26, 34]].forEach(([y, w]) => { arBody(g, arOval(0, y, w, 12), arLin(g, 0, y - 12, 0, y + 12, M.trim[2], M.trim[1], M.trim[0]), M.ink, 4.6); arLine(g, E[3], 3.4, -w + 9, y + 3, w - 9, y + 3); });
    for (const s of [-1, 1]) arBody(g, p => { p.moveTo(s * 8, -58); p.quadraticCurveTo(s * 52, -72, s * 46, -116); p.quadraticCurveTo(s * 38, -92, s * 14, -80); p.closePath(); }, arLin(g, 0, -116, 0, -58, M.top, M.hi, M.mid), M.ink, 4.6);
    arBody(g, arDot(0, -110, 33), arRad(g, -9, -120, 46, '#ffffff', E[3], E[2], E[1]), M.ink, 5);
    g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.beginPath(); g.moveTo(-14, -124); g.lineTo(-2, -112); g.lineTo(-9, -106); g.lineTo(10, -94); g.stroke();
    if (look) { g.strokeStyle = M.trim[1]; g.lineWidth = 6; g.beginPath(); g.ellipse(0, -110, 46, 13, 0, 0, TAU); g.stroke(); }
  }],
  // 목책 말뚝: 끝을 쇠로 씌운 통나무. 가운데 줄에 밧줄
  stake: [104, 200, (g, M, E, look) => {
    const log = arPoly(-27, 90, 27, 90, 24, -30, -24, -30);
    arBody(g, log, arLin(g, -26, 0, 26, 0, NV_WOOD[0], NV_WOOD[1], NV_WOOD[2]), M.ink, 6);
    arInside(g, log, () => { arLine(g, liRgba(NV_WOOD[3], 0.55), 4, -7, -30, -9, 90); arLine(g, liRgba(NV_WOOD[3], 0.55), 4, 11, -10, 12, 90); });
    arBody(g, arPoly(-27, -24, 0, -94, 27, -24, 18, -12, -18, -12), arLin(g, -26, 0, 26, 0, M.top, M.hi, M.mid, M.lo), M.ink, 5.5);
    for (const y of [22, 36]) { g.strokeStyle = M.ink; g.lineWidth = 13; g.beginPath(); g.moveTo(-30, y); g.lineTo(30, y + 3); g.stroke(); g.strokeStyle = '#f0d9a4'; g.lineWidth = 7; g.stroke(); }
    if (look) arGlowLine(g, E, 3, 0, -76, 0, -28);
  }],
  // 철옹성의 성벽 한 칸: 돌 성가퀴 위로 창 셋
  rampart: [236, 290, (g, M, E, look) => {
    for (const x of [-58, 0, 58]) {
      nvPlank(g, x, 20, x, -84, 13, M);
      arBody(g, arPoly(x - 19, -76, x, -136, x + 19, -76, x, -62), arLin(g, x - 18, 0, x + 18, 0, M.top, M.hi, M.mid), M.ink, 4.8);
      arGlowLine(g, E, 2.6, x, -120, x, -80);
    }
    const wall = arPoly(-98, 128, -90, -8, -62, -8, -62, -30, -30, -30, -30, -8, -16, -8, -16, -30, 16, -30, 16, -8, 30, -8, 30, -30, 62, -30, 62, -8, 90, -8, 98, 128);
    arBody(g, wall, arLin(g, 0, -30, 0, 128, NV_BRICK[1], NV_BRICK[2], NV_BRICK[3]), M.ink, 7);
    arInside(g, wall, () => {
      for (const [y, off] of [[18, 0], [46, 26], [74, 0], [102, 26]]) { arLine(g, liRgba(NV_BRICK[3], 0.85), 4, -110, y, 110, y); for (let x = -90 + off; x < 110; x += 52) arLine(g, liRgba(NV_BRICK[3], 0.85), 4, x, y, x, y + 28); }
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(-110, -34, 220, 12);
    });
    nvGold(g, -102, 32, 204, 15, M, 5);
    arGem(g, 0, 66, look ? 23 : 20, E);
  }],
  // 화염통: 쇠테 두른 기름통. 입은 따로(nozzle) 돈다
  drum: [214, 184, (g, M, E, look) => {
    for (const s of [-1, 1]) nvBand(g, s * 52 - 11, 62, 22, 24, M, 5);
    const body = p => { p.moveTo(-68, -46); p.quadraticCurveTo(-88, 14, -66, 72); p.lineTo(66, 72); p.quadraticCurveTo(88, 14, 68, -46); p.closePath(); };
    arBody(g, body, arLin(g, -80, 0, 80, 0, '#f0846a', '#c44a3a', '#7c2430', '#3e1224'), M.ink, 6.5);
    arInside(g, body, () => { g.fillStyle = 'rgba(255,255,255,0.26)'; g.fillRect(-58, -60, 15, 150); });
    for (const y of [-34, 46]) nvBand(g, -84, y, 168, 16, M, 5);
    arBody(g, arOval(0, -50, 69, 22), arLin(g, 0, -72, 0, -28, M.hi, M.mid, M.lo), M.ink, 5.5);
    arBody(g, arOval(0, -52, 34, 10), E[1], M.ink, 3.6);
    // 불꽃 표
    arBody(g, p => { p.moveTo(0, -22); p.bezierCurveTo(32, 2, 27, 36, 0, 40); p.bezierCurveTo(-27, 36, -32, 8, -10, -2); p.quadraticCurveTo(-4, -8, 0, -22); p.closePath(); }, arLin(g, 0, -20, 0, 40, '#ffffff', E[3], E[2]), M.ink, 3.6);
    if (look) for (const x of [-52, 52]) arGem(g, x, 8, 9, E);
  }],
  nozzle: [226, 120, (g, M, E, look) => {
    nvBand(g, -86, -22, 74, 44, M, 9);
    arBody(g, p => { p.moveTo(-22, -17); p.lineTo(60, -23); p.lineTo(98, -43); p.lineTo(98, 43); p.lineTo(60, 23); p.lineTo(-22, 17); p.closePath(); }, arLin(g, 0, -42, 0, 42, M.trim[2], M.trim[1], M.trim[0]), M.ink, 5.5);
    arBody(g, arOval(98, 0, 11, 40), arRad(g, 98, 0, 42, '#ffffff', E[3], E[2], E[1]), M.ink, 4.6);
    for (const x of [-62, -36]) arLine(g, M.ink, 4.4, x, -20, x, 20);
    arGem(g, 20, 0, look ? 13 : 11, E);
  }],
  // 용광로: 다리 셋 달린 무쇠솥에 쇳물이 끓는다
  furnace: [400, 330, (g, M, E, look) => {
    for (const x of [-96, 0, 96]) arBody(g, arPoly(x - 20, 84, x + 20, 84, x + 13, 132, x - 13, 132), arLin(g, x - 20, 0, x + 20, 0, M.mid, M.lo), M.ink, 6);
    const pot = p => { p.moveTo(-166, -62); p.bezierCurveTo(-176, 62, -96, 112, 0, 112); p.bezierCurveTo(96, 112, 176, 62, 166, -62); p.closePath(); };
    arBody(g, pot, arLin(g, -160, 0, 160, 0, '#8a86a8', '#4c4868', '#2a2642', '#151126'), M.ink, 8);
    arInside(g, pot, () => {
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.ellipse(-112, 6, 20, 66, 0.2, 0, TAU); g.fill();
      g.fillStyle = arRad(g, 0, 112, 150, liRgba(E[3], 0.95), liRgba(E[2], 0.55), liRgba(E[2], 0)); g.fillRect(-180, 0, 360, 130);
    });
    for (const s of [-1, 1]) { g.strokeStyle = M.ink; g.lineWidth = 24; g.beginPath(); g.ellipse(s * 176, -8, 18, 30, 0, 0, TAU); g.stroke(); g.strokeStyle = M.trim[1]; g.lineWidth = 13; g.stroke(); }
    nvGold(g, -172, 8, 344, 19, M, 7);
    for (const x of [-110, 0, 110]) arGem(g, x, 18, look ? 17 : 14, E);
    arBody(g, arOval(0, -66, 176, 54), arLin(g, 0, -120, 0, -12, M.hi, M.mid, M.lo), M.ink, 7);
    arBody(g, arOval(0, -68, 147, 40), arRad(g, 0, -62, 150, '#ffffff', E[3], E[2], E[1]), M.ink, 5);
    for (const [x, y, r] of [[-62, -74, 20], [36, -60, 26], [88, -78, 14], [-16, -88, 13]]) { g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x, y, r, r * 0.42, 0, 0, TAU); g.fill(); g.strokeStyle = E[2]; g.lineWidth = 3; g.stroke(); }
  }],
  // 탐조등: 작은 등대. 등실에서 빛줄기가 나간다(등실 가운데 = 위로 112)
  beacon: [186, 340, (g, M, E, look) => { // 나무 망루 위의 둥근 등. 지켜야 할 등대와 헷갈리지 않게 돌탑으로 그리지 않는다
    nvPlank(g, -30, -40, -58, 150, 15, M);
    nvPlank(g, 30, -40, 58, 150, 15, M);
    nvPlank(g, -50, 112, 42, 30, 11, M);
    nvPlank(g, 50, 112, -42, 30, 11, M);
    nvPlank(g, -36, 22, 36, 22, 11, M);
    arBody(g, p => p.roundRect(-56, -54, 112, 20, 5), arLin(g, 0, -54, 0, -34, NV_WOOD[0], NV_WOOD[1], NV_WOOD[2]), M.ink, 5);
    nvBand(g, -32, -72, 64, 20, M, 6);
    arBody(g, p => p.arc(0, -106, 38, 0, TAU), arRad(g, 0, -106, 40, '#ffffff', '#ffffff', E[3], E[2]), M.ink, 6);
    g.strokeStyle = M.ink; g.lineWidth = 4.6;
    g.beginPath(); g.ellipse(0, -106, 15, 37, 0, 0, TAU); g.moveTo(-37, -106); g.lineTo(37, -106); g.stroke();
    arBody(g, p => { p.moveTo(-34, -136); p.quadraticCurveTo(0, -166, 34, -136); p.closePath(); }, arLin(g, 0, -160, 0, -134, M.trim[2], M.trim[1], M.trim[0]), M.ink, 5);
    if (look) arGem(g, 0, -44, 8, E);
  }],
};

// ───────── 빛 그림(굽는 것) ─────────
const nvCache = new Map();
const nvBake = (key, w, h, paint) => {
  let canvas = nvCache.get(key);
  if (canvas) return canvas;
  canvas = liCanvas(w, h);
  paint(canvas.getContext('2d'));
  nvCache.set(key, canvas);
  return canvas;
};
// 빛줄기: 뿌리에서 밝고 끝으로 갈수록 넓게 흩어진다. half = 끝의 반폭
const nvConeArt = color => nvBake(`cone|${color}`, 384, 128, g => {
  const P = vxPalette(color);
  for (const [w0, w1, tint, a] of [[14, 62, P[2], 0.42], [9, 42, P[3], 0.5], [4, 19, '#ffffff', 0.8]]) {
    const fill = g.createLinearGradient(0, 0, 384, 0);
    fill.addColorStop(0, liRgba(tint, a));
    fill.addColorStop(0.55, liRgba(tint, a * 0.72));
    fill.addColorStop(1, liRgba(tint, 0));
    g.fillStyle = fill;
    g.beginPath(); g.moveTo(0, 64 - w0); g.lineTo(384, 64 - w1); g.lineTo(384, 64 + w1); g.lineTo(0, 64 + w0); g.fill();
  }
});
export function nvCone(g, x, y, a, len, half, color, alpha = 1) {
  if (alpha <= 0.02) return;
  const base = g.globalAlpha;
  g.save();
  g.globalAlpha = base * Math.min(1, alpha);
  g.globalCompositeOperation = 'lighter';
  g.translate(x, y);
  g.rotate(a);
  g.drawImage(nvConeArt(color), 0, -half * 1.06, len, half * 2.12);
  g.restore();
}
// 뿜는 불줄기: 주둥이에서는 가늘고 하얗고, 나갈수록 불덩이로 부푼다. range = 끝까지, half = 벌어지는 반각(라디안)
export function nvJet(g, x, y, a, range, half, t, color, alpha = 1) {
  if (alpha <= 0.02) return;
  const frames = vxBoomFrames(color);
  const base = g.globalAlpha;
  const wide = range * half;
  nvCone(g, x, y, a, range * 0.86, wide * 0.72 + 5, color, 0.9 * alpha);
  g.save();
  g.translate(x, y);
  g.rotate(a);
  for (let i = 0; i < 15; i++) {
    const k = (t * 2.7 + i / 15) % 1;
    const d = range * (0.05 + 0.92 * k);
    const off = (penHash(i, 41) - 0.5) * 1.5 * wide * k;
    const s = range * 0.1 + (wide * 1.5 + range * 0.16) * k;
    g.globalAlpha = base * alpha * Math.min(1, 0.5 + k * 3) * (1 - k * k) ** 0.8;
    g.save();
    g.translate(d, off);
    g.rotate(i * 1.9 + t * 3);
    g.drawImage(frames[1 + Math.min(4, Math.floor(k * 5))], -s / 2, -s / 2, s, s);
    g.restore();
  }
  g.restore();
}
// 일식: 검은 해와 흰 금빛 테. 사방으로 뻗는 붉은 햇살은 쓰지 않는다: 테가 고르지 않게 번질 뿐이다
const nvCorona = (color, n) => nvBake(`corona|${color}|${n}`, 320, 320, g => {
  const P = vxPalette(color);
  g.translate(160, 160);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + n * 1.3 + Math.sin(i * 2.7 + n) * 0.3;
    const far = 62 + 17 * Math.sin(i * 1.9 + n * 2);
    liDisc(g, Math.cos(a) * 34, Math.sin(a) * 34, far, [[0, liRgba('#fff6dc', 0.3)], [0.5, liRgba(P[3], 0.16)], [1, liRgba(P[2], 0)]]);
  }
  liDisc(g, 0, 0, 104, [[0, 'rgba(255,255,255,0)'], [0.56, 'rgba(255,255,255,0)'], [0.66, liRgba('#fffdf2', 0.95)], [0.76, liRgba(P[3], 0.5)], [1, liRgba(P[2], 0)]]);
});
export function nvSun(g, x, y, r, t, color, k = 1, pulse = 0) {
  if (k <= 0.02) return;
  const base = g.globalAlpha;
  const s = r * (1 + 0.08 * pulse);
  g.globalAlpha = base * k;
  for (const n of [0, 1]) {
    const w = s * 4.6 * (1 + 0.05 * Math.sin(t * 2.3 + n * 2) + 0.18 * pulse);
    g.save();
    g.translate(x, y);
    g.rotate((n ? -1 : 1) * t * 0.5 + n);
    g.drawImage(nvCorona(color, n), -w / 2, -w / 2, w, w);
    g.restore();
  }
  liDisc(g, x, y, s, [[0, '#07040f'], [0.9, '#0b0716'], [0.965, '#120a22'], [1, 'rgba(18,10,34,0)']]);
  // 다이아몬드 고리: 테 한쪽에 맺힌 빛 한 점
  const a = -0.9 + t * 0.7;
  liDisc(g, x + Math.cos(a) * s * 0.97, y + Math.sin(a) * s * 0.97, s * (0.34 + 0.3 * pulse), [[0, '#ffffff'], [0.25, 'rgba(255,255,255,0.9)'], [0.5, liRgba(vxPalette(color)[3], 0.5)], [1, liRgba(vxPalette(color)[2], 0)]]);
  g.globalAlpha = base;
}
// 활시위: 위아래 끝과 당긴 자리
export function nvString(g, x0, y0, x1, y1, mx, my, color, w, alpha = 1) {
  const P = vxPalette(color);
  for (const [c, k] of [[P[2], 2.6], ['#ffffff', 1]]) {
    g.strokeStyle = liRgba(c, (k > 1 ? 0.55 : 0.95) * clamp(alpha, 0, 1));
    g.lineWidth = w * k;
    g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(mx, my); g.lineTo(x1, y1); g.stroke();
  }
}
