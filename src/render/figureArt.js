// v0.29 사람 그림(설계 docs/art/afterlight-v029-art-direction.md §2): 주인공 셋(피오 · 다올 · 도담)과 주민 · 아이 · 이름 있는 이웃.
// 전 그림은 앞을 보고 똑바로 선 스티커였다(셋의 얼굴 · 몸이 같고 망토 색만 달랐다). 이제는
//   · 비스듬히 오른쪽을 보고, 걸으면 몸이 앞으로 쏠리고 자락 · 목도리 · 머리가 뒤로 날린다
//   · 주인공마다 멀리서 갈리는 물건 하나: 피오 = 긴 후드 꼬리와 큰 등불 지팡이, 다올 = 제 키만 한 바늘과 실타래, 도담 = 머리보다 큰 망치와 등에 진 화덕
//   · 주민은 키 · 폭 · 모자로 한 사람씩 갈린다(옷 색만 바꾸지 않는다)
// 모든 함수는 (g, f, …) 꼴. 원점은 발밑 가운데, 오른쪽을 본다. f 0~7은 한 걸음(멈춰 있으면 한 숨).
import { TAU, clamp } from '../core/math.js';
import { PEN_INK, penFigure, penPart, penBlob, penLimb, penOnly, penSide, penDot, penLine, penFill, penShadow, penGlow, penSpike } from './pen.js';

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
// 장화 한 짝
function figBoot(g, x, y, s, C) {
  penPart(g, C.boot, p => {
    p.moveTo(x - 3.2 * s, y - 7.4 * s); p.lineTo(x + 2.6 * s, y - 7.4 * s); p.quadraticCurveTo(x + 2.8 * s, y - 4.4 * s, x + 5.8 * s, y - 3.4 * s); p.quadraticCurveTo(x + 7 * s, y + 0.4, x + 3 * s, y + 0.4); p.lineTo(x - 3 * s, y + 0.4);
    p.quadraticCurveTo(x - 4.6 * s, y - 3 * s, x - 3.2 * s, y - 7.4 * s); p.closePath();
  }, { shade: C.bootShade, light: C.bootLight, sx: 1 * s, sy: 1.8 * s, lx: 0.8 * s, ly: 1 * s, line: 0.8 });
}
// 다섯 갈래 별
function figStar(g, x, y, r, fill, rot = -Math.PI / 2, o = {}) {
  penPart(g, fill, p => { for (let i = 0; i < 10; i++) { const a = rot + (i / 10) * TAU; const rr = i % 2 ? r * 0.48 : r; if (i === 0) p.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else p.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } p.closePath(); }, { line: 0.7, ...o });
}

