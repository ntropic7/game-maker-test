// v0.30 진화한 무기 열아홉 가지의 그림 조각(이름 · 한 줄은 core/kit.js KIT_EVOLVED, 움직임은 core/evoTools.js · evoForms.js · weapons.js).
// 오너 테스트 #9 "진화하면 좀 더 진화하는 느낌을 주면 좋겠어 지금은 단순 속성부여같아보여" → 진화하면 모양부터 다른 물건이 된다.
// 같은 조각을 판 안(toolFx · formFx · rosterFx) · 카드 그림(kitArt) · 아이콘(kitIcon)이 함께 쓴다.
// 우리 물건은 먹선 바깥에 밝은 크림색 테(EV_RIM)를 한 겹 두른다: 몹(제 색 테) · 적의 공격(빨강)과 멀리서도 갈린다.
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { eaBake, eaFlame, eaGlow, eaPut } from './emberArt.js';
import { PEN_INK, penBlob, penCurve, penDot, penFill, penFigure, penLimb, penLine, penOnly, penPart, penSpike } from './pen.js';
import { taAura, taColor, taFleck, taSwatter, taZap } from './toolArt.js';
import { vxPalette, vxSwoosh } from './vfxArt.js';

export const EV_RIM = '#fff1c2';
const evFigure = (g, draw, line = 2.4, rim = 1.7) => penFigure(g, draw, line, rim, EV_RIM);
const evColor = el => taColor(el) || '#ffd25a';
// 속성 색으로 빛나는 구슬(왕관 · 바퀴통 · 눈): 구운 그림 위에 매번 얹는다
function evGem(g, el, x, y, r, glow = 1) {
  const P = vxPalette(evColor(el));
  if (glow > 0) eaGlow(g, P[2], x, y, r * 3.4, 0.9 * glow);
  g.fillStyle = PEN_INK;
  g.beginPath(); g.arc(x, y, r + Math.max(0.8, r * 0.26), 0, TAU); g.fill();
  g.fillStyle = P[2];
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.fillStyle = P[4];
  g.beginPath(); g.arc(x - r * 0.3, y - r * 0.32, r * 0.42, 0, TAU); g.fill();
}

// ───────── 쌍파리채 ─────────
// (x, y)에서 마주친다. a = 겨눈 쪽, wide = 양옆으로 덮는 배수, k = 0(벌어졌다) ~ 1(마주쳤다)
export function evClap(g, x, y, a, r, wide, k, t, el = null, alpha = 1) {
  const px = -Math.sin(a);
  const py = Math.cos(a);
  const gap = r * wide * (1 - k) * 0.95 + r * 0.5;
  for (const side of [-1, 1]) {
    const sx = x + px * gap * side;
    const sy = y + py * gap * side;
    // 자루가 바깥을 향한다
    taSwatter(g, sx, sy, Math.atan2(-py * side, -px * side), r * 0.86, 0.55 + 0.45 * k, t, null, alpha);
  }
  if (el) taAura(g, el, x, y, r * 0.8, t, a, 5, alpha);
}
// 마주친 순간: 가운데서 양옆으로 튀는 굵은 빗살
export function evClapHit(g, x, y, a, r, k, el = null) {
  if (k >= 1) return;
  const P = vxPalette(evColor(el));
  const e = easeOutCubic(k);
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.lineCap = 'round';
  for (const [w, color] of [[7, P[1]], [4.4, P[3]], [1.8, '#ffffff']]) {
    g.strokeStyle = color;
    g.lineWidth = w * (1 - k);
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const q = (i < 5 ? 0 : Math.PI) + (((i % 5) - 2) * 0.32);
      const from = r * (0.18 + 0.72 * e);
      const to = r * (0.5 + 0.98 * e) * (i % 2 ? 0.8 : 1);
      g.moveTo(Math.cos(q) * from, Math.sin(q) * from);
      g.lineTo(Math.cos(q) * to, Math.sin(q) * to);
    }
    g.stroke();
  }
  g.restore();
}

// ───────── 먹구름 ─────────
const evCloudSprite = el => eaBake(`ev-cloud${el || ''}`, 124, 92, 2, c => {
  const P = vxPalette(evColor(el));
  // 몽글몽글한 한 덩어리: 움푹한 곳(1)만 모서리
  const body = p => penCurve(p, [[-41, 18], [-50, 6], [-41, -8], [-32, -8, 1], [-28, -22], [-13, -27], [-4, -19, 1], [3, -34], [20, -33], [25, -19, 1], [38, -20], [46, -6], [43, 1, 1], [52, 9], [45, 19], [2, 20]]);
  evFigure(c, () => {
    penPart(c, '#5d6c9e', body, {
      shade: '#333e66', light: '#b9c8ee', sx: 2, sy: 9, lx: 2.6, ly: 5, line: 0,
      inside: g => {
        g.fillStyle = '#4a5788';
        for (const [x, y, r] of [[-26, 10, 15], [4, 12, 18], [32, 11, 14]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
        g.fillStyle = '#333e66';
        g.fillRect(-60, 12, 120, 14);
      },
    });
    penOnly(() => {
      penLine(c, 'rgba(226,234,255,0.85)', 2.6, p => { p.arc(-17, -12, 9, 3.5, 4.9); p.moveTo(4.4, -24); p.arc(12, -21, 9, 3.6, 5); });
      // 배가 속성 색으로 물든다
      penLine(c, P[2], 4.4, p => { p.moveTo(-34, 16); p.lineTo(35, 16); });
      penLine(c, P[4], 1.5, p => { p.moveTo(-26, 15.4); p.lineTo(20, 15.4); });
    });
  }, 2.6, 1.6);
});
export function evCloudOne(g, x, y, s, t, seed, el = null, alpha = 1) {
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha;
  eaPut(g, evCloudSprite(el), x, y + Math.sin(t * 1.7 + seed) * 2, 124 * s, 92 * s);
  g.globalAlpha = base;
}
// 둘레를 도는 구름 떼: 가운데는 비워 주인공과 앞의 적이 보인다
export function evCloud(g, x, y, r, t, el = null, alpha = 1) {
  if (alpha <= 0.02) return;
  const P = vxPalette(evColor(el));
  g.save();
  g.globalAlpha *= alpha;
  // 구름 그늘: 어디까지 젖는지
  const shade = g.createRadialGradient(x, y, r * 0.42, x, y, r * 1.02);
  shade.addColorStop(0, 'rgba(14,20,46,0)');
  shade.addColorStop(0.72, 'rgba(14,20,46,0.34)');
  shade.addColorStop(1, 'rgba(14,20,46,0)');
  g.fillStyle = shade;
  g.beginPath(); g.arc(x, y, r * 1.02, 0, TAU); g.fill();
  // 빗줄기(구름마다 넷)
  g.lineCap = 'round';
  g.strokeStyle = P[3];
  g.lineWidth = 2;
  g.globalAlpha *= 0.7;
  g.beginPath();
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = t * 0.42 + (i / n) * TAU;
    const cx = x + Math.cos(a) * r * 0.84;
    const cy = y - 34 + Math.sin(a) * r * 0.76;
    for (let j = 0; j < 4; j++) {
      const q = (t * 2.6 + j * 0.27 + i * 0.41) % 1;
      const rx = cx + (j - 1.5) * r * 0.075;
      g.moveTo(rx - q * 5, cy + 8 + q * 34);
      g.lineTo(rx - q * 5 - 1.8, cy + 8 + q * 34 + 9);
    }
  }
  g.stroke();
  g.restore();
  for (let i = 0; i < n; i++) {
    const a = t * 0.42 + (i / n) * TAU;
    evCloudOne(g, x + Math.cos(a) * r * 0.84, y - 34 + Math.sin(a) * r * 0.76, (0.62 + 0.13 * ((i * 5) % 3)) * (r / 150), t, i, el, alpha * 0.94);
  }
}
// 적 머리 위로 떨어지는 한 줄기: 번개는 벼락, 나머지는 굵은 빗방울 다발 + 바닥에서 튄다
export function evDrop(g, x, y, r, k, el, seed = 0, t = 0) {
  if (k >= 1) return;
  const P = vxPalette(evColor(el));
  if (el === 'thunder') taZap(g, [{ x: x + 10, y: y - 150 }, { x, y: y - 4 }], k, seed + Math.floor(t * 20), 1.15);
  else {
    const fall = clamp(k / 0.3, 0, 1);
    const out = clamp((k - 0.2) / 0.5, 0, 1);
    g.save();
    g.lineCap = 'round';
    for (const [w, color] of [[8, P[1]], [5, P[2]], [2, P[4]]]) {
      g.strokeStyle = color;
      g.lineWidth = w * (1 - out * 0.8);
      g.globalAlpha = 1 - out;
      g.beginPath();
      for (const [dx, lag] of [[0, 0], [-11, 0.24], [10, 0.4]]) {
        const y1 = y - 150 * (1 - Math.min(1, fall * (1 + lag * 0.4))) - 4;
        g.moveTo(x + dx + 6, y1 - 46 * (1 - out));
        g.lineTo(x + dx, y1);
      }
      g.stroke();
    }
    g.restore();
  }
  const s = clamp((k - 0.22) / 0.78, 0, 1);
  if (s <= 0) return;
  g.save();
  g.globalAlpha = (1 - s) * 0.95;
  g.strokeStyle = P[2];
  g.lineWidth = 5 * (1 - s) + 1;
  g.beginPath();
  g.ellipse(x, y, r * (0.3 + 0.7 * easeOutCubic(s)), r * 0.5 * (0.3 + 0.7 * easeOutCubic(s)), 0, 0, TAU);
  g.stroke();
  g.restore();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI * (0.12 + i * 0.19);
    const d = r * 0.9 * easeOutCubic(s);
    taFleck(g, el, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.9 + s * s * 16, 6 * (1 - s * 0.6), t, seed + i, 1 - s);
  }
}

