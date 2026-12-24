// v0.28 새 무기 열 가지와 속성 여섯의 그림 조각(움직임은 core/tools.js · elements.js, 판 안에 놓는 일은 toolFx.js, 카드 속 작은 그림은 ui/kitDemo.js).
// 진화한 무기는 같은 조각에 속성 색 빛과 그 속성의 조각(번개 · 불꽃 · 눈 · 방울 · 바람 · 별)이 붙는다: 멀리서도 무엇과 합쳤는지 보여야 한다.
// 적의 공격 예고는 빨강이라 여기서는 빨강을 쓰지 않는다. 이 파일은 상태를 바꾸지 않는다.
import { TAU, clamp } from '../core/math.js';
import { eaBake, eaPut, eaGlow, eaFlame } from './emberArt.js';
import { KIT_ELEMENT_BY_ID } from '../core/kit.js';

const TA_INK = '#1a1016';
export const taColor = el => (el ? KIT_ELEMENT_BY_ID[el].color : null);
const TA_HOT = Object.freeze({ thunder: '#fffce0', flame: '#ffe2a8', frost: '#f2fcff', venom: '#efffc8', gust: '#ffffff', blast: '#fff0fb' });

function taOutline(c, width = 1.6) {
  c.lineWidth = width;
  c.strokeStyle = TA_INK;
  c.stroke();
}

// ── 속성 조각 하나(지름 약 2s) ──
export function taFleck(g, el, x, y, s, t, seed = 0, alpha = 1) {
  if (alpha <= 0.03 || s <= 0.4) return;
  if (el === 'flame') {
    eaFlame(g, x, y + s, s * 2.5, t, seed, alpha);
    return;
  }
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (el === 'thunder') {
    // 마디마다 모양이 바뀌는 번개 한 가닥
    const step = Math.floor(t * 14 + seed * 3);
    const j = i => Math.sin(step * 12.9 + i * 78.2 + seed * 5) * s * 0.55;
    g.rotate(seed * 1.7);
    g.beginPath();
    g.moveTo(-s, j(1));
    g.lineTo(-s * 0.35, j(2));
    g.lineTo(s * 0.3, j(3));
    g.lineTo(s, j(4));
    g.strokeStyle = '#ffd42a';
    g.lineWidth = Math.max(1.4, s * 0.5);
    g.stroke();
    g.strokeStyle = '#fffde8';
    g.lineWidth = Math.max(0.7, s * 0.2);
    g.stroke();
  } else if (el === 'frost') {
    g.rotate(t * 0.8 + seed);
    g.strokeStyle = '#4aa6dc';
    g.lineWidth = Math.max(1.3, s * 0.46);
    for (let pass = 0; pass < 2; pass++) {
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        g.moveTo(Math.cos(a) * s, Math.sin(a) * s);
        g.lineTo(-Math.cos(a) * s, -Math.sin(a) * s);
      }
      g.stroke();
      g.strokeStyle = '#f4fdff';
      g.lineWidth = Math.max(0.7, s * 0.2);
    }
  } else if (el === 'venom') {
    const r = s * (0.72 + 0.16 * Math.sin(t * 7 + seed * 4));
    g.fillStyle = 'rgba(150,224,60,0.88)';
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fill();
    g.strokeStyle = '#3c6a12';
    g.lineWidth = Math.max(0.8, s * 0.18);
    g.stroke();
    g.fillStyle = 'rgba(250,255,220,0.95)';
    g.beginPath();
    g.arc(-r * 0.32, -r * 0.36, r * 0.24, 0, TAU);
    g.fill();
  } else if (el === 'gust') {
    g.rotate(seed * 2.1 + t * 5);
    g.strokeStyle = 'rgba(214,255,240,0.95)';
    g.lineWidth = Math.max(1, s * 0.26);
    g.beginPath();
    g.arc(0, 0, s * 0.9, 0.2, 2.6);
    g.moveTo(s * 0.1, 0);
    g.arc(0, 0, s * 0.45, 3.4, 5.6);
    g.stroke();
  } else {
    // 폭발: 반짝이는 네 갈래 별
    const r = s * (0.8 + 0.35 * Math.sin(t * 11 + seed * 6));
    g.rotate(seed + t * 1.5);
    g.fillStyle = '#ff8ad6';
    for (let pass = 0; pass < 2; pass++) {
      const q = pass ? r * 0.56 : r * 1.15;
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const d = i % 2 ? q * 0.36 : q;
        if (i) g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        else g.moveTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      g.closePath();
      g.fill();
      g.fillStyle = '#fffafd';
    }
  }
  g.restore();
}
// 진화한 무기 조각 둘레: 속성 빛 + 도는 조각들
export function taAura(g, el, x, y, r, t, seed = 0, n = 3, alpha = 1) {
  if (!el) return;
  eaGlow(g, taColor(el), x, y, r * 2, 0.62 * alpha);
  for (let i = 0; i < n; i++) {
    const a = t * (el === 'thunder' ? 6 : 3.2) + (i / n) * TAU + seed;
    taFleck(g, el, x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 1.12, clamp(r * 0.32, 3, 8), t, seed + i, 0.95 * alpha);
  }
}