// ── 주인공 외형 열쇠(signatureFx.lookKey): 'S{빛탄 단계}{e=진화}M{별똥별 단계}{e}C(은하수)H(달무리)' · 도담 'A'(불꽃 요새 갑옷) ──
const FIG_STAFF = [1, 1.12, 1.24, 1.36, 1.5];
function figLook(look) {
  const out = { staff: 1, staffEvo: false, star: 0, starEvo: false, cape: false, halo: false };
  if (!look) return out;
  const sm = /S(\d)(e?)/.exec(look);
  if (sm) { out.staff = clamp(Number(sm[1]) || 1, 1, 5); out.staffEvo = sm[2] === 'e'; }
  const mm = /M(\d)(e?)/.exec(look);
  if (mm) { out.star = Number(mm[1]) || 0; out.starEvo = mm[2] === 'e'; }
  out.cape = look.includes('C');
  out.halo = look.includes('H');
  return out;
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

// ───────────── 피오: 긴 후드 꼬리 끝의 불씨 방울 · 갈라진 주황 목도리 · 갈고리 지팡이에 매단 큰 등불 ─────────────
const FIG_PIO = Object.freeze({ cloak: '#3ccb98', light: '#b4f7d8', shade: '#1b7f70', inner: '#0f3f45', hem: '#ffd36a', hemShade: '#c98a2c', scarf: '#ff9a35', scarfLight: '#ffd592', scarfShade: '#cc5a20', hair: '#6e3f26', hairLight: '#a96a3e', iris: '#1f9a86', boot: '#8a5232', bootShade: '#55301f', bootLight: '#c08455', glove: '#a0663c', gloveShade: '#6b4024', bobble: '#ffb23e' });
const FIG_PIO_STAR = Object.freeze({ ...FIG_PIO, cloak: '#3c4fb8', light: '#a9c2ff', shade: '#1c2566', inner: '#0c1236', hem: '#cfe0ff', hemShade: '#7a92d8' });
function figPioScarfTails(g, P, K, guard) {
  // 목도리 두 가닥: 달리면 뒤로 길게 뻗는다
  const reach = 7 * K.back;
  const C = guard ? { a: '#e0483e', s: '#93202c', l: '#ff9a80' } : { a: P.scarf, s: P.scarfShade, l: P.scarfLight };
  penPart(g, C.s, p => { p.moveTo(-5, -29); p.quadraticCurveTo(-16 - reach, -27 - K.flap, -24 - reach, -18 - K.flap * 1.4 + (1 - K.back) * 5); p.lineTo(-21 - reach, -15 + (1 - K.back) * 5); p.lineTo(-19 - reach, -13 - K.flap + (1 - K.back) * 5); p.quadraticCurveTo(-13, -21, -3, -24); p.closePath(); }, { line: 0.8 });
  penPart(g, C.a, p => { p.moveTo(-4, -31); p.quadraticCurveTo(-17 - reach, -34 + K.flap, -28 - reach * 1.3, -27 + K.flap * 1.5 + (1 - K.back) * 7); p.lineTo(-25 - reach * 1.2, -23.6 + K.flap + (1 - K.back) * 7); p.lineTo(-25 - reach * 1.1, -20 + K.flap * 1.2 + (1 - K.back) * 7); p.quadraticCurveTo(-15 - reach * 0.6, -27 + K.flap * 0.6, -3, -25); p.closePath(); }, { shade: C.s, light: C.l, sx: 0, sy: 2.4, lx: 0.4, ly: 1.3, line: 0.8 });
}
function figPioHoodTail(g, P, K, L) {
  const r = 5 * K.back;
  const tx = -33 - r;
  const ty = -45 + K.flap * 1.7 + (1 - K.back) * 3;
  penPart(g, P.cloak, p => {
    p.moveTo(-12, -49);
    p.quadraticCurveTo(-20 - r * 0.4, -57 + K.flap * 0.5, -27 - r, -51 + K.flap);
    p.quadraticCurveTo(-31 - r, -48 + K.flap * 1.2, tx, ty);
    p.quadraticCurveTo(-37 - r, -56 + K.flap, -27 - r, -62 + K.flap * 0.6);
    p.quadraticCurveTo(-15, -69, 1, -60);
    p.closePath();
  }, { shade: P.shade, light: P.light, sx: 0.6, sy: 3, lx: 0.8, ly: 1.8 });
  if (L.star > 0) figStar(g, tx, ty + 1, L.starEvo ? 9.4 : 6.4 + L.star * 0.5, L.starEvo ? '#ffe75e' : '#ffd440', -Math.PI / 2 + 0.25, { shade: '#e09a24', light: '#fffbe0', sx: 1.2, sy: 1.6, lx: 0.7, ly: 1 });
  else {
    penBlob(g, P.bobble, tx, ty + 1.4, 3.7, 3.7, 0, { shade: '#e0701e', light: '#fff3c0', sx: 1.1, sy: 1.4, lx: 0.9, ly: 1.1, line: 0.7 });
    penGlow(g, tx, ty + 1.4, 9, '#ffb03e', 0.5);
  }
}
function figHoodedHead(g, P, o) {
  // 원점 = 머리 가운데. 얼굴은 오른쪽으로 치우친 후드 구멍 안에 있다
  const { blink, mood, L, round = 0 } = o;
  penPart(g, P.cloak, p => {
    p.moveTo(-14.5, 6);
    p.quadraticCurveTo(-19 - round, -5, -12.4, -13);
    p.quadraticCurveTo(-5, -19.4, 5, -17.4);
    p.quadraticCurveTo(17, -14.6, 16.6, -1.4);
    p.quadraticCurveTo(16.4, 8, 10, 12.4);
    p.quadraticCurveTo(0, 16.4, -9.4, 13);
    p.closePath();
  }, { shade: P.shade, light: P.light, sx: 2.2, sy: 3.4, lx: 1.8, ly: 2.6 });
  penBlob(g, P.inner, 4.4, 0.8, 11.2, 11, 0, { line: 0 });
  penLine(g, L && L.starEvo ? '#ffd23f' : P.light, 2.1, p => { p.ellipse(4.4, 0.8, 11.6, 11.4, 0, Math.PI * 0.86, Math.PI * 2.1); });
  penBlob(g, FIG_SKIN.base, 5.2, 2, 9.7, 9.2, 0, { shade: FIG_SKIN.shade, sx: 0.4, sy: 2, line: 0 });
  penFill(g, P.hair, p => { p.moveTo(-4.8, 2.4); p.quadraticCurveTo(-6, -9.6, 5, -10); p.quadraticCurveTo(15.4, -9.6, 15.2, 0.4); p.lineTo(12.2, -4.2); p.lineTo(9.8, -0.4); p.lineTo(6.8, -5); p.lineTo(2.6, 0.2); p.lineTo(0.2, -4.4); p.lineTo(-2.4, 2.2); p.closePath(); });
  penLine(g, P.hairLight, 1.2, p => { p.moveTo(-0.4, -6.6); p.quadraticCurveTo(4, -8.8, 9.6, -7); });
  figEyes(g, 5.6, 3.4, 1.06, { iris: P.iris, mood, blink, brow: P.hair, gap: 8.4 });
}
function figPioCloak(g, P, K, starry) {
  const s = K.back;
  penPart(g, P.cloak, p => {
    p.moveTo(-7, -30);
    p.quadraticCurveTo(-14, -20, -16.4 - s * 3.4 - K.flap * 0.5, -10.4 + K.flap * 0.4);
    p.quadraticCurveTo(-9, -5.4, -4, -8.4);
    p.quadraticCurveTo(2, -5, 7, -8);
    p.quadraticCurveTo(11, -6, 14.4 - s * 1.6, -10);
    p.quadraticCurveTo(13, -21, 8.4, -30);
    p.closePath();
  }, {
    shade: P.shade, light: P.light, sx: 3.2, sy: 2.6, lx: 1.4, ly: 1.4,
    inside: c => {
      // 금빛 단과 주름
      c.strokeStyle = P.hemShade; c.lineWidth = 4.4;
      const hem = () => { c.beginPath(); c.moveTo(-18 - s * 3.4, -10 + K.flap * 0.4); c.quadraticCurveTo(-9, -4.8, -4, -7.8); c.quadraticCurveTo(2, -4.4, 7, -7.4); c.quadraticCurveTo(11, -5.4, 16, -9.6); };
      hem(); c.stroke();
      c.strokeStyle = P.hem; c.lineWidth = 2.8; hem(); c.stroke();
      c.strokeStyle = P.shade; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-6, -24); c.quadraticCurveTo(-9, -16, -9.6 - s, -9); c.moveTo(4.4, -20); c.quadraticCurveTo(5.4, -14, 5, -10); c.stroke();
      if (starry) { for (const [x, y, r, col] of [[-9, -18, 1, '#fff'], [3, -22, 1.1, '#ffe08a'], [-4, -13.6, 0.9, '#fff'], [9, -16, 0.9, '#cfe0ff'], [-12, -13, 0.8, '#ffe08a']]) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } }
    },
  });
  // 여밈: 잎 모양 금단추
  penPart(g, P.hem, p => { p.moveTo(2, -25.4); p.quadraticCurveTo(6, -23.6, 2.4, -19.4); p.quadraticCurveTo(-1.6, -22.4, 2, -25.4); p.closePath(); }, { shade: P.hemShade, sx: 0.6, sy: 0.8, line: 0.6 });
}
function figPioStaff(g, P, K, L) {
  const k = FIG_STAFF[L.staff - 1];
  const far = 14.4 + (k - 1) * 13; // 등불이 커질수록 갈고리가 앞으로 나가 얼굴을 비운다
  penLimb(g, L.staffEvo ? '#e8b84e' : '#9a6238', 3, p => { p.moveTo(-3.6, 17); p.quadraticCurveTo(1, -8, 2.6, -25); p.quadraticCurveTo(4, -35.4, far - 3, -34.4); p.quadraticCurveTo(far + 1.4, -33.4, far, -28.4); }, { light: L.staffEvo ? '#fff0b0' : '#d09a62' });
  const lw = 10.6 * k;
  const lh = 13 * k;
  g.save();
  g.translate(far, -28);
  g.rotate(Math.sin(K.ph * (K.back ? 2 : 1) + 0.6) * (K.back ? 0.2 : 0.06));
  figLantern(g, 0, 0, lw, lh, 1, L.staffEvo);
  if (L.staffEvo) {
    for (const [s, m] of [[-1, 0.55], [1, 1]]) penPart(g, '#fff3c0', p => { const a = s * lw * 0.5; p.moveTo(a, lh * 0.4); p.quadraticCurveTo(a + s * 7 * m, lh * 0.06, a + s * 9 * m, -2.4); p.quadraticCurveTo(a + s * 7 * m, lh * 0.4, a + s * 6.4 * m, lh * 0.64); p.quadraticCurveTo(a + s * 2 * m, lh * 0.56, a, lh * 0.66); p.closePath(); }, { shade: '#e8c060', sx: 0.6, sy: 1.6, line: 0.6 });
  }
  g.restore();
  if (L.staffEvo) figStar(g, 8, -38.4, 4, '#ffd440', -Math.PI / 2, { light: '#fffbe0', lx: 0.6, ly: 0.8 });
}
export function figDrawPio(g, f, moving, pose, guard, look = '') {
  const L = figLook(look);
  const P = L.cape ? FIG_PIO_STAR : FIG_PIO;
  if (pose === 'down') return figRunnerDown(g, f, P, 'pio');
  const K = figStride(f, moving, 7.4, 5.4, 2.6);
  const blink = !moving && f === 5;
  penShadow(g, 14, 4.4, 0.42);
  const paint = () => {
    g.save();
    g.translate(0, -K.bob);
    if (L.cape) penPart(g, P.shade, p => { p.moveTo(-6, -30); p.quadraticCurveTo(-20 - K.back * 6, -24 + K.flap, -27 - K.back * 8, -7 + K.flap * 1.4); p.quadraticCurveTo(-18, -2, -6, -6); p.closePath(); }, { light: '#5a74e0', lx: 1, ly: 2, inside: c => { for (const [x, y, r, col] of [[-16, -16, 1.1, '#fff'], [-22, -9, 1, '#ffe08a'], [-12, -9, 0.9, '#fff'], [-19, -12.6, 0.7, '#cfe0ff']]) { c.fillStyle = col; c.beginPath(); c.arc(x, y + K.flap * 0.6, r, 0, TAU); c.fill(); } } });
    figPioScarfTails(g, P, K, guard);
    figPioHoodTail(g, P, K, L);
    // 뒤쪽 팔(걸으면 흔든다)
    const swing = moving ? Math.sin(K.ph) * 5 : 0;
    penLimb(g, P.shade, 5.6, p => { p.moveTo(-6.4, -27); p.quadraticCurveTo(-12.6, -23, -13.6 - swing * 0.8, -17 - Math.abs(swing) * 0.2); });
    penBlob(g, P.glove, -14 - swing * 0.9, -14.8 - Math.abs(swing) * 0.2, 3.3, 3.1, 0, { shade: P.gloveShade, sx: 1, sy: 1.1, line: 0.7 });
    g.restore();
    // 다리
    for (const [x, o, back] of [[-4.4, Math.PI, true], [4.6, 0, false]]) {
      const s = K.foot(o);
      const fx = x + s.dx;
      penLimb(g, back ? '#234a52' : '#2f6068', 5, p => { p.moveTo(x * 0.8, -13 - K.bob); p.quadraticCurveTo((x + fx) / 2 + 1.6, -9 - s.up * 0.6, fx - 0.4, -6 - s.up); });
      figBoot(g, fx, -s.up, 1, back ? { boot: P.bootShade, bootShade: '#3c2016', bootLight: P.boot } : P);
    }
    g.save();
    g.translate(0, -K.bob);
    g.rotate(K.back * 0.05);
    figPioCloak(g, P, K, L.cape);
    // 목도리 감긴 자리
    const S = guard ? { a: '#e0483e', s: '#93202c', l: '#ff9a80' } : { a: P.scarf, s: P.scarfShade, l: P.scarfLight };
    penPart(g, S.a, p => { p.moveTo(-10, -31.6); p.quadraticCurveTo(0, -35, 11.6, -31.4); p.quadraticCurveTo(13.4, -27, 9.4, -25.4); p.quadraticCurveTo(0, -22.6, -8.6, -25.8); p.quadraticCurveTo(-12.4, -28, -10, -31.6); p.closePath(); }, { shade: S.s, light: S.l, sx: 1, sy: 2.4, lx: 0.6, ly: 1.5, inside: guard ? c => { c.strokeStyle = '#ffd36a'; c.lineWidth = 1.2; c.beginPath(); for (let x = -9; x < 12; x += 4) { c.moveTo(x, -34); c.lineTo(x + 2, -23); } c.stroke(); } : null });
    g.save();
    g.translate(1.4, -42.4);
    g.rotate(K.back * 0.03 + Math.sin(K.ph) * 0.02);
    figHoodedHead(g, P, { blink, mood: 'brave', L });
    g.restore();
    if (pose === 'bust') { g.restore(); return; } // 얼굴 그림(portraitArt.js): 손물건을 뺀다
    // 지팡이와 앞팔
    g.save();
    g.translate(15.4, -18.6);
    g.rotate(K.back * 0.1 + Math.sin(K.ph) * (moving ? 0.07 : 0.015));
    figPioStaff(g, P, K, L);
    g.restore();
    penLimb(g, P.cloak, 6.2, p => { p.moveTo(7.6, -27); p.quadraticCurveTo(12.4, -25.6, 14.4, -21); }, { light: P.light });
    penBlob(g, P.glove, 15.4, -18.4, 3.8, 3.6, 0, { shade: P.gloveShade, light: '#d29a66', sx: 1.1, sy: 1.3, lx: 0.7, ly: 0.9, line: 0.7 });
    g.restore();
  };
  penFigure(g, paint, 2);
}