// ───────── 스프링클러 ─────────
const evSprinklerSprite = () => eaBake('ev-sprinkler', 60, 60, 3, c => evFigure(c, () => {
  for (let i = 0; i < 4; i++) {
    c.save();
    c.rotate((i / 4) * TAU);
    penLimb(c, '#e0a63c', 6.4, p => { p.moveTo(6, 0); p.quadraticCurveTo(16, 0, 20, 7); }, { light: '#fff0b0', inner: 0.8 });
    penPart(c, '#cfe0ee', p => p.roundRect(16.4, 5, 8, 7, 2.4), { shade: '#7c90ac', light: '#ffffff', line: 0.8 });
    c.restore();
  }
  penBlob(c, '#f0b944', 0, 0, 10.6, 10.6, 0, { shade: '#a8691c', light: '#fff3b8', sx: 3, sy: 3.6, line: 1 });
  penOnly(() => { penDot(c, '#7a4414', 0, 0, 4.2); penDot(c, '#ffe9a0', -1.3, -1.4, 1.7); });
}, 2.2, 1.5));
// 네 줄기: 도는 반대쪽으로 휘는 굵은 물줄기. a = 지금 각도, half = 줄기 하나의 반각
export function evSprinkler(g, x, y, a, arms, range, half, t, el = null, alpha = 1) {
  if (alpha <= 0.02) return;
  const P = vxPalette(taColor(el) || '#6cc8f4');
  const bend = 0.62;
  const at = (i, q, off) => {
    const ang = a + (i / arms) * TAU + bend * 0.45 - bend * q + off;
    const d = 12 + (range - 12) * q;
    return [x + Math.cos(ang) * d, y + Math.sin(ang) * d];
  };
  g.save();
  const base = g.globalAlpha * alpha;
  g.lineJoin = 'round';
  for (let i = 0; i < arms; i++) {
    const ribbon = (wide, from, to) => {
      g.beginPath();
      for (let j = 0; j <= 10; j++) {
        const q = from + (to - from) * (j / 10);
        const [px, py] = at(i, q, half * wide * (0.25 + 0.75 * q));
        if (j) g.lineTo(px, py); else g.moveTo(px, py);
      }
      for (let j = 10; j >= 0; j--) {
        const q = from + (to - from) * (j / 10);
        g.lineTo(...at(i, q, -half * wide * (0.25 + 0.75 * q)));
      }
      g.closePath();
    };
    g.globalAlpha = base * 0.3;
    g.fillStyle = P[2];
    ribbon(1, 0, 1);
    g.fill();
    g.globalAlpha = base * 0.82;
    ribbon(0.52, 0, 0.9);
    g.fillStyle = P[2];
    g.fill();
    g.globalAlpha = base;
    ribbon(0.2, 0, 0.8);
    g.fillStyle = P[4];
    g.fill();
  }
  // 줄기를 타고 나가는 방울
  for (let i = 0; i < arms * 6; i++) {
    const q = (t * 1.5 + i * 0.618) % 1;
    const [px, py] = at(i % arms, 0.12 + q * 0.92, Math.sin(i * 7.7) * half * 0.95);
    const r = (2 + q * 3.6) * clamp(range / 130, 0.42, 1);
    g.globalAlpha = base * Math.min(1, (1 - q) * 3);
    g.fillStyle = P[1];
    g.beginPath(); g.arc(px, py, r + 1, 0, TAU); g.fill();
    g.fillStyle = P[3];
    g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill();
  }
  g.restore();
  if (el) for (let i = 0; i < arms; i++) {
    const q = (t * 1.2 + i * 0.37) % 1;
    const [px, py] = at(i, 0.3 + q * 0.7, Math.sin(i * 5.1 + 1) * half * 0.6);
    taFleck(g, el, px, py, clamp(range * 0.045, 2.6, 7), t, i, alpha * (1 - q * 0.5));
  }
}
export function evSprinklerHead(g, x, y, s, a) {
  eaPut(g, evSprinklerSprite(), x, y, 60 * s, 60 * s, a);
}

// ───────── 왕팽이 ─────────
const evKingFrame = n => eaBake(`ev-king${n}`, 132, 150, 1.7, c => evFigure(c, () => {
  c.save();
  c.translate(0, 12);
  penPart(c, '#d6deee', p => { p.moveTo(-9, 40); p.lineTo(9, 40); p.lineTo(0, 60); p.closePath(); }, { shade: '#7d88a6', light: '#ffffff', line: 1.2 });
  penPart(c, '#2f9f8e', p => { p.moveTo(-48, -10); p.quadraticCurveTo(-46, 28, 0, 52); p.quadraticCurveTo(46, 28, 48, -10); p.closePath(); }, {
    shade: '#14574f', light: '#9bf2dc', sx: 13, sy: 9, lx: 3.4, ly: 4, line: 1.5,
    inside: g => {
      // 도는 금띠(칸마다 비켜 간다)
      for (let i = -2; i < 5; i++) {
        const q = -46 + (i + n / 4) * 32;
        for (const [w, color] of [[13, '#a8641c'], [9, '#ffc63e'], [3, '#fff3b4']]) penLine(g, color, w, p => { p.moveTo(q, -14); p.quadraticCurveTo(q + 14, 12, q + 24, 34); });
      }
      g.fillStyle = 'rgba(10,46,46,0.4)';
      g.beginPath(); g.moveTo(16, -14); g.quadraticCurveTo(30, 18, -6, 56); g.lineTo(60, 56); g.lineTo(60, -14); g.fill();
    },
  });
  // 테두리의 쇠 가시: 도는 것이 보인다
  for (let i = 0; i < 7; i++) {
    const q = ((i + n / 4) / 7) * 2 - 1;
    if (Math.abs(q) > 0.98) continue;
    const sx = Math.sin(q * 1.45) * 50;
    penSpike(c, sx * 0.96, -7, Math.atan2(5, sx), 13, 5.4, 0, ['#8d99b8', '#f4f7ff'], { line: 1 });
  }
  penBlob(c, '#ffcb4e', 0, -11, 49, 17.6, 0, { shade: '#c07a22', light: '#fff6c8', sx: 5, sy: 4.4, line: 1.5 });
  penBlob(c, '#38ab98', 0, -12.6, 37, 12, 0, { shade: '#1d6e66', light: '#a8f6e4', sx: 4, sy: 3, line: 1.1 });
  penOnly(() => penLine(c, '#ffe28a', 4.4, p => p.ellipse(0, -12.6, 26, 7.8, 0, n * 1.57, n * 1.57 + 3.9)));
  // 왕관
  const crown = p => {
    p.moveTo(-19, -18); p.lineTo(-23, -44); p.lineTo(-10, -32); p.lineTo(0, -52); p.lineTo(10, -32); p.lineTo(23, -44); p.lineTo(19, -18);
    p.quadraticCurveTo(0, -11, -19, -18); p.closePath();
  };
  penPart(c, '#ffc93a', crown, { shade: '#c27c1a', light: '#fff4ae', sx: 5, sy: 4, lx: 2.4, ly: 2.6, line: 1.4 });
  penOnly(() => {
    penLine(c, 'rgba(150,84,16,0.75)', 2, p => { p.moveTo(-18, -23); p.quadraticCurveTo(0, -16, 18, -23); });
    for (const [px, py, r] of [[-23, -45, 3.6], [0, -53, 4.4], [23, -45, 3.6]]) { penDot(c, PEN_INK, px, py, r + 1.3); penDot(c, '#ffffff', px, py, r); }
  });
  c.restore();
}, 3, 2.2));
export function evKing(g, x, y, r, t, seed = 0, el = null) {
  const s = r / 48;
  const P = vxPalette(evColor(el));
  eaGlow(g, P[2], x, y, r * 1.9, 0.6);
  g.save();
  g.translate(x, y + 46 * s);
  g.scale(1, 0.42);
  const a = t * 10 + seed;
  for (let i = 0; i < 3; i++) vxSwoosh(g, 0, 0, 52 * s, a + (i / 3) * TAU, a + (i / 3) * TAU + 1.6, 13 * s, P[2], 0.75);
  g.restore();
  eaPut(g, evKingFrame(Math.floor(t * 17 + seed) % 4), x, y - 10 * s, 132 * s, 150 * s, Math.sin(t * 6 + seed) * 0.09);
  if (el) {
    evGem(g, el, x + Math.sin(t * 6 + seed) * 2 * s, y - 38 * s, 5.6 * s, 0.8);
    taAura(g, el, x, y - 4 * s, r * 0.98, t, seed, 5);
  }
}

