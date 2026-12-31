// v0.31 피오 · 다올만 드는 무기와 그 진화의 모습(움직임 core/charTools.js, 놓는 자리 charFx.js). 도담의 것은 buildArt.js.
// 규칙은 castArt.js와 같다: 먹선 없이 하얀 속 → 색 테 → 번짐. 진화 전에는 언제나 금빛('light'), 진화하면 속성 색.
// color = 'light' 또는 속성 색(toolArt.taColor). t = 초, k = 0~1 진행.
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { hsPin, hsPut } from './heroSheet.js';
import { liBody, liCanvas, liDisc, liParse, liRgba, liTail } from './lightArt.js';
import { penHash } from './pen.js';
import { lyHalo } from './toolLight.js';
import { vxPalette, vxPlain } from './vfxArt.js';

const chSprites = new Map();
export function chBake(key, w, h, px, draw) {
  let canvas = chSprites.get(key);
  if (!canvas) {
    canvas = liCanvas(w * px, h * px);
    const g = canvas.getContext('2d');
    g.scale(px, px);
    g.translate(w / 2, h / 2);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    draw(g);
    chSprites.set(key, canvas);
  }
  return canvas;
}
export const chCut = (c, w) => { c.globalCompositeOperation = 'destination-out'; c.lineWidth = w; };
// 잎사귀 모양(뾰족한 두 끝)
export function chLeaf(c, x0, y0, x1, y1, w, at = 0.4) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d = Math.hypot(dx, dy) || 1;
  const nx = (-dy / d) * w;
  const ny = (dx / d) * w;
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(x0 + dx * at + nx, y0 + dy * at + ny, x1, y1);
  c.quadraticCurveTo(x0 + dx * at - nx, y0 + dy * at - ny, x0, y0);
  c.fill();
}
const chPoly = (c, points) => { c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };

// ── 산탄 ── 빛 알갱이(오른쪽이 앞)
const chShotBody = color => chBake(`shot|${color}`, 64, 22, 2, g => {
  const P = vxPalette(color);
  liDisc(g, 12, 0, 11, [[0, liRgba(P[2], 0.75)], [1, liRgba(P[2], 0)]]);
  g.translate(14, 0);
  liTail(g, 40, 5.4, P[4], P[2]);
  liTail(g, 22, 3.1, '#ffffff', P[4]);
});
// 총구에서 터지는 부채꼴 불빛. t = 쏜 뒤 흐른 초
const chMuzzleBody = color => chBake(`muzzle|${color}`, 150, 130, 1.4, g => {
  const P = vxPalette(color);
  g.translate(-66, 0);
  for (const [n, len, w, tone, tail] of [[9, 104, 9, P[3], P[2]], [7, 74, 6, '#ffffff', P[4]]]) {
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 1.06;
      g.save();
      g.rotate(a);
      g.rotate(Math.PI); // 머리가 총구, 뾰족한 끝이 바깥
      liTail(g, len * (0.78 + penHash(i, n) * 0.32), w * (0.7 + penHash(i, n + 3) * 0.6), tone, tail);
      g.restore();
    }
  }
  liDisc(g, 14, 0, 22, [[0, '#ffffff'], [0.45, liRgba(P[4], 0.9)], [1, liRgba(P[2], 0)]]);
});

// ── 해바라기 ── 발밑에 누운 큰 꽃(위에서 본 모양). 180×180
const chPetalRing = color => liBody(`ch-petals|${color}`, 190, 190, 1.3, vxPalette(color), c => {
  for (const [n, from, to, w, turn] of [[17, 34, 86, 13, 0], [17, 34, 68, 11, TAU / 34]]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + turn;
      chLeaf(c, Math.cos(a) * from * 0.6, Math.sin(a) * from * 0.6, Math.cos(a) * to, Math.sin(a) * to, w, 0.52);
    }
  }
  // 꽃잎 사이의 골
  chCut(c, 2.4);
  for (let i = 0; i < 17; i++) {
    const a = ((i + 0.5) / 17) * TAU;
    c.beginPath();
    c.moveTo(Math.cos(a) * 36, Math.sin(a) * 36);
    c.lineTo(Math.cos(a) * 64, Math.sin(a) * 64);
    c.stroke();
  }
}, { rim: 6, glow: 14 });
// 가운데는 짙은 판에 빛나는 씨가 나선으로 박힌다
const chSunflowerBody = color => chBake(`sunflower|${color}`, 190, 190, 1.3, g => {
  const P = vxPalette(color);
  g.drawImage(chPetalRing(color), -95, -95, 190, 190);
  g.fillStyle = P[0];
  g.beginPath();
  g.arc(0, 0, 35, 0, TAU);
  g.fill();
  g.strokeStyle = P[2];
  g.lineWidth = 4;
  g.stroke();
  for (let i = 0; i < 58; i++) {
    const d = 4.1 * Math.sqrt(i + 0.4);
    const a = i * 2.39996;
    g.fillStyle = i < 18 ? P[4] : i < 38 ? P[3] : P[2];
    g.beginPath();
    g.arc(Math.cos(a) * d, Math.sin(a) * d, 1.9, 0, TAU);
    g.fill();
  }
});
const chSeedBody = color => liBody(`ch-seed|${color}`, 46, 26, 2, vxPalette(color), c => {
  c.beginPath();
  c.moveTo(16, 0);
  c.bezierCurveTo(8, -8.6, -8, -9.4, -14, 0);
  c.bezierCurveTo(-8, 9.4, 8, 8.6, 16, 0);
  c.fill();
  chCut(c, 1.7);
  c.beginPath();
  c.moveTo(-9, -3.4);
  c.quadraticCurveTo(0, -4.4, 10, -1.6);
  c.moveTo(-9, 3.4);
  c.quadraticCurveTo(0, 4.4, 10, 1.6);
  c.stroke();
}, { rim: 3.6, glow: 6 });

