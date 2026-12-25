// v0.28 새 무기 열 가지와 속성 여섯의 그림 조각(움직임은 core/tools.js · elements.js, 판 안에 놓는 일은 toolFx.js, 카드 속 작은 그림은 ui/kitDemo.js).
// 진화한 무기는 같은 조각에 속성 색 빛과 그 속성의 조각(번개 · 불꽃 · 눈 · 방울 · 바람 · 별)이 붙는다: 멀리서도 무엇과 합쳤는지 보여야 한다.
// 적의 공격 예고는 빨강이라 여기서는 빨강을 쓰지 않는다. 이 파일은 상태를 바꾸지 않는다.
import { TAU, clamp } from '../core/math.js';
import { eaBake, eaPut, eaGlow, eaFlame } from './emberArt.js';
import { KIT_ELEMENT_BY_ID } from '../core/kit.js';
import { PEN_INK, penBlob, penDot, penFigure, penLimb, penLine, penOnly, penPart, penSpike } from './pen.js';
import { vxBand, vxPalette, vxSwoosh } from './vfxArt.js';

const TA_INK = PEN_INK;
export const taColor = el => (el ? KIT_ELEMENT_BY_ID[el].color : null);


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
  eaGlow(g, taColor(el), x, y, r * 1.8, 0.5 * alpha);
  for (let i = 0; i < n; i++) {
    const a = t * (el === 'thunder' ? 6 : 3.2) + (i / n) * TAU + seed;
    taFleck(g, el, x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 1.12, clamp(r * 0.32, 3, 8), t, seed + i, 0.95 * alpha);
  }
}