// ───────── 표창 ─────────
const evStarSprite = () => eaBake('ev-star', 128, 128, 1.8, c => evFigure(c, () => {
  for (let i = 0; i < 4; i++) {
    c.save();
    c.rotate((i / 4) * TAU);
    penPart(c, '#c8d3ea', p => { p.moveTo(-13, -8); p.quadraticCurveTo(-16, -34, 6, -57); p.quadraticCurveTo(5, -34, 17, -14); p.quadraticCurveTo(8, 0, -13, -8); p.closePath(); }, {
      shade: '#75839f', light: '#ffffff', sx: 6, sy: 1.6, lx: 1.8, ly: 0.4, line: 1.2,
      inside: g => { g.fillStyle = '#ffc63e'; g.beginPath(); g.moveTo(-16, -6); g.lineTo(18, -16); g.lineTo(14, -6); g.lineTo(-12, 4); g.fill(); },
    });
    penOnly(() => penLine(c, 'rgba(70,82,110,0.7)', 1.6, p => { p.moveTo(-4, -16); p.quadraticCurveTo(-5, -34, 3, -48); }));
    c.restore();
  }
  penBlob(c, '#ffcb4a', 0, 0, 13.4, 13.4, 0, { shade: '#b9731c', light: '#fff4b8', sx: 3.4, sy: 4, line: 1.3 });
  penOnly(() => { penDot(c, PEN_INK, 0, 0, 6.2); });
}, 2.8, 2));
export function evStar(g, x, y, r, t, seed = 0, el = null, stay = 0) {
  const a = t * (stay ? 21 : 15) + seed;
  const P = vxPalette(evColor(el));
  eaGlow(g, P[2], x, y, r * 1.8, 0.55 + 0.25 * stay);
  for (let i = 0; i < 4; i++) vxSwoosh(g, x, y, r * (1.08 + 0.12 * stay), a + (i / 4) * TAU - 1.25, a + (i / 4) * TAU - 0.12, r * 0.42, P[2], 0.7);
  eaPut(g, evStarSprite(), x, y, r * 2.28, r * 2.28, a);
  if (el) {
    evGem(g, el, x, y, r * 0.13, 0.7);
    taAura(g, el, x, y, r * 0.95, t, seed, 4);
  }
}

// ───────── 수레바퀴 ─────────
const evWheelSprite = () => eaBake('ev-wheel', 132, 132, 1.8, c => evFigure(c, () => {
  const ring = (r0, r1) => p => { p.arc(0, 0, r1, 0, TAU); p.closePath(); p.moveTo(r0, 0); p.arc(0, 0, r0, 0, TAU, true); p.closePath(); };
  for (let i = 0; i < 8; i++) {
    c.save();
    c.rotate((i / 8) * TAU);
    penPart(c, '#c98544', p => { p.moveTo(-4.4, -10); p.lineTo(-3.4, -42); p.lineTo(3.4, -42); p.lineTo(4.4, -10); p.closePath(); }, { shade: '#7e4724', light: '#ffd6a0', sx: 2.6, sy: 0, lx: 1.2, ly: 0, line: 1.1 });
    c.restore();
  }
  penPart(c, '#b9713a', ring(39, 52), { shade: '#6f3d20', light: '#f6c088', sx: 3, sy: 3.4, lx: 1.8, ly: 2, line: 1.2 });
  penPart(c, '#cfd8ea', ring(51, 58), { shade: '#7a86a2', light: '#ffffff', sx: 2.4, sy: 2.8, lx: 1.4, ly: 1.6, line: 1 });
  penOnly(() => { for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; penDot(c, i % 2 ? '#5a6480' : '#5b2f18', Math.cos(a) * (i % 2 ? 54.6 : 45.4), Math.sin(a) * (i % 2 ? 54.6 : 45.4), 1.9); } });
  penBlob(c, '#ffcb4a', 0, 0, 14, 14, 0, { shade: '#b9731c', light: '#fff4b8', sx: 3.6, sy: 4.2, line: 1.4 });
  penBlob(c, '#e29a2c', 0, 0, 7.4, 7.4, 0, { shade: '#9a5a14', light: '#ffe79a', line: 1 });
}, 2.8, 2));
export function evWheel(g, x, y, r, t, dx, el = null, alpha = 1) {
  const P = vxPalette(evColor(el));
  const dir = dx < 0 ? -1 : 1;
  g.save();
  g.globalAlpha *= alpha;
  eaGlow(g, P[2], x, y, r * 1.6, 0.5);
  g.translate(x, y);
  g.rotate(clamp(dx * 0.22, -0.24, 0.24));
  g.scale(0.84, 1);
  g.rotate(t * 6.4 * dir);
  g.drawImage(evWheelSprite(), -r * 1.15, -r * 1.15, r * 2.3, r * 2.3);
  g.restore();
  if (el) {
    evGem(g, el, x, y, r * 0.12, 0.6 * alpha);
    for (let i = 0; i < 5; i++) {
      const q = t * 6.4 * dir + (i / 5) * TAU;
      taFleck(g, el, x + Math.cos(q) * r * 0.84, y + Math.sin(q) * r, clamp(r * 0.2, 4, 10), t, i, 0.95 * alpha);
    }
  }
}

// ───────── 쌍철퇴 ─────────
const evMaceSpikes = () => eaBake('ev-mace-spikes', 100, 100, 2.4, c => evFigure(c, () => {
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; penSpike(c, Math.cos(a) * 20, Math.sin(a) * 20, a, i % 2 ? 19 : 25, 7.4, 0, ['#c98a2a', '#ffd86a', '#fffbe0'], { line: 1 }); }
}, 2.6, 1.8));
const evMaceBall = () => eaBake('ev-mace', 100, 100, 2.4, c => penFigure(c, () => {
  penBlob(c, '#5c6788', 0, 0, 27, 27, 0, { shade: '#2f3650', light: '#b4c1e0', sx: 8, sy: 9, lx: 4.4, ly: 5, line: 0 });
  penOnly(() => {
    for (const [w, color] of [[10, PEN_INK], [7, '#d99426'], [3.4, '#ffdf7c']]) penLine(c, color, w, p => p.ellipse(0, 1, 25.6, 8.4, -0.42, 0.06, Math.PI - 0.06));
    penDot(c, '#f8fbff', -11, -12.6, 6, 3.6, -0.7);
  });
}, 2.4));
export function evMace(g, x, y, r, a, t, el = null) {
  const P = vxPalette(evColor(el));
  eaGlow(g, P[2], x, y, r * 2, 0.55);
  const s = r * 2.86;
  eaPut(g, evMaceSpikes(), x, y, s, s, a);
  eaPut(g, evMaceBall(), x, y, s, s);
  if (el) {
    evGem(g, el, x + r * 0.06, y + r * 0.42, r * 0.17, 0.6);
    taAura(g, el, x, y, r, t, a, 4);
  }
}
// 휘두르는 자리에 남는 바람 자국(둘이 마주 돈다)
export function evMaceTrail(g, x, y, reach, spin, r, el = null, alpha = 1) {
  const color = vxPalette(evColor(el))[2];
  for (const off of [0, Math.PI]) vxSwoosh(g, x, y, reach + r * 0.7, spin + off - 1.35, spin + off - 0.12, r * 1.5, color, 0.55 * alpha);
}

// ───────── 범종 ─────────
const evBellSprite = () => eaBake('ev-bell', 96, 116, 2.4, c => evFigure(c, () => {
  penLimb(c, '#8a93ae', 6, p => { p.moveTo(-9, -38); p.bezierCurveTo(-12, -56, 12, -56, 9, -38); }, { light: '#eef2ff', inner: 1 });
  const body = p => { p.moveTo(-20, -36); p.quadraticCurveTo(0, -46, 20, -36); p.bezierCurveTo(31, -26, 32, 6, 36, 32); p.quadraticCurveTo(0, 46, -36, 32); p.bezierCurveTo(-32, 6, -31, -26, -20, -36); p.closePath(); };
  penPart(c, '#4f9c86', body, {
    shade: '#1f5a54', light: '#b8f0d4', sx: 12, sy: 4, lx: 4, ly: 4, line: 1.3,
    inside: g => {
      for (const [y, w] of [[-24, 7], [25, 10]]) for (const [grow, color] of [[3, '#7a4a14'], [0, '#eab03c'], [-w * 0.6, '#fff0a8']]) penLine(g, color, w + grow, p => { p.moveTo(-40, y); p.quadraticCurveTo(0, y + 11, 40, y); });
      g.fillStyle = 'rgba(12,48,50,0.34)';
      g.beginPath(); g.moveTo(13, -46); g.quadraticCurveTo(22, 0, 14, 50); g.lineTo(46, 50); g.lineTo(46, -46); g.fill();
    },
  });
  penOnly(() => {
    for (const px of [-19, -6.4, 6.4, 19]) for (const py of [-10, 0]) { const y = py + (1 - (px / 22) ** 2) * 5; penDot(c, '#1d4a44', px, y + 0.8, 3); penDot(c, '#bdf2da', px, y, 2.3); }
  });
  penBlob(c, '#dca032', 0, 40, 7, 6.4, 0, { shade: '#8f5a14', light: '#fff0a8', line: 1 });
}, 2.6, 1.8));
export function evBell(g, x, y, s, hit, t, el = null) {
  const P = vxPalette(evColor(el));
  if (hit > 0.02) eaGlow(g, P[2], x, y, 74 * s, 0.95 * hit);
  const swing = Math.sin(hit * 16) * 0.26 * hit;
  g.save();
  g.translate(x, y - 46 * s);
  g.rotate(swing);
  g.drawImage(evBellSprite(), -48 * s * (1 + 0.07 * hit), -12 * s, 96 * s * (1 + 0.07 * hit), 116 * s);
  if (el) evGem(g, el, 0, 52 * s, 6.4 * s, 0.5 + 0.5 * hit);
  g.restore();
  if (el) for (let i = 0; i < 3; i++) taFleck(g, el, x + Math.cos(t * 2.4 + i * 2.1) * 40 * s, y + Math.sin(t * 2.4 + i * 2.1) * 30 * s, 6.4 * s + 1, t, i, 0.9);
}