// ── 파리채: (x, y)를 덮는 크기 r의 채. k = 0(머리 위) ~ 1(바닥에 닿음). a = 휘두르는 쪽 ──
const taPaddle = () => eaBake('ta-swatter', 200, 330, 1.4, c => {
  c.translate(0, -62);
  // 자루
  c.lineWidth = 15;
  c.strokeStyle = TA_INK;
  c.beginPath();
  c.moveTo(0, 78);
  c.lineTo(0, 222);
  c.stroke();
  c.lineWidth = 9.5;
  c.strokeStyle = '#d9a25a';
  c.stroke();
  c.lineWidth = 3;
  c.strokeStyle = '#f7d79a';
  c.beginPath();
  c.moveTo(-2, 84);
  c.lineTo(-2, 218);
  c.stroke();
  // 채
  c.beginPath();
  c.roundRect(-88, -84, 176, 168, 34);
  c.fillStyle = 'rgba(94,214,190,0.34)';
  c.fill();
  c.save();
  c.clip();
  c.strokeStyle = 'rgba(214,255,244,0.78)';
  c.lineWidth = 5.4;
  c.beginPath();
  for (let i = -4; i <= 4; i++) {
    c.moveTo(i * 21, -90);
    c.lineTo(i * 21, 90);
    c.moveTo(-92, i * 21);
    c.lineTo(92, i * 21);
  }
  c.stroke();
  c.restore();
  c.beginPath();
  c.roundRect(-88, -84, 176, 168, 34);
  c.lineWidth = 17;
  c.strokeStyle = TA_INK;
  c.stroke();
  c.lineWidth = 11;
  c.strokeStyle = '#3fbfa2';
  c.stroke();
  c.lineWidth = 3.4;
  c.strokeStyle = '#b8ffe9';
  c.stroke();
});
export function taSwatter(g, x, y, a, r, k, t, el = null, alpha = 1) {
  const s = (r / 88) * (1.28 - 0.28 * k);
  const lift = (1 - k) * r * 1.5;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y - lift);
  g.rotate(a + Math.PI / 2);
  g.scale(1, 0.74 + 0.26 * (1 - k));
  g.drawImage(taPaddle(), -100 * s, -(165 - 62) * s, 200 * s, 330 * s);
  g.restore();
  if (el) taAura(g, el, x, y - lift, r * 0.62, t, a, 5, alpha);
}

// ── 모기향 연기: 고리 모양 연기가 천천히 돈다 ──
const taSmoke = () => eaBake('ta-smoke', 260, 260, 1, c => {
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const d = 94 + Math.sin(i * 5.3) * 13;
    const r = 25 + Math.sin(i * 3.1) * 8;
    const px = Math.cos(a) * d;
    const py = Math.sin(a) * d;
    const puff = c.createRadialGradient(px, py, 1, px, py, r);
    puff.addColorStop(0, 'rgba(206,232,204,0.34)');
    puff.addColorStop(1, 'rgba(206,232,204,0)');
    c.fillStyle = puff;
    c.beginPath();
    c.arc(px, py, r, 0, TAU);
    c.fill();
  }
});
const taSpiral = () => eaBake('ta-coil', 60, 60, 3, c => {
  const path = () => {
    c.beginPath();
    for (let i = 0; i <= 64; i++) {
      const k = i / 64;
      const a = k * TAU * 2.6;
      const d = 5 + k * 19;
      if (i) c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      else c.moveTo(Math.cos(a) * d, Math.sin(a) * d);
    }
  };
  path();
  c.lineWidth = 6.4;
  c.strokeStyle = TA_INK;
  c.stroke();
  c.lineWidth = 4;
  c.strokeStyle = '#4c9a5c';
  c.stroke();
  const a = TAU * 2.6;
  c.fillStyle = '#ffb45a';
  c.beginPath();
  c.arc(Math.cos(a) * 24, Math.sin(a) * 24, 3.6, 0, TAU);
  c.fill();
});
export function taCoil(g, x, y, r, t, el = null, alpha = 1) {
  g.save();
  g.translate(x, y);
  g.globalAlpha *= alpha;
  if (el) eaGlow(g, taColor(el), 0, 0, r * 1.15, 0.28);
  for (let i = 0; i < 2; i++) {
    const s = (r / 118) * (1 + 0.04 * Math.sin(t * 1.7 + i * 2));
    g.save();
    g.rotate(t * (i ? -0.32 : 0.45) + i);
    g.drawImage(taSmoke(), -130 * s, -130 * s, 260 * s, 260 * s);
    g.restore();
  }
  g.restore();
  if (el) for (let i = 0; i < 7; i++) {
    const a = t * 0.7 + (i / 7) * TAU;
    taFleck(g, el, x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86, 6.4, t, i, 0.9 * alpha);
  }
}
export function taCoilBase(g, x, y, t, s = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s, s * 0.55);
  g.rotate(t * 0.4);
  g.drawImage(taSpiral(), -30, -30, 60, 60);
  g.restore();
}

