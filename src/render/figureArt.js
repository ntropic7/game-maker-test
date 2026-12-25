// v0.29 사람 그림(설계 docs/art/afterlight-v029-art-direction.md §2): 주민 · 아이 · 이름 있는 이웃. 조종하는 세 사람은 heroPio · heroDaol · heroDodam.js.
// 비스듬히 오른쪽을 보고, 걸으면 몸이 앞으로 쏠리고 자락이 뒤로 날린다. 주민은 키 · 폭 · 모자로 한 사람씩 갈린다(옷 색만 바꾸지 않는다)
// 모든 함수는 (g, f, …) 꼴. 원점은 발밑 가운데, 오른쪽을 본다. f 0~7은 한 걸음(멈춰 있으면 한 숨).
import { TAU } from '../core/math.js';
import { heroDrawDodam } from './heroDodam.js';
import { penFigure, penPart, penBlob, penLimb, penOnly, penDot, penLine, penFill, penShadow, penGlow } from './pen.js';

const FIG_FRAMES = 8;
const FIG_EYE = '#2a1a30';
const FIG_SKIN = Object.freeze({ base: '#ffdcb6', shade: '#e6a07e', light: '#fff0d6', blush: '#ff9a86' });
const FIG_SIDES = Object.freeze([-1, 1]);

// ───────────── 손등불(누구나 든다) ─────────────
export function figLantern(g, x, y, w, h, bright, gold = false) {
  const metal = gold ? '#f2c04a' : '#8a5a34';
  const metalDark = gold ? '#a8721c' : '#5a3520';
  penLimb(g, metalDark, w * 0.12, p => { p.arc(x, y + h * 0.02, w * 0.3, Math.PI, TAU); }, { inner: 0 });
  penPart(g, bright > 0 ? '#ffe9a6' : '#4a4558', p => { p.moveTo(x - w * 0.4, y + h * 0.22); p.lineTo(x + w * 0.4, y + h * 0.22); p.lineTo(x + w * 0.46, y + h * 0.84); p.lineTo(x - w * 0.46, y + h * 0.84); p.closePath(); }, {
    line: 0.6,
    inside: c => {
      if (bright <= 0) return;
      // 유리 안 불꽃
      c.fillStyle = '#ffb63e';
      c.fillRect(x - w, y + h * 0.62, w * 2, h * 0.3);
      c.fillStyle = '#fffdf0';
      c.beginPath();
      c.moveTo(x, y + h * 0.26); c.quadraticCurveTo(x + w * 0.32, y + h * 0.58, x + w * 0.14, y + h * 0.76); c.quadraticCurveTo(x, y + h * 0.84, x - w * 0.14, y + h * 0.76); c.quadraticCurveTo(x - w * 0.32, y + h * 0.58, x, y + h * 0.26);
      c.fill();
    },
  });
  penPart(g, metal, p => { p.moveTo(x - w * 0.24, y); p.lineTo(x + w * 0.24, y); p.lineTo(x + w * 0.58, y + h * 0.24); p.lineTo(x - w * 0.58, y + h * 0.24); p.closePath(); }, { shade: metalDark, sx: w * 0.18, sy: 0.3, line: 0.6 });
  penPart(g, metal, p => { p.rect(x - w * 0.54, y + h * 0.82, w * 1.08, h * 0.18); }, { shade: metalDark, sx: w * 0.18, sy: 0.3, line: 0.6 });
  if (bright > 0) penGlow(g, x, y + h * 0.55, w * 1.9, '#ffb84a', 0.42 * bright);
}