// ── 저격 ── 과녁을 겨누는 모서리 넷과 점선(빨강은 적의 예고라 쓰지 않는다)
export function chReticle(g, x, y, r, k, color = 'light', alpha = 1) {
  if (alpha <= 0.02) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  const s = r * (1.9 - 0.9 * easeOutCubic(k));
  g.save();
  g.translate(x, y);
  g.rotate((1 - k) * 0.7);
  for (const [w, tone, q] of [[6, P[1], 0.55], [3, '#ffffff', 1]]) {
    g.globalAlpha = was * alpha * q;
    g.strokeStyle = tone;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const sx = i % 2 ? 1 : -1;
      const sy = i < 2 ? -1 : 1;
      g.moveTo(sx * s, sy * s * 0.52);
      g.lineTo(sx * s, sy * s);
      g.lineTo(sx * s * 0.52, sy * s);
    }
    g.stroke();
  }
  g.fillStyle = P[3];
  g.beginPath();
  g.arc(0, 0, 3.4, 0, TAU);
  g.fill();
  g.restore();
  g.globalAlpha = was;
}
// 한 줄로 꿰뚫은 빛. t = 쏜 뒤 흐른 초(0.26초에 가늘어지며 사라진다)
const chBeamBody = color => chBake(`beam|${color}`, 256, 40, 1, g => {
  const P = vxPalette(color);
  const strip = (h, tone, a0, a1) => {
    const grad = g.createLinearGradient(-128, 0, 128, 0);
    grad.addColorStop(0, liRgba(tone, a0));
    grad.addColorStop(0.12, liRgba(tone, a1));
    grad.addColorStop(0.72, liRgba(tone, a1));
    grad.addColorStop(1, liRgba(tone, 0));
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(-128, -h * 0.42);
    g.quadraticCurveTo(0, -h, 128, -h * 0.12);
    g.lineTo(128, h * 0.12);
    g.quadraticCurveTo(0, h, -128, h * 0.42);
    g.fill();
  };
  strip(19, P[2], 0.1, 0.3);
  strip(12, P[2], 0.4, 0.85);
  strip(7.4, P[4], 0.8, 1);
  strip(4.6, '#ffffff', 1, 1);
});

// ── 빛의 창 ── 오른쪽을 겨눈 창. 200×52
const chSpearBody = color => liBody(`ch-spear|${color}`, 214, 60, 1.4, vxPalette(color), c => {
  // 날: 길고 뾰족한 잎 + 양옆의 갈고리
  c.beginPath();
  c.moveTo(98, 0);
  c.quadraticCurveTo(66, -15, 40, -11.5);
  c.quadraticCurveTo(33, -8, 28, 0);
  c.quadraticCurveTo(33, 8, 40, 11.5);
  c.quadraticCurveTo(66, 15, 98, 0);
  c.fill();
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(38, side * 5);
    c.quadraticCurveTo(30, side * 22, 6, side * 23);
    c.quadraticCurveTo(22, side * 14, 24, side * 3);
    c.closePath();
    c.fill();
  }
  c.beginPath();
  c.roundRect(-94, -3.8, 128, 7.6, 3.8);
  c.fill();
  for (const x of [18, 6, -78]) {
    c.beginPath();
    c.roundRect(x - 3.6, -7.6, 7.2, 15.2, 3.4);
    c.fill();
  }
  c.beginPath();
  c.moveTo(-90, -8);
  c.lineTo(-104, 0);
  c.lineTo(-90, 8);
  c.closePath();
  c.fill();
  chCut(c, 2.4);
  c.beginPath();
  c.moveTo(38, 0);
  c.lineTo(82, 0);
  c.stroke();
}, { rim: 4.6, glow: 11 });