// ── 분무기: 부채꼴 물안개 ──
export function taSpray(g, x, y, a, range, half, t, el = null, alpha = 1) {
  const color = taColor(el);
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalAlpha *= alpha;
  const fill = g.createRadialGradient(0, 0, 4, 0, 0, range);
  fill.addColorStop(0, 'rgba(226,250,255,0.62)');
  fill.addColorStop(0.6, 'rgba(160,226,255,0.26)');
  fill.addColorStop(1, 'rgba(140,214,255,0)');
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(0, 0);
  g.arc(0, 0, range, -half, half);
  g.closePath();
  g.fill();
  // 날아가는 물방울 덩이
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 12; i++) {
    const k = (t * 2.1 + i * 0.618) % 1;
    const off = Math.sin(i * 7.7) * half * 0.86;
    const d = 12 + k * range * 0.92;
    g.globalAlpha = alpha * (1 - k) * 0.6;
    g.fillStyle = color || '#c8f0ff';
    g.beginPath();
    g.arc(Math.cos(off) * d, Math.sin(off) * d, 2.6 + k * 7, 0, TAU);
    g.fill();
  }
  g.restore();
  if (el) for (let i = 0; i < 6; i++) {
    const k = (t * 1.6 + i * 0.37) % 1;
    const off = a + Math.sin(i * 5.1 + 1) * half * 0.8;
    taFleck(g, el, x + Math.cos(off) * range * (0.15 + k * 0.8), y + Math.sin(off) * range * (0.15 + k * 0.8), 4 + k * 5, t, i, alpha * (1 - k * 0.7));
  }
}

// ── 팽이: 줄무늬가 도는 나무 팽이 ──
const taTopFrame = n => eaBake(`ta-top${n}`, 48, 52, 3, c => {
  c.beginPath();
  c.moveTo(-20, -6);
  c.quadraticCurveTo(-18, 12, 0, 24);
  c.quadraticCurveTo(18, 12, 20, -6);
  c.closePath();
  const wood = c.createLinearGradient(-20, 0, 20, 0);
  wood.addColorStop(0, '#b06a34');
  wood.addColorStop(0.4, '#f2b26a');
  wood.addColorStop(1, '#8a4a22');
  c.fillStyle = wood;
  c.fill();
  c.save();
  c.clip();
  // 도는 줄무늬(칸마다 비켜 간다)
  const colors = ['#ff7a5a', '#ffd84a', '#4ac6b0'];
  for (let i = -1; i < 5; i++) {
    c.fillStyle = colors[((i + n) % 3 + 3) % 3];
    c.fillRect(-20 + (i + n / 4) * 10.4, -8, 5.4, 11);
  }
  c.restore();
  taOutline(c, 2);
  c.beginPath();
  c.ellipse(0, -6, 20, 7.4, 0, 0, TAU);
  c.fillStyle = '#ffe0a4';
  c.fill();
  taOutline(c, 2);
  c.strokeStyle = '#ff7a5a';
  c.lineWidth = 2.6;
  c.beginPath();
  c.ellipse(0, -6, 12, 4.2, 0, n * 1.57, n * 1.57 + 4.2);
  c.stroke();
  c.fillStyle = '#8a4a22';
  c.beginPath();
  c.ellipse(0, -9, 3.4, 4.6, 0, 0, TAU);
  c.fill();
  taOutline(c, 1.4);
});
export function taTop(g, x, y, r, t, seed = 0, el = null) {
  const s = (r / 19) * 0.92;
  if (el) taAura(g, el, x, y - 4 * s, r * 0.95, t, seed, 3);
  else eaGlow(g, '#ffd27a', x, y, r * 1.5, 0.3);
  // 바닥에 남는 도는 자국
  g.save();
  g.globalAlpha *= 0.6;
  g.strokeStyle = el ? taColor(el) : '#ffe6b0';
  g.lineWidth = 2;
  g.beginPath();
  const a = t * 11 + seed;
  g.ellipse(x, y + 16 * s, 17 * s, 6.4 * s, 0, a, a + 3.4);
  g.stroke();
  g.restore();
  eaPut(g, taTopFrame(Math.floor(t * 18 + seed) % 4), x, y - 5 * s, 48 * s, 52 * s, Math.sin(t * 7 + seed) * 0.13);
}

