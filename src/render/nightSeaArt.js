// v0.39 바다의 밤에만 나오는 것의 그림(굽는 것만. 판에 놓는 일은 seaMobFx.js · nightSeaFx.js). 재료는 pen.js.
//   청새치(2단계, 위에서 본 몸, 부리가 위) · 별복어(3단계) · 꼬마아귀(4단계, 오른쪽을 본다) · 큰 파도 한 토막(2단계, 물빛은 바다를 따른다)
import { TAU } from '../core/math.js';
import { PEN_FOE, PEN_INK, penBlob, penCurve, penDot, penFigure, penFill, penGlow, penLimb, penLine, penOnly, penPart, penSpike } from './pen.js';
import { seaMix, seaTone } from './voyageSea.js';

const NS_SIDES = Object.freeze([-1, 1]);
const nsPhase = f => (f / 8) * TAU;
const nsMix = (a, b, k) => a + (b - a) * k;
const nsRand = (i, k) => { const v = Math.sin(i * 91.7 + k * 47.3) * 31871.3; return v - Math.floor(v); };

// ───────────── 청새치 ───────────── 부리 끝 -70 ~ 꼬리 44. 창처럼 긴 부리와 돛처럼 선 등지느러미
const NS_MARLIN = Object.freeze({ body: '#2f6ad8', shade: '#1b2f84', light: '#8fd2ff', belly: '#eaf6ff', fin: '#1f3fa6', finShade: '#141f5e', sail: '#5a46d8', sailShade: '#2c1f86', sailLight: '#a99cff', bill: Object.freeze(['#8f9ac0', '#dfe7f6', '#ffffff']), eye: '#ff4a3c', halo: PEN_FOE });
export function nsMarlin(g, f = 0) {
  const P = NS_MARLIN;
  const ph = nsPhase(f);
  const sway = t => Math.sin(ph - t * 2.8) * 5.6 * t ** 1.6;
  const wide = t => (t < 0.28 ? 10.4 * Math.sin(Math.min(1, t / 0.28) * Math.PI * 0.5) ** 0.72 : nsMix(10.4, 2, ((t - 0.28) / 0.72) ** 0.95));
  const at = t => [sway(t), -34 + t * 70];
  const side = s => Array.from({ length: 12 }, (_, i) => { const t = i / 11; const [x, y] = at(t); return [x + s * wide(t), y]; });
  penFigure(g, () => {
    penSpike(g, 0, -28, -Math.PI / 2, 42, 3.1, 0, P.bill, { line: 0.7 });
    const [tx, ty] = at(1);
    g.save(); // 꼬리: 크고 가는 초승달
    g.translate(tx, ty - 3);
    g.rotate(Math.cos(ph - 2.8) * 0.3);
    penPart(g, P.fin, p => { p.moveTo(-2.4, -5); p.quadraticCurveTo(-9, 3, -23, 15); p.quadraticCurveTo(-8, 12, 0, 6); p.quadraticCurveTo(8, 12, 23, 15); p.quadraticCurveTo(9, 3, 2.4, -5); p.closePath(); }, { shade: P.finShade, light: P.light, sx: 1.4, sy: 2, lx: 1, ly: 1.2 });
    g.restore();
    for (const s of NS_SIDES) { // 낫처럼 휜 가슴지느러미
      const [x, y] = at(0.3);
      const flap = Math.sin(ph + (s > 0 ? 0 : 0.8)) * 2;
      penPart(g, P.fin, p => { p.moveTo(x + s * 7, y - 4); p.quadraticCurveTo(x + s * 19, y + 1, x + s * (26 + flap), y + 22); p.quadraticCurveTo(x + s * 15, y + 11, x + s * 7, y + 7); p.closePath(); }, { shade: P.finShade, light: P.light, sx: 1.4, sy: 2, lx: 0.9, ly: 1.3 });
    }
    penPart(g, P.body, p => penCurve(p, [[0, -37], ...side(1).slice(1), ...side(-1).slice(1).reverse()]), {
      shade: P.shade, light: P.light, sx: 3.2, sy: 1.4, lx: 2, ly: 1.2, line: 1,
      inside: c => {
        c.strokeStyle = 'rgba(150,222,255,0.85)'; // 옆구리의 밝은 줄무늬
        c.lineWidth = 2;
        for (let i = 0; i < 7; i++) { const [x, y] = at(0.3 + i * 0.085); c.beginPath(); c.moveTo(x - 12, y + 3); c.quadraticCurveTo(x - 5, y - 1, x - 2.4, y); c.moveTo(x + 12, y + 3); c.quadraticCurveTo(x + 5, y - 1, x + 2.4, y); c.stroke(); }
        c.fillStyle = P.belly;
        c.globalAlpha = 0.5;
        c.beginPath(); c.ellipse(-7.4, -12, 2, 11, 0.1, 0, TAU); c.fill();
        c.globalAlpha = 1;
      },
    });
    // 돛 모양 등지느러미: 한쪽으로 누워 부챗살이 보인다
    const [ax, ay] = at(0.16);
    const [bx, by] = at(0.66);
    const lean = 15 + Math.sin(ph) * 1.6;
    penPart(g, P.sail, p => { p.moveTo(ax, ay); p.quadraticCurveTo(ax + lean * 0.5, ay - 9, ax + lean, ay + 1); p.lineTo(ax + lean * 0.92, ay + 9); p.lineTo(bx + lean * 0.78, by - 15); p.lineTo(bx + lean * 0.5, by - 8); p.lineTo(bx, by); p.quadraticCurveTo(ax + 1, (ay + by) / 2, ax, ay); p.closePath(); }, {
      shade: P.sailShade, light: P.sailLight, sx: 1.6, sy: 2, lx: 1, ly: 1.4,
      inside: c => { c.strokeStyle = 'rgba(28,16,92,0.7)'; c.lineWidth = 1.2; for (let i = 0; i < 5; i++) { const t = 0.2 + i * 0.1; const [x, y] = at(t); c.beginPath(); c.moveTo(x, y); c.lineTo(x + lean, y - 6 + i * 2); c.stroke(); } },
    });
    for (const s of NS_SIDES) { penBlob(g, PEN_INK, s * 5.8, -24, 2.7, 3.2, 0, { line: 0.4 }); penDot(g, P.eye, s * 6, -24.4, 1.7, 2.2); }
  }, 2, 1, P.halo);
}