// ───────── 여왕벌 ─────────
const evQueenSprite = up => eaBake(`ev-queen${up}`, 124, 116, 2.4, c => evFigure(c, () => {
  const wing = (rot, len, dx) => {
    c.save();
    c.translate(dx, -10);
    c.rotate(rot);
    penBlob(c, '#d8f2ff', 0, -len * 0.55, 9.4, len * 0.62, 0, { shade: '#8fc0e2', light: '#ffffff', sx: 3, sy: 2, line: 1 });
    c.restore();
  };
  wing(up ? 0.55 : 1.2, 30, 5);
  // 배: 뒤로 갈수록 뾰족하다
  penPart(c, '#f4dca0', p => { p.moveTo(-37, 2); p.lineTo(-53, 7.6); p.lineTo(-36, 12); p.closePath(); }, { shade: '#b08a4a', line: 1 });
  penPart(c, '#ffbf2e', p => { p.moveTo(4, -9); p.bezierCurveTo(-14, -17, -34, -10, -41, 6); p.bezierCurveTo(-34, 21, -12, 24, 4, 17); p.closePath(); }, {
    shade: '#c0721a', light: '#fff0a0', sx: 3, sy: 6, lx: 2, ly: 2.6, line: 1.2,
    inside: g => { for (const px of [-31, -18, -5]) { g.fillStyle = '#2a1626'; g.beginPath(); g.ellipse(px, 4, 4, 21, 0.1, 0, TAU); g.fill(); } },
  });
  penBlob(c, '#ffd76a', 9, 3, 13, 12, 0, { shade: '#c88628', light: '#fff6c4', sx: 3, sy: 3.4, line: 1.1 }); // 목털
  penBlob(c, '#ffc63c', 25, 0, 13.4, 12.4, 0, { shade: '#c87e1e', light: '#fff2a8', sx: 3, sy: 3.4, line: 1.2 });
  wing(up ? -0.5 : -1.15, 32, 1);
  penLimb(c, '#2a1626', 2.4, p => { p.moveTo(30, -11); p.quadraticCurveTo(38, -19, 45, -16); }, { inner: 0 });
  penPart(c, '#ffd23f', p => { p.moveTo(14, -10); p.lineTo(12, -25); p.lineTo(20, -18); p.lineTo(25, -29); p.lineTo(30, -18); p.lineTo(37, -23); p.lineTo(33, -9); p.quadraticCurveTo(24, -13, 14, -10); p.closePath(); }, { shade: '#c4801c', light: '#fffbc8', sx: 2.4, sy: 2.4, line: 1.1 });
  penOnly(() => {
    penDot(c, '#ffffff', 30, 0.6, 5, 6); penDot(c, '#1a0f22', 31.6, 1.4, 3, 4); penDot(c, '#ffffff', 30.6, -0.4, 1.2);
    penLine(c, '#1a0f22', 2, p => { p.moveTo(23.4, -7.6); p.lineTo(34, -5); });
    penLine(c, '#1a0f22', 1.6, p => { p.moveTo(31, 8.4); p.quadraticCurveTo(34, 10, 36.6, 7.4); });
  });
}, 2.4, 1.8));
export function evQueen(g, x, y, s, a, t, el = null, dash = 0) {
  const P = vxPalette(evColor(el));
  const flip = Math.cos(a) < 0;
  eaGlow(g, P[2], x, y, 44 * s, 0.6 + 0.3 * dash);
  if (el) taAura(g, el, x, y, 27 * s, t, 0, 4);
  g.save();
  g.translate(x, y + Math.sin(t * 8) * 1.6 * (1 - dash));
  g.rotate(dash ? (flip ? a + Math.PI : a) * 0.85 : 0);
  if (flip) g.scale(-1, 1);
  const long = 1 + 0.14 * dash;
  g.drawImage(evQueenSprite(Math.floor(t * 28) % 2), -62 * s * long, -58 * s / long, 124 * s * long, 116 * s / long);
  g.restore();
}
// 지나간 자리: 끝이 가늘어지는 굵은 띠(점 목록, 오래된 것부터)
export function evTrail(g, pts, width, el, alpha = 1) {
  if (pts.length < 3) return;
  const P = vxPalette(evColor(el));
  g.save();
  for (const [w, color, q] of [[1, P[1], 0.42], [0.7, P[2], 0.8], [0.26, P[4], 0.95]]) {
    g.globalAlpha = alpha * q;
    g.fillStyle = color;
    g.beginPath();
    for (let side = 0; side < 2; side++) {
      for (let j = 0; j < pts.length; j++) {
        const i = side ? pts.length - 1 - j : j;
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[Math.min(pts.length - 1, i + 1)];
        const d = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
        const half = (i / (pts.length - 1)) * width * w * (side ? -1 : 1);
        const px = pts[i].x - ((p1.y - p0.y) / d) * half;
        const py = pts[i].y + ((p1.x - p0.x) / d) * half;
        if (!side && !j) g.moveTo(px, py); else g.lineTo(px, py);
      }
    }
    g.closePath();
    g.fill();
  }
  g.restore();
}

// ───────── 지뢰밭 ─────────
const evMineSprite = () => eaBake('ev-mine', 60, 50, 3, c => evFigure(c, () => {
  for (let i = 0; i < 5; i++) { const a = Math.PI * (0.06 + i * 0.22); penPart(c, '#e0a236', p => p.roundRect(Math.cos(a) * 21 - 3, 7 + Math.sin(a) * 11 - 2.4, 6, 7, 2), { shade: '#8d5816', line: 0.8 }); }
  penBlob(c, '#39425e', 0, 6, 23, 13.4, 0, { shade: '#20263c', light: '#66728f', sx: 2.6, sy: 3.4, line: 1 });
  penBlob(c, '#7f8db2', 0, 0, 23, 13.4, 0, { shade: '#4c587c', light: '#dbe4f8', sx: 4, sy: 3.4, lx: 2, ly: 2, line: 1.1 });
  penOnly(() => { for (const [w, color] of [[4.4, '#8d5816'], [2.8, '#ffcf52']]) penLine(c, color, w, p => p.ellipse(0, 0, 17.4, 9.4, 0, 0, TAU)); });
  penBlob(c, '#3c4766', 0, -4, 10, 8, 0, { shade: '#232a42', light: '#8c9abd', sx: 2, sy: 2.4, line: 1.1 });
}, 2.3, 1.5));
export function evMine(g, x, y, t, armed, seed = 0, el = null, s = 1, lit = 0) {
  const blink = armed ? 0.5 + 0.5 * Math.sin(t * 7 + seed) : 0;
  eaGlow(g, evColor(el), x, y, 30 * s, 0.4 + 0.5 * lit);
  eaPut(g, evMineSprite(), x, y, 46 * s, 38 * s);
  evGem(g, el, x, y - 4.4 * s, 3.5 * s, armed ? 0.35 + 0.65 * Math.max(blink, lit) : 0);
  if (el) taFleck(g, el, x, y - 16 * s, 5 * s, t, seed, 0.9);
}
// 지뢰와 지뢰를 잇는 도화선: 불꽃 점이 흐른다
export function evFuse(g, x0, y0, x1, y1, t, el = null, lit = 0) {
  const P = vxPalette(evColor(el));
  const mx = (x0 + x1) / 2 + (y1 - y0) * 0.12;
  const my = (y0 + y1) / 2 - (x1 - x0) * 0.12;
  g.save();
  g.lineCap = 'round';
  for (const [w, color, a] of [[4, '#1a1222', 0.5], [2, lit ? P[4] : '#e8c890', 0.9]]) {
    g.globalAlpha = a;
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(mx, my, x1, y1);
    g.stroke();
  }
  g.restore();
  const k = (t * 0.9 + x0 * 0.013) % 1;
  const q = 1 - k;
  taFleck(g, el, q * q * x0 + 2 * q * k * mx + k * k * x1, q * q * y0 + 2 * q * k * my + k * k * y1, 4, t, x0, 0.9);
}