// ── 부메랑 ──
const taBoomSprite = () => eaBake('ta-boomerang', 64, 64, 3, c => {
  c.beginPath();
  c.moveTo(-25, -17);
  c.quadraticCurveTo(-6, -23, 6, -8);
  c.quadraticCurveTo(22, 4, 19, 25);
  c.quadraticCurveTo(12, 30, 8, 24);
  c.quadraticCurveTo(7, 10, -4, 2);
  c.quadraticCurveTo(-13, -6, -26, -6);
  c.quadraticCurveTo(-31, -12, -25, -17);
  c.closePath();
  const wood = c.createLinearGradient(-20, -20, 18, 22);
  wood.addColorStop(0, '#ffd98a');
  wood.addColorStop(0.5, '#e08a3a');
  wood.addColorStop(1, '#a8521e');
  c.fillStyle = wood;
  c.fill();
  taOutline(c, 2.4);
  c.lineWidth = 3.4;
  c.strokeStyle = '#4ac6b0';
  c.beginPath();
  c.moveTo(-19, -17);
  c.lineTo(-18, -7);
  c.moveTo(19, 17);
  c.lineTo(9, 18);
  c.stroke();
});
export function taBoomerang(g, x, y, r, t, seed = 0, el = null) {
  const a = t * 17 + seed;
  if (el) taAura(g, el, x, y, r * 0.95, t, seed, 3);
  g.save();
  g.globalAlpha *= 0.5;
  g.strokeStyle = el ? taColor(el) : '#ffdca0';
  g.lineWidth = r * 0.3;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(x, y, r * 1.05, a - 2.2, a - 0.5);
  g.stroke();
  g.restore();
  eaPut(g, taBoomSprite(), x, y, r * 2.7, r * 2.7, a);
}

// ── 굴렁쇠: 굴러가는 쇠 고리 ──
export function taHoop(g, x, y, r, t, dx, el = null, alpha = 1) {
  const lean = clamp(dx * 0.35, -0.35, 0.35);
  const a = t * 9 * (dx < 0 ? -1 : 1);
  if (el) taAura(g, el, x, y, r * 0.95, t, 0, 4, alpha);
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.rotate(lean);
  g.scale(0.82, 1);
  g.beginPath();
  g.arc(0, 0, r * 0.94, 0, TAU);
  g.lineWidth = r * 0.27;
  g.strokeStyle = TA_INK;
  g.stroke();
  g.lineWidth = r * 0.17;
  g.strokeStyle = el ? taColor(el) : '#e8b04a';
  g.stroke();
  g.lineWidth = r * 0.07;
  g.strokeStyle = el ? TA_HOT[el] : '#fff0b8';
  g.beginPath();
  g.arc(0, 0, r * 0.94, a, a + 1.3);
  g.moveTo(Math.cos(a + Math.PI) * r * 0.94, Math.sin(a + Math.PI) * r * 0.94);
  g.arc(0, 0, r * 0.94, a + Math.PI, a + Math.PI + 1);
  g.stroke();
  // 고리에 달린 방울 셋(도는 것이 보이게)
  for (let i = 0; i < 3; i++) {
    const q = a + (i / 3) * TAU;
    g.fillStyle = '#ffe08a';
    g.beginPath();
    g.arc(Math.cos(q) * r * 0.94, Math.sin(q) * r * 0.94, r * 0.13, 0, TAU);
    g.fill();
    g.lineWidth = 1.4;
    g.strokeStyle = TA_INK;
    g.stroke();
  }
  g.restore();
}