// ── 핑퐁 ── 튕기는 하얀 공
const chBallBody = color => liBody(`ch-ball|${color}`, 48, 48, 2, vxPalette(color), c => {
  c.beginPath();
  c.arc(0, 0, 14, 0, TAU);
  c.fill();
  chCut(c, 1.6);
  c.beginPath();
  c.arc(-7, -5, 15, -0.5, 1.5);
  c.stroke();
}, { rim: 5, glow: 8 });
// ── 핀볼 ── 부딪히면 튕겨 내는 기둥(위가 볼록한 접시)과 쇠구슬
const chPostBody = color => liBody(`ch-post|${color}`, 96, 88, 1.6, vxPalette(color), c => {
  c.beginPath();
  c.ellipse(0, 14, 34, 20, 0, 0, TAU);
  c.fill();
  c.beginPath();
  c.ellipse(0, -4, 30, 21, 0, 0, TAU);
  c.fill();
  chCut(c, 3.2);
  c.beginPath();
  c.ellipse(0, -4, 30.5, 21, 0, 0.12, Math.PI - 0.12);
  c.stroke();
  c.lineWidth = 2.6;
  c.beginPath();
  c.ellipse(0, -6, 21, 14, 0, 0, TAU);
  c.stroke();
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const q = -Math.PI / 2 + (i / 10) * TAU;
    const d = i % 2 ? 4.6 : 10.6;
    c[i ? 'lineTo' : 'moveTo'](Math.cos(q) * d, -6 + Math.sin(q) * d * 0.7);
  }
  c.closePath();
  c.fill();
}, { rim: 5, glow: 9 });
const chSteelBody = color => chBake(`steel|${color}`, 100, 100, 1.8, g => {
  const P = vxPalette(color);
  liDisc(g, 0, 0, 48, [[0, liRgba(P[2], 0.8)], [0.6, liRgba(P[2], 0.5)], [1, liRgba(P[2], 0)]]);
  const ball = g.createRadialGradient(-10, -12, 2, 0, 0, 30);
  ball.addColorStop(0, '#ffffff');
  ball.addColorStop(0.36, '#ffffff');
  ball.addColorStop(0.66, P[4]);
  ball.addColorStop(0.86, P[3]);
  ball.addColorStop(1, P[2]);
  g.fillStyle = ball;
  g.beginPath();
  g.arc(0, 0, 29, 0, TAU);
  g.fill();
  // 쇠구슬 아래쪽에 비친 땅
  g.fillStyle = liRgba(P[1], 0.42);
  g.beginPath();
  g.arc(0, 0, 25.5, 0.25, Math.PI - 0.25);
  g.quadraticCurveTo(0, 14, 24.7, 6.3);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.beginPath();
  g.ellipse(-10, -13, 9, 5.6, -0.7, 0, TAU);
  g.fill();
});

// ── 분신 · 수호신 ── 주인공 그림을 빛으로 바꾼다: 어두운 곳은 진한 색, 밝은 곳은 하얗게(얼굴과 옷 주름이 남는다)
export function chSpirit(who, name, color, px = 2.4, staff = false) {
  return chBake(`spirit|${who}|${name}|${color}|${staff}`, 84, 92, px, g => {
    const P = vxPalette(color);
    g.save();
    g.translate(0, 34);
    hsPut(g, who, 'play', name);
    const pin = staff ? hsPin(who, name) : null;
    if (pin) {
      g.translate(pin[0], pin[1]);
      g.rotate(pin[2]);
      hsPut(g, who, 'play', 'staff0');
      hsPut(g, who, 'play', 'hand');
    }
    g.restore();
    const { canvas } = g;
    let image = null;
    try { image = g.getImageData(0, 0, canvas.width, canvas.height); } catch { return; } // 그림을 읽을 수 없는 곳이면 제 색 그대로 쓴다
    const { data } = image;
    const tones = [P[1], P[2], P[3], P[4], '#ffffff'].map(liParse);
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) continue;
      const lum = (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 255;
      const q = clamp((lum - 0.06) * 1.5, 0, 0.999) * 4;
      const n = Math.floor(q);
      for (let c = 0; c < 3; c++) data[i + c] = tones[n][c] + (tones[n + 1][c] - tones[n][c]) * (q - n);
    }
    g.putImageData(image, 0, 0);
  });
}
// 발밑이 (x, y)인 빛 사람. s = 키 배수
export function chSpiritPut(g, who, name, x, y, s, color, flip, alpha = 1, staff = false) {
  if (alpha <= 0.02) return;
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.save();
  g.translate(x, y);
  g.scale(flip ? -s : s, s);
  g.drawImage(chSpirit(who, name, color, 2.4, staff), -42, -80, 84, 92);
  g.restore();
  g.globalAlpha = was;
}
// 수호신이 휘두르는 등불 지팡이: 손(hx, hy)에서 바깥 끝(tx, ty)까지
const chStaffBody = color => liBody(`ch-staff|${color}`, 236, 84, 1.3, vxPalette(color), c => {
  c.beginPath();
  c.roundRect(-112, -5, 176, 10, 5);
  c.fill();
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(58, 0);
  c.quadraticCurveTo(78, -30, 98, -10);
  c.stroke();
  c.beginPath();
  c.ellipse(90, 8, 15, 19, 0.2, 0, TAU);
  c.fill();
  for (const y of [-12, 27]) {
    c.beginPath();
    c.roundRect(80, y, 21, 6, 3);
    c.fill();
  }
  chCut(c, 2.6);
  c.beginPath();
  c.moveTo(84, -6);
  c.quadraticCurveTo(80, 8, 85, 22);
  c.moveTo(95, -6);
  c.quadraticCurveTo(100, 8, 96, 22);
  c.stroke();
}, { rim: 5, glow: 13 });