// ───────── 도깨비불 ─────────
const evWispFrame = (el, n) => eaBake(`ev-wisp${el || ''}${n}`, 56, 80, 2.6, c => {
  const P = vxPalette(evColor(el));
  const sway = [0, 3.4, -3][n];
  // 가운데 높은 혀 하나, 양옆에 짧은 혀 둘
  const flame = (k, up) => p => penCurve(p, [
    [0, 24 * k], [-15 * k, 17 * k], [-19 * k, 2 * k], [-21 * k - sway * 0.5, -17 * k * up, 1], [-11 * k, -10 * k * up], [-7 * k, -21 * k * up], [sway * 1.5 + 2 * k, -38 * k * up, 1],
    [8 * k, -20 * k * up], [11 * k, -13 * k * up], [21 * k + sway * 0.6, -24 * k * up, 1], [19 * k, 0], [14 * k, 18 * k],
  ]);
  evFigure(c, () => {
    penPart(c, P[2], flame(1, 1), { shade: P[1], light: P[3], sx: 5, sy: 5, lx: 2.6, ly: 2.4, line: 0 });
    penOnly(() => {
      penFill(c, P[3], flame(0.66, 0.8));
      penFill(c, P[4], p => penCurve(p, [[0, 17], [-9, 10], [-8, 1], [0, -8], [8, 1], [9, 10]]));
      // 얼굴
      for (const px of [-5.4, 5.4]) { penDot(c, '#241428', px, 5, 3, 4.2); penDot(c, '#ffffff', px - 0.9, 3.4, 1.1); }
      penLine(c, '#241428', 1.9, p => { p.moveTo(-3.6, 11.4); p.quadraticCurveTo(0, 15, 3.6, 11.4); });
    });
  }, 2.2, 1.5);
});
export function evWisp(g, x, y, r, vx, vy, t, seed = 0, el = null) {
  const P = vxPalette(evColor(el));
  const s = r / 17;
  const v = Math.hypot(vx, vy) || 1;
  eaGlow(g, P[2], x, y, r * 2.8, 0.9);
  // 꼬리: 온 길 쪽으로 작아지는 불 셋
  for (let i = 3; i >= 1; i--) {
    g.fillStyle = i === 1 ? P[2] : P[1];
    g.globalAlpha *= 0.8;
    g.beginPath();
    g.arc(x - (vx / v) * r * (0.75 * i + 0.2), y - (vy / v) * r * (0.75 * i + 0.2) - Math.sin(t * 12 + i + seed) * 1.6, r * (0.62 - i * 0.13), 0, TAU);
    g.fill();
    g.globalAlpha /= 0.8;
  }
  eaPut(g, evWispFrame(el, Math.floor(t * 11 + seed) % 3), x, y - 4 * s, 56 * s, 80 * s, clamp(-vx / v, -1, 1) * 0.35);
  if (el) taFleck(g, el, x - (vx / v) * r * 2.4, y - (vy / v) * r * 2.4, r * 0.55, t, seed);
}

// ───────── 풍등 ─────────
const evLanternSprite = el => eaBake(`ev-lantern${el || ''}`, 64, 80, 2.6, c => {
  const P = vxPalette(evColor(el));
  evFigure(c, () => {
    const bag = p => { p.moveTo(-13, 22); p.bezierCurveTo(-17, 8, -26, -2, -22, -18); p.quadraticCurveTo(-16, -33, 0, -33); p.quadraticCurveTo(16, -33, 22, -18); p.bezierCurveTo(26, -2, 17, 8, 13, 22); p.closePath(); };
    penPart(c, P[3], bag, {
      shade: P[2], light: P[4], sx: 7, sy: 5, lx: 3, ly: 3, line: 1.2, ink: P[1],
      inside: g => {
        const heat = g.createRadialGradient(0, 14, 2, 0, 8, 30);
        heat.addColorStop(0, '#fffef0');
        heat.addColorStop(0.45, `${P[3]}cc`);
        heat.addColorStop(1, `${P[2]}00`);
        g.fillStyle = heat;
        g.fillRect(-40, -40, 80, 80);
        penLine(g, `${P[1]}aa`, 1.7, p => { for (const q of [-1, 1]) { p.moveTo(q * 5, 22); p.bezierCurveTo(q * 7, 6, q * 11, -6, q * 7, -32); } });
      },
    });
    penPart(c, '#c98a44', p => p.roundRect(-14.4, 20, 28.8, 5.4, 2), { shade: '#7e4c22', light: '#ffdca0', sx: 2, sy: 1.6, line: 1 });
    penOnly(() => { penDot(c, '#ffb638', 0, 28.4, 4.4, 5); penDot(c, '#fffbe0', 0, 29, 2, 2.6); });
  }, 2.2, 1.4);
});
export function evLantern(g, x, y, r, t, seed = 0, el = null, alpha = 1) {
  if (alpha <= 0.02) return;
  const s = r / 19;
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha;
  eaGlow(g, evColor(el), x, y, r * 2.1, 0.85);
  eaPut(g, evLanternSprite(el), x, y - 2 * s, 64 * s * 0.8, 80 * s * 0.8, Math.sin(t * 2.4 + seed) * 0.12);
  g.globalAlpha = base;
  if (el && seed % 2 === 0) taFleck(g, el, x, y + r * 1.1, r * 0.34, t, seed, alpha);
}

// ───────── 유성우 ─────────
const evRockSprite = () => eaBake('ev-rock', 60, 60, 2.4, c => evFigure(c, () => {
  penPart(c, '#a5735c', p => penCurve(p, [[-18, 3], [-13, -14], [2, -19, 1], [16, -12], [20, 4, 1], [10, 18], [-8, 18, 1]]), { shade: '#5a3638', light: '#ffcf9c', sx: 7, sy: 7, lx: 3, ly: 3.4, line: 1 });
  penOnly(() => { for (const [px, py, r] of [[-5, -4, 4.4], [8, 4, 3.4], [-3, 10, 2.6]]) { penDot(c, '#4a2a30', px, py, r); penDot(c, '#c98f70', px + 0.8, py + 1.2, r * 0.62); } });
}, 2.2, 1.6));
// 오른쪽 위에서 비스듬히 떨어진다. k = 0~1(1 = 땅), far = 떨어지는 길이 배율(카드 그림은 짧게)
export function evRock(g, x, y, r, k, t, seed = 0, el = null, far = 1) {
  if (k <= 0 || k >= 1) return;
  const P = vxPalette(el ? taColor(el) : '#ff9a3c');
  const q = 1 - k * k;
  const px = x + q * 150 * far;
  const py = y - q * 330 * far;
  const s = r * (0.75 + 0.25 * k);
  const ux = 0.414;
  const uy = -0.91;
  g.save();
  g.lineCap = 'round';
  for (const [w, len, color, a] of [[1.5, 5.4, P[1], 0.55], [1.05, 4.4, P[2], 0.9], [0.45, 3, P[4], 0.95]]) {
    g.globalAlpha = a * Math.min(1, k * 5);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(px - uy * s * w * 0.62, py + ux * s * w * 0.62);
    g.quadraticCurveTo(px + ux * s * len * 0.5 + uy * s * 0.2, py + uy * s * len * 0.5, px + ux * s * len, py + uy * s * len);
    g.quadraticCurveTo(px + ux * s * len * 0.5 - uy * s * 0.2, py + uy * s * len * 0.5, px + uy * s * w * 0.62, py - ux * s * w * 0.62);
    g.closePath();
    g.fill();
  }
  g.restore();
  eaGlow(g, P[2], px, py, s * 2.2, 0.8);
  eaPut(g, evRockSprite(), px, py, s * 2.3, s * 2.3, t * 5 + seed);
  if (el) taFleck(g, el, px + ux * s * 3.2, py + uy * s * 3.2, s * 0.6, t, seed);
}

// ───────── 광선 ─────────
const evRaySprite = el => eaBake(`ev-ray${el || ''}`, 256, 72, 1.5, c => {
  const P = vxPalette(taColor(el) || 'gold');
  const beam = (half0, half1, color, alpha) => {
    const grad = c.createLinearGradient(-128, 0, 128, 0);
    grad.addColorStop(0, color);
    grad.addColorStop(0.78, color);
    grad.addColorStop(1, `${color}00`);
    c.globalAlpha = alpha;
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(-128, -half0); c.lineTo(128, -half1); c.lineTo(128, half1); c.lineTo(-128, half0); c.closePath();
    c.fill();
  };
  beam(9, 34, P[1], 0.3);
  beam(7, 26, P[2], 0.55);
  beam(5, 17, P[3], 0.85);
  beam(2.6, 8, '#ffffff', 0.95);
  c.globalAlpha = 1;
});
// 앞뒤 두 줄기. a = 지금 각도
export function evBeams(g, x, y, a, length, width, t, el = null, alpha = 1, from = 14) {
  if (alpha <= 0.02) return;
  const ray = evRaySprite(el);
  for (const side of [0, Math.PI]) {
    g.save();
    g.globalAlpha *= alpha * (0.92 + 0.08 * Math.sin(t * 30));
    g.translate(x, y);
    g.rotate(a + side);
    g.drawImage(ray, from, -width * 0.82, length * 1.08 - from, width * 1.64);
    g.restore();
    for (let i = 0; i < 4; i++) {
      const q = (t * 1.7 + i * 0.26) % 1;
      const d = from + q * (length - from);
      const off = Math.sin(i * 4.1 + t * 6) * width * 0.34 * (0.4 + q * 0.6);
      const px = x + Math.cos(a + side) * d - Math.sin(a + side) * off;
      const py = y + Math.sin(a + side) * d + Math.cos(a + side) * off;
      if (el) taFleck(g, el, px, py, clamp(width * (0.1 + 0.07 * q), 2, 9), t, i, alpha * (1 - q * 0.4));
    }
  }
}