// ── 철퇴 ──
const taBallSprite = () => eaBake('ta-flail', 72, 72, 3, c => {
  for (let i = 0; i < 10; i++) {
    c.save();
    c.rotate((i / 10) * TAU);
    c.beginPath();
    c.moveTo(15, -6);
    c.lineTo(33, 0);
    c.lineTo(15, 6);
    c.closePath();
    c.fillStyle = '#e4e8f4';
    c.fill();
    taOutline(c, 1.8);
    c.restore();
  }
  const iron = c.createRadialGradient(-7, -8, 2, 0, 0, 22);
  iron.addColorStop(0, '#c8cede');
  iron.addColorStop(0.45, '#737c96');
  iron.addColorStop(1, '#363c50');
  c.beginPath();
  c.arc(0, 0, 20.5, 0, TAU);
  c.fillStyle = iron;
  c.fill();
  taOutline(c, 2.4);
  c.fillStyle = '#e4e8f4';
  for (const [px, py] of [[-6, 4], [7, -2], [2, 12], [-1, -9]]) {
    c.beginPath();
    c.arc(px, py, 2.6, 0, TAU);
    c.fill();
  }
});
export function taChain(g, x0, y0, x1, y1, el = null) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(2, Math.round(d / 9));
  g.save();
  g.lineWidth = 2.2;
  for (let i = 1; i < n; i++) {
    const k = i / n;
    const sag = Math.sin(k * Math.PI) * 5;
    const x = x0 + (x1 - x0) * k;
    const y = y0 + (y1 - y0) * k + sag;
    g.fillStyle = TA_INK;
    g.beginPath();
    g.arc(x, y, 4.2, 0, TAU);
    g.fill();
    g.strokeStyle = el ? taColor(el) : i % 2 ? '#c8cede' : '#98a2ba';
    g.beginPath();
    g.arc(x, y, 2.4, 0, TAU);
    g.stroke();
  }
  g.restore();
}
export function taFlail(g, x, y, r, a, fast, t, el = null) {
  if (el) taAura(g, el, x, y, r * 0.95, t, 0, 4);
  else if (fast > 0.3) eaGlow(g, '#dfe8ff', x, y, r * 1.7, 0.4 * fast);
  eaPut(g, taBallSprite(), x, y, r * 2.65, r * 2.65, a);
}

// ── 징: 어깨 위에 매달린 놋쇠 징. hit = 막 울렸다(1 → 0) ──
const taGongSprite = () => eaBake('ta-gong', 52, 52, 3, c => {
  const brass = c.createRadialGradient(-6, -8, 2, 0, 0, 24);
  brass.addColorStop(0, '#fff0b0');
  brass.addColorStop(0.45, '#e8a83a');
  brass.addColorStop(1, '#9a5a16');
  c.beginPath();
  c.arc(0, 0, 21, 0, TAU);
  c.fillStyle = brass;
  c.fill();
  taOutline(c, 2.6);
  c.strokeStyle = 'rgba(122,66,16,0.75)';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 0, 14, 0, TAU);
  c.stroke();
  c.fillStyle = '#ffe08a';
  c.beginPath();
  c.arc(0, 0, 6.4, 0, TAU);
  c.fill();
});
export function taGong(g, x, y, s, hit, el = null) {
  if (hit > 0.02) eaGlow(g, taColor(el) || '#ffd86a', x, y, 40 * s, 0.9 * hit);
  g.save();
  g.strokeStyle = TA_INK;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x - 8 * s, y - 15 * s);
  g.lineTo(x, y - 25 * s);
  g.lineTo(x + 8 * s, y - 15 * s);
  g.stroke();
  g.restore();
  eaPut(g, taGongSprite(), x + Math.sin(hit * 40) * 2 * hit, y, 40 * s * (1 + 0.16 * hit), 40 * s * (1 + 0.16 * hit));
}
// 울림이 퍼지는 물결 하나: 굵기가 물결치는 띠(과녁 같은 겹고리가 되지 않게 띠 하나로)
export function taWave(g, x, y, r, max, t, el = null) {
  const k = clamp(r / max, 0, 1);
  const alpha = Math.min(1, (1 - k) * 1.7);
  if (alpha <= 0.02) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.translate(x, y);
  g.globalAlpha *= alpha * 0.5;
  g.strokeStyle = taColor(el) || '#ffb83a';
  g.lineWidth = 20 * (1 - k * 0.55);
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.stroke();
  g.globalAlpha = alpha * 0.95;
  g.strokeStyle = el ? TA_HOT[el] : '#fff2c0';
  g.lineWidth = 3.2;
  g.beginPath();
  const n = 72;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const d = r + Math.sin(a * 14 + t * 26) * 4.6 * (1 - k * 0.5);
    if (i) g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    else g.moveTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  g.stroke();
  g.restore();
  if (el) for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + t;
    taFleck(g, el, x + Math.cos(a) * r, y + Math.sin(a) * r, 7, t, i, alpha);
  }
}