// ── 실 ── 지나온 길에 남는 굵은 빛줄기. 앞 점일수록 오래돼 가늘고 옅다. 빛 알갱이가 내 쪽으로 흐른다. core = 하얀 심만(조명 위에 한 번 더)
export function chThread(g, points, w, t, color = 'light', alpha = 1, core = false) {
  const n = points.length;
  if (n < 2 || alpha <= 0.02) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  const bands = Math.min(6, n - 1);
  g.save();
  g.lineJoin = 'round';
  for (const [wide, tone, q, cap] of core ? [[0.56, '#ffffff', 0.85, 'round']] : [[3, P[2], 0.24, 'butt'], [1.3, P[2], 0.95, 'round'], [0.66, '#ffffff', 1, 'round']]) {
    g.strokeStyle = tone;
    g.lineCap = cap;
    for (let b = 0; b < bands; b++) {
      const i0 = Math.floor((b * (n - 1)) / bands);
      const i1 = Math.floor(((b + 1) * (n - 1)) / bands);
      const k = (b + 1) / bands;
      g.globalAlpha = was * alpha * q * (0.4 + 0.6 * k);
      g.lineWidth = w * wide * (0.5 + 0.5 * k);
      g.beginPath();
      g.moveTo(points[i0].x, points[i0].y);
      for (let i = i0 + 1; i <= i1; i++) g.lineTo(points[i].x, points[i].y);
      g.stroke();
    }
  }
  if (!core) {
    g.fillStyle = '#ffffff';
    let next = (t * 130) % 58;
    let run = 0;
    for (let i = 1; i < n; i++) {
      const p = points[i];
      const q = points[i - 1];
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      while (run + d >= next && d > 0) {
        const k = (next - run) / d;
        g.globalAlpha = was * alpha * (0.35 + 0.65 * (i / n));
        g.beginPath();
        g.arc(q.x + (p.x - q.x) * k, q.y + (p.y - q.y) * k, w * 0.74, 0, TAU);
        g.fill();
        next += 58;
      }
      run += d;
    }
  }
  g.restore();
  g.globalAlpha = was;
}
// ── 장판 ── 빛실로 뜬 동그란 깔개. 반지름 100 기준
const chLaceBody = color => chBake(`lace|${color}`, 224, 224, 1.5, g => {
  const P = vxPalette(color);
  liDisc(g, 0, 0, 104, [[0, liRgba(P[3], 0.34)], [0.55, liRgba(P[2], 0.24)], [0.92, liRgba(P[2], 0.3)], [1, liRgba(P[2], 0)]]);
  const draw = (w, tone, q) => {
    g.strokeStyle = liRgba(tone, q);
    g.lineWidth = w;
    // 가운데 꽃
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      g.beginPath();
      g.ellipse(Math.cos(a) * 17, Math.sin(a) * 17, 13, 6.4, a, 0, TAU);
      g.stroke();
    }
    for (const r of [36, 68]) {
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.stroke();
    }
    // 두 고리 사이의 부챗살
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      const b = a + TAU / 32;
      g.beginPath();
      g.moveTo(Math.cos(a) * 36, Math.sin(a) * 36);
      g.quadraticCurveTo(Math.cos(b) * 62, Math.sin(b) * 62, Math.cos(b) * 68, Math.sin(b) * 68);
      g.quadraticCurveTo(Math.cos(b) * 62, Math.sin(b) * 62, Math.cos(a + TAU / 16) * 36, Math.sin(a + TAU / 16) * 36);
      g.stroke();
    }
    // 가장자리의 고리 코
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * TAU;
      g.beginPath();
      g.arc(Math.cos(a) * 80, Math.sin(a) * 80, 15.5, a - 1.86, a + 1.86);
      g.stroke();
    }
  };
  draw(8, P[2], 0.3);
  draw(3.8, P[3], 0.95);
  draw(1.8, '#ffffff', 1);
});
export function chLace(g, x, y, r, a, color = 'light', alpha = 1) {
  if (alpha <= 0.02) return;
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  const s = r * 2.24;
  g.save();
  g.translate(x, y);
  g.scale(1, 0.94);
  g.rotate(a);
  g.drawImage(chLaceBody(color), -s / 2, -s / 2, s, s);
  g.restore();
  g.globalAlpha = was;
}
// ── 꽃밭 ── 빛으로 된 풀밭과 꽃
const chMeadowBody = color => chBake(`meadow|${color}`, 224, 224, 1.2, g => {
  const P = vxPalette(color);
  liDisc(g, 0, 0, 104, [[0, liRgba(P[2], 0.42)], [0.7, liRgba(P[2], 0.26)], [1, liRgba(P[2], 0)]]);
  for (let i = 0; i < 74; i++) { // 풀잎
    const d = 98 * Math.sqrt((i + 0.4) / 74);
    const a = i * 2.39996;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    g.fillStyle = liRgba(i % 3 ? P[3] : P[4], 0.62);
    for (const lean of [-4, 0, 4]) chLeaf(g, x, y + 5, x + lean, y - 7 - penHash(i, 5) * 5, 1.9);
  }
});
const chFlowerBody = (color, seed) => liBody(`ch-flower${seed}|${color}`, 60, 60, 2, vxPalette(color), c => {
  const n = [5, 6, 8][seed];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * TAU;
    c.save();
    c.rotate(a);
    c.beginPath();
    c.ellipse([12, 12.5, 12.5][seed], 0, [10.5, 10, 9.6][seed], [8.2, 6.4, 4.4][seed], 0, 0, TAU);
    c.fill();
    c.restore();
  }
  c.beginPath();
  c.arc(0, 0, 8, 0, TAU);
  c.fill();
  chCut(c, 2.2);
  c.beginPath();
  c.arc(0, 0, 6.4, 0, TAU);
  c.stroke();
}, { rim: 4.4, glow: 7 });
// 터지며 흩날리는 꽃잎
const chPetalBody = color => liBody(`ch-petal|${color}`, 30, 22, 2, vxPalette(color), c => {
  c.beginPath();
  c.moveTo(-10, 0);
  c.bezierCurveTo(-5, -8.6, 7, -8.6, 9, -2);
  c.quadraticCurveTo(6, 0, 9, 2);
  c.bezierCurveTo(7, 8.6, -5, 8.6, -10, 0);
  c.fill();
}, { rim: 3.4, glow: 4 });