// ───────── 가시덩굴 ─────────
const evThorn = () => eaBake('ev-thorn', 26, 26, 4, c => penFigure(c, () => penSpike(c, -11, 0, 0, 22, 4.6, -2.6, ['#4f9438', '#a8dc6a', '#fbffe2'], { line: 0 }), 1.5));
const evLeaf = () => eaBake('ev-leaf', 34, 26, 4, c => penFigure(c, () => {
  penPart(c, '#63b04a', p => { p.moveTo(-13, 0); p.quadraticCurveTo(-2, -11, 14, -1); p.quadraticCurveTo(-1, 10, -13, 0); p.closePath(); }, { shade: '#2f6b30', light: '#c4f08a', sx: 1.6, sy: 3, line: 0.8 });
  penOnly(() => penLine(c, 'rgba(30,72,30,0.7)', 1.1, p => { p.moveTo(-11, 0); p.lineTo(9, -0.6); }));
}, 1.5));
// pts = 실의 점들(오래된 것부터 { x, y }). 굵은 덩굴 + 가시 + 잎, 속성 조각이 흐른다
export function evVine(g, pts, width, t, el = null, alpha = 1) {
  if (pts.length < 2) return;
  const P = vxPalette(evColor(el));
  g.save();
  g.globalAlpha *= alpha;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const path = (wave, phase) => {
    g.beginPath();
    let run = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[Math.min(pts.length - 1, i + 1)];
      const o = pts[Math.max(0, i - 1)];
      const d = Math.hypot(q.x - o.x, q.y - o.y) || 1;
      if (i) run += Math.hypot(p.x - o.x, p.y - o.y);
      const off = Math.sin(run * 0.11 + phase) * wave;
      const px = p.x - ((q.y - o.y) / d) * off;
      const py = p.y + ((q.x - o.x) / d) * off;
      if (i) g.lineTo(px, py); else g.moveTo(px, py);
    }
  };
  // 두 줄기가 꼬인다
  path(width * 0.26, 0);
  for (const [w, color] of [[width * 1.05 + 3.4, 'rgba(255,241,194,0.55)'], [width * 1.05, '#14261a']]) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.stroke();
  }
  for (const [phase, color, light] of [[0, '#3f7f3a', '#8fd05a'], [Math.PI, '#57a044', '#c4f08a']]) {
    path(width * 0.3, phase);
    g.strokeStyle = color;
    g.lineWidth = width * 0.5;
    g.stroke();
    g.strokeStyle = light;
    g.lineWidth = width * 0.16;
    g.stroke();
  }
  let run = 0;
  let next = 10;
  let n = 0;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const o = pts[i - 1];
    const d = Math.hypot(p.x - o.x, p.y - o.y);
    run += d;
    if (run < next || !d) continue;
    next = run + 15;
    n++;
    const side = n % 2 ? 1 : -1;
    const dir = Math.atan2(p.y - o.y, p.x - o.x);
    const nx = -Math.sin(dir) * side;
    const ny = Math.cos(dir) * side;
    const s = width / 9;
    if (n % 4 === 2) eaPut(g, evLeaf(), p.x + nx * width * 0.95, p.y + ny * width * 0.95, 27 * s, 20 * s, Math.atan2(ny, nx) + 0.5 * side + Math.sin(t * 3 + n) * 0.1);
    else eaPut(g, evThorn(), p.x + nx * width * 0.78, p.y + ny * width * 0.78, 23 * s, 23 * s, Math.atan2(ny, nx) + 0.25);
    if (el && n % 3 === Math.floor(t * 4) % 3) taFleck(g, el, p.x, p.y, 6.4, t, n, 0.95);
  }
  if (el) {
    g.globalAlpha *= 0.34;
    path(0, 0);
    g.strokeStyle = P[2];
    g.lineWidth = width * 1.7;
    g.globalCompositeOperation = 'screen';
    g.stroke();
  }
  g.restore();
}

// ───────── 분수 ─────────
// 바닥에서 솟구치는 기둥. k = 0~1, h = 높이
export function evFountain(g, x, y, r, h, k, t, el = null) {
  if (k <= 0 || k >= 1) return;
  const P = vxPalette(el ? taColor(el) : '#ff8a2c');
  const out = clamp((k - 0.5) / 0.5, 0, 1);
  const tall = h * easeOutCubic(clamp(k / 0.22, 0, 1)) * (1 - 0.18 * out);
  const w = r * 0.42 * (1 - 0.7 * out);
  eaGlow(g, P[2], x, y - tall * 0.4, r * 1.3 + tall * 0.2, 0.5 * (1 - out));
  g.save();
  // 바닥에 퍼지는 물결 하나
  g.globalAlpha = (1 - out) * 0.9;
  g.strokeStyle = P[2];
  g.lineWidth = 5 * (1 - k) + 1.4;
  g.beginPath();
  g.ellipse(x, y, r * (0.5 + 0.5 * easeOutCubic(k)), r * 0.44 * (0.5 + 0.5 * easeOutCubic(k)), 0, 0, TAU);
  g.stroke();
  g.globalAlpha = 1 - out * out;
  const column = (wide, top) => {
    const sway = Math.sin(t * 13) * w * 0.12;
    g.beginPath();
    g.moveTo(x - w * wide * 1.5, y + 2);
    g.bezierCurveTo(x - w * wide * 0.7, y - top * 0.3, x - w * wide * 0.6 + sway, y - top * 0.72, x - w * wide * 0.5, y - top);
    g.quadraticCurveTo(x + sway, y - top * 1.1, x + w * wide * 0.5, y - top);
    g.bezierCurveTo(x + w * wide * 0.6 + sway, y - top * 0.72, x + w * wide * 0.7, y - top * 0.3, x + w * wide * 1.5, y + 2);
    g.quadraticCurveTo(x, y + w * 0.5, x - w * wide * 1.5, y + 2);
    g.closePath();
  };
  // 양옆으로 휘어 떨어지는 줄기 넷(기둥 뒤에 먼저)
  g.lineCap = 'round';
  const fall = clamp((k - 0.1) / 0.34, 0, 1);
  if (fall > 0) for (const [reach, drop, wide] of [[1.5, 0.62, 0.46], [0.95, 0.86, 0.4]]) {
    for (const side of [-1, 1]) {
      const ex = x + side * w * 2.5 * reach * fall;
      const ey = y - tall * (1 - drop * fall * fall);
      for (const [q, color] of [[1, P[1]], [0.62, P[2]], [0.26, P[4]]]) {
        g.strokeStyle = color;
        g.lineWidth = Math.max(0.8, w * wide * 1.9 * q);
        g.beginPath();
        g.moveTo(x + side * w * 0.2, y - tall * 0.9);
        g.quadraticCurveTo(x + side * w * 1.9 * reach * fall, y - tall * 1.2, ex, ey);
        g.stroke();
      }
    }
  }
  for (const [wide, top, color] of [[1, 1, P[1]], [0.74, 0.97, P[2]], [0.44, 0.92, P[3]], [0.18, 0.86, '#ffffff']]) {
    column(wide, tall * top);
    g.fillStyle = color;
    g.fill();
  }
  g.restore();
  // 흩어지는 방울 여섯
  for (let i = 0; i < 6; i++) {
    const q = clamp(k * 1.5 - 0.3 - (i % 3) * 0.08, 0, 1);
    if (q <= 0 || q >= 1) continue;
    const side = i % 2 ? 1 : -1;
    const d = r * (0.5 + (i >> 1) * 0.42) * (0.55 + 0.75 * q);
    taFleck(g, el || 'flame', x + side * d, y - tall * (0.98 - 0.12 * (i >> 1)) - Math.sin(q * 2.2) * tall * 0.16 + q * q * tall * 0.8, clamp(r * 0.15, 2.6, 7) * (1 - q * 0.4), t, i, 1 - q);
  }
}