// 얼굴: 큰 눈 둘(머리 가운데에서 오른쪽으로 치우친다). mood: calm | brave | smile | call | sad, blink
function figEyes(g, hx, hy, s, o) {
  const { iris = '#7a4a2a', mood = 'calm', blink = false, brow = '#4a2c20', gap = 8, ex = 0 } = o;
  const lx = hx - gap * 0.36 * s + ex;
  const rx = hx + gap * 0.64 * s + ex;
  penOnly(() => {
    penDot(g, FIG_SKIN.blush, lx - 2.6 * s, hy + 3.4 * s, 1.9 * s, 1.1 * s);
    penDot(g, FIG_SKIN.blush, rx + 2.4 * s, hy + 3.2 * s, 1.7 * s, 1.1 * s);
    if (mood === 'smile' || blink) {
      const up = mood === 'smile' ? 1 : -1;
      penLine(g, FIG_EYE, 1.15 * s, p => { for (const x of [lx, rx]) { p.moveTo(x - 1.9 * s, hy + 0.5 * s * up); p.quadraticCurveTo(x, hy - 1.7 * s * up, x + 1.9 * s, hy + 0.5 * s * up); } });
    } else for (const x of [lx, rx]) {
      penDot(g, FIG_EYE, x, hy, 1.75 * s, 2.7 * s);
      penDot(g, iris, x + 0.1 * s, hy + 1.1 * s, 1.15 * s, 1.2 * s);
      penDot(g, '#ffffff', x + 0.6 * s, hy - 1.1 * s, 0.78 * s, 0.95 * s);
      penDot(g, 'rgba(255,255,255,0.75)', x - 0.6 * s, hy + 1.2 * s, 0.36 * s, 0.4 * s);
    }
    if (mood === 'brave') penLine(g, brow, 1.25 * s, p => { p.moveTo(lx - 2.6 * s, hy - 4.7 * s); p.lineTo(lx + 1.7 * s, hy - 3.6 * s); p.moveTo(rx - 1.7 * s, hy - 3.6 * s); p.lineTo(rx + 2.4 * s, hy - 4.7 * s); });
    else if (mood === 'sad' || mood === 'call') penLine(g, brow, 1.05 * s, p => { p.moveTo(lx - 2.2 * s, hy - 3.5 * s); p.lineTo(lx + 1.4 * s, hy - 4.6 * s); p.moveTo(rx - 1.4 * s, hy - 4.6 * s); p.lineTo(rx + 2.2 * s, hy - 3.5 * s); });
    else if (mood !== 'none') penLine(g, brow, 0.95 * s, p => { p.moveTo(lx - 1.8 * s, hy - 4.3 * s); p.quadraticCurveTo(lx, hy - 5.1 * s, lx + 1.7 * s, hy - 4.4 * s); p.moveTo(rx - 1.7 * s, hy - 4.4 * s); p.quadraticCurveTo(rx, hy - 5.1 * s, rx + 1.8 * s, hy - 4.3 * s); });
    const mx = (lx + rx) / 2;
    if (mood === 'call') { penDot(g, '#7a2436', mx, hy + 5 * s, 1.8 * s, 2.1 * s); penDot(g, '#f07a80', mx, hy + 6 * s, 1.1 * s, 0.8 * s); }
    else if (mood === 'smile') { penFill(g, '#7a2436', p => { p.moveTo(mx - 2.4 * s, hy + 3.4 * s); p.quadraticCurveTo(mx, hy + 7.4 * s, mx + 2.4 * s, hy + 3.4 * s); p.closePath(); }); }
    else if (mood === 'sad') penLine(g, '#8a4034', 1 * s, p => { p.moveTo(mx - 1.5 * s, hy + 5 * s); p.quadraticCurveTo(mx, hy + 3.8 * s, mx + 1.5 * s, hy + 5 * s); });
    else penLine(g, '#8a4034', 1 * s, p => { p.moveTo(mx - 1.6 * s, hy + 3.9 * s); p.quadraticCurveTo(mx + 0.3 * s, hy + 5.6 * s, mx + 2.1 * s, hy + 3.5 * s); });
  });
}
// 다섯 갈래 별
function figStar(g, x, y, r, fill, rot = -Math.PI / 2, o = {}) {
  penPart(g, fill, p => { for (let i = 0; i < 10; i++) { const a = rot + (i / 10) * TAU; const rr = i % 2 ? r * 0.48 : r; if (i === 0) p.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else p.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } p.closePath(); }, { line: 0.7, ...o });
}
// 걸음 · 숨: 인물 모두가 같은 박자를 쓴다
function figStride(f, moving, step, lift, hop) {
  const ph = (f / FIG_FRAMES) * TAU;
  return {
    ph,
    bob: moving ? Math.abs(Math.sin(ph)) * hop : 0.4 + Math.sin(ph) * 0.6,
    flap: moving ? Math.sin(ph * 2) * 2.6 : Math.sin(ph) * 1.1,
    back: moving ? 1 : 0,
    foot(o) { return moving ? { dx: Math.sin(ph + o) * step, up: Math.max(0, Math.cos(ph + o)) * lift } : { dx: 0, up: 0 }; },
  };
}