// ── 바늘 ── 오른쪽이 끝. 실은 귀에서 뒤로 흐른다
const chNeedleBody = color => liBody(`ch-needle|${color}`, 84, 24, 2, vxPalette(color), c => {
  c.beginPath();
  c.moveTo(34, 0);
  c.quadraticCurveTo(-4, -4.6, -24, -5);
  c.quadraticCurveTo(-33, -4.6, -33, 0);
  c.quadraticCurveTo(-33, 4.6, -24, 5);
  c.quadraticCurveTo(-4, 4.6, 34, 0);
  c.fill();
  chCut(c, 2.4);
  c.beginPath();
  c.ellipse(-23.5, 0, 5.4, 1.7, 0, 0, TAU);
  c.fill();
}, { rim: 2.6, glow: 7 });
// ── 재봉틀 ── 오른쪽으로 가며 박는다. (x, y) = 바늘 끝이 닿는 자리. 210×170
const chSewBody = color => liBody(`ch-sew|${color}`, 236, 190, 1.4, vxPalette(color), c => {
  // 몸통: 오른쪽 기둥 · 위 팔 · 왼쪽 머리(그림은 왼쪽 머리에 바늘. 놓을 때 뒤집는다)
  c.beginPath();
  c.moveTo(-86, -58);
  c.quadraticCurveTo(-86, -76, -66, -76);
  c.lineTo(58, -80);
  c.quadraticCurveTo(88, -80, 88, -50);
  c.lineTo(90, 22);
  c.lineTo(50, 22);
  c.quadraticCurveTo(52, -26, 22, -30);
  c.lineTo(-44, -30);
  c.quadraticCurveTo(-46, -8, -56, -4);
  c.lineTo(-80, -4);
  c.quadraticCurveTo(-87, -10, -86, -30);
  c.closePath();
  c.fill();
  // 바늘대 · 노루발
  c.beginPath();
  c.roundRect(-72, -6, 9, 28, 3);
  c.fill();
  // 손바퀴 · 실패
  c.beginPath();
  c.ellipse(97, -46, 11, 24, 0, 0, TAU);
  c.fill();
  c.beginPath();
  c.roundRect(18, -98, 20, 18, 4);
  c.fill();
  // 받침
  c.beginPath();
  c.roundRect(-30, 24, 134, 17, 7);
  c.fill();
  chCut(c, 3.6);
  c.beginPath();
  c.ellipse(97, -46, 5, 13, 0, 0, TAU);
  c.stroke();
  // 몸통의 꽃무늬와 실 길
  c.lineWidth = 3;
  c.beginPath();
  c.arc(-64, -54, 8.5, 0, TAU);
  c.moveTo(-42, -56);
  c.bezierCurveTo(-20, -68, 8, -44, 34, -58);
  c.moveTo(20, -90);
  c.lineTo(36, -90);
  c.moveTo(66, -52);
  c.lineTo(66, 10);
  c.stroke();
}, { rim: 6, glow: 14 });