// ── 파리채: (x, y)를 덮는 크기 r의 채. k = 0(머리 위) ~ 1(바닥에 닿음). a = 휘두르는 쪽 ──
const taHole = (p, x, y, w, h, r) => { // 반대로 도는 둥근 네모(테 안쪽 구멍)
  p.moveTo(x + r, y);
  p.arcTo(x, y, x, y + r, r);
  p.lineTo(x, y + h - r);
  p.arcTo(x, y + h, x + r, y + h, r);
  p.lineTo(x + w - r, y + h);
  p.arcTo(x + w, y + h, x + w, y + h - r, r);
  p.lineTo(x + w, y + r);
  p.arcTo(x + w, y, x + w - r, y, r);
  p.closePath();
};
const taPaddle = () => eaBake('ta-swatter', 200, 330, 1.4, c => {
  c.translate(0, -62);
  // 그물(테보다 먼저, 비친다)
  c.save();
  c.beginPath();
  c.roundRect(-84, -80, 168, 160, 30);
  c.clip();
  c.fillStyle = 'rgba(58,170,152,0.36)';
  c.fillRect(-90, -90, 180, 180);
  for (const [w, color, d] of [[8.6, 'rgba(16,58,66,0.75)', 1.4], [5.2, '#bff5e4', 0], [1.8, '#ffffff', -1.2]]) {
    c.lineWidth = w;
    c.strokeStyle = color;
    c.beginPath();
    for (let i = -3; i <= 3; i++) {
      c.moveTo(i * 24 + d, -90);
      c.lineTo(i * 24 + d, 90);
      c.moveTo(-92, i * 24 + d);
      c.lineTo(92, i * 24 + d);
    }
    c.stroke();
  }
  c.restore();
  penFigure(c, () => {
    // 자루 → 이음쇠 → 테
    penPart(c, '#dc9a4c', p => p.roundRect(-7.5, 80, 15, 144, 7), { shade: '#94552a', light: '#ffe2a4', sx: 4.4, sy: 1, lx: 2.6, ly: 1, line: 0 });
    penOnly(() => { for (let i = 0; i < 4; i++) penLine(c, 'rgba(84,40,20,0.75)', 3, p => { p.moveTo(-7, 184 + i * 9); p.lineTo(7, 180 + i * 9); }); });
    penPart(c, '#ffcb50', p => { p.moveTo(-19, 74); p.lineTo(19, 74); p.lineTo(10, 112); p.lineTo(-10, 112); p.closePath(); }, { shade: '#b87420', light: '#fff2b0', sx: 5, sy: 4, line: 1.6 });
    penPart(c, '#3fc0a4', p => { p.roundRect(-94, -90, 188, 180, 40); taHole(p, -73, -69, 146, 138, 22); }, { shade: '#1d7a76', light: '#b4ffe6', sx: 5.4, sy: 6, lx: 3.4, ly: 3.6, line: 1.4 });
  }, 4.4);
  // 테에 걸린 달빛
  penLine(c, 'rgba(255,255,255,0.85)', 4, p => { p.moveTo(-82, -28); p.lineTo(-82, -52); p.quadraticCurveTo(-82, -78, -56, -79); });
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

// ── 모기향 연기: 몽글몽글한 연기 송이가 고리를 이루고 천천히 돈다(가운데는 비워 인물이 보인다) ──
const taSmoke = el => eaBake(`ta-smoke${el || ''}`, 270, 270, 1.5, c => {
  // 진화하면 연기도 속성 색으로 짙어진다(전에는 둘레에 색 점만 돌아 진화한 티가 나지 않았다).
  // 연기 고리는 빙빙 도니 왼쪽 위 달빛 대신 가운데 등불을 받는다: 안쪽이 밝고 바깥이 어둡다
  const P = el ? vxPalette(taColor(el)) : ['#2f5a54', '#5f8a78', '#a4cdb0', '#dcf5dc'];
  const list = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + Math.sin(i * 2.3) * 0.05;
    list.push([a, 100 + Math.sin(i * 5.3) * 6, 23 + Math.sin(i * 3.1) * 7]);
    list.push([a + 0.2, 84 + Math.sin(i * 1.7) * 6, 15 + Math.sin(i * 4.1) * 4]);
  }
  const puff = (color, inward, k, extra = 0) => {
    c.fillStyle = color;
    c.beginPath();
    for (const [a, d, r] of list) {
      const x = Math.cos(a) * (d - r * inward);
      const y = Math.sin(a) * (d - r * inward);
      c.moveTo(x + r * k + extra, y);
      c.arc(x, y, r * k + extra, 0, TAU);
    }
    c.fill();
  };
  puff(P[0], 0, 1, 2.2);
  puff(P[1], 0, 1);
  puff(el === 'flame' ? '#ffa850' : P[2], 0.26, 0.9); // 밝은 면끼리 이어져야 구름이다. 송이마다 밝은 점을 찍으면 공처럼 보인다
});
const taSpiral = () => eaBake('ta-coil', 60, 60, 3, c => {
  const path = p => {
    for (let i = 0; i <= 64; i++) {
      const k = i / 64;
      const a = k * TAU * 2.5;
      const d = 3 + k * 20;
      if (i) p.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      else p.moveTo(Math.cos(a) * d, Math.sin(a) * d);
    }
  };
  penFigure(c, () => penLimb(c, '#57ab68', 5, path, { light: '#c4f2b8', inner: 0 }), 2);
  const a = TAU * 2.5;
  penBlob(c, '#ff9a3c', Math.cos(a) * 23, Math.sin(a) * 23, 4.2, 4.2, 0, { light: '#ffe9a0', line: 1.4 });
});
export function taCoil(g, x, y, r, t, el = null, alpha = 1) {
  g.save();
  g.translate(x, y);
  g.globalAlpha *= alpha;
  if (el) eaGlow(g, taColor(el), 0, 0, r * 1.15, 0.28);
  const s = (r / 124) * (1 + 0.03 * Math.sin(t * 1.7));
  g.globalAlpha *= el === 'flame' ? 0.7 : el ? 0.62 : 0.5; // 주황은 청록 땅에 비치면 갈색이 된다
  g.rotate(t * 0.4);
  g.drawImage(taSmoke(el), -135 * s, -135 * s, 270 * s, 270 * s);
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

// ── 분무기: 밀려 나가는 물결 넷 + 물방울(옅은 바탕은 부채꼴이 읽힐 만큼만) ──
export function taSpray(g, x, y, a, range, half, t, el = null, alpha = 1) {
  const P = vxPalette(taColor(el) || '#6cc8f4');
  g.save();
  g.translate(x, y);
  g.rotate(a);
  const base = g.globalAlpha * alpha;
  g.globalAlpha = base * 0.15;
  g.fillStyle = P[3];
  g.beginPath();
  g.moveTo(8, 0);
  g.arc(0, 0, range, -half, half);
  g.closePath();
  g.fill();
  for (let i = 0; i < 4; i++) {
    const k = (t * 1.45 + i / 4) % 1;
    const d = 18 + k * (range - 18);
    const h = half * (0.62 + 0.34 * k);
    const thick = 4 + 8 * k;
    const cx = d * Math.cos(h);
    const cy = d * Math.sin(h);
    g.globalAlpha = base * Math.min(1, k * 6) * (1 - k) ** 0.7 * 0.92;
    g.beginPath();
    g.arc(0, 0, d, -h, h);
    g.quadraticCurveTo(2 * (d - thick) - cx, 0, cx, -cy);
    g.closePath();
    g.strokeStyle = P[0];
    g.lineWidth = 2.6;
    g.stroke();
    g.fillStyle = P[2];
    g.fill();
    g.strokeStyle = P[4];
    g.lineWidth = 1.8;
    g.beginPath();
    g.arc(0, 0, d - 1, -h * 0.72, h * 0.5);
    g.stroke();
  }
  for (let i = 0; i < 9; i++) {
    const k = (t * 1.9 + i * 0.618) % 1;
    const off = Math.sin(i * 7.7) * half * 0.88;
    const d = 14 + k * range * 0.96;
    const r = 1.8 + k * 3;
    const px = Math.cos(off) * d;
    const py = Math.sin(off) * d;
    g.globalAlpha = base * Math.min(1, (1 - k) * 2.4);
    g.fillStyle = P[0];
    g.beginPath(); g.arc(px, py, r + 1.1, 0, TAU); g.fill();
    g.fillStyle = P[2];
    g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill();
    g.fillStyle = P[4];
    g.beginPath(); g.arc(px - r * 0.3, py - r * 0.3, r * 0.42, 0, TAU); g.fill();
  }
  g.restore();
  if (el) for (let i = 0; i < 6; i++) {
    const k = (t * 1.6 + i * 0.37) % 1;
    const off = a + Math.sin(i * 5.1 + 1) * half * 0.8;
    taFleck(g, el, x + Math.cos(off) * range * (0.15 + k * 0.8), y + Math.sin(off) * range * (0.15 + k * 0.8), 4 + k * 5, t, i, alpha * (1 - k * 0.7));
  }
}

// ── 팽이: 줄무늬가 도는 나무 팽이 ──
const taTopFrame = n => eaBake(`ta-top${n}`, 50, 56, 3, c => {
  penFigure(c, () => {
    penPart(c, '#c9d2e6', p => { p.moveTo(-4.4, 17); p.lineTo(4.4, 17); p.lineTo(0, 27); p.closePath(); }, { shade: '#7d88a6', line: 0.9 });
    penPart(c, '#ec9f4e', p => { p.moveTo(-20, -6); p.quadraticCurveTo(-19, 11, 0, 23); p.quadraticCurveTo(19, 11, 20, -6); p.closePath(); }, {
      shade: '#9c5226', light: '#ffdc9c', sx: 6, sy: 4.4, line: 1.1,
      inside: g => {
        // 도는 줄무늬(칸마다 비켜 간다)
        for (let i = -2; i < 4; i++) {
          g.strokeStyle = (i + 8) % 2 ? '#3fbfa2' : '#fff0c0';
          g.lineWidth = 4.6;
          g.beginPath();
          const q = -20 + (i + n / 4) * 14;
          g.moveTo(q, -8);
          g.quadraticCurveTo(q + 7, 2, q + 10, 10);
          g.stroke();
        }
        g.fillStyle = 'rgba(92,40,30,0.34)';
        g.beginPath(); g.moveTo(6, -8); g.quadraticCurveTo(12, 8, -2, 24); g.lineTo(24, 24); g.lineTo(24, -8); g.fill();
      },
    });
    penBlob(c, '#ffe2a2', 0, -6.4, 20.4, 7.8, 0, { shade: '#dca055', light: '#fffbe0', sx: 2.6, sy: 2.2, line: 1.1 });
    penOnly(() => penLine(c, '#3fbfa2', 2.8, p => p.ellipse(0, -6.4, 12.6, 4.4, 0, n * 1.57, n * 1.57 + 4.2)));
    penBlob(c, '#c8743a', 0, -11, 3.8, 5.4, 0, { shade: '#7c3e1e', light: '#ffc58a', line: 1 });
  }, 2.3);
});
export function taTop(g, x, y, r, t, seed = 0, el = null) {
  const s = (r / 19) * 0.92;
  if (el) taAura(g, el, x, y - 4 * s, r * 0.95, t, seed, 3);
  else eaGlow(g, '#ffd27a', x, y, r * 1.5, 0.3);
  // 바닥에 남는 도는 바람 자국 둘
  g.save();
  g.translate(x, y + 17 * s);
  g.scale(1, 0.4);
  const a = t * 11 + seed;
  vxSwoosh(g, 0, 0, 19 * s, a, a + 2.2, 6 * s, el ? taColor(el) : '#e8c890', 0.7);
  vxSwoosh(g, 0, 0, 19 * s, a + Math.PI, a + Math.PI + 2.2, 6 * s, el ? taColor(el) : '#e8c890', 0.7);
  g.restore();
  eaPut(g, taTopFrame(Math.floor(t * 18 + seed) % 4), x, y - 5 * s, 50 * s, 56 * s, Math.sin(t * 7 + seed) * 0.13);
}

// ── 부메랑 ──
const taBoomSprite = () => eaBake('ta-boomerang', 68, 68, 3, c => {
  const wing = p => {
    p.moveTo(-25, -18);
    p.quadraticCurveTo(-6, -24, 7, -9);
    p.quadraticCurveTo(23, 4, 20, 26);
    p.quadraticCurveTo(12, 31, 7, 24);
    p.quadraticCurveTo(6, 11, -5, 3);
    p.quadraticCurveTo(-13, -5, -26, -5);
    p.quadraticCurveTo(-32, -12, -25, -18);
    p.closePath();
  };
  penFigure(c, () => penPart(c, '#f0a040', wing, {
    shade: '#a64e1c', light: '#ffeab0', sx: 3.4, sy: 3.8, lx: 2, ly: 2.2, line: 0,
    inside: g => {
      g.strokeStyle = 'rgba(140,66,24,0.55)';
      g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(-15, -12); g.quadraticCurveTo(0, -9, 10, 8); g.stroke();
      for (const [px, py, rot] of [[-22, -12, 0.12], [14, 22, -1.35]]) {
        g.save(); g.translate(px, py); g.rotate(rot);
        g.fillStyle = '#35b79c'; g.fillRect(-7, -12, 9, 24);
        g.fillStyle = '#c8fff0'; g.fillRect(2, -12, 2.4, 24);
        g.restore();
      }
    },
  }), 2.6);
});
export function taBoomerang(g, x, y, r, t, seed = 0, el = null) {
  const a = t * 17 + seed;
  if (el) taAura(g, el, x, y, r * 0.95, t, seed, 3);
  vxSwoosh(g, x, y, r * 1.02, a - 2.5, a - 0.5, r * 0.62, el ? taColor(el) : '#ffc25e', 0.66);
  eaPut(g, taBoomSprite(), x, y, r * 2.85, r * 2.85, a);
}

// ── 굴렁쇠: 굴러가는 쇠 고리. 빛은 테를 따라서만 번진다(안쪽을 채우면 겹친 고리가 하얗게 탔다) ──
export function taHoop(g, x, y, r, t, dx, el = null, alpha = 1) {
  const lean = clamp(dx * 0.35, -0.35, 0.35);
  const a = t * 9 * (dx < 0 ? -1 : 1);
  const P = vxPalette(el ? taColor(el) : '#f0ae3e');
  // 테 굵기: 작을 때는 반지름을 따르고, 커지면 거의 그대로 둔다(진화한 큰 굴렁쇠 넷이 겹치면 굵은 관이 화면을 메웠다)
  const w = Math.min(r * 0.2, 3.2 + r * 0.045);
  const R = r - w * 0.7;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.rotate(lean);
  g.scale(0.82, 1);
  const base = g.globalAlpha;
  const arc = (d, a0, a1, w, color) => { g.beginPath(); g.arc(0, 0, d, a0, a1); g.lineWidth = w; g.strokeStyle = color; g.stroke(); };
  if (el) {
    g.globalAlpha = base * 0.26;
    arc(R, 0, TAU, w * 2.8, P[2]);
    g.globalAlpha = base;
  }
  arc(R, 0, TAU, w * 1.65, TA_INK);
  arc(R, 0, TAU, w, P[2]);
  g.lineCap = 'butt';
  arc(R + w * 0.23, -0.5, 2.2, w * 0.55, P[1]); // 오른쪽 아래 그늘
  arc(R - w * 0.1, 2.7, 5.1, w * 0.45, P[4]); // 왼쪽 위 빛
  // 고리에 달린 방울 셋(도는 것이 보이게)
  for (let i = 0; i < 3; i++) {
    const q = a + (i / 3) * TAU;
    const bx = Math.cos(q) * R;
    const by = Math.sin(q) * R;
    g.fillStyle = TA_INK;
    g.beginPath(); g.arc(bx, by, w * 1.02, 0, TAU); g.fill();
    g.fillStyle = '#ffc744';
    g.beginPath(); g.arc(bx, by, w * 0.72, 0, TAU); g.fill();
    g.fillStyle = '#fff6cc';
    g.beginPath(); g.arc(bx - w * 0.22, by - w * 0.25, w * 0.3, 0, TAU); g.fill();
  }
  g.restore();
  if (el) for (let i = 0; i < 4; i++) {
    const q = t * (el === 'thunder' ? 6 : 3.2) + (i / 4) * TAU;
    taFleck(g, el, x + Math.cos(q) * r * 0.98, y + Math.sin(q) * r * 1.06, clamp(r * 0.32, 3, 8), t, i, 0.95 * alpha);
  }
}

// ── 철퇴: 가시는 돌고 쇠공의 빛은 제자리에 남는다 ──
const taSpikes = () => eaBake('ta-flail-spikes', 76, 76, 3, c => penFigure(c, () => {
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; penSpike(c, Math.cos(a) * 13, Math.sin(a) * 13, a, i % 2 ? 19 : 22, 6.6, 0, ['#78829e', '#d5dcee', '#ffffff'], { line: 0.9 }); }
}, 2.4));
const taBallSprite = () => eaBake('ta-flail', 76, 76, 3, c => penFigure(c, () => {
  penBlob(c, '#69738f', 0, 0, 20.5, 20.5, 0, { shade: '#363c54', light: '#b9c4de', sx: 6.4, sy: 7.4, lx: 3.6, ly: 4.2, line: 0 });
  penOnly(() => {
    penLine(c, 'rgba(21,12,29,0.45)', 1.6, p => p.ellipse(0, 1, 20, 6.4, -0.42, 0.1, Math.PI - 0.1));
    for (const [px, py] of [[-10, 8.6], [-1.6, 7.4], [7, 3.4], [13, -2.4]]) { penDot(c, 'rgba(21,12,29,0.7)', px + 0.5, py + 0.7, 2.4); penDot(c, '#dfe6f6', px, py, 1.8); }
    penDot(c, '#f6f9ff', -8.4, -9.6, 4.6, 2.8, -0.7);
  });
}, 2));
export function taChain(g, x0, y0, x1, y1, el = null) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(2, Math.round(d / 7.4));
  const dir = Math.atan2(y1 - y0, x1 - x0);
  const P = vxPalette(el ? taColor(el) : '#aab4cc');
  g.save();
  // 마디를 두 번에 나눠 긋는다: 먹선 전부 → 쇠 전부(넓은 고리와 옆으로 선 고리가 번갈아)
  for (let pass = 0; pass < 2; pass++) {
    g.strokeStyle = pass ? P[2] : TA_INK;
    g.lineWidth = pass ? 2 : 4.4;
    g.beginPath();
    for (let i = 1; i < n; i++) {
      const k = i / n;
      const x = x0 + (x1 - x0) * k;
      const y = y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * 5;
      const wide = i % 2;
      const c = Math.cos(dir);
      const v = Math.sin(dir);
      if (wide) { g.moveTo(x + c * 4.4, y + v * 4.4); g.ellipse(x, y, 4.4, 2.9, dir, 0, TAU); } else { g.moveTo(x - c * 3.6, y - v * 3.6); g.lineTo(x + c * 3.6, y + v * 3.6); }
    }
    g.stroke();
  }
  g.restore();
}
export function taFlail(g, x, y, r, a, fast, t, el = null) {
  if (el) taAura(g, el, x, y, r * 0.95, t, 0, 4);
  else if (fast > 0.3) eaGlow(g, '#dfe8ff', x, y, r * 1.7, 0.4 * fast);
  eaPut(g, taSpikes(), x, y, r * 2.8, r * 2.8, a);
  eaPut(g, taBallSprite(), x, y, r * 2.8, r * 2.8);
}