// ── 벌집과 벌 ──
const taHiveSprite = () => eaBake('ta-hive', 44, 48, 3, c => {
  c.beginPath();
  c.moveTo(0, -20);
  c.bezierCurveTo(17, -18, 21, 6, 13, 16);
  c.quadraticCurveTo(0, 24, -13, 16);
  c.bezierCurveTo(-21, 6, -17, -18, 0, -20);
  c.closePath();
  const honey = c.createLinearGradient(-16, 0, 16, 0);
  honey.addColorStop(0, '#c87a1e');
  honey.addColorStop(0.4, '#ffd05a');
  honey.addColorStop(1, '#a85a12');
  c.fillStyle = honey;
  c.fill();
  c.save();
  c.clip();
  c.strokeStyle = 'rgba(122,62,10,0.75)';
  c.lineWidth = 2.2;
  c.beginPath();
  for (const y of [-11, -3, 5, 13]) {
    c.moveTo(-22, y);
    c.quadraticCurveTo(0, y + 6, 22, y);
  }
  c.stroke();
  c.restore();
  taOutline(c, 2.4);
  c.fillStyle = '#3a1c08';
  c.beginPath();
  c.ellipse(0, 9, 4.8, 5.4, 0, 0, TAU);
  c.fill();
});
export function taHive(g, x, y, s) {
  eaPut(g, taHiveSprite(), x, y, 44 * s, 48 * s);
}
const taBeeSprite = up => eaBake(`ta-bee${up}`, 36, 30, 4, c => {
  c.fillStyle = 'rgba(232,248,255,0.9)';
  c.strokeStyle = 'rgba(70,96,120,0.9)';
  c.lineWidth = 1;
  for (const side of [-1, 1]) {
    c.save();
    c.translate(-1, -5);
    c.rotate(side * (up ? 0.55 : 1.05) - 0.3);
    c.beginPath();
    c.ellipse(0, -6, 3.6, 7.4, 0, 0, TAU);
    c.fill();
    c.stroke();
    c.restore();
  }
  c.beginPath();
  c.ellipse(0, 2, 10.6, 7.2, 0, 0, TAU);
  c.fillStyle = '#ffce3a';
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = '#2a1a10';
  c.fillRect(-6.4, -8, 3.6, 20);
  c.fillRect(0.4, -8, 3.6, 20);
  c.restore();
  c.beginPath();
  c.ellipse(0, 2, 10.6, 7.2, 0, 0, TAU);
  taOutline(c, 1.8);
  c.fillStyle = TA_INK;
  c.beginPath();
  c.arc(7.4, 0.6, 1.5, 0, TAU);
  c.moveTo(-10, 0.6);
  c.lineTo(-15.4, 2);
  c.lineTo(-10, 3.6);
  c.fill();
});
export function taBee(g, x, y, s, t, seed = 0, flip = false, el = null) {
  if (el) {
    eaGlow(g, taColor(el), x, y, 19 * s, 0.75);
    taFleck(g, el, x - (flip ? -9 : 9) * s, y + 1, 4.4 * s, t, seed, 0.95);
  }
  eaPut(g, taBeeSprite(Math.floor(t * 26 + seed) % 2), x, y + Math.sin(t * 9 + seed) * 1.4, 27 * s, 22.5 * s, 0, flip);
}

// ── 지뢰: 등 달린 납작한 쇠 원반. armed면 노란 불이 깜박인다 ──
const taMineSprite = () => eaBake('ta-mine', 44, 34, 3, c => {
  c.beginPath();
  c.ellipse(0, 4, 18, 10.6, 0, 0, TAU);
  c.fillStyle = '#39445c';
  c.fill();
  taOutline(c, 2.2);
  c.beginPath();
  c.ellipse(0, 0, 18, 10.6, 0, 0, TAU);
  const steel = c.createLinearGradient(-16, -8, 16, 8);
  steel.addColorStop(0, '#b8c4dc');
  steel.addColorStop(1, '#5c6884');
  c.fillStyle = steel;
  c.fill();
  taOutline(c, 2.2);
  c.fillStyle = '#39445c';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.5;
    c.beginPath();
    c.ellipse(Math.cos(a) * 12.4, Math.sin(a) * 7, 2, 1.4, 0, 0, TAU);
    c.fill();
  }
  c.beginPath();
  c.ellipse(0, -2, 6.6, 4.8, 0, 0, TAU);
  c.fillStyle = '#ffd84a';
  c.fill();
  taOutline(c, 1.8);
});
export function taMine(g, x, y, t, armed, seed = 0, el = null, s = 1) {
  const blink = armed ? 0.5 + 0.5 * Math.sin(t * 6 + seed) : 0;
  if (el) {
    eaGlow(g, taColor(el), x, y, 26 * s, 0.55);
    taFleck(g, el, x, y - 13 * s, 5 * s, t, seed, 0.9);
  }
  eaPut(g, taMineSprite(), x, y, 34 * s, 26 * s);
  if (blink > 0.5) eaGlow(g, '#ffe27a', x, y - 2, 13 * s, blink * 0.8);
}