// ── 연 ── 방패연(위가 앞). 휜 머릿살, 이마의 반달, 가운데 방구멍, 아래쪽 색 띠
const chKiteBody = color => chBake(`kite|${color}`, 84, 104, 1.8, g => {
  const P = vxPalette(color);
  const sheet = liBody(`ch-kite|${color}`, 84, 104, 1.8, P, c => {
    c.beginPath();
    c.moveTo(-27, -36);
    c.quadraticCurveTo(0, -44, 27, -36);
    c.lineTo(25, 38);
    c.quadraticCurveTo(0, 34, -25, 38);
    c.closePath();
    c.fill();
    c.lineWidth = 4;
    c.stroke();
    c.globalCompositeOperation = 'destination-out';
    c.beginPath();
    c.arc(0, 1, 11, 0, TAU);
    c.fill();
  }, { rim: 3.6, glow: 9 });
  g.drawImage(sheet, -42, -52, 84, 104);
  g.fillStyle = P[1];
  g.beginPath(); // 이마의 반달
  g.arc(0, -40.5, 15, 0.08, Math.PI - 0.08);
  g.quadraticCurveTo(0, -43, 15, -39.3);
  g.fill();
  g.fillStyle = P[2];
  for (const side of [-1, 1]) { // 치마의 색 띠
    chPoly(g, [[side * 24.6, 16], [side * 24, 35.6], [side * 9, 33.8], [side * 11, 20]]);
    g.fill();
  }
  g.strokeStyle = liRgba(P[1], 0.75);
  g.lineWidth = 2;
  g.beginPath();
  g.arc(0, 1, 11, 0, TAU);
  g.moveTo(0, -25);
  g.lineTo(0, -10);
  g.moveTo(0, 12);
  g.lineTo(0, 34);
  g.stroke();
});