// ───────────── 주민: 키(h) · 폭(w) · 머리 · 모자 · 소품이 한 사람씩 다르다 ─────────────
const FIG_FOLK = Object.freeze([
  // 밀짚모자 농부: 통통하고 웃는다
  { w: 1.14, h: 0.98, coat: '#f2b94e', light: '#ffe49c', shade: '#b4752a', trim: '#7a4a28', hair: '#6e452c', head: 'straw', hat: '#f4d98a', hatShade: '#bd9242', apron: '#6f9a5a' },
  // 털모자 청년: 마르고 키가 크다
  { w: 0.9, h: 1.12, coat: '#62b2ea', light: '#c0e6ff', shade: '#3470ac', trim: '#f4f0e4', hair: '#4a3026', head: 'beanie', hat: '#f0594a', hatShade: '#a82c3a' },
  // 단발머리에 꽃: 짧은 치마
  { w: 1, h: 1, coat: '#8ed070', light: '#dcf7b4', shade: '#4c8c4a', trim: '#ffe28a', hair: '#4a2e2a', head: 'bob', hat: '#4a2e2a', hatShade: '#2c1a1c', skirt: true },
  // 챙모자 일꾼: 어깨가 넓다
  { w: 1.16, h: 1.04, coat: '#ee8f5e', light: '#ffcf9e', shade: '#a8502e', trim: '#4a3040', hair: '#3a261e', head: 'cap', hat: '#4f86ae', hatShade: '#2c5478', strap: '#4a5a86' },
  // 두건 어르신: 작고 구부정하다
  { w: 1.04, h: 0.88, coat: '#b58ae0', light: '#ead0ff', shade: '#6f489c', trim: '#f4ead2', hair: '#e8e2da', head: 'hood', hat: '#f6ead0', hatShade: '#bfa87e', stoop: 1, elder: true },
]);
const FIG_NAMED = Object.freeze({
  bori: { w: 1.1, h: 0.9, coat: '#9a6ab4', light: '#dcb6ee', shade: '#5c3a78', trim: '#3a2448', hair: '#efe9e2', head: 'kerchief', hat: '#ee5f42', hatShade: '#a5303a', apron: '#fff4de', stoop: 1, elder: true, prop: 'ladle' },
  dodam: { hero: 'dodam' },
  rang: { w: 1, h: 1.04, coat: '#3fa7a4', light: '#a8ece0', shade: '#1f6a70', trim: '#ffd36a', hair: '#4a3028', head: 'beret', hat: '#dc3f6a', hatShade: '#8c2050', prop: 'drum' },
  nuri: { w: 0.94, h: 0.84, coat: '#ff94bc', light: '#ffd6e6', shade: '#c4527e', trim: '#fff6f8', hair: '#7a4632', head: 'pigtail', hat: '#7a4632', hatShade: '#4a281e', skirt: true, small: 0.9 },
  neoul: { w: 1.06, h: 1, coat: '#4a78b0', light: '#a4cdf4', shade: '#284872', trim: '#dcaa58', hair: '#f4f0e8', head: 'satgat', hat: '#e8c676', hatShade: '#a27c36', beard: 'bushy', prop: 'oar', elder: true },
  moru: { w: 1.14, h: 0.96, coat: '#85644e', light: '#c4a083', shade: '#523a2e', trim: '#2c2028', hair: '#ece8e0', head: 'topknot', hat: '#2c2836', hatShade: '#171420', apron: '#3e3440', beard: 'long', prop: 'tongs', stoop: 1, elder: true },
});
function figHat(g, L, hx, hy, f) {
  // 원점 그대로, 머리 가운데 (hx, hy), 머리 반지름 10 × 9.4
  switch (L.head) {
    case 'straw':
      penPart(g, L.hat, p => { p.ellipse(hx, hy - 5, 16.4, 4.6, -0.06, 0, TAU); p.closePath(); }, { shade: L.hatShade, light: '#fff4c8', sx: 1.4, sy: 2.2, lx: 0.8, ly: 1.4 });
      penPart(g, L.hat, p => { p.moveTo(hx - 8.4, hy - 6); p.quadraticCurveTo(hx - 7.6, hy - 15.6, hx + 1, hy - 15.4); p.quadraticCurveTo(hx + 8.8, hy - 15, hx + 9, hy - 6.4); p.quadraticCurveTo(hx, hy - 3.6, hx - 8.4, hy - 6); p.closePath(); }, { shade: L.hatShade, light: '#fff4c8', sx: 2, sy: 2, lx: 1, ly: 1.4, line: 0.8 });
      penLine(g, '#d8503e', 2.4, p => { p.moveTo(hx - 8, hy - 7.4); p.quadraticCurveTo(hx, hy - 5, hx + 8.8, hy - 7.8); });
      break;
    case 'beanie':
      penPart(g, L.hat, p => { p.moveTo(hx - 10.8, hy - 2.4); p.quadraticCurveTo(hx - 11, hy - 15, hx + 1, hy - 15.4); p.quadraticCurveTo(hx + 11.6, hy - 15, hx + 11.2, hy - 2.8); p.quadraticCurveTo(hx, hy - 6, hx - 10.8, hy - 2.4); p.closePath(); }, { shade: L.hatShade, light: '#ff9c86', sx: 2.4, sy: 2.4, lx: 1.2, ly: 1.8 });
      penPart(g, '#fff2dc', p => { p.moveTo(hx - 11.4, hy - 2); p.quadraticCurveTo(hx, hy - 6.4, hx + 11.8, hy - 2.6); p.lineTo(hx + 11.6, hy - 6.4); p.quadraticCurveTo(hx, hy - 10.2, hx - 11.4, hy - 6); p.closePath(); }, { shade: '#cbb092', sx: 1, sy: 1.6, line: 0.8 });
      penBlob(g, '#fff2dc', hx + 0.6, hy - 17, 3.8, 3.6, 0, { shade: '#cbb092', sx: 1, sy: 1.2, line: 0.8 });
      break;
    case 'bob':
      penPart(g, L.hair, p => { p.moveTo(hx - 11, hy + 5); p.quadraticCurveTo(hx - 13.4, hy - 11.4, hx + 1, hy - 12); p.quadraticCurveTo(hx + 13.4, hy - 11, hx + 11.6, hy + 4.4); p.lineTo(hx + 8.8, hy + 3.4); p.quadraticCurveTo(hx + 10, hy - 3.4, hx + 6, hy - 5); p.quadraticCurveTo(hx, hy - 2.6, hx - 6, hy - 4); p.quadraticCurveTo(hx - 8, hy, hx - 7, hy + 5.4); p.closePath(); }, { light: '#8a5c4c', lx: 1.2, ly: 2 });
      for (let i = 0; i < 5; i++) penBlob(g, '#ffd64a', hx + 6.6 + Math.cos((i / 5) * TAU) * 2.4, hy - 8.4 + Math.sin((i / 5) * TAU) * 2.4, 1.7, 1.7, 0, { line: 0.4 });
      penDot(g, '#e8743a', hx + 6.6, hy - 8.4, 1.4);
      break;
    case 'cap':
      penPart(g, L.hat, p => { p.moveTo(hx - 10.8, hy - 3); p.quadraticCurveTo(hx - 10.6, hy - 14, hx + 1, hy - 14.2); p.quadraticCurveTo(hx + 11, hy - 13.6, hx + 11, hy - 4); p.quadraticCurveTo(hx, hy - 7, hx - 10.8, hy - 3); p.closePath(); }, { shade: L.hatShade, light: '#a5d0ee', sx: 2.4, sy: 2.2, lx: 1.2, ly: 1.8 });
      penPart(g, L.hat, p => { p.moveTo(hx + 1, hy - 5.6); p.quadraticCurveTo(hx + 13, hy - 9, hx + 18, hy - 3.6); p.quadraticCurveTo(hx + 10, hy - 3.4, hx + 1, hy - 3); p.closePath(); }, { shade: L.hatShade, sx: 0, sy: 1.6, line: 0.8 });
      break;
    case 'hood':
      penPart(g, L.hat, p => { p.moveTo(hx - 11, hy + 8.4); p.quadraticCurveTo(hx - 15, hy - 11, hx, hy - 14); p.quadraticCurveTo(hx + 13.4, hy - 13, hx + 12.4, hy + 2); p.quadraticCurveTo(hx + 10, hy - 5.8, hx + 2, hy - 6.4); p.quadraticCurveTo(hx - 7, hy - 5.6, hx - 6.4, hy + 6); p.closePath(); }, { shade: L.hatShade, light: '#ffffff', sx: 1.6, sy: 2.4, lx: 1, ly: 1.6 });
      break;
    case 'kerchief':
      penBlob(g, L.hair, hx - 9.6, hy - 8.6, 4.6, 4.2, 0, { shade: '#b8b0ac', sx: 1.2, sy: 1.4, line: 0.8 });
      penPart(g, L.hat, p => { p.moveTo(hx - 11, hy + 5); p.quadraticCurveTo(hx - 13.4, hy - 12, hx + 1, hy - 12.6); p.quadraticCurveTo(hx + 13, hy - 12, hx + 11.6, hy + 2); p.quadraticCurveTo(hx + 8, hy - 5, hx + 1, hy - 5.4); p.quadraticCurveTo(hx - 6.6, hy - 5, hx - 7, hy + 4.6); p.closePath(); }, { shade: L.hatShade, light: '#ffa184', sx: 1.6, sy: 2.4, lx: 1, ly: 1.8, inside: c => { c.fillStyle = '#ffe6a6'; for (const [x, y] of [[-6, -7], [0, -9.6], [6.6, -8], [-9.6, -1], [10, -3]]) { c.beginPath(); c.arc(hx + x, hy + y, 1.2, 0, TAU); c.fill(); } } });
      penPart(g, L.hat, p => { p.moveTo(hx - 3, hy + 9); p.lineTo(hx + 5.6, hy + 14); p.lineTo(hx + 4.4, hy + 8.6); p.closePath(); }, { shade: L.hatShade, sx: 0.6, sy: 1, line: 0.7 });
      break;
    case 'beret':
      penPart(g, L.hair, p => { p.moveTo(hx - 11, hy + 4); p.quadraticCurveTo(hx - 12, hy - 8, hx, hy - 9); p.quadraticCurveTo(hx + 9, hy - 8, hx + 10, hy - 2); p.lineTo(hx + 6, hy - 4.6); p.lineTo(hx + 1, hy - 1.6); p.lineTo(hx - 4, hy - 4.6); p.quadraticCurveTo(hx - 7, hy - 1, hx - 7.4, hy + 4.4); p.closePath(); }, { line: 0.8 });
      penPart(g, L.hat, p => { p.moveTo(hx - 12.6, hy - 6); p.quadraticCurveTo(hx - 13, hy - 16, hx + 3, hy - 16.4); p.quadraticCurveTo(hx + 16.4, hy - 15, hx + 12.6, hy - 7); p.quadraticCurveTo(hx, hy - 9.6, hx - 12.6, hy - 6); p.closePath(); }, { shade: L.hatShade, light: '#ff93b0', sx: 1.6, sy: 2.8, lx: 1, ly: 1.8 });
      penLimb(g, L.hatShade, 1.6, p => { p.moveTo(hx + 2, hy - 16.4); p.lineTo(hx + 3.4, hy - 19.4); }, { inner: 0.4 });
      break;
    case 'satgat':
      for (const s of FIG_SIDES) penBlob(g, L.hair, hx + s * 9.6, hy + 1, 2.6, 3.6, 0, { line: 0.7 });
      penPart(g, L.hat, p => { p.moveTo(hx - 19, hy - 2.6); p.quadraticCurveTo(hx - 6, hy - 9, hx + 0.6, hy - 20); p.quadraticCurveTo(hx + 7, hy - 9, hx + 19.6, hy - 2.8); p.quadraticCurveTo(hx, hy + 2, hx - 19, hy - 2.6); p.closePath(); }, { shade: L.hatShade, light: '#fff2c0', sx: 3, sy: 2.4, lx: 1.4, ly: 1.8, inside: c => { c.strokeStyle = 'rgba(140,100,40,0.65)'; c.lineWidth = 1; c.beginPath(); for (const k of [-0.7, -0.35, 0, 0.35, 0.7]) { c.moveTo(hx + 0.6 + k * 2, hy - 18); c.lineTo(hx + k * 18, hy - 1); } c.stroke(); } });
      break;
    case 'topknot':
      penBlob(g, L.hair, hx - 0.6, hy - 14, 4.2, 3.8, 0, { shade: '#b8b0ac', sx: 1.2, sy: 1.4, line: 0.8 });
      penLimb(g, '#f0b84a', 1.4, p => { p.moveTo(hx - 6.4, hy - 14.8); p.lineTo(hx + 5, hy - 13); }, { inner: 0.4 });
      penPart(g, L.hair, p => { p.moveTo(hx - 10.8, hy - 1); p.quadraticCurveTo(hx - 11, hy - 11, hx + 1, hy - 11.4); p.quadraticCurveTo(hx + 11.4, hy - 11, hx + 11, hy - 1.6); p.quadraticCurveTo(hx, hy - 6, hx - 10.8, hy - 1); p.closePath(); }, { shade: '#b8b0ac', sx: 1.6, sy: 1.8, line: 0.8 });
      penPart(g, L.hat, p => { p.moveTo(hx - 11, hy - 1.6); p.quadraticCurveTo(hx, hy - 6, hx + 11.4, hy - 2); p.lineTo(hx + 11, hy - 5.8); p.quadraticCurveTo(hx, hy - 9.6, hx - 11, hy - 5.4); p.closePath(); }, { light: '#5a5470', lx: 0.4, ly: 1.2, line: 0.7 });
      break;
    case 'pigtail':
      for (const s of FIG_SIDES) penBlob(g, L.hair, hx + s * 12, hy + 1 + Math.sin((f / 8) * TAU) * 0.6, 4, 4.6, 0, { shade: L.hatShade, light: '#b87a5a', sx: 1, sy: 1.4, lx: 0.8, ly: 1.1, line: 0.8 });
      penPart(g, L.hair, p => { p.moveTo(hx - 10.8, hy + 2); p.quadraticCurveTo(hx - 12, hy - 11.4, hx + 1, hy - 11.8); p.quadraticCurveTo(hx + 12.4, hy - 11.4, hx + 11.2, hy + 1); p.quadraticCurveTo(hx + 8.6, hy - 5, hx + 2.6, hy - 5.4); p.quadraticCurveTo(hx - 3, hy - 1.6, hx - 6, hy - 3); p.quadraticCurveTo(hx - 9, hy - 1.6, hx - 10.8, hy + 2); p.closePath(); }, { light: '#b87a5a', lx: 1.2, ly: 1.8 });
      figStar(g, hx + 7, hy - 8.4, 4, '#ffd640', -Math.PI / 2, { shade: '#e09a24', sx: 0.6, sy: 0.8 });
      break;
    default:
      break;
  }
}
function figPropBack(g, L, top, cheer, ph) {
  const lift = cheer ? -4 + Math.sin(ph * 2) * 1.8 : 0;
  if (L.prop === 'oar') {
    g.save(); g.translate(-10, -3 + lift); g.rotate(cheer ? -0.36 : -0.24);
    penLimb(g, '#a8743e', 2.6, p => { p.moveTo(0, 0); p.lineTo(0, -46); }, { light: '#dcac6c' });
    penPart(g, '#c89456', p => { p.moveTo(-1.6, -42); p.quadraticCurveTo(-6, -48, -5, -58); p.quadraticCurveTo(0, -62.6, 5, -58); p.quadraticCurveTo(6, -48, 1.6, -42); p.closePath(); }, { shade: '#7c5226', light: '#f2cc92', sx: 1.6, sy: 1.6, lx: 0.9, ly: 1.2 });
    g.restore();
  } else if (L.prop === 'tongs') {
    g.save(); g.translate(9, top + 6 + lift); g.rotate(cheer ? 0.24 : 0.46);
    for (const s of FIG_SIDES) penLimb(g, '#7c86a0', 1.9, p => { p.moveTo(s * 1.8, 4); p.quadraticCurveTo(s * -0.6, -8, s * 1.8, -25); }, { light: '#c2cbe0', inner: 0.6 });
    penPart(g, '#ff8a2e', p => { p.roundRect(-3.4, -31.4, 6.8, 7, 1.4); }, { light: '#ffe89a', lx: 1, ly: 1.6, line: 0.7 });
    penGlow(g, 0, -28, 11, '#ff9a3a', 0.55);
    g.restore();
  }
}
export function figDrawPerson(g, f, moving, opts, pose, lit) {
  const L = opts.named && FIG_NAMED[opts.named] ? FIG_NAMED[opts.named] : FIG_FOLK[(opts.variant || 0) % FIG_FOLK.length];
  if (L.hero === 'dodam') {
    // 주민으로 서 있는 도담(주인공보다 조금 작게): 같은 그림
    g.save();
    g.scale(0.76, 0.76);
    heroDrawDodam(g, f, moving, pose === 'crouch' ? 'crouch' : null, false, '');
    g.restore();
    return;
  }
  const ph = (f / FIG_FRAMES) * TAU;
  const crouch = pose === 'crouch';
  const cheer = pose === 'cheer';
  const bust = pose === 'bust'; // 얼굴 그림(portraitArt.js): 팔과 소품을 뺀다
  const K = figStride(f, moving, 4.6, 3.2, 2);
  const bob = cheer ? Math.abs(Math.sin(ph)) * 3 : K.bob;
  const w = L.w;
  const h = L.h;
  const small = L.small || 1;
  penShadow(g, 10 * w * small, 3.4 * small, 0.4);
  if (small !== 1) g.scale(small, small);
  const hem = crouch ? -0.6 : -7;
  const top = crouch ? -14 : -7 - 14.4 * h;
  const hx = 0.8 + (L.stoop ? 2.4 : 0);
  const hy = top - (crouch ? 7.4 : 7.6) + (L.stoop ? 1.6 : 0);
  penFigure(g, () => {
    g.save();
    g.translate(0, -bob);
    if (!bust) figPropBack(g, L, top, cheer, ph);
    g.restore();
    if (!crouch) for (const [x, o] of [[-3.4 * w, Math.PI], [3.4 * w, 0]]) {
      const s = K.foot(o);
      penLimb(g, L.skirt ? FIG_SKIN.base : '#4a3a56', 3.6, p => { p.moveTo(x, hem - 1 - bob); p.lineTo(x + s.dx, -3.6 - s.up); });
      penPart(g, '#5c3a34', p => { const fx = x + s.dx; const fy = -s.up; p.moveTo(fx - 2.6, fy - 4); p.lineTo(fx + 2, fy - 4); p.quadraticCurveTo(fx + 5, fy - 3, fx + 4.6, fy + 0.3); p.lineTo(fx - 2.8, fy + 0.3); p.closePath(); }, { light: '#a4705c', lx: 0.5, ly: 1, line: 0.7 });
    }
    g.save();
    g.translate(0, -bob);
    if (moving) g.rotate(0.05);
    // 뒤쪽 팔
    const sw = moving ? Math.sin(ph) * 3.4 : 0;
    if (cheer) penLimb(g, L.shade, 4.4, p => { p.moveTo(-5.4 * w, top + 4); p.quadraticCurveTo(-12 * w, top - 1, -11.6 * w - Math.sin(ph * 2), top - 10); });
    else if (!crouch) penLimb(g, L.shade, 4.4, p => { p.moveTo(-5.4 * w, top + 4); p.quadraticCurveTo(-9.4 * w, top + 8, -9 * w - sw, top + 11.6); });
    if (cheer) penBlob(g, FIG_SKIN.base, -11.8 * w - Math.sin(ph * 2), top - 12, 2.5, 2.4, 0, { line: 0.6 });
    else if (!crouch) penBlob(g, FIG_SKIN.base, -9 * w - sw * 1.1, top + 13.2, 2.4, 2.3, 0, { line: 0.6 });
    // 몸: 종 모양 외투(치마면 더 퍼진다)
    const flare = L.skirt ? 11.4 : 9.4;
    penPart(g, L.coat, p => {
      p.moveTo(-6 * w, top + 1.4);
      p.quadraticCurveTo(-9 * w, (top + hem) / 2, -flare * w - K.flap * 0.2, hem - 0.4);
      p.quadraticCurveTo(0, hem + 3, flare * w, hem - 0.4);
      p.quadraticCurveTo(9 * w, (top + hem) / 2, 6.4 * w, top + 1.4);
      p.quadraticCurveTo(0, top - 1.6, -6 * w, top + 1.4);
      p.closePath();
    }, {
      shade: L.shade, light: L.light, sx: 2.4, sy: 2, lx: 1.1, ly: 1.3,
      inside: c => {
        c.strokeStyle = L.trim; c.lineWidth = 2.6; c.beginPath(); c.moveTo(-14 * w, hem - 1); c.quadraticCurveTo(0, hem + 2.4, 14 * w, hem - 1); c.stroke();
        if (L.apron) { c.fillStyle = L.apron; c.beginPath(); c.moveTo(-3.6 * w, top); c.lineTo(5.4 * w, top); c.lineTo(7 * w, hem + 2); c.lineTo(-5.4 * w, hem + 2); c.closePath(); c.fill(); c.strokeStyle = 'rgba(40,20,30,0.35)'; c.lineWidth = 0.9; c.stroke(); }
        if (L.strap) { c.strokeStyle = L.strap; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-3.6 * w, top - 1); c.lineTo(-3.2 * w, hem - 4); c.moveTo(4.4 * w, top - 1); c.lineTo(4 * w, hem - 4); c.stroke(); c.fillStyle = L.strap; c.fillRect(-9 * w, hem - 6, 18 * w, 8); }
      },
    });
    // 소품: 북
    if (L.prop === 'drum' && !crouch && !bust) {
      penLine(g, '#7a4a2a', 1.6, p => { p.moveTo(-5, top + 2); p.lineTo(6, top + 11); });
      const dx = 7; const dy = top + 11;
      penPart(g, '#d8443e', p => { p.moveTo(dx - 6.6, dy - 3); p.lineTo(dx + 6.6, dy - 3); p.quadraticCurveTo(dx + 6, dy + 5.6, dx, dy + 6); p.quadraticCurveTo(dx - 6, dy + 5.6, dx - 6.6, dy - 3); p.closePath(); }, { shade: '#8c2434', light: '#ff9080', sx: 1.6, sy: 1.6, lx: 0.8, ly: 1, inside: c => { c.strokeStyle = '#ffd36a'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(dx - 6, dy - 2); c.lineTo(dx - 2, dy + 4.4); c.lineTo(dx + 2, dy - 2); c.lineTo(dx + 6, dy + 4.4); c.stroke(); } });
      penBlob(g, '#fff2d6', dx, dy - 3, 6.6, 2.5, 0, { shade: '#d8bc90', sx: 1, sy: 0.9, line: 0.8 });
    }
    // 머리
    penBlob(g, FIG_SKIN.base, hx, hy, 10.4, 9.6, 0, { shade: FIG_SKIN.shade, light: FIG_SKIN.light, sx: 1.6, sy: 2.2, lx: 0.9, ly: 1.2, line: 0.9 });
    if (L.beard === 'bushy') penPart(g, L.hair, p => { p.moveTo(hx - 9.8, hy + 1); p.quadraticCurveTo(hx - 11, hy + 10, hx - 5, hy + 14); p.quadraticCurveTo(hx + 1, hy + 18, hx + 7, hy + 13.6); p.quadraticCurveTo(hx + 12, hy + 9, hx + 10.4, hy + 1.4); p.quadraticCurveTo(hx + 7, hy + 5.6, hx + 2, hy + 4.4); p.quadraticCurveTo(hx - 5, hy + 6, hx - 9.8, hy + 1); p.closePath(); }, { shade: '#c4bcc0', sx: 2, sy: 2.4 });
    else if (L.beard === 'long') penPart(g, L.hair, p => { p.moveTo(hx - 7.6, hy + 3.4); p.quadraticCurveTo(hx - 7.4, hy + 14, hx + 1.6, hy + 22); p.quadraticCurveTo(hx + 9, hy + 13, hx + 9.4, hy + 3.2); p.quadraticCurveTo(hx + 5, hy + 6.4, hx + 1.4, hy + 4.8); p.quadraticCurveTo(hx - 3.6, hy + 6.4, hx - 7.6, hy + 3.4); p.closePath(); }, { shade: '#c4bcc0', sx: 1.8, sy: 1.6 });
    figEyes(g, hx + 1, hy + 0.8, 0.92, { mood: crouch ? 'call' : cheer || L.elder ? 'smile' : 'calm', blink: f === 3 && !crouch, brow: L.elder ? '#d8d0cc' : L.hair, gap: 7.4 });
    figHat(g, L, hx, hy, f);
    // 앞팔과 등불
    if (bust) {
      // 손은 그리지 않는다
    } else if (crouch) {
      // 구조 신호: 한 팔을 높이 흔든다. 꺼진 등불은 발치에
      const wave = Math.sin(ph * 2);
      figLantern(g, -12 * w, -8.6 + bob, 6.4, 8, lit ? 0.6 : 0);
      penLimb(g, L.coat, 4.6, p => { p.moveTo(6 * w, top + 4); p.quadraticCurveTo(13 * w, top + 1, 13 * w + wave * 2.4, top - 9); }, { light: L.light });
      penBlob(g, FIG_SKIN.base, 13.4 * w + wave * 2.8, top - 11.4, 2.8, 2.7, 0, { shade: FIG_SKIN.shade, sx: 0.8, sy: 0.9, line: 0.6 });
    } else if (cheer) {
      const wave = Math.sin(ph * 2) * 1.4;
      if (!L.prop) figLantern(g, 12.6 * w + wave, top - 24, 7, 9, lit ? 1 : 0);
      penLimb(g, L.coat, 4.6, p => { p.moveTo(6 * w, top + 4); p.quadraticCurveTo(12.4 * w, top, 12.4 * w + wave, top - 11); }, { light: L.light });
      penBlob(g, FIG_SKIN.base, 12.6 * w + wave, top - 13.4, 2.8, 2.7, 0, { shade: FIG_SKIN.shade, sx: 0.8, sy: 0.9, line: 0.6 });
    } else if (L.prop === 'drum') {
      const hit = Math.sin(ph * 2) > 0 ? -3 : 0;
      penLimb(g, '#f0dcae', 1.5, p => { p.moveTo(4, top + 4 + hit * 0.4); p.lineTo(9.4, top + 6.6 + hit); }, { inner: 0.4 });
      penLimb(g, L.coat, 4.4, p => { p.moveTo(5.6, top + 3.6); p.lineTo(5, top + 5.4); }, { light: L.light });
      penBlob(g, FIG_SKIN.base, 3.6, top + 5, 2.6, 2.5, 0, { line: 0.6 });
      figLantern(g, 14.6, top + 7 - sw * 0.2, 6.2, 7.8, lit ? 1 : 0);
    } else {
      const lx = 11.6 * w;
      const ly = top + 10.6 + (moving ? Math.sin(ph * 2) * 1.1 : 0);
      figLantern(g, lx + 0.6, ly + 1.4, 6.8, 8.8, lit ? 1 : 0);
      penLimb(g, L.coat, 4.6, p => { p.moveTo(6 * w, top + 4); p.quadraticCurveTo(10.4 * w, top + 5.4, lx - 0.4, ly - 0.6); }, { light: L.light });
      penBlob(g, FIG_SKIN.base, lx + 0.4, ly + 0.4, 2.7, 2.6, 0, { shade: FIG_SKIN.shade, sx: 0.8, sy: 0.9, line: 0.6 });
    }
    g.restore();
  }, 1.7);
}