// ───────── 속성 ─────────
// 꺾인 번개(점들을 차례로 잇는다). k = 0~1(사라지는 정도)
export function taZap(g, points, k, seed, wide = 1) {
  if (points.length < 2 || k >= 1) return;
  const fade = (1 - k) ** 0.8;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.globalCompositeOperation = 'lighter';
  g.beginPath();
  let n = seed;
  const rnd = () => {
    n = (n * 16807 + 11) % 2147483647;
    return (n % 1000) / 1000 - 0.5;
  };
  for (let i = 0; i < points.length - 1; i++) {
    const p = points[i];
    const q = points[i + 1];
    const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const steps = Math.max(2, Math.round(d / 17));
    g.moveTo(p.x, p.y);
    for (let j = 1; j <= steps; j++) {
      const m = j / steps;
      const off = j === steps ? 0 : rnd() * 19;
      g.lineTo(p.x + (q.x - p.x) * m - ((q.y - p.y) / d) * off, p.y + (q.y - p.y) * m + ((q.x - p.x) / d) * off);
    }
  }
  g.globalAlpha *= fade;
  g.strokeStyle = 'rgba(255,196,40,0.5)';
  g.lineWidth = 9 * wide;
  g.stroke();
  g.strokeStyle = '#ffe95c';
  g.lineWidth = 4.2 * wide;
  g.stroke();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 1.7 * wide;
  g.stroke();
  g.restore();
}
// 독 웅덩이 · 독 구름(kind 'pool' | 'cloud')
const taPoolSprite = cloud => eaBake(cloud ? 'ta-cloud' : 'ta-pool', 120, 120, 1.6, c => {
  if (cloud) {
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4;
      const d = i ? 14 + (i % 4) * 8 : 0;
      const r = 19 + (i % 3) * 4;
      const puff = c.createRadialGradient(Math.cos(a) * d, Math.sin(a) * d, 1, Math.cos(a) * d, Math.sin(a) * d, r);
      puff.addColorStop(0, 'rgba(168,232,84,0.36)');
      puff.addColorStop(1, 'rgba(120,190,40,0)');
      c.fillStyle = puff;
      c.beginPath();
      c.arc(Math.cos(a) * d, Math.sin(a) * d, r, 0, TAU);
      c.fill();
    }
    return;
  }
  c.scale(1, 0.72);
  c.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU;
    const d = 50 + Math.sin(a * 5) * 4 + Math.sin(a * 3 + 1) * 3;
    if (i) c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    else c.moveTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  c.closePath();
  const goo = c.createRadialGradient(-10, -12, 4, 0, 0, 54);
  goo.addColorStop(0, 'rgba(206,250,110,0.88)');
  goo.addColorStop(0.7, 'rgba(120,196,44,0.72)');
  goo.addColorStop(1, 'rgba(70,130,24,0.72)');
  c.fillStyle = goo;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = 'rgba(56,104,18,0.9)';
  c.stroke();
  c.fillStyle = 'rgba(244,255,200,0.75)';
  for (const [px, py, r] of [[-20, -14, 6], [14, -20, 3.6], [22, 12, 5], [-8, 20, 4]]) {
    c.beginPath();
    c.arc(px, py, r, 0, TAU);
    c.fill();
  }
});
export function taPool(g, x, y, r, t, seed, cloud, alpha) {
  if (alpha <= 0.02) return;
  const s = (r / (cloud ? 44 : 50)) * (1 + 0.04 * Math.sin(t * 3 + seed));
  g.save();
  g.globalAlpha *= alpha;
  eaPut(g, taPoolSprite(cloud), x, y, 120 * s, 120 * s, cloud ? t * 0.3 + seed : seed % 2 ? 0 : Math.PI);
  g.restore();
}
// 불구덩이: 바닥 불빛 + 불꽃 혀
export function taFire(g, x, y, r, t, seed, alpha) {
  if (alpha <= 0.02) return;
  eaGlow(g, '#ff7a2a', x, y, r * 1.25, 0.62 * alpha);
  const n = Math.max(5, Math.round(r / 8));
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + seed;
    const d = r * 0.78 * Math.sqrt((i + 0.5) / n);
    eaFlame(g, x + Math.cos(a) * d, y + 5 + Math.sin(a) * d * 0.72, 19 + r * 0.16 + (i % 3) * 5, t, seed + i, 0.95 * alpha);
  }
}
// 회오리: 바닥이 좁고 위가 넓은 바람 기둥
export function taWhirl(g, x, y, r, t, alpha = 1, seed = 0) {
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  // 끄는 범위: 안으로 감기는 옅은 줄기 셋
  g.globalAlpha *= alpha;
  g.strokeStyle = 'rgba(200,255,236,0.34)';
  g.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    for (let j = 0; j <= 14; j++) {
      const q = j / 14;
      const a = t * 4 + seed + (i / 3) * TAU + q * 2.5;
      const d = r * (1 - q * 0.82);
      if (j) g.lineTo(Math.cos(a) * d, Math.sin(a) * d * 0.7);
      else g.moveTo(Math.cos(a) * d, Math.sin(a) * d * 0.7);
    }
    g.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const k = i / 7;
    const w = 9 + k * r * 0.34;
    const sway = Math.sin(t * 5 + k * 3 + seed) * 5 * k;
    const a = t * 13 + i * 1.3;
    g.globalAlpha = alpha * (0.95 - k * 0.45);
    g.strokeStyle = 'rgba(70,132,120,0.8)';
    g.lineWidth = 6.4;
    g.beginPath();
    g.ellipse(sway, 5 - k * r * 0.72, w, w * 0.34, 0, a, a + 4.3);
    g.stroke();
    g.strokeStyle = '#ecfff8';
    g.lineWidth = 3.4;
    g.stroke();
  }
  g.restore();
}
// 폭죽(던져진 것): 종이로 감은 화약통
const taCracker = () => eaBake('ta-cracker', 30, 40, 3, c => {
  c.fillStyle = '#ff7ac8';
  c.beginPath();
  c.roundRect(-8, -12, 16, 26, 4);
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = '#fff0b0';
  c.fillRect(-10, -5, 20, 4);
  c.fillRect(-10, 5, 20, 4);
  c.restore();
  c.beginPath();
  c.roundRect(-8, -12, 16, 26, 4);
  taOutline(c, 2);
  c.strokeStyle = '#ffe6a0';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(0, -12);
  c.quadraticCurveTo(2, -18, 6, -18);
  c.stroke();
});
export function taBomb(g, x, y, t, s = 1) {
  eaGlow(g, '#ff9de0', x, y, 19 * s, 0.7);
  eaPut(g, taCracker(), x, y, 21 * s, 28 * s, t * 12);
}
// 얼음 조각이 터져 나가는 별(어는 순간)
export function taIceStar(g, x, y, r, k) {
  if (k >= 1) return;
  const e = 1 - (1 - k) ** 3;
  g.save();
  g.translate(x, y);
  g.globalAlpha *= 1 - k;
  g.strokeStyle = '#8fe3ff';
  g.lineWidth = 4 * (1 - k) + 1;
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    g.moveTo(Math.cos(a) * r * (0.2 + 0.5 * e), Math.sin(a) * r * (0.2 + 0.5 * e));
    g.lineTo(Math.cos(a) * r * (0.5 + 0.6 * e), Math.sin(a) * r * (0.5 + 0.6 * e));
  }
  g.stroke();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 1.5;
  g.stroke();
  g.restore();
}
// 냉기 한 겹: 채워진 옅은 하늘빛 + 바깥 서리 가시(고리 두 겹이 되지 않게)
export function taFrostWave(g, x, y, r, k) {
  if (k >= 1) return;
  const e = 1 - (1 - k) ** 2;
  const d = r * (0.25 + 0.75 * e);
  g.save();
  g.translate(x, y);
  g.globalAlpha *= (1 - k) * 0.9;
  const fill = g.createRadialGradient(0, 0, d * 0.3, 0, 0, d);
  fill.addColorStop(0, 'rgba(160,230,255,0)');
  fill.addColorStop(1, 'rgba(160,230,255,0.5)');
  g.fillStyle = fill;
  g.beginPath();
  g.arc(0, 0, d, 0, TAU);
  g.fill();
  g.strokeStyle = '#e8fbff';
  g.lineWidth = 2.4;
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const long = 8 + (i % 3) * 6;
    g.moveTo(Math.cos(a) * (d - 2), Math.sin(a) * (d - 2));
    g.lineTo(Math.cos(a) * (d + long), Math.sin(a) * (d + long));
  }
  g.stroke();
  g.restore();
}
export const taHot = el => TA_HOT[el];