// ───────────── 다올: 제 키만 한 은바늘 · 등에 멘 실타래 · 어깨로 내린 은빛 땋은 머리 ─────────────
const FIG_DAOL = Object.freeze({ cloak: '#9a6cf0', light: '#e0ccff', shade: '#5a349e', inner: '#24123f', hem: '#8ff5e0', hemShade: '#3fae9e', scarf: '#5b3aa8', scarfLight: '#a98af0', scarfShade: '#371f70', hair: '#c9bce8', hairLight: '#ffffff', iris: '#8a5ae0', boot: '#4a3578', bootShade: '#2c1c4e', bootLight: '#8a70c4', glove: '#f0e8ff', gloveShade: '#a894d0', bobble: '#8ff5e0' });
function figSpool(g, x, y, s, turn) {
  // 실타래: 나무 원판 둘 사이에 빛실이 감겼다
  g.save();
  g.translate(x, y);
  g.rotate(-0.42);
  penPart(g, '#8ff5e0', p => { p.rect(-6.4 * s, -5.6 * s, 12.8 * s, 11.2 * s); }, { shade: '#3fae9e', light: '#eafff8', sx: 1, sy: 3, lx: 0.6, ly: 1.6, line: 0.7, inside: c => { c.strokeStyle = 'rgba(30,110,104,0.7)'; c.lineWidth = 0.9; c.beginPath(); for (let i = -4; i <= 4; i++) { c.moveTo(i * 1.7 * s - 1.4, -6 * s); c.lineTo(i * 1.7 * s + 1.4 + turn, 6 * s); } c.stroke(); } });
  for (const k of FIG_SIDES) penPart(g, '#e2ae5e', p => { p.ellipse(k * 7.4 * s, 0, 2.5 * s, 8.4 * s, 0, 0, TAU); p.closePath(); }, { shade: '#9a6426', light: '#ffe6ac', sx: 0.8, sy: 1.8, lx: 0.6, ly: 1.4, line: 0.7 });
  penGlow(g, 0, 0, 13 * s, '#6ff0d8', 0.32);
  g.restore();
}
function figNeedle(g, len) {
  // 원점 = 손. 위로 뾰족하고 아래쪽에 실구멍
  penPart(g, '#e6eefc', p => { p.moveTo(-0.6, 17); p.quadraticCurveTo(-3.4, 13, -2.4, 6); p.lineTo(-1.5, -len * 0.6); p.lineTo(0.4, -len); p.lineTo(2.1, -len * 0.6); p.lineTo(2.6, 6); p.quadraticCurveTo(2.6, 13, -0.6, 17); p.closePath(); }, { shade: '#8c9cc8', light: '#ffffff', sx: 1.3, sy: 0, lx: 0.8, ly: 0, line: 0.8 });
  penFill(g, '#24123f', p => { p.ellipse(0, 10.6, 0.95, 3.2, 0, 0, TAU); });
  // 끝은 네 갈래 반짝임으로: 먹선만 남아 어둡게 묻히지 않게
  penGlow(g, 0.4, -len, 9, '#bfe8ff', 0.5);
  penFill(g, '#ffffff', p => { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const r = i % 2 ? 1.3 : i % 4 ? 3.6 : 6.4; if (i) p.lineTo(0.4 + Math.sin(a) * r, -len - Math.cos(a) * r); else p.moveTo(0.4, -len - r); } p.closePath(); });
}
export function figDrawDaol(g, f, moving, pose, guard, look = '') {
  const L = figLook(look);
  const P = FIG_DAOL;
  if (pose === 'down') return figRunnerDown(g, f, P, 'daol');
  const K = figStride(f, moving, 5.8, 3.6, 2.2);
  const blink = !moving && f === 5;
  const r = K.back;
  penShadow(g, 14, 4.4, 0.42);
  const thread = p => { p.moveTo(15.8 - r * 0.6, -7.4); p.bezierCurveTo(24, -2 + K.flap, 2, -1 - K.flap, -9, -6 + K.flap); p.bezierCurveTo(-22 - r * 5, -11, -30 - r * 7, -20 + K.flap * 1.4, -17, -25); };
  const paint = () => {
    g.save();
    g.translate(0, -K.bob);
    // 뒤로 날리는 후드 띠 둘
    for (const [k, y, c] of [[1, 0, P.hemShade], [0, -5, P.hem]]) penPart(g, c, p => { const reach = 8 * r; const d = (1 - r) * 8; p.moveTo(-9, -44 + y); p.quadraticCurveTo(-22 - reach, -48 + y + K.flap * (k ? -1 : 1), -31 - reach, -38 + y + d + K.flap * 1.4); p.lineTo(-27.6 - reach, -36 + y + d + K.flap); p.lineTo(-28 - reach, -32 + y + d + K.flap); p.quadraticCurveTo(-18 - reach * 0.5, -40 + y + d * 0.5, -8, -39 + y); p.closePath(); }, { shade: k ? null : P.hemShade, sx: 0, sy: 1.8, line: 0.7 });
    figSpool(g, -14.6, -25.4, 1, Math.sin(K.ph) * 1.4);
    // 뒤쪽 팔
    const swing = moving ? Math.sin(K.ph) * 4 : 0;
    penLimb(g, P.shade, 6.2, p => { p.moveTo(-6, -27); p.quadraticCurveTo(-11, -22, -11.6 - swing * 0.7, -16.4); });
    penBlob(g, FIG_SKIN.base, -11.8 - swing * 0.8, -13.8, 2.8, 2.7, 0, { shade: FIG_SKIN.shade, sx: 0.8, sy: 1, line: 0.7 });
    g.restore();
    for (const [x, o, back] of [[-3.8, Math.PI, true], [4.4, 0, false]]) {
      const s = K.foot(o);
      figBoot(g, x + s.dx, -s.up, 0.92, back ? { boot: P.bootShade, bootShade: '#1c1034', bootLight: P.boot } : P);
    }
    g.save();
    g.translate(0, -K.bob * 0.8);
    g.rotate(r * 0.045);
    // 긴 옷: 허리가 잘록하고 아래로 넓게 퍼진다. 짠 무늬 단
    penPart(g, P.cloak, p => {
      p.moveTo(-6.4, -30);
      p.quadraticCurveTo(-8, -22, -11, -15);
      p.quadraticCurveTo(-14, -9, -17.4 - r * 3 - K.flap * 0.6, -4.4 + K.flap * 0.3);
      p.quadraticCurveTo(-9, -0.6, 0, -3);
      p.quadraticCurveTo(8, -0.6, 14.4 - r, -4.4);
      p.quadraticCurveTo(12, -14, 8, -22);
      p.quadraticCurveTo(8.4, -26, 7.6, -30);
      p.closePath();
    }, {
      shade: P.shade, light: P.light, sx: 3.4, sy: 2.2, lx: 1.4, ly: 1.4,
      inside: c => {
        const hem = d => { c.beginPath(); c.moveTo(-20 - r * 3, -5 - d + K.flap * 0.3); c.quadraticCurveTo(-9, -1.4 - d, 0, -3.8 - d); c.quadraticCurveTo(8, -1.4 - d, 17, -5 - d); };
        c.strokeStyle = P.hemShade; c.lineWidth = 4.8; hem(0.6); c.stroke();
        c.strokeStyle = P.hem; c.lineWidth = 3; hem(0.8); c.stroke();
        // 단 위 세모 무늬
        c.fillStyle = P.shade;
        for (let i = -3; i <= 3; i++) { const x = i * 4.4; c.beginPath(); c.moveTo(x - 1.5, -3); c.lineTo(x, -5.4); c.lineTo(x + 1.5, -3); c.closePath(); c.fill(); }
        c.strokeStyle = P.shade; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-5, -20); c.quadraticCurveTo(-7, -12, -10 - r, -6); c.moveTo(3.6, -18); c.quadraticCurveTo(5, -12, 5.4, -7); c.stroke();
      },
    });
    // 허리띠와 작은 등불
    penPart(g, P.scarf, p => { p.moveTo(-9.4, -19); p.quadraticCurveTo(0, -16.4, 9.2, -19.4); p.lineTo(9.8, -15.8); p.quadraticCurveTo(0, -12.6, -10.8, -15.4); p.closePath(); }, { shade: P.scarfShade, light: P.scarfLight, sx: 1, sy: 1.6, lx: 0.4, ly: 1, line: 0.7 });
    figLantern(g, -6.4, -15.4 + Math.abs(K.flap) * 0.1, 5.8, 7.4, 1, true);
    // 어깨에 두른 숄(두 겹 세모)
    penPart(g, guard ? '#e0483e' : P.scarf, p => { p.moveTo(-10.6, -31); p.quadraticCurveTo(0, -34.6, 11.6, -31); p.quadraticCurveTo(13.6, -26.4, 9, -23.4); p.lineTo(2.4, -18.4); p.lineTo(-5, -23); p.quadraticCurveTo(-13, -25.6, -10.6, -31); p.closePath(); }, { shade: guard ? '#93202c' : P.scarfShade, light: guard ? '#ff9a80' : P.scarfLight, sx: 1.4, sy: 2.4, lx: 0.8, ly: 1.4, inside: c => { c.strokeStyle = guard ? '#ffd36a' : P.hem; c.lineWidth = 1; c.beginPath(); c.moveTo(-9, -26.4); c.lineTo(2.6, -21); c.lineTo(11, -26); c.stroke(); } });
    // 머리: 둥근 후드 + 이마의 초승달 장식
    g.save();
    g.translate(1.4, -42.6);
    g.rotate(r * 0.03 + Math.sin(K.ph) * 0.02);
    figHoodedHead(g, P, { blink, mood: 'brave', L, round: 1.4 });
    // 후드 꼭대기의 부드러운 주름 끝
    penPart(g, P.cloak, p => { p.moveTo(-9, -15); p.quadraticCurveTo(-7, -23, 1, -21.6); p.quadraticCurveTo(6, -20.6, 7, -16.4); p.quadraticCurveTo(-1, -19.6, -9, -15); p.closePath(); }, { light: P.light, lx: 0.8, ly: 1.6, line: 0 });
    penPart(g, '#fff4c8', p => { p.arc(3.6, -12.4, 4.2, Math.PI * 0.1, Math.PI * 1.16); p.quadraticCurveTo(2.6, -9.6, 7.6, -11); p.closePath(); }, { shade: '#e0b860', sx: 0.6, sy: 0.9, line: 0.7 });
    g.restore();
    // 땋은 머리(왼 어깨 앞으로)
    for (let i = 0; i < 4; i++) penBlob(g, P.hair, -7.4 - i * 0.9 - r * i * 0.7, -29.6 + i * 4 + K.flap * 0.12 * i, 3.1 - i * 0.24, 2.8, 0.5, { shade: '#8b7cc0', light: P.hairLight, sx: 0.8, sy: 1.1, lx: 0.6, ly: 0.9, line: 0.6 });
    penBlob(g, P.hem, -11 - r * 2.4, -14.4 + K.flap * 0.5, 2, 2.4, 0, { shade: P.hemShade, sx: 0.6, sy: 0.8, line: 0.6 });
    if (pose === 'bust') { g.restore(); return; }
    // 바늘과 앞팔
    g.save();
    g.translate(15, -19);
    g.rotate(0.16 + r * 0.12 + Math.sin(K.ph) * (moving ? 0.06 : 0.014));
    figNeedle(g, 44);
    g.restore();
    penLimb(g, P.cloak, 6.8, p => { p.moveTo(7.4, -27.4); p.quadraticCurveTo(12.4, -26, 14, -21.6); }, { light: P.light });
    penBlob(g, FIG_SKIN.base, 15, -18.6, 3.3, 3.2, 0, { shade: FIG_SKIN.shade, sx: 0.9, sy: 1.1, line: 0.7 });
    // 빛실: 바늘귀에서 몸을 감아 실타래로
    penLine(g, 'rgba(110,240,216,0.45)', 3, thread);
    penLine(g, '#e2fff6', 1.1, thread);
    if (L.halo) {
      penLimb(g, '#eef2ff', 1.8, p => { p.ellipse(1.6, -65.4, 11.4, 3.6, 0, 0, TAU); }, { inner: 0.8 });
      penGlow(g, 1.6, -65.4, 15, '#c8d6ff', 0.4);
    }
    g.restore();
  };
  penFigure(g, paint, 2);
}
// 쓰러짐(피오 · 다올): 무릎을 꿇고 고개를 숙인다. 등불은 땅에서 깜빡인다
function figRunnerDown(g, f, P, who) {
  penShadow(g, 18, 4.8, 0.42);
  penFigure(g, () => {
    if (who === 'daol') { figSpool(g, -17, -8.4, 0.9, 0); g.save(); g.translate(22, -3.4); g.rotate(1.5); figNeedle(g, 32); g.restore(); }
    else penLimb(g, '#9a6238', 2.8, p => { p.moveTo(8, -2); p.lineTo(28, -3); });
    penPart(g, P.cloak, p => { p.moveTo(-17, -1); p.quadraticCurveTo(-16, -17, -4, -21); p.quadraticCurveTo(9, -21, 14, -1); p.quadraticCurveTo(0, 1.4, -17, -1); p.closePath(); }, { shade: P.shade, light: P.light, sx: 3, sy: 3, lx: 1.4, ly: 1.6, inside: c => { c.strokeStyle = P.hem; c.lineWidth = 2.6; c.beginPath(); c.moveTo(-18, -2); c.quadraticCurveTo(0, 0.6, 15, -2); c.stroke(); } });
    penPart(g, P.scarf, p => { p.ellipse(0, -21, 9, 3.4, 0.1, 0, TAU); p.closePath(); }, { shade: P.scarfShade, sx: 0.6, sy: 1.6, line: 0.8 });
    if (who === 'pio') { penPart(g, P.cloak, p => { p.moveTo(-9, -36); p.quadraticCurveTo(-20, -42, -25, -28); p.quadraticCurveTo(-24, -22, -22, -20); p.quadraticCurveTo(-20, -30, -9, -28); p.closePath(); }, { shade: P.shade, sx: 0.6, sy: 2 }); penBlob(g, P.bobble, -22, -18.6, 3.2, 3.2, 0, { shade: '#e0701e', sx: 1, sy: 1.2, line: 0.7 }); }
    g.save();
    g.translate(4, -29);
    g.rotate(0.3);
    g.scale(0.94, 0.94);
    figHoodedHead(g, P, { blink: true, mood: 'sad', L: null });
    g.restore();
    figLantern(g, 24, -12, 9, 11, 0.3 + (f % 2) * 0.16);
  }, 2);
}