// ───────────── 별복어 ───────────── 떨어진 별을 삼킨 복어. 다섯 갈래 별처럼 가시가 섰고 배에서 별빛이 샌다. pose 1 = 부풀어 터지기 직전
const NS_NOVA = Object.freeze({ body: '#7d4fe0', shade: '#38208c', light: '#d3b6ff', belly: '#ffe79a', bellyHot: '#fffbe0', ray: Object.freeze(['#c27a22', '#ffd23e', '#fff7c4']), fin: '#ff8fd0', finShade: '#9a3a9c', halo: PEN_FOE });
const nsStarPath = (p, x, y, r, k, turn = 0) => { for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2 + turn; const q = i % 2 ? r * k : r; if (i) p.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else p.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } p.closePath(); };
export function nsNova(g, f = 0, pose = 0) {
  const P = NS_NOVA;
  const ph = nsPhase(f);
  const r = pose ? 24 + Math.sin(ph * 2) : 17;
  const y0 = -r * 0.86;
  penOnly(() => penGlow(g, 0, y0, r * 2.1, '#c08aff', 0.55));
  penFigure(g, () => {
    const flap = Math.sin(ph * 2) * 0.3;
    for (const s of NS_SIDES) {
      g.save();
      g.translate(s * r * 0.9, y0 + 3);
      g.rotate(s * (0.3 + flap));
      penPart(g, P.fin, p => { p.moveTo(-s * 3, -4); p.quadraticCurveTo(s * 9, -11, s * 15, -5); p.quadraticCurveTo(s * 10, 0, s * 13, 6); p.quadraticCurveTo(s * 5, 7, -s * 3, 4); p.closePath(); }, { shade: P.finShade, light: '#ffd6f0' });
      g.restore();
    }
    // 긴 가시 다섯이 별을 이루고, 사이사이 짧은 가시가 섰다
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * TAU - Math.PI / 2 + Math.sin(ph) * 0.03;
      const big = i % 3 === 0;
      penSpike(g, Math.cos(a) * r * 0.9, y0 + Math.sin(a) * r * 0.88, a, (big ? 17 : 7) * (pose ? 1.2 : 1), big ? 5 : 2.4, 0, P.ray, { line: 0.7 });
    }
    penBlob(g, P.body, 0, y0, r, r * 0.96, 0, {
      shade: P.shade, light: P.light, sx: 3.4, sy: 4.4, lx: 2.2, ly: 2.8, line: 1,
      inside: c => {
        const glow = c.createRadialGradient(0, y0 + r * 0.5, 0, 0, y0 + r * 0.5, r * 0.95);
        glow.addColorStop(0, P.bellyHot);
        glow.addColorStop(0.5, P.belly);
        glow.addColorStop(1, 'rgba(255,180,90,0)');
        c.fillStyle = glow;
        c.beginPath(); c.ellipse(0, y0 + r * 0.5, r * 0.84, r * 0.56, 0, 0, TAU); c.fill();
        c.fillStyle = 'rgba(232,214,255,0.9)';
        for (const [x, y, q] of [[-0.56, -0.56, 0.12], [0.2, -0.74, 0.1], [0.64, -0.38, 0.11], [-0.1, -0.5, 0.07]]) { c.beginPath(); nsStarPath(c, x * r, y0 + y * r, q * r * 1.5, 0.45, x); c.fill(); }
      },
    });
    for (const s of NS_SIDES) {
      penBlob(g, '#ffffff', s * r * 0.42, y0 - r * 0.1, r * 0.29, r * 0.31, 0, { line: 0.9, shade: '#c9c2ec', sx: 0.8, sy: 1 });
      penFill(g, '#3a1a7a', p => nsStarPath(p, s * r * 0.4, y0 - r * 0.07, r * 0.21, 0.5));
      penLine(g, PEN_INK, pose ? 2.4 : 1.8, p => { p.moveTo(s * r * 0.14, y0 - r * 0.34); p.lineTo(s * r * 0.72, y0 - r * 0.52); });
    }
    penPart(g, '#5c1450', p => p.ellipse(0, y0 + r * 0.34, r * (pose ? 0.14 : 0.18), r * 0.13, 0, 0, TAU), { line: 1 });
  }, 2, 1.1, P.halo);
}