// ── 봉황 ── 오른쪽으로 난다. 몸 · 날개 · 꽁지깃을 따로 구워 날개를 친다
const chPhoenixBody = color => liBody(`ch-phoenix|${color}`, 170, 130, 1.4, vxPalette(color), c => {
  // 볏 셋
  for (const [a, len] of [[-2.5, 30], [-2.1, 34], [-1.72, 28]]) chLeaf(c, 56, -34, 56 + Math.cos(a) * len, -34 + Math.sin(a) * len, 5.6, 0.62);
  // 부리
  c.beginPath();
  c.moveTo(66, -39);
  c.quadraticCurveTo(80, -39, 85, -28);
  c.quadraticCurveTo(76, -28, 66, -27);
  c.closePath();
  c.fill();
  // 머리 · 목 · 몸
  c.beginPath();
  c.arc(58, -33, 12.5, 0, TAU);
  c.fill();
  c.beginPath();
  c.moveTo(50, -42);
  c.bezierCurveTo(34, -34, 34, -14, 12, -12);
  c.bezierCurveTo(-14, -10, -42, -4, -62, 10);
  c.bezierCurveTo(-36, 26, 14, 30, 34, 12);
  c.bezierCurveTo(48, 0, 54, -12, 66, -24);
  c.closePath();
  c.fill();
  chCut(c, 3);
  c.beginPath();
  c.arc(61, -35, 2.4, 0, TAU);
  c.fill();
  c.lineWidth = 2.6;
  c.beginPath();
  c.moveTo(34, -10);
  c.quadraticCurveTo(26, 0, 14, 2);
  c.moveTo(24, 6);
  c.quadraticCurveTo(12, 14, -4, 12);
  c.stroke();
}, { rim: 5.6, glow: 12 });
// 날개: 어깨가 원점(그림 가운데). 바깥 깃이 가장 길고 안쪽으로 짧아진다
const chWingDraw = c => {
  for (let i = 0; i < 10; i++) {
    const k = i / 9;
    const a = -2.12 - k * 0.98; // 바깥 깃은 위로, 안쪽 깃은 뒤로
    const len = 146 * (1 - 0.5 * k ** 1.2);
    c.save();
    c.translate(-40 * (1 - k) - 4, -52 * (1 - k)); // 깃이 팔을 따라 붙는다
    chLeaf(c, 0, 0, Math.cos(a) * len, Math.sin(a) * len, 10.5, 0.74);
    c.restore();
  }
  c.beginPath(); // 날개를 받치는 팔
  c.moveTo(16, 12);
  c.quadraticCurveTo(6, -40, -40, -66);
  c.quadraticCurveTo(-58, -50, -52, -30);
  c.quadraticCurveTo(-30, 14, 16, 12);
  c.fill();
  chCut(c, 2.8);
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.arc(-6 - i * 10, -6 - i * 13, 10, 0.7, 2.7);
    c.stroke();
  }
};
const chWingBody = color => liBody(`ch-wing|${color}`, 330, 330, 1.05, vxPalette(color), chWingDraw, { rim: 5, glow: 13 });
const chWingFar = color => { const P = vxPalette(color); return liBody(`ch-wing-far|${color}`, 330, 330, 1.05, P, chWingDraw, { rim: 4, glow: 8, core: P[3] }); };
// 꽁지깃 한 가닥: 왼쪽으로 길게 뻗고 끝에 눈무늬
const chPlumeBody = color => liBody(`ch-plume|${color}`, 230, 60, 1.2, vxPalette(color), c => {
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(104, 0);
  c.quadraticCurveTo(10, 10, -74, 0);
  c.stroke();
  for (let i = 0; i < 9; i++) {
    const x = 60 - i * 15;
    chLeaf(c, x, 3, x - 24, -9 - i * 0.6, 4.4, 0.5);
    chLeaf(c, x, 3, x - 24, 14 + i * 0.6, 4.4, 0.5);
  }
  c.beginPath();
  c.ellipse(-84, 1, 22, 15, 0, 0, TAU);
  c.fill();
  chCut(c, 3.4);
  c.beginPath();
  c.ellipse(-86, 1, 11, 7, 0, 0, TAU);
  c.stroke();
}, { rim: 4.6, glow: 10 });
const chFeatherBody = color => liBody(`ch-feather|${color}`, 34, 74, 2, vxPalette(color), c => {
  c.beginPath();
  c.moveTo(0, -30);
  c.bezierCurveTo(13, -16, 12, 8, 1.6, 20);
  c.lineTo(1.6, 31);
  c.lineTo(-1.6, 31);
  c.lineTo(-1.6, 20);
  c.bezierCurveTo(-12, 8, -13, -16, 0, -30);
  c.fill();
  chCut(c, 1.9);
  c.beginPath();
  c.moveTo(0, -20);
  c.lineTo(0, 22);
  c.moveTo(1, -4);
  c.lineTo(9, -10);
  c.moveTo(-1, 4);
  c.lineTo(-9, -2);
  c.stroke();
}, { rim: 4, glow: 7 });