// ───────── 박격포 ─────────
const evMortarBase = () => eaBake('ev-mortar-base', 84, 60, 2.6, c => evFigure(c, () => {
  penPart(c, '#a8683a', p => { p.moveTo(-26, -4); p.lineTo(26, -4); p.lineTo(31, 14); p.lineTo(-31, 14); p.closePath(); }, { shade: '#613620', light: '#eeb07a', sx: 4, sy: 4, line: 1.2 });
  for (const px of [-23, 23]) {
    penBlob(c, '#7c4828', px, 12, 12, 12, 0, { shade: '#452214', light: '#d6935c', sx: 3, sy: 3, line: 1.1 });
    penOnly(() => { penLine(c, 'rgba(255,214,160,0.7)', 1.8, p => { p.moveTo(px - 8, 12); p.lineTo(px + 8, 12); p.moveTo(px, 4); p.lineTo(px, 20); }); });
    penBlob(c, '#ffcb4a', px, 12, 3.6, 3.6, 0, { shade: '#b9731c', line: 0.8 });
  }
}, 2.4, 1.6));
const evMortarBarrel = () => eaBake('ev-mortar', 84, 60, 2.6, c => evFigure(c, () => {
  penPart(c, '#66729a', p => { p.moveTo(-18, -12); p.quadraticCurveTo(-29, 0, -18, 12); p.lineTo(22, 16); p.lineTo(22, -16); p.closePath(); }, { shade: '#343c58', light: '#c2cdec', sx: 2, sy: 7, lx: 1.4, ly: 3, line: 1.2 });
  penPart(c, '#ffc63e', p => p.roundRect(-7, -14.4, 7, 28.8, 2), { shade: '#b0701a', light: '#fff3b0', sx: 1, sy: 7, line: 1 });
  penPart(c, '#ffc63e', p => p.roundRect(19, -19, 9.4, 38, 4), { shade: '#b0701a', light: '#fff3b0', sx: 1.4, sy: 9, line: 1.2 });
  penBlob(c, '#1a1224', 28.4, 0, 3.6, 14.4, 0, { line: 0.8 });
}, 2.4, 1.6));
// 발(땅)이 (x, y). aim = 겨눈 각(위로 들린다), kick = 막 쏘았다(1 → 0)
export function evMortar(g, x, y, s, aim, kick, t, el = null) {
  const P = vxPalette(evColor(el));
  eaGlow(g, P[2], x, y - 18 * s, 46 * s, 0.4 + 0.5 * kick);
  const flip = Math.cos(aim) < 0;
  g.save();
  g.translate(x, y - 12 * s);
  if (flip) g.scale(-1, 1);
  g.save();
  g.translate(-3 * s - kick * 5 * s, -14 * s + kick * 3 * s);
  g.rotate(-0.86 + 0.12 * kick);
  g.drawImage(evMortarBarrel(), -42 * s * (1 - 0.1 * kick), -30 * s * (1 + 0.1 * kick), 84 * s * (1 - 0.1 * kick), 60 * s * (1 + 0.1 * kick));
  g.restore();
  g.drawImage(evMortarBase(), -42 * s, -28 * s, 84 * s, 60 * s);
  g.restore();
  if (el) {
    evGem(g, el, x + (flip ? 3 : -3) * s, y - 15 * s, 5 * s, 0.5 + 0.5 * kick);
    taAura(g, el, x, y - 20 * s, 27 * s, t, x * 0.1, 3);
  }
}
const evShellSprite = el => eaBake(`ev-shell${el || ''}`, 40, 40, 3, c => {
  const P = vxPalette(evColor(el));
  evFigure(c, () => {
    penBlob(c, '#454e6c', 0, 0, 13, 13, 0, { shade: '#22283c', light: '#a4b2d4', sx: 4, sy: 4.6, line: 0 });
    penOnly(() => { penLine(c, P[2], 4.4, p => p.ellipse(0, 0, 13, 4.6, 0.5, 0.1, Math.PI - 0.1)); penDot(c, '#ffffff', -5, -6, 2.8, 1.8, -0.7); });
  }, 2.2, 1.4);
});
export function evShell(g, x, y, r, t, el = null) {
  eaGlow(g, evColor(el), x, y, r * 2.6, 0.8);
  eaPut(g, evShellSprite(el), x, y, r * 3, r * 3, t * 8);
  if (el) taFleck(g, el, x, y - r * 1.5, r * 0.8, t, 1);
}

// ───────── 장승 ─────────
const evJangSprite = () => eaBake('ev-jang', 84, 150, 2.4, c => evFigure(c, () => {
  c.save();
  c.translate(0, 70); // 발이 (0, 0)
  // 몸통
  penPart(c, '#b9753e', p => { p.moveTo(-19, 0); p.lineTo(-22, -84); p.quadraticCurveTo(0, -94, 22, -84); p.lineTo(19, 0); p.quadraticCurveTo(0, 6, -19, 0); p.closePath(); }, {
    shade: '#6c3a22', light: '#f3bb80', sx: 9, sy: 3, lx: 3, ly: 3, line: 1.3,
    inside: g => { penLine(g, 'rgba(90,46,24,0.5)', 1.6, p => { for (const px of [-12, -3, 8]) { p.moveTo(px, -30); p.quadraticCurveTo(px + 2, -14, px, 4); } }); },
  });
  // 가슴의 검은 팻말
  penPart(c, '#2c2236', p => p.roundRect(-8, -28, 16, 25, 3), { shade: '#1a1222', light: '#6a5a80', line: 1 });
  penOnly(() => { for (const py of [-22, -15.6, -9.2]) penLine(c, '#ffe08a', 2, p => { p.moveTo(-4, py); p.lineTo(4, py); }); });
  // 모자
  penPart(c, '#3d3350', p => { p.moveTo(-33, -86); p.quadraticCurveTo(0, -99, 33, -86); p.quadraticCurveTo(35, -80, 28, -80); p.quadraticCurveTo(0, -90, -28, -80); p.quadraticCurveTo(-35, -80, -33, -86); p.closePath(); }, { shade: '#211a30', light: '#8a7aa8', sx: 3, sy: 2, line: 1.2 });
  penPart(c, '#4a3d62', p => { p.moveTo(-16, -92); p.lineTo(-13, -116); p.quadraticCurveTo(0, -122, 13, -116); p.lineTo(16, -92); p.quadraticCurveTo(0, -98, -16, -92); p.closePath(); }, { shade: '#241c36', light: '#9a8aba', sx: 5, sy: 2, line: 1.2 });
  // 눈썹 · 코 · 이빨
  for (const q of [-1, 1]) penPart(c, '#2c1a26', p => { p.moveTo(q * 3, -70); p.quadraticCurveTo(q * 12, -82, q * 21, -76); p.lineTo(q * 19, -70); p.quadraticCurveTo(q * 11, -75, q * 4, -65); p.closePath(); }, { line: 0.8 });
  for (const q of [-1, 1]) penBlob(c, '#fff6dc', q * 10, -62, 7.4, 7, 0, { shade: '#d8c39a', line: 1.2 });
  penPart(c, '#d08a4e', p => { p.moveTo(-3, -62); p.quadraticCurveTo(-9, -46, -7, -44); p.quadraticCurveTo(0, -39, 7, -44); p.quadraticCurveTo(9, -46, 3, -62); p.closePath(); }, { shade: '#8a4c28', light: '#ffd29a', sx: 3, sy: 2.4, line: 1.1 });
  penPart(c, '#3a1420', p => { p.moveTo(-16, -40); p.quadraticCurveTo(0, -34, 16, -40); p.quadraticCurveTo(15, -29, 0, -29.6); p.quadraticCurveTo(-15, -29, -16, -40); p.closePath(); }, { line: 1.2 });
  penOnly(() => { for (const px of [-11, -4, 3, 10]) { c.fillStyle = '#fffbea'; c.beginPath(); c.roundRect(px - 2.6, -38 + (1 - (px / 14) ** 2) * 1.8, 5.6, 5.4, 1.2); c.fill(); } });
  c.restore();
}, 2.6, 1.8));
// 발이 (x, y). pulse = 막 뿜었다(1 → 0)
export function evJangseung(g, x, y, s, t, el = null, pulse = 0) {
  const P = vxPalette(evColor(el));
  eaGlow(g, P[2], x, y - 54 * s, 62 * s, 0.45 + 0.5 * pulse);
  const grow = 1 + 0.07 * pulse;
  g.drawImage(evJangSprite(), x - 42 * s * (2 - grow), y - 145 * s * grow, 84 * s * (2 - grow), 150 * s * grow);
  for (const q of [-1, 1]) evGem(g, el, x + q * 10 * s, y - 62 * s * grow, 3.7 * s, 0.6 + 0.4 * Math.sin(t * 5) ** 2);
  if (el) taAura(g, el, x, y - 56 * s, 34 * s, t, x * 0.1, 4);
}