// ── 징: 어깨 위에 매달린 놋쇠 징. hit = 막 울렸다(1 → 0) ──
const taGongSprite = () => eaBake('ta-gong', 54, 54, 3, c => penFigure(c, () => {
  penBlob(c, '#eda636', 0, 0, 21, 21, 0, { shade: '#a35c16', light: '#ffeaa0', sx: 4.6, sy: 5.4, lx: 2.6, ly: 3, line: 0 });
  penBlob(c, '#f8be4c', 0, 0, 14.4, 14.4, 0, { shade: '#c9832a', light: '#fff2b4', sx: 3, sy: 3.6, line: 1.4, ink: 'rgba(110,56,12,0.9)' });
  penBlob(c, '#ffdb70', 0, 0, 6.8, 6.8, 0, { shade: '#d8932c', light: '#fffce0', sx: 2, sy: 2.4, line: 1.2, ink: 'rgba(110,56,12,0.9)' });
  penOnly(() => { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.4; penDot(c, '#8a4a12', Math.cos(a) * 17.8, Math.sin(a) * 17.8, 1.3); } });
}, 2.6));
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
// 울림이 퍼지는 물결 하나(과녁 같은 겹고리가 되지 않게 띠 하나로)
// 퍼지는 소리 결: 밝은 앞줄 하나와 그 뒤에 끌리는 옅은 띠. v0.30: 굵은 도넛 고리는 몹의 예고 원처럼 보이고 안의 몹을 가렸다
export function taRipple(g, x, y, r, w, color, alpha) {
  if (alpha <= 0.02 || r < 1) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  const line = (d, wide, tone, k) => {
    if (d <= 0.5) return;
    g.beginPath();
    g.arc(x, y, d, 0, TAU);
    g.globalAlpha = was * alpha * k;
    g.strokeStyle = tone;
    g.lineWidth = wide;
    g.stroke();
  };
  line(r - w * 1.5, w * 1.7, P[2], 0.16);
  line(r - w * 0.55, w, P[2], 0.36);
  line(r, w * 0.32 + 1, P[4], 0.95);
  g.globalAlpha = was;
}
export function taWave(g, x, y, r, max, t, el = null) {
  const k = clamp(r / max, 0, 1);
  const alpha = Math.min(1, (1 - k) * 1.7);
  if (alpha <= 0.02) return;
  taRipple(g, x, y, r, 15 * (1 - k * 0.5), taColor(el) || 'gold', alpha);
  if (el) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + t;
    taFleck(g, el, x + Math.cos(a) * r, y + Math.sin(a) * r, 6, t, i, alpha);
  }
}