// ── 오로라 ── 실이 놓인 길 위에 선 빛의 장막. 띠 셋(밝기가 다른 주름)을 구워 길을 따라 촘촘히 세운다
const chVeilBody = (color, fold) => chBake(`veil${fold}|${color}`, 12, 160, 1, g => {
  const P = vxPalette(color);
  const q = [0.5, 0.8, 1][fold];
  const grad = g.createLinearGradient(0, 80, 0, -80);
  grad.addColorStop(0, liRgba('#ffffff', 0));
  grad.addColorStop(0.02, liRgba('#ffffff', 1));
  grad.addColorStop(0.07, liRgba('#ffffff', 0.9));
  grad.addColorStop(0.12, liRgba(P[3], 0.9 * q));
  grad.addColorStop(0.34, liRgba(P[2], 0.78 * q));
  grad.addColorStop(0.62, liRgba(P[2], 0.44 * q));
  grad.addColorStop(0.84, liRgba(P[1], 0.2 * q));
  grad.addColorStop(1, liRgba(P[1], 0));
  g.fillStyle = grad;
  g.fillRect(-6, -80, 12, 160);
});
// points = 지나온 길, high = 장막 높이. 띠를 길의 기울기대로 눕혀 이어 붙인다(그대로 세우면 아랫단이 계단진다)
export function chAurora(g, points, high, t, color, alpha = 1) {
  if (alpha <= 0.02 || points.length < 4) return;
  const was = g.globalAlpha;
  const n = points.length;
  let [px, py] = [points[0].x, points[0].y];
  let run = 0;
  g.globalAlpha = was * alpha;
  for (let i = 1; i < n; i++) {
    const p = points[i];
    const dx = p.x - px;
    const dy = p.y - py;
    const d = Math.hypot(dx, dy);
    if (d < 3 && i < n - 1) continue;
    run += d;
    // 주름: 짧은 물결 둘이 길을 따라 흐르며 밝은 줄과 어두운 줄을 만든다. 높이도 함께 출렁인다
    const wave = Math.sin(run * 0.16 - t * 3.1) + 0.7 * Math.sin(run * 0.061 + t * 1.9);
    const h = high * (0.82 + 0.16 * wave) * Math.min(1, i / 9 + 0.1) * Math.min(1, (n - i) / 7 + 0.35);
    const veil = chVeilBody(color, wave > 0.55 ? 2 : wave > -0.4 ? 1 : 0);
    // 세로로 곧은 길에서는 띠의 너비가 0이 된다: 옆에서 본 장막이라 가늘게라도 남긴다
    const wide = Math.abs(dx) < 3.4 ? Math.sign(dx || 1) * 3.4 : dx;
    g.save();
    g.transform(wide / 12, dy / 12, 0, h / 160, px, py - h + 5);
    g.drawImage(veil, 0, 0, 12.4, 160);
    g.restore();
    px = p.x;
    py = p.y;
  }
  g.globalAlpha = was;
}
// v0.36 바다의 오로라: 뱃머리에서 배들을 꿰며 흐르는 빛의 띠. 배는 거의 위에서 오므로 길이 세로로 서는데, 세로 길에서는 위의 장막(chAurora)이 실처럼 가늘어진다
const chEdge = [];
export function chRibbon(g, points, wide, t, color, alpha = 1) {
  const n = points.length;
  if (alpha <= 0.02 || n < 4) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  for (const [share, tone, q, phase] of [[1, P[2], 0.34, 0], [0.62, P[2], 0.6, 1.4], [0.3, P[3], 0.85, 2.6]]) {
    chEdge.length = 0;
    let run = 0;
    for (let i = 0; i < n; i++) {
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(n - 1, i + 1)];
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      run += i ? Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y) : 0;
      const half = wide * share * (0.78 + 0.22 * Math.sin(run * 0.05 - t * 7 + phase)) * Math.min(1, i / 5 + 0.15) * Math.min(1, (n - 1 - i) / 4 + 0.2);
      chEdge.push(points[i].x - ((b.y - a.y) / d) * half, points[i].y + ((b.x - a.x) / d) * half, points[i].x + ((b.y - a.y) / d) * half, points[i].y - ((b.x - a.x) / d) * half);
    }
    g.globalAlpha = was * alpha * q;
    g.fillStyle = tone;
    g.beginPath();
    g.moveTo(chEdge[0], chEdge[1]);
    for (let i = 1; i < n; i++) g.lineTo(chEdge[i * 4], chEdge[i * 4 + 1]);
    for (let i = n - 1; i >= 0; i--) g.lineTo(chEdge[i * 4 + 2], chEdge[i * 4 + 3]);
    g.closePath();
    g.fill();
  }
  g.globalAlpha = was * alpha;
  g.strokeStyle = '#ffffff';
  g.lineWidth = Math.max(2, wide * 0.17);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < n; i++) g.lineTo(points[i].x, points[i].y);
  g.stroke();
  g.globalAlpha = was;
}
// 장막을 따라 달리는 빛: 세로로 선 빛기둥
export function chFlare(g, x, y, r, high, color) {
  const P = vxPalette(color);
  g.save();
  g.translate(x, y - high * 0.42);
  g.scale(0.62, 1.35);
  lyHalo(g, 0, 0, r * 1.35, P[2], 0.95);
  g.scale(0.4, 0.9);
  lyHalo(g, 0, 0, r * 1.2, '#ffffff', 1);
  g.restore();
  g.save();
  g.translate(x, y);
  g.scale(1.25, 0.5);
  lyHalo(g, 0, 0, r, P[3], 0.95);
  g.restore();
}

// 구울 것을 한가할 때 미리 굽는다. 하나 구우면 true(castArt.caWarm과 같은 약속)
const CH_BODIES = Object.freeze({
  scatter: [chSunflowerBody, chSeedBody], snipe: [chSpearBody], pong: [chPostBody, chSteelBody], twin: [c => chSpirit('pio', 'i0', c), chStaffBody], blaze: [chMeadowBody, ...[0, 1, 2].map(n => c => chFlowerBody(c, n)), chPetalBody],
  needle: [chSewBody, chNeedleBody], kite: [chPhoenixBody, chWingBody, chWingFar, chPlumeBody, chFeatherBody], silk: [0, 1, 2].map(fold => c => chVeilBody(c, fold)),
});
const CH_BARE = Object.freeze({
  scatter: [chShotBody, chMuzzleBody], snipe: [chBeamBody], pong: [chBallBody], twin: [...Array(12).fill('w'), ...Array(4).fill('i')].map((set, i) => c => chSpirit('pio', `${set}${i % 12}`, c, 2.4, true)),
  blaze: [chLaceBody], needle: [chNeedleBody], kite: [chKiteBody],
});
const chReady = new Set();
export function chWarm(weapon, color) {
  const list = (vxPlain(color) ? CH_BARE : CH_BODIES)[weapon] || [];
  for (let i = 0; i < list.length; i++) {
    const key = `${weapon}|${color}|${i}`;
    if (chReady.has(key)) continue;
    chReady.add(key);
    list[i](color);
    return true;
  }
  return false;
}