// ───────── 로봇 ─────────
const evRobotFoot = () => eaBake('ev-robot-foot', 34, 30, 3, c => evFigure(c, () => {
  penPart(c, '#8f9bbd', p => p.roundRect(-4, -12, 9, 13, 3), { shade: '#56607f', light: '#dfe6f8', sx: 2.4, sy: 1, line: 0.9 });
  penPart(c, '#e2a23a', p => { p.moveTo(-9, 10); p.quadraticCurveTo(-9, -1, 1, -1); p.quadraticCurveTo(12, 0, 13, 10); p.closePath(); }, { shade: '#96581a', light: '#fff0a8', sx: 3, sy: 2.6, line: 1 });
}, 2.2, 1.4));
const evRobotFist = () => eaBake('ev-robot-fist', 34, 34, 3, c => evFigure(c, () => {
  penBlob(c, '#e2a23a', 0, 0, 10, 10, 0, { shade: '#96581a', light: '#fff0a8', sx: 3, sy: 3.4, line: 1 });
  penOnly(() => penLine(c, 'rgba(110,60,16,0.8)', 1.6, p => { p.moveTo(-3, 3); p.lineTo(-3, 8); p.moveTo(2, 4); p.lineTo(2, 9); }));
}, 2.2, 1.4));
const evRobotBody = () => eaBake('ev-robot', 100, 120, 2.6, c => evFigure(c, () => {
  c.save();
  c.translate(0, 46); // 엉덩이가 (0, 0)
  // 몸통: 나무통에 쇠 띠
  penPart(c, '#bf7c42', p => { p.moveTo(-19, 0); p.bezierCurveTo(-28, -12, -28, -28, -20, -40); p.lineTo(20, -40); p.bezierCurveTo(28, -28, 28, -12, 19, 0); p.closePath(); }, {
    shade: '#6f3e22', light: '#f6c58a', sx: 9, sy: 3, lx: 3, ly: 2.6, line: 1.3,
    inside: g => {
      penLine(g, 'rgba(94,50,26,0.55)', 1.5, p => { for (const px of [-13, -4, 6, 15]) { p.moveTo(px * 0.8, -42); p.quadraticCurveTo(px * 1.25, -20, px * 0.8, 2); } });
      for (const py of [-33, -7]) for (const [w, color] of [[8, '#2c3044'], [5.6, '#96a3c6'], [1.8, '#e8eefc']]) penLine(g, color, w, p => { p.moveTo(-30, py); p.quadraticCurveTo(0, py + 4, 30, py); });
    },
  });
  // 머리: 등불 얼굴
  penPart(c, '#8d99bc', p => p.roundRect(-4, -48, 8, 9, 2), { shade: '#56607f', line: 0.9 });
  penPart(c, '#a4b0d2', p => p.roundRect(-20, -80, 40, 34, 10), { shade: '#5c6888', light: '#f0f4ff', sx: 5, sy: 5, lx: 2.6, ly: 2.6, line: 1.3 });
  penPart(c, '#2a2238', p => p.roundRect(-14.6, -73, 29.2, 19, 6), { shade: '#171022', line: 1 });
  penLimb(c, '#8d99bc', 3, p => { p.moveTo(0, -80); p.lineTo(0, -89); }, { inner: 0.8 });
  for (const q of [-1, 1]) penBlob(c, '#ffc63e', q * 21.4, -63, 3.6, 6, 0, { shade: '#b0701a', light: '#fff3b0', line: 0.9 });
  c.restore();
}, 2.6, 1.8));
// 발이 (x, y). walk = 걸음(0~1 되풀이, null이면 서 있다), stomp = 막 밟았다(1 → 0)
export function evRobot(g, x, y, s, t, el = null, { walk = null, flip = false, stomp = 0 } = {}) {
  const P = vxPalette(evColor(el));
  const w = walk === null ? 0 : walk * TAU;
  const lift = q => (walk === null ? 0 : Math.max(0, Math.sin(w + q)) * 9);
  const swing = q => (walk === null ? 0 : Math.cos(w + q) * 8);
  const bob = walk === null ? Math.sin(t * 3) * 0.8 : Math.abs(Math.sin(w)) * 4 - 2;
  const squat = stomp * 6;
  eaGlow(g, P[2], x, y - 40 * s, 48 * s, 0.35 + 0.5 * stomp);
  g.save();
  g.translate(x, y);
  if (flip) g.scale(-1, 1);
  g.scale(s, s);
  const foot = (px, q) => g.drawImage(evRobotFoot(), px + swing(q) - 17, -10 - lift(q) - 15, 34, 30);
  const arm = (px, q, back) => {
    const hx = px + swing(q) * 0.9 + (stomp ? -4 : 0);
    const hy = -26 - bob + squat - Math.abs(swing(q)) * 0.3 - stomp * 14;
    g.strokeStyle = PEN_INK;
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(px * 0.82, -46 - bob + squat); g.lineTo(hx, hy); g.stroke();
    g.strokeStyle = back ? '#5f6a8a' : '#96a3c6';
    g.lineWidth = 5.4;
    g.stroke();
    g.drawImage(evRobotFist(), hx - 15, hy - 15, 30, 30);
  };
  arm(24, 0, true);
  foot(-9, 0);
  foot(9, Math.PI);
  g.drawImage(evRobotBody(), -50 * (1 + stomp * 0.05), -12 - 46 - 60 - bob + squat, 100 * (1 + stomp * 0.05), 120);
  arm(-24, Math.PI, false);
  // 눈: 속성 색
  for (const q of [-1, 1]) {
    g.fillStyle = P[2];
    g.beginPath(); g.ellipse(q * 6.6, -75.6 - bob + squat, 3.6, stomp > 0.3 ? 2 : 4.6, 0, 0, TAU); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(q * 6.6 - 1, -77 - bob + squat, 1.4, 0, TAU); g.fill();
  }
  g.restore();
  evGem(g, el, x, y - (101 + bob - squat) * s, 4 * s, 0.7);
  if (el) taAura(g, el, x, y - 48 * s, 33 * s, t, x * 0.1, 3);
}

// ───────── 아이콘 · 진화하는 순간 ─────────
// 64×64 칸에 진화한 모습 하나(가운데 32, 32). 가방 · 카드 · 등대 위 표시 · 진화 연출이 같은 그림을 쓴다. t = 움직이는 때
const evGlowBack = (g, el, r = 30) => { eaGlow(g, evColor(el), 32, 32, r * 1.25, 0.9); };
export const EV_ICON = Object.freeze({
  swatter(g, t, el) {
    evGlowBack(g, el);
    taSwatter(g, 22, 25, -Math.PI / 2 - 0.72, 15.5, 1, t);
    taSwatter(g, 42, 25, -Math.PI / 2 + 0.72, 15.5, 1, t);
    evGem(g, el, 32, 27, 4.4, 1);
  },
  coil(g, t, el) {
    evGlowBack(g, el);
    if (el === 'thunder') taZap(g, [{ x: 34, y: 34 }, { x: 29, y: 60 }], 0.1, 5, 0.72);
    else for (let i = 0; i < 4; i++) taFleck(g, el, 17 + i * 10, 48 + ((t * 26 + i * 7) % 14) - 3, 4.6, t, i, 1);
    evCloudOne(g, 32, 25, 0.6, 0, 0, el);
  },
  spray(g, t, el) {
    evGlowBack(g, el);
    evSprinkler(g, 32, 32, 0.3 + t * 2, 4, 29, 0.3, t, el);
    evSprinklerHead(g, 32, 32, 0.46, 0.3 + t * 2);
  },
  top: (g, t, el) => evKing(g, 32, 36, 22, t, 0, el),
  boomerang: (g, t, el) => evStar(g, 32, 32, 24, t * 0.4, 0.3, el),
  hoop: (g, t, el) => evWheel(g, 32, 32, 25, t * 0.4, 1, el),
  flail(g, t, el) {
    evMaceTrail(g, 32, 32, 20, t * 3 + 0.5, 11, el, 1);
    for (const off of [0, Math.PI]) evMace(g, 32 + Math.cos(t * 3 + 0.5 + off) * 17, 32 + Math.sin(t * 3 + 0.5 + off) * 17, 11, t, t, el);
  },
  gong: (g, t, el) => evBell(g, 32, 37, 0.53, 0.35 + 0.35 * Math.sin(t * 5), t, el),
  hive: (g, t, el) => { evGlowBack(g, el); evQueen(g, 33, 34, 0.56, 0, t, el); },
  landmine(g, t, el) {
    evGlowBack(g, el);
    const spots = [[32, 19], [16, 43], [48, 43]];
    spots.forEach(([x, y], i) => { const [q, v] = spots[(i + 1) % 3]; evFuse(g, x, y, q, v, t + i * 0.3, el, 1); });
    spots.forEach(([x, y], i) => evMine(g, x, y, t, true, i, el, 0.62));
  },
  firefly(g, t, el) { evWisp(g, 38, 34, 14, 1, -0.5, t, 0, el); evWisp(g, 17, 21, 7.4, 1, -0.3, t, 1, el); },
  orbit(g, t, el) { evLantern(g, 45, 42, 10, t, 1, el, 0.95); evLantern(g, 16, 40, 8, t, 3, el, 0.9); evLantern(g, 30, 24, 15, t, 0, el); },
  meteor(g, t, el) {
    for (const [x, y, r, k] of [[25, 45, 10.5, 0.965], [50, 38, 6, 0.965], [13, 23, 5, 0.965]]) evRock(g, x - 10, y + 22, r, k, t, x, el);
  },
  split(g, t, el) {
    evGlowBack(g, el);
    g.save();
    g.beginPath(); g.rect(0, 0, 64, 64); g.clip();
    evBeams(g, 32, 32, -0.62 + t * 0.8, 33, 17, t, el, 1, 3);
    g.restore();
    evGem(g, el, 32, 32, 7, 1);
  },
  silk(g, t, el) {
    evGlowBack(g, el, 26);
    const pts = [];
    for (let i = 0; i <= 30; i++) { const q = i / 30; pts.push({ x: 32 + Math.cos(q * 5.4 + 0.5) * (8 + 16 * q), y: 32 + Math.sin(q * 5.4 + 0.5) * (7 + 14 * q) }); }
    evVine(g, pts, 6.4, t, el);
  },
  blaze: (g, t, el) => { evFountain(g, 32, 55, 21, 40, 0.4 + 0.06 * Math.sin(t * 9), t, el); },
  turret: (g, t, el) => evMortar(g, 31, 48, 0.68, 0, 0.2 + 0.2 * Math.sin(t * 7), t, el),
  totem: (g, t, el) => evJangseung(g, 32, 61, 0.42, t, el, 0.2),
  scarecrow: (g, t, el) => evRobot(g, 32, 60, 0.51, t, el, { walk: (t * 0.9) % 1 }),
});
// 하얀 그림자: 바뀌는 동안 옛 모습과 새 모습이 번갈아 비친다. source = 구운 캔버스
const evWhites = new Map();
export function evWhite(source) {
  let canvas = evWhites.get(source);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const g = canvas.getContext('2d');
  // 둘레의 번진 빛까지 하얘지지 않게 진한 데만 남긴다(세 번 겹쳐 먹선이 선명해지고, 번짐은 옅은 채로 둔다)
  g.drawImage(source, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  evWhites.set(source, canvas);
  return canvas;
}
// 그림 하나를 64칸 기준 배율 s로 (x, y)를 가운데 두고 그린다
export function evShow(g, weapon, x, y, s, t, el) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.translate(-32, -32);
  EV_ICON[weapon](g, t, el);
  g.restore();
}