// ───────────── 도담: 머리보다 큰 망치 · 등에 진 화덕(굴뚝에서 불티) · 두꺼운 팔과 가죽 장갑 ─────────────
const FIG_DODAM = Object.freeze({ shirt: '#5f7f9c', shirtLight: '#a9c6dc', shirtShade: '#36506a', apron: '#a86a3a', apronLight: '#dba068', apronShade: '#69391e', band: '#e2503e', bandLight: '#ff9c80', bandShade: '#96263a', hair: '#3a2420', hairLight: '#7a5038', iron: '#59627a', ironLight: '#a5b1cc', ironShade: '#323950', boot: '#5d3b2a', bootShade: '#38211a', bootLight: '#94684a', glove: '#c08248', gloveShade: '#7c4a26', iris: '#a85a22' });
export function figHammerHead(g, s, hot = 0) {
  // 원점 = 자루 끝(머리 가운데). 네모난 쇠머리 + 금테
  penPart(g, '#7d88a6', p => { p.moveTo(-13 * s, -7.4 * s); p.lineTo(-10 * s, -9 * s); p.lineTo(10 * s, -9 * s); p.lineTo(13 * s, -7.4 * s); p.lineTo(13 * s, 6.4 * s); p.lineTo(10 * s, 8 * s); p.lineTo(-10 * s, 8 * s); p.lineTo(-13 * s, 6.4 * s); p.closePath(); }, { shade: '#454e6a', light: '#d2dcf0', sx: 2.4 * s, sy: 3.4 * s, lx: 1.2 * s, ly: 2 * s });
  penPart(g, '#f0b84a', p => { p.rect(-3.6 * s, -9.6 * s, 7.2 * s, 18.2 * s); }, { shade: '#a86c1e', light: '#fff0b8', sx: 1.4 * s, sy: 1.6 * s, lx: 0.8 * s, ly: 1 * s, line: 0.8 });
  penOnly(() => { for (const k of FIG_SIDES) penLine(g, 'rgba(30,34,56,0.6)', 0.9 * s, p => { p.moveTo(k * 9.4 * s, -8.6 * s); p.lineTo(k * 9.4 * s, 7.6 * s); }); });
  if (hot > 0) penGlow(g, 0, 0, 20 * s, '#ff9a3a', hot);
}
export function figDrawHammer(g) {
  // 손에 든 망치(휘두르기용): 원점 = 손, 머리는 위
  penFigure(g, () => {
    penLimb(g, '#9a6238', 3.4, p => { p.moveTo(0, 4); p.lineTo(0, -30); }, { light: '#d09a62' });
    penLimb(g, '#5a3220', 4.2, p => { p.moveTo(0, 2); p.lineTo(0, -5); }, { inner: 0.6 });
    g.save(); g.translate(0, -34); figHammerHead(g, 1.06); g.restore();
  }, 1.9);
}
export function figDrawDodam(g, f, moving, pose, swinging, look = '') {
  const P = FIG_DODAM;
  const armor = look === 'A';
  const K = figStride(f, moving, 6.4, 4.2, 2.4);
  const blink = !moving && f === 5;
  const r = K.back;
  const down = pose === 'crouch' || pose === 'down';
  penShadow(g, 17.5, 5, 0.44);
  if (down) {
    penFigure(g, () => {
      g.save(); g.translate(22, -8); g.rotate(1.2); figHammerHead(g, 1); g.restore();
      penLimb(g, '#9a6238', 3.2, p => { p.moveTo(18, -9); p.lineTo(-2, -4); });
      penPart(g, P.shirt, p => { p.moveTo(-16, -1); p.quadraticCurveTo(-18, -20, 0, -22); p.quadraticCurveTo(17, -20, 15, -1); p.closePath(); }, { shade: P.shirtShade, light: P.shirtLight, sx: 3, sy: 3, lx: 1.4, ly: 1.8 });
      penPart(g, P.apron, p => { p.moveTo(-7, -17); p.lineTo(9, -17); p.lineTo(12, -1); p.lineTo(-10, -1); p.closePath(); }, { shade: P.apronShade, light: P.apronLight, sx: 1.6, sy: 2, lx: 1, ly: 1.2 });
      g.save(); g.translate(3, -29); g.rotate(0.24); figDodamHead(g, P, K, true, 'sad'); g.restore();
      for (const s of FIG_SIDES) penBlob(g, P.glove, s * 11 + 1, -4, 4.6, 4, 0, { shade: P.gloveShade, sx: 1.2, sy: 1.4, line: 0.8 });
    }, 2);
    return;
  }
  penFigure(g, () => {
    g.save();
    g.translate(0, -K.bob);
    g.rotate(r * 0.05);
    // 등에 진 화덕: 쇠통 + 굴뚝 + 벌건 창살
    penPart(g, P.iron, p => { p.rect(-20.4, -51 + Math.sin(K.ph) * 0.3, 5.4, 15); }, { shade: P.ironShade, light: P.ironLight, sx: 1.6, sy: 0, lx: 1, ly: 0 });
    penPart(g, P.ironLight, p => { p.rect(-21.8, -52.6, 8.2, 3); }, { shade: P.iron, sx: 1.6, sy: 0.6, line: 0.8 });
    penPart(g, P.iron, p => { p.roundRect(-24, -37, 17, 24, 4); }, { shade: P.ironShade, light: P.ironLight, sx: 2, sy: 3, lx: 1.4, ly: 2 });
    penFill(g, '#ff8a2e', p => { p.roundRect(-22, -30, 9, 9.6, 2); });
    penFill(g, '#ffe08a', p => { p.roundRect(-21, -26.4, 7, 5, 1.4); });
    penLine(g, P.ironShade, 1.3, p => { for (const x of [-19.8, -17.4, -15]) { p.moveTo(x, -31); p.lineTo(x, -19.6); } });
    penGlow(g, -17.6, -25, 13, '#ff9a3a', 0.4 + Math.sin(K.ph) * 0.06);
    // 어깨에 멘 망치
    if (!swinging && pose !== 'bust') {
      g.save();
      g.translate(-11.4, -46.4 + Math.sin(K.ph) * 0.4);
      g.rotate(-0.62);
      penLimb(g, '#9a6238', 3.8, p => { p.moveTo(0, 0); p.lineTo(0, 36); }, { light: '#d09a62' });
      g.translate(0, -6);
      figHammerHead(g, 1.34);
      g.restore();
    }
    g.restore();
    for (const [x, o, back] of [[-6.4, Math.PI, true], [6.4, 0, false]]) {
      const s = K.foot(o);
      const fx = x + s.dx;
      penLimb(g, back ? '#3a2c3c' : '#4d3c4c', 7, p => { p.moveTo(x * 0.8, -13 - K.bob); p.lineTo(fx, -7 - s.up); });
      figBoot(g, fx, -s.up, 1.24, back ? { boot: P.bootShade, bootShade: '#26140f', bootLight: P.boot } : P);
    }
    g.save();
    g.translate(0, -K.bob);
    g.rotate(r * 0.05);
    const swing = moving ? Math.sin(K.ph) * 4 : 0;
    // 뒤쪽 팔
    if (!swinging) {
      penLimb(g, P.shirtShade, 7.4, p => { p.moveTo(-10, -27); p.quadraticCurveTo(-16, -23, -16.4 - swing * 0.6, -17); });
      penBlob(g, P.glove, -16.8 - swing * 0.7, -13.4, 5, 4.6, 0, { shade: P.gloveShade, light: '#eab27a', sx: 1.4, sy: 1.6, lx: 0.9, ly: 1.1 });
    }
    // 몸통: 항아리처럼 넓다
    penPart(g, P.shirt, p => { p.moveTo(-11, -30); p.quadraticCurveTo(-16.4, -22, -14.4, -11); p.quadraticCurveTo(0, -5.6, 14.8, -11); p.quadraticCurveTo(16.6, -22, 11.6, -30); p.quadraticCurveTo(0, -34, -11, -30); p.closePath(); }, { shade: P.shirtShade, light: P.shirtLight, sx: 3.4, sy: 3, lx: 1.6, ly: 2 });
    if (armor) {
      // 불꽃 요새 갑옷: 성벽 이빨 모양 돌 가슴판 + 불꽃 문장
      penPart(g, '#9aa0b4', p => { p.moveTo(-10, -27); for (let i = 0; i < 4; i++) { const x = -10 + i * 5.6; p.lineTo(x, -30.6); p.lineTo(x + 3, -30.6); p.lineTo(x + 3, -27); p.lineTo(x + 5.6, -27); } p.lineTo(12.4, -10.6); p.quadraticCurveTo(1, -6.4, -10, -10.6); p.closePath(); }, { shade: '#5c627a', light: '#e2e6f2', sx: 2.4, sy: 2.4, lx: 1.2, ly: 1.6 });
      penLine(g, '#5c627a', 1, p => { p.moveTo(-9, -20.6); p.lineTo(11.6, -20.6); p.moveTo(-3, -26); p.lineTo(-3, -20.6); p.moveTo(5, -20.6); p.lineTo(5, -12); });
      penPart(g, '#ff8a2e', p => { p.moveTo(1, -26); p.quadraticCurveTo(6.4, -19, 4, -14); p.quadraticCurveTo(1, -11.6, -2, -14); p.quadraticCurveTo(-4.4, -19, 1, -26); p.closePath(); }, { light: '#ffe08a', lx: 1, ly: 2.6, line: 0.8 });
    } else {
      penPart(g, P.apron, p => { p.moveTo(-6.4, -28.6); p.lineTo(9.4, -28.6); p.lineTo(9, -20); p.quadraticCurveTo(13, -14, 12, -7.4); p.quadraticCurveTo(1, -3.6, -9.6, -7.4); p.quadraticCurveTo(-10.4, -14, -6.6, -20); p.closePath(); }, { shade: P.apronShade, light: P.apronLight, sx: 2.4, sy: 2.4, lx: 1.2, ly: 1.4, inside: c => { c.strokeStyle = P.apronShade; c.lineWidth = 1; c.setLineDash([2, 1.6]); c.strokeRect(-2.6, -16.6, 8.4, 6); c.setLineDash([]); } });
    }
    // 허리띠 · 쇠 버클 · 작은 등불
    penPart(g, '#4a2a1e', p => { p.moveTo(-14.6, -14.6); p.quadraticCurveTo(0, -10, 15, -14.6); p.lineTo(14.8, -11); p.quadraticCurveTo(0, -6.4, -14.6, -11); p.closePath(); }, { light: '#8a5a3c', lx: 0.4, ly: 1, line: 0.7 });
    penPart(g, '#f0b84a', p => { p.rect(-1.4, -13.4, 5.2, 5); }, { shade: '#a86c1e', sx: 1, sy: 1, line: 0.7 });
    figLantern(g, -9.6, -11 + Math.abs(K.flap) * 0.1, 6, 7.6, 1);
    // 머리
    g.save();
    g.translate(2.4, -40);
    g.rotate(r * 0.03 + Math.sin(K.ph) * 0.015);
    figDodamHead(g, P, K, blink, 'brave');
    g.restore();
    // 앞팔: 걷어 올린 소매 · 두꺼운 팔뚝 · 가죽 장갑
    if (swinging) {
      for (const [sx, hx, hy] of [[-10, 0, -27], [10.6, 6, -24]]) {
        penLimb(g, P.shirt, 7.6, p => { p.moveTo(sx, -27); p.quadraticCurveTo((sx + hx) / 2 + 4, -33, hx, hy); }, { light: P.shirtLight });
        penBlob(g, P.glove, hx, hy, 5, 4.6, 0, { shade: P.gloveShade, light: '#eab27a', sx: 1.4, sy: 1.6, lx: 0.9, ly: 1.1 });
      }
    } else {
      penLimb(g, P.shirt, 8, p => { p.moveTo(11, -27.4); p.quadraticCurveTo(16.4, -25, 16, -20); }, { light: P.shirtLight });
      penLimb(g, FIG_SKIN.base, 5.8, p => { p.moveTo(16, -20); p.lineTo(12.6, -17.4); });
      penBlob(g, P.glove, 11.4, -17.6, 5.2, 4.8, 0, { shade: P.gloveShade, light: '#eab27a', sx: 1.4, sy: 1.6, lx: 0.9, ly: 1.1 });
    }
    if (armor) penBlob(g, '#aab0c4', 11.6, -28.6, 6.6, 5.2, -0.3, { shade: '#5c627a', light: '#eef0f8', sx: 1.8, sy: 2, lx: 1, ly: 1.4 });
    g.restore();
  }, 2.1);
}
function figDodamHead(g, P, K, blink, mood) {
  // 원점 = 머리 가운데. 붉은 머리띠 · 이마 위 물안경 · 네모난 수염
  for (const [y, k] of [[-3, 1], [0.6, -1]]) penPart(g, k > 0 ? P.band : P.bandShade, p => { const reach = 6 * K.back; p.moveTo(-10.6, y - 2.4); p.quadraticCurveTo(-18 - reach, y - 5 + K.flap * k, -23 - reach, y - 0.6 + K.flap * k + (1 - K.back) * 3); p.lineTo(-20 - reach, y + 2 + K.flap * k + (1 - K.back) * 3); p.quadraticCurveTo(-15, y + 1, -10, y + 1.6); p.closePath(); }, { shade: k > 0 ? P.bandShade : null, sx: 0, sy: 1.6, line: 0.7 });
  // 머리칼(뒤 · 위로 삐죽)
  penPart(g, P.hair, p => { p.moveTo(-12.6, 4); p.quadraticCurveTo(-16, -6, -11.6, -12); p.lineTo(-9.6, -16.4); p.lineTo(-5.4, -14.6); p.lineTo(-1.6, -19.4); p.lineTo(3, -15.6); p.lineTo(8, -18.4); p.lineTo(10.4, -13); p.quadraticCurveTo(14.4, -9, 14, -2); p.lineTo(6, 2); p.closePath(); }, { light: P.hairLight, lx: 1, ly: 1.8 });
  penBlob(g, FIG_SKIN.base, 2, 1, 12.6, 11.4, 0, { shade: FIG_SKIN.shade, light: FIG_SKIN.light, sx: 1.4, sy: 2.4, lx: 0.8, ly: 1.2 });
  // 수염: 턱을 덮는 네모난 수염과 콧수염
  penPart(g, P.hair, p => { p.moveTo(-10.6, 2.4); p.quadraticCurveTo(-11, 12.6, -3.4, 16.4); p.lineTo(2, 14.6); p.lineTo(7, 16.8); p.quadraticCurveTo(14.4, 12.4, 14.6, 2.4); p.quadraticCurveTo(11.4, 6.4, 7.4, 6.2); p.quadraticCurveTo(3.6, 4.4, 0, 6.2); p.quadraticCurveTo(-6.6, 6.6, -10.6, 2.4); p.closePath(); }, { light: P.hairLight, lx: 0.8, ly: 1.4 });
  penOnly(() => { if (mood === 'sad') penLine(g, '#c06a50', 1.2, p => { p.moveTo(1.4, 10); p.quadraticCurveTo(3.6, 8.6, 5.8, 10); }); else penFill(g, '#fff4e4', p => { p.moveTo(0.4, 8.6); p.quadraticCurveTo(3.8, 12, 7.6, 8.4); p.closePath(); }); });
  figEyes(g, 3.4, 0.6, 1, { iris: P.iris, mood: blink ? 'none' : 'none', blink, gap: 9 });
  // 두꺼운 눈썹
  penLine(g, P.hair, 2.3, p => { if (mood === 'sad') { p.moveTo(-3.4, -4.2); p.lineTo(1.4, -5.4); p.moveTo(7, -5.4); p.lineTo(11.4, -4.2); } else { p.moveTo(-3.8, -5.6); p.lineTo(1.8, -4); p.moveTo(7.2, -4); p.lineTo(12, -5.6); } });
  // 머리띠
  penPart(g, P.band, p => { p.moveTo(-11.8, -5.4); p.quadraticCurveTo(1, -11.4, 13.8, -6.4); p.lineTo(14.2, -10.6); p.quadraticCurveTo(1, -16, -12, -10.4); p.closePath(); }, { shade: P.bandShade, light: P.bandLight, sx: 1, sy: 1.8, lx: 0.4, ly: 1.2, line: 0.8 });
  // 물안경
  for (const x of [-2.2, 7]) { penBlob(g, '#e2ae5e', x, -12.6, 4.3, 3.8, 0, { shade: '#8a5a20', sx: 1, sy: 1.2, line: 0.7 }); penBlob(g, '#5a7ea8', x, -12.6, 2.7, 2.4, 0, { light: '#d6ecff', lx: 0.8, ly: 1, line: 0 }); }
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
export const figIsNamed = name => Boolean(FIG_NAMED[name]);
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
    figDrawDodam(g, f, moving, pose === 'crouch' ? 'crouch' : null, false, '');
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