// ───────────── 꼬마아귀 ───────────── 몸이 거의 입이다. 이마에 사람의 등불을 흉내 낸 초록 불. pose 1 = 입을 쩍 벌린다
const NS_LURK = Object.freeze({ body: '#2a7470', shade: '#0e2c3c', light: '#7fd8bc', belly: '#a8c9a0', fin: '#c8643e', finShade: '#6a2430', finLight: '#ffb070', mouth: '#1c0616', gum: '#a82c4c', rod: '#1b5054', bulb: '#b6ff8a', halo: PEN_FOE, bone: Object.freeze(['#b8a070', '#f4ead0', '#ffffff']) });
export function nsLurker(g, f = 0, pose = 0) {
  const P = NS_LURK;
  const ph = nsPhase(f);
  const up = Math.sin(ph) * 1.2;
  const gape = pose ? 15 : 3.4 + Math.sin(ph) * 0.8;
  const bulbX = 21 + Math.sin(ph) * 1.6;
  const bulbY = -49 + up + Math.cos(ph) * 1.2;
  penOnly(() => penGlow(g, bulbX, bulbY, 20, P.bulb, 0.8));
  penFigure(g, () => {
    g.save();
    g.translate(-20, -16 + up);
    g.rotate(Math.sin(ph) * 0.28);
    penPart(g, P.fin, p => { p.moveTo(4, -5); p.quadraticCurveTo(-8, -10, -16, -14); p.quadraticCurveTo(-12, -3, -16, 1); p.quadraticCurveTo(-11, 4, -14, 12); p.quadraticCurveTo(-5, 8, 4, 5); p.closePath(); }, { shade: P.finShade, light: P.finLight });
    g.restore();
    for (const [x, a] of [[-12, -2.2], [-3, -1.9], [6, -1.66]]) penSpike(g, x, -31 + up, a, 11, 3, 0, [P.finShade, P.fin, P.finLight], { line: 0.7 }); // 등의 가시
    penLimb(g, P.rod, 2.6, p => { p.moveTo(7, -32 + up); p.quadraticCurveTo(8, -51 + up, bulbX - 2, bulbY - 1); }, { inner: 0.6, light: P.light });
    penPart(g, P.body, p => penCurve(p, [[-23, -15 + up], [-18, -28 + up], [-4, -36 + up], [13, -34 + up], [24, -24 + up], [25, -15 + up], [14, -4 + up], [-4, 1 + up], [-17, -4 + up]]), {
      shade: P.shade, light: P.light, sx: 3, sy: 4, lx: 1.8, ly: 2.2, line: 1,
      inside: c => {
        c.fillStyle = P.belly;
        c.globalAlpha = 0.7;
        c.beginPath(); c.ellipse(0, 2 + up, 20, 7, 0, 0, TAU); c.fill();
        c.globalAlpha = 1;
        c.fillStyle = 'rgba(160,232,196,0.5)';
        for (const [x, y, r] of [[-14, -23, 2.2], [-9, -30, 1.6], [-17, -14, 1.6], [0, -32, 1.4]]) { c.beginPath(); c.arc(x, y + up, r, 0, TAU); c.fill(); }
      },
    });
    // 입: 몸을 가로지르는 긴 틈. 이가 바깥으로 삐져나온다
    penPart(g, P.mouth, p => { p.moveTo(-13, -17 + up); p.quadraticCurveTo(6, -21 + up, 26, -19 + up); p.quadraticCurveTo(28, -15 + up + gape, 18, -12 + up + gape); p.quadraticCurveTo(0, -7 + up + gape * 0.9, -13, -17 + up); p.closePath(); }, { line: 1, inside: c => { c.fillStyle = P.gum; c.beginPath(); c.ellipse(5, -11 + up + gape * 0.7, 11, 3.6, -0.08, 0, TAU); c.fill(); } });
    for (let i = 0; i < 6; i++) { const t = i / 5; penSpike(g, -8 + t * 31, -18.6 - Math.sin(t * 2.8) * 1.4 + up, Math.PI / 2 + (t - 0.5) * 0.24, i % 2 ? 9.6 : 6.4, 1.8, 0, P.bone, { line: 0.5 }); }
    for (let i = 0; i < 5; i++) { const t = i / 4; penSpike(g, -3 + t * 24, -9.8 + up + gape * (0.94 - Math.abs(t - 0.5) * 0.3) - t * 2.4, -Math.PI / 2 + 0.1, i % 2 ? 6.6 : 9.6, 1.9, 0, P.bone, { line: 0.5 }); }
    g.save(); // 가슴지느러미
    g.translate(-8, -5 + up);
    g.rotate(0.4 + Math.sin(ph) * 0.3);
    penPart(g, P.fin, p => { p.moveTo(3, -4); p.quadraticCurveTo(-7, -3, -14, 5); p.quadraticCurveTo(-8, 6, -7, 10); p.quadraticCurveTo(1, 6, 3, -4); p.closePath(); }, { shade: P.finShade, light: P.finLight });
    g.restore();
    penBlob(g, '#fff6b0', 10, -26.6 + up, 4.8, 4.8, 0, { line: 0.9, shade: '#d99a3a', sx: 0.9, sy: 1.2 });
    penDot(g, PEN_INK, 11.4, -26.2 + up, 1.5, 3.1);
    penLine(g, PEN_INK, 2.2, p => { p.moveTo(3.4, -32 + up); p.quadraticCurveTo(10, -33.4 + up, 17, -28.4 + up); });
    penBlob(g, P.bulb, bulbX, bulbY, 4.8, 5.4, 0, { line: 0.9, shade: '#4fae4a', light: '#f6ffe0', sx: 1.2, sy: 1.4 });
  }, 2, 1, P.halo);
  penDot(g, '#ffffff', bulbX - 1.4, bulbY - 1.8, 1.3, 1.7);
}