// ───────────── 보리의 손주 넷: 머리가 몸보다 크고 모두 붉은 목도리를 둘렀다 ─────────────
const FIG_KIDS = Object.freeze([
  { coat: '#ffcf48', light: '#fff2ae', shade: '#c98a1e', head: 'raincoat', hair: '#7a4a30', boot: '#e2503e' },
  { coat: '#5c9cf0', light: '#bfe0ff', shade: '#2f5fae', head: 'messy', hair: '#8a5630', boot: '#4a3450', shirt: '#fff2d6' },
  { coat: '#ff93ba', light: '#ffd8e6', shade: '#c4527e', head: 'buns', hair: '#3a262a', boot: '#8a3a56' },
  { coat: '#7ed07a', light: '#d6f8b8', shade: '#3f8c50', head: 'knit', hat: '#ff9640', hatShade: '#b85a22', hair: '#4a3028', boot: '#4a3450' },
]);
export function figDrawKid(g, f, moving, variant, pose, lit) {
  const L = FIG_KIDS[(variant || 0) % FIG_KIDS.length];
  const ph = (f / FIG_FRAMES) * TAU;
  const crouch = pose === 'crouch';
  const cheer = pose === 'cheer';
  const K = figStride(f, moving, 4.4, 3.4, 2.4);
  const bob = crouch ? 0.3 + Math.sin(ph) * 0.4 : cheer ? Math.abs(Math.sin(ph)) * 3 : K.bob;
  penShadow(g, crouch ? 10.4 : 9, 3.2, 0.4);
  const hy = crouch ? -17.4 : -26;
  const hx = 0.6;
  penFigure(g, () => {
    if (!crouch) for (const [x, o] of [[-3, Math.PI], [3.4, 0]]) {
      const s = K.foot(o);
      penPart(g, L.boot, p => { const fx = x + s.dx; const fy = -s.up; p.moveTo(fx - 2.6, fy - 6); p.lineTo(fx + 2.2, fy - 6); p.quadraticCurveTo(fx + 5, fy - 3, fx + 4.6, fy + 0.3); p.lineTo(fx - 2.8, fy + 0.3); p.closePath(); }, { light: 'rgba(255,255,255,0.35)', lx: 0.6, ly: 1, line: 0.7 });
    }
    g.save();
    g.translate(0, -bob);
    if (crouch) {
      figLantern(g, 13, -7.6 + bob, 5.6, 7, 0);
      penPart(g, L.coat, p => { p.moveTo(-11, 0); p.quadraticCurveTo(-12, -13, 0, -13.4); p.quadraticCurveTo(12, -13, 11, 0); p.quadraticCurveTo(0, 1.4, -11, 0); p.closePath(); }, { shade: L.shade, light: L.light, sx: 2.4, sy: 2.4, lx: 1.1, ly: 1.5 });
      penLimb(g, L.shade, 4, p => { p.moveTo(-8.6, -7); p.quadraticCurveTo(0, -3, 8.8, -7); });
      for (const s of FIG_SIDES) penBlob(g, FIG_SKIN.base, s * 3, -5.2, 2.2, 2.1, 0, { line: 0.6 });
    } else {
      const sw = moving ? Math.sin(ph) * 3 : 0;
      if (cheer) for (const s of FIG_SIDES) { penLimb(g, L.coat, 3.8, p => { p.moveTo(s * 5, -14); p.lineTo(s * 11, -24 + Math.sin(ph * 2) * s); }); penBlob(g, FIG_SKIN.base, s * 11.4, -26 + Math.sin(ph * 2) * s, 2.3, 2.2, 0, { line: 0.6 }); }
      else { penLimb(g, L.shade, 3.8, p => { p.moveTo(-5, -14); p.lineTo(-8.6 - sw, -9); }); penBlob(g, FIG_SKIN.base, -9 - sw, -7.8, 2.1, 2, 0, { line: 0.6 }); }
      penPart(g, L.coat, p => { p.moveTo(-5.4, -16.6); p.quadraticCurveTo(-8.4, -11, -9.4 - K.flap * 0.2, -5); p.quadraticCurveTo(0, -2, 9.2, -5); p.quadraticCurveTo(8.4, -11, 5.8, -16.6); p.closePath(); }, { shade: L.shade, light: L.light, sx: 2, sy: 1.8, lx: 1, ly: 1.2, inside: c => { if (L.shirt) { c.fillStyle = L.shirt; c.fillRect(-9, -18, 18, 6.4); c.fillStyle = L.shade; c.fillRect(-4, -18, 1.9, 8); c.fillRect(3, -18, 1.9, 8); } } });
      if (!cheer) {
        const ly = -10.4 + (moving ? Math.sin(ph * 2) * 1 : 0);
        figLantern(g, 9.4, ly, 5.4, 7, lit ? 1 : 0);
        penLimb(g, L.coat, 3.8, p => { p.moveTo(5, -14); p.lineTo(8.8, ly - 0.6); }, { light: L.light });
        penBlob(g, FIG_SKIN.base, 9.2, ly - 0.4, 2.2, 2.1, 0, { line: 0.6 });
      }
    }
    // 붉은 목도리(할머니가 떠 준 것)
    penPart(g, '#e2503e', p => { p.moveTo(-4, hy + 9); p.lineTo(-11 - K.back * 3, hy + 14 + K.flap * 0.5); p.lineTo(-8.4 - K.back * 3, hy + 16.4 + K.flap * 0.5); p.lineTo(-1.6, hy + 12); p.closePath(); }, { shade: '#96263a', sx: 0, sy: 1.4, line: 0.7 });
    penPart(g, '#e2503e', p => { p.ellipse(0.4, hy + 10, 7.6, 2.9, 0, 0, TAU); p.closePath(); }, { shade: '#96263a', light: '#ff9c80', sx: 0.6, sy: 1.4, lx: 0.4, ly: 1, line: 0.8 });
    // 머리 뒤 장식
    if (L.head === 'buns') for (const s of FIG_SIDES) { penBlob(g, L.hair, hx + s * 10.4, hy - 7, 4.4, 4.2, 0, { light: '#7a5058', lx: 0.9, ly: 1.3, line: 0.8 }); penBlob(g, '#e2503e', hx + s * 9.4, hy - 3.6, 2.2, 1.5, s * 0.5, { line: 0.5 }); }
    if (L.head === 'raincoat') penPart(g, L.coat, p => { p.moveTo(hx - 13.4, hy + 6); p.quadraticCurveTo(hx - 15.4, hy - 13, hx + 0.4, hy - 14.6); p.quadraticCurveTo(hx + 14.6, hy - 13, hx + 13, hy + 6); p.closePath(); }, { shade: L.shade, light: L.light, sx: 2, sy: 2.4, lx: 1.2, ly: 1.8 });
    penBlob(g, FIG_SKIN.base, hx, hy, 11.6, 10.6, 0, { shade: FIG_SKIN.shade, light: FIG_SKIN.light, sx: 1.4, sy: 2.2, lx: 0.9, ly: 1.2 });
    figEyes(g, hx + 0.6, hy + 1.6, 1.04, { mood: crouch ? 'sad' : cheer ? 'smile' : 'calm', blink: crouch ? f === 2 || f === 6 : f === 4, brow: L.hair, gap: 8.2 });
    if (L.head === 'raincoat') penPart(g, L.coat, p => { p.moveTo(hx - 12.4, hy + 0.4); p.quadraticCurveTo(hx - 12, hy - 12.6, hx + 0.6, hy - 13); p.quadraticCurveTo(hx + 13, hy - 12, hx + 12.6, hy); p.quadraticCurveTo(hx, hy - 7.6, hx - 12.4, hy + 0.4); p.closePath(); }, { shade: L.shade, light: L.light, sx: 1, sy: 2, lx: 1, ly: 1.8 });
    else if (L.head === 'messy') penPart(g, L.hair, p => { p.moveTo(hx - 11.8, hy + 1.4); p.quadraticCurveTo(hx - 13, hy - 9, hx - 5, hy - 12.4); p.lineTo(hx - 3, hy - 16.4); p.lineTo(hx + 1.6, hy - 13); p.lineTo(hx + 6.4, hy - 16.4); p.lineTo(hx + 7, hy - 11.6); p.quadraticCurveTo(hx + 13.4, hy - 8, hx + 12, hy + 1); p.lineTo(hx + 8.6, hy - 4.6); p.lineTo(hx + 5, hy - 2); p.lineTo(hx + 1, hy - 5.4); p.lineTo(hx - 3, hy - 2); p.lineTo(hx - 7, hy - 5); p.closePath(); }, { light: '#d69a62', lx: 1.1, ly: 1.8 });
    else if (L.head === 'buns') penPart(g, L.hair, p => { p.moveTo(hx - 12, hy + 1.6); p.quadraticCurveTo(hx - 12.6, hy - 12, hx + 0.6, hy - 12.4); p.quadraticCurveTo(hx + 13, hy - 12, hx + 12.2, hy + 1.4); p.quadraticCurveTo(hx + 9.6, hy - 5.4, hx + 1, hy - 5.8); p.quadraticCurveTo(hx - 8.4, hy - 5.4, hx - 12, hy + 1.6); p.closePath(); }, { light: '#7a5058', lx: 1.1, ly: 1.8 });
    else if (L.head === 'knit') { penPart(g, L.hat, p => { p.moveTo(hx - 12.4, hy + 5); p.lineTo(hx - 12.6, hy - 2); p.quadraticCurveTo(hx - 12, hy - 14, hx + 0.6, hy - 14.4); p.quadraticCurveTo(hx + 13, hy - 14, hx + 13, hy - 2); p.lineTo(hx + 12.8, hy + 5); p.lineTo(hx + 9.4, hy + 3.4); p.lineTo(hx + 9.2, hy - 3.6); p.quadraticCurveTo(hx, hy - 7.6, hx - 8.8, hy - 3.4); p.lineTo(hx - 9, hy + 3.6); p.closePath(); }, { shade: L.hatShade, light: '#ffd09a', sx: 1.6, sy: 2.2, lx: 1.1, ly: 1.8 }); penBlob(g, '#fff4e0', hx + 0.6, hy - 16, 3.6, 3.4, 0, { shade: '#cbb092', sx: 1, sy: 1.1, line: 0.8 }); }
    g.restore();
  }, 1.6);
}