// ── 벌집과 벌 ──
const taHiveSprite = () => eaBake('ta-hive', 48, 52, 3, c => penFigure(c, () => {
  for (const [y, rx] of [[15, 14], [8, 18], [0, 18.6], [-8, 15.4], [-15, 9.4]]) penBlob(c, '#f3b23c', 0, y, rx, 6.4, 0, { shade: '#b06818', light: '#ffe894', sx: 3, sy: 2.6, lx: 1.6, ly: 1.8, line: 1.2, ink: 'rgba(96,46,8,0.85)' });
  penOnly(() => {
    penDot(c, '#2b1408', 0, 7, 5.6, 5.8);
    penLine(c, '#ffe9a0', 1.6, p => p.arc(0, 7, 6.6, 3.4, 5.4));
    penDot(c, '#ffd23f', 11, 17, 2.6, 4.4);
    penDot(c, '#fff8d0', 10.2, 15.8, 0.9, 1.6);
  });
}, 2.4));
export function taHive(g, x, y, s) {
  eaPut(g, taHiveSprite(), x, y, 48 * s, 52 * s);
}
const taBeeSprite = up => eaBake(`ta-bee${up}`, 38, 32, 4, c => {
  const wing = (side, rot) => {
    c.save();
    c.translate(-1 + side * 1.6, -4);
    c.rotate(rot);
    penBlob(c, '#dff4ff', 0, -6.6, 4.2, 7.8, 0, { shade: '#9cc6e2', light: '#ffffff', line: 0.7 });
    c.restore();
  };
  penFigure(c, () => {
    wing(1, up ? 0.5 : 1.15);
    penPart(c, '#f0d8a0', p => { p.moveTo(-9.6, 0.4); p.lineTo(-16.4, 2.4); p.lineTo(-9.6, 4.4); p.closePath(); }, { line: 0.6 });
    penBlob(c, '#ffc93a', 0, 2, 11, 7.6, 0, {
      shade: '#c47d16', light: '#fff0a0', sx: 2.4, sy: 3, line: 0.8,
      inside: g => { g.fillStyle = '#2a1626'; g.beginPath(); g.ellipse(-4.6, 2, 2, 9, 0.1, 0, TAU); g.fill(); g.beginPath(); g.ellipse(2, 2, 2, 9, 0.1, 0, TAU); g.fill(); },
    });
    wing(-1, up ? -0.4 : -1.0);
    penOnly(() => { penDot(c, '#ffffff', 7.6, 0.2, 2, 2.3); penDot(c, '#1a0f22', 8.3, 0.7, 1.1, 1.4); penLine(c, '#1a0f22', 1.1, p => { p.moveTo(5.4, -2.6); p.lineTo(9.4, -1.6); }); });
  }, 2);
});
export function taBee(g, x, y, s, t, seed = 0, flip = false, el = null) {
  if (el) {
    eaGlow(g, taColor(el), x, y, 19 * s, 0.75);
    taFleck(g, el, x - (flip ? -9 : 9) * s, y + 1, 4.4 * s, t, seed, 0.95);
  }
  eaPut(g, taBeeSprite(Math.floor(t * 26 + seed) % 2), x, y + Math.sin(t * 9 + seed) * 1.4, 29 * s, 24.4 * s, 0, flip);
}