// ───────────── 큰 파도 ───────────── 옆으로 이어지는 한 토막(NS_WAVE.w). 발치가 y = 0, 물마루는 위로 NS_WAVE.up까지. 물빛은 그 바다의 것이고 앞 끝만 붉다
export const NS_WAVE = Object.freeze({ w: 96, up: 108, down: 28, frames: 4, px: 1.5 });
const nsWaves = new Map();
export function nsBreaker(tone, f = 0) {
  const n = ((f % NS_WAVE.frames) + NS_WAVE.frames) % NS_WAVE.frames;
  const key = `${tone}|${n}`;
  let canvas = nsWaves.get(key);
  if (canvas) return canvas;
  const { w, up, down, px } = NS_WAVE;
  const C = seaTone(tone);
  canvas = document.createElement('canvas');
  canvas.width = Math.round(w * px);
  canvas.height = Math.round((up + down) * px);
  const g = canvas.getContext('2d');
  g.setTransform(px, 0, 0, px, 0, up * px);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const roll = (n / NS_WAVE.frames) * TAU;
  const wave = (x, amp, k, turns = 1) => amp * Math.sin((x / w) * TAU * turns + k);
  const crest = x => -74 + wave(x, 4.4, 0.7 + roll) + wave(x, 2.2, 2.2, 2);
  const lip = x => crest(x) + 17 + wave(x, 3, 1.9 - roll, 2);
  const foot = x => wave(x, 2.6, 0.3 + roll, 2) + 2;
  const trace = (fn, from, to) => { for (let i = 0; i <= 24; i++) { const x = from + ((to - from) * i) / 24; g.lineTo(x, fn(x)); } };
  // 몸: 위는 빛이 비치고 아래는 깊다
  const body = g.createLinearGradient(0, -80, 0, 6);
  body.addColorStop(0, C.crest);
  body.addColorStop(0.22, seaMix(C.lite, C.crest, 0.5));
  body.addColorStop(0.6, seaMix(C.lite, C.crest, 0.16));
  body.addColorStop(0.9, C.mid);
  body.addColorStop(1, C.deep);
  g.fillStyle = body;
  g.beginPath(); trace(crest, -2, w + 2); trace(foot, w + 2, -2); g.closePath(); g.fill();
  // 말려 넘어오는 물살: 위에서 아래로 휘어 쏟아지는 결
  for (let i = 0; i < 13; i++) {
    const x = (i / 13) * w;
    const lean = 8 + nsRand(i, 3) * 8;
    const long = 26 + nsRand(i, 4) * 32;
    for (const ox of [-w, 0, w]) {
      const a = x + ox;
      if (a < -24 || a > w + 24) continue;
      g.globalAlpha = i % 2 ? 0.55 : 0.5;
      g.fillStyle = i % 2 ? C.foam : C.deep;
      g.beginPath(); g.moveTo(a - 1.6, lip(a) - 4); g.quadraticCurveTo(a + lean, lip(a) + long * 0.5, a + 3, lip(a) + long); g.quadraticCurveTo(a + lean - 5, lip(a) + long * 0.5, a - 5.4, lip(a) - 4); g.fill();
    }
  }
  g.globalAlpha = 1;
  // 물마루 밑의 그늘: 파도가 앞으로 말린다
  g.fillStyle = C.deep;
  g.globalAlpha = 0.55;
  g.beginPath(); trace(x => lip(x) - 5, -2, w + 2); trace(x => lip(x) + 7 + wave(x, 2, roll, 3), w + 2, -2); g.closePath(); g.fill();
  g.globalAlpha = 1;
  // 부서지는 거품: 먹선 → 그늘 → 흰 거품
  const foam = [];
  for (let i = 0; i < 22; i++) foam.push([(i / 22) * w, nsRand(i, 7) * 12, 5.4 + nsRand(i, 8) * 5.6]);
  for (const [color, grow, dy] of [['#0a1420', 2.6, 0], [C.crest, 0.8, 1.2], [C.foam, -1, -0.8]]) {
    g.fillStyle = color;
    for (const [x, y, r] of foam) for (const ox of [-w, 0, w]) { if (x + ox < -14 || x + ox > w + 14) continue; g.beginPath(); g.arc(x + ox + Math.sin(roll + x) * 1.4, crest(x) + y + dy, r + grow, 0, TAU); g.fill(); }
  }
  g.fillStyle = C.foam;
  for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(nsRand(i, 12) * w, -86 - ((nsRand(i, 13) + n / NS_WAVE.frames) % 1) * 20, 0.8 + nsRand(i, 14) * 1.9, 0, TAU); g.fill(); } // 날리는 물방울
  // 발치: 흰 물보라와 붉은 앞 끝(닿으면 다친다)
  for (const [width, color, dy] of [[11, C.foam, 1], [7.6, '#3a0616', 8], [4.6, '#ff3a42', 8], [1.6, '#ffd6ca', 7.4]]) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.globalAlpha = color === C.foam ? 0.85 : 1;
    g.beginPath(); trace(x => foot(x) + dy, -4, w + 4); g.stroke();
  }
  g.globalAlpha = 1;
  nsWaves.set(key, canvas);
  return canvas;
}
// 지난 바다의 파도는 놓아 준다
export function nsDropWaves(tone) {
  for (const [key, canvas] of nsWaves) if (!key.startsWith(`${tone}|`)) { canvas.width = canvas.height = 0; nsWaves.delete(key); }
}