// ── 지뢰: 등 달린 납작한 쇠 원반. armed면 노란 불이 깜박인다 ──
const taMineSprite = () => eaBake('ta-mine', 48, 38, 3, c => penFigure(c, () => {
  for (let i = 0; i < 5; i++) { const a = Math.PI * (0.08 + i * 0.21); penPart(c, '#5d6886', p => p.roundRect(Math.cos(a) * 17 - 2.4, 5 + Math.sin(a) * 9 - 2, 4.8, 5.6, 1.6), { shade: '#363e56', line: 0.7 }); }
  penBlob(c, '#3e4862', 0, 5, 18.6, 11, 0, { shade: '#252c42', light: '#66728f', sx: 2, sy: 3, line: 0.8 });
  penBlob(c, '#8e9bbb', 0, 0, 18.6, 11, 0, { shade: '#59658a', light: '#dbe4f6', sx: 3.4, sy: 3, lx: 1.8, ly: 1.8, line: 1 });
  penOnly(() => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; penDot(c, '#333c55', Math.cos(a) * 13, Math.sin(a) * 7.4, 1.9, 1.3); } });
  penBlob(c, '#ffc93a', 0, -3, 7, 5.6, 0, { shade: '#d07c1c', light: '#fff6b8', sx: 2, sy: 2, line: 1.2 });
  penOnly(() => penDot(c, '#fffdf0', -2.2, -5, 2, 1.2, -0.4));
}, 2.3));
export function taMine(g, x, y, t, armed, seed = 0, el = null, s = 1) {
  const blink = armed ? 0.5 + 0.5 * Math.sin(t * 6 + seed) : 0;
  if (el) {
    eaGlow(g, taColor(el), x, y, 26 * s, 0.55);
    taFleck(g, el, x, y - 13 * s, 5 * s, t, seed, 0.9);
  }
  eaPut(g, taMineSprite(), x, y, 37 * s, 29 * s);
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
  // 어두운 테 → 진한 노랑 → 밝은 심(더하기 합성을 쓰지 않아 여러 가닥이 겹쳐도 가닥이 남는다)
  for (const [w, color] of [[7.4, 'rgba(98,44,10,0.55)'], [4.8, '#ffc928'], [2, '#fffbd8']]) {
    g.strokeStyle = color;
    g.lineWidth = w * wide;
    g.stroke();
  }
  g.restore();
}
// 독 웅덩이 · 독 구름(kind 'pool' | 'cloud')
// v0.30: 속까지 초록으로 채우면 풀밭이나 덤불처럼 보였다. 속은 어둡고 테가 빛나는 웅덩이, 구름은 감기는 결만 남긴다
const taPoolSprite = cloud => eaBake(cloud ? 'ta-cloud' : 'ta-pool', 128, 128, 1.6, c => {
  if (cloud) {
    const body = c.createRadialGradient(0, 0, 6, 0, 0, 50);
    body.addColorStop(0, 'rgba(206,255,96,0.34)');
    body.addColorStop(0.7, 'rgba(168,240,60,0.2)');
    body.addColorStop(1, 'rgba(168,240,60,0)');
    c.fillStyle = body;
    c.fillRect(-52, -52, 104, 104);
    for (const [r, from, span, w, color] of [[15, 0.4, 3.4, 5, 'rgba(238,255,170,0.85)'], [27, 2.6, 2.8, 5, 'rgba(214,255,110,0.75)'], [39, 5, 2.4, 5, 'rgba(196,250,90,0.62)'], [40, 1.6, 1.7, 4, 'rgba(196,250,90,0.5)']]) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(0, 0, r, from, from + span);
      c.arc(Math.cos(from) * w, Math.sin(from) * w, r - w * 0.5, from + span, from, true);
      c.fill();
    }
    return;
  }
  const goo = (k, dy = 0) => {
    c.beginPath();
    for (let i = 0; i <= 44; i++) {
      const a = (i / 44) * TAU;
      const d = (50 + Math.sin(a * 5) * 4.4 + Math.sin(a * 3 + 1) * 3.6) * k;
      if (i) c.lineTo(Math.cos(a) * d, Math.sin(a) * d * 0.72 + dy);
      else c.moveTo(Math.cos(a) * d, Math.sin(a) * d * 0.72 + dy);
    }
    c.closePath();
  };
  c.fillStyle = 'rgba(196,255,90,0.2)';
  goo(1.12);
  c.fill();
  c.fillStyle = '#d4ff6e';
  goo(1);
  c.fill();
  c.fillStyle = '#2f5d14';
  goo(0.9, 1.4);
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = '#4f8f1e';
  goo(0.88, 7);
  c.fill();
  c.fillStyle = 'rgba(200,255,110,0.35)';
  c.beginPath();
  c.ellipse(-12, 14, 26, 7, -0.1, 0, TAU);
  c.fill();
  c.restore();
});
export function taPool(g, x, y, r, t, seed, cloud, alpha) {
  if (alpha <= 0.02) return;
  const s = (r / (cloud ? 44 : 50)) * (1 + 0.04 * Math.sin(t * 3 + seed));
  g.save();
  g.globalAlpha *= alpha;
  if (cloud) {
    // 두 겹이 반대로 돈다 + 떠오르는 방울 셋
    eaPut(g, taPoolSprite(true), x, y, 128 * s, 128 * s, t * 0.7 + seed);
    eaPut(g, taPoolSprite(true), x, y, 88 * s, 88 * s, -t * 1.1 + seed);
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.55 + i / 3 + seed * 0.37) % 1;
      taFleck(g, 'venom', x + Math.sin(seed + i * 2.1 + t) * r * 0.5, y + r * (0.4 - k * 0.9), 4 + (i % 2) * 1.6, t, seed + i, Math.sin(k * Math.PI));
    }
  } else {
    eaPut(g, taPoolSprite(false), x, y, 128 * s, 128 * s, 0, seed % 2 === 1);
    // 거품 넷이 차례로 부풀었다 터진다
    const was = g.globalAlpha;
    for (let i = 0; i < 4; i++) {
      const k = (t * 0.8 + i * 0.27 + seed * 0.41) % 1;
      const bx = x + Math.sin(seed * 1.7 + i * 2.3) * r * 0.62;
      const by = y + Math.cos(seed * 2.1 + i * 1.9) * r * 0.36;
      const q = r * 0.13 * (0.4 + 0.9 * k);
      g.globalAlpha = was * (k > 0.86 ? (1 - k) / 0.14 : 0.95);
      g.fillStyle = '#d4ff6e';
      g.beginPath(); g.arc(bx, by, q, 0, TAU); g.fill();
      g.fillStyle = '#6fae2a';
      g.beginPath(); g.arc(bx, by + q * 0.1, q * 0.74, 0, TAU); g.fill();
      g.fillStyle = '#f6ffd6';
      g.beginPath(); g.arc(bx - q * 0.3, by - q * 0.34, q * 0.24, 0, TAU); g.fill();
    }
  }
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
const taCracker = () => eaBake('ta-cracker', 32, 42, 3, c => penFigure(c, () => {
  penLine(c, '#ffe6a0', 2.4, p => { p.moveTo(0, -11); p.quadraticCurveTo(2, -18, 6, -18); });
  penPart(c, '#ff6fc2', p => p.roundRect(-8.4, -12, 16.8, 27, 4), {
    shade: '#b03488', light: '#ffc9ea', sx: 4, sy: 2, line: 0.9,
    inside: g => { g.fillStyle = '#fff0b0'; g.fillRect(-10, -5.4, 20, 4.4); g.fillRect(-10, 5.4, 20, 4.4); g.fillStyle = 'rgba(120,40,90,0.32)'; g.fillRect(4, -14, 6, 32); },
  });
  penOnly(() => { penDot(c, '#ff9a3c', 6.6, -18.4, 3.2); penDot(c, '#fff6c0', 6.2, -18.8, 1.6); });
}, 2.1));
export function taBomb(g, x, y, t, s = 1) {
  eaGlow(g, '#ff9de0', x, y, 19 * s, 0.7);
  eaPut(g, taCracker(), x, y, 21 * s, 28 * s, t * 12);
}
// 얼음 조각이 터져 나가는 별(어는 순간)
const taShard = (g, a, d, len, w) => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  g.moveTo(c * (d + len), s * (d + len));
  g.lineTo(c * (d + len * 0.36) - s * w, s * (d + len * 0.36) + c * w);
  g.lineTo(c * d, s * d);
  g.lineTo(c * (d + len * 0.36) + s * w, s * (d + len * 0.36) - c * w);
  g.closePath();
};
function taIceShards(g, n, turn, d, len, w, alpha) {
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha;
  g.beginPath();
  for (let i = 0; i < n; i++) taShard(g, turn + (i / n) * TAU, d, len * (i % 2 ? 0.7 : 1), w);
  g.strokeStyle = '#1f5478';
  g.lineWidth = 2.4;
  g.lineJoin = 'round';
  g.stroke();
  g.fillStyle = '#8fdcff';
  g.fill();
  g.beginPath();
  for (let i = 0; i < n; i++) taShard(g, turn + (i / n) * TAU - 0.02, d + len * 0.1, len * (i % 2 ? 0.7 : 1) * 0.66, w * 0.42);
  g.fillStyle = '#f2fdff';
  g.fill();
  g.globalAlpha = base;
}
export function taIceStar(g, x, y, r, k) {
  if (k >= 1) return;
  const e = 1 - (1 - k) ** 3;
  g.save();
  g.translate(x, y);
  taIceShards(g, 6, 0.3, r * (0.16 + 0.62 * e), r * 0.62 * (1 - k * 0.5), 3.4 * (1 - k * 0.6), Math.min(1, (1 - k) * 2));
  g.restore();
}
// 냉기 한 겹: 서리 띠 하나 + 바깥으로 돋는 얼음 가시(고리 두 겹이 되지 않게)
export function taFrostWave(g, x, y, r, k) {
  if (k >= 1) return;
  const e = 1 - (1 - k) ** 2;
  const d = r * (0.25 + 0.75 * e);
  vxBand(g, x, y, d, 9 * (1 - k) + 1.6, '#8fdcff', Math.min(1, (1 - k) * 1.5) * 0.8);
  g.save();
  g.translate(x, y);
  taIceShards(g, 16, 0.1, d - 2, 17 * (1 - k * 0.6), 4 * (1 - k * 0.5), Math.min(1, (1 - k) * 1.8));
  g.restore();
}
