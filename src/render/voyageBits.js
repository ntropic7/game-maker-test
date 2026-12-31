// v0.35 바다의 작은 그림들: 거품 · 포구의 불꽃 · 포탄 · 물기둥 · 널조각 · 떠다니는 것 · 안개 · 비 · 갈림길 팻말.
// 모두 처음 쓸 때 한 번 굽고 판에서는 붙이기만 한다. 색의 약속: 내 것은 검은 쇠와 주황 불꽃, 적의 것은 붉게 달군 쇠.
import { TAU, clamp } from '../core/math.js';
import { PEN_INK } from './pen.js';

const vqStore = new Map();
const vqRand = (i, k) => { const v = Math.sin(i * 73.3 + k * 129.7) * 23417.1; return v - Math.floor(v); };
// 이름 · 크기(판 단위) · 배율로 한 장. 가운데가 (0, 0)
function vqBake(key, w, h, k, draw) {
  let canvas = vqStore.get(key);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * k);
  canvas.height = Math.ceil(h * k);
  const g = canvas.getContext('2d');
  g.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height / 2);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  draw(g);
  vqStore.set(key, canvas);
  return canvas;
}
const vqDisc = (g, x, y, r, stops) => {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
};

// ── 물 ──
export function vqFoam(i) {
  return vqBake(`foam${i % 4}`, 64, 52, 2, g => {
    const s = (i % 4) * 40;
    const blobs = [];
    for (let n = 0; n < 10; n++) {
      const a = (n / 10) * TAU + vqRand(n, s + 1) * 0.9;
      const d = n < 3 ? 5 * vqRand(n, s + 2) : 9 + vqRand(n, s + 2) * 8;
      blobs.push([Math.cos(a) * d, Math.sin(a) * d * 0.74, 5 + vqRand(n, s + 3) * 5.4]);
    }
    // 뭉게뭉게한 거품: 아래쪽에 푸른 그늘, 위는 희게
    for (const [dy, grow, color] of [[2.6, 1.4, 'rgba(96,160,186,0.6)'], [0, 0, '#f1fcfc']]) {
      g.fillStyle = color;
      g.beginPath();
      for (const [x, y, r] of blobs) { g.moveTo(x + r + grow, y + dy); g.ellipse(x, y + dy, r + grow, (r + grow) * 0.76, 0, 0, TAU); }
      g.fill();
    }
    g.strokeStyle = 'rgba(134,190,210,0.75)';
    g.lineWidth = 1.3;
    for (let n = 0; n < 5; n++) {
      const [x, y, r] = blobs[n * 2 % blobs.length];
      g.beginPath();
      g.ellipse(x, y, r * 0.66, r * 0.5, 0, 0.5, 2.5);
      g.stroke();
    }
    // 떨어져 나온 방울
    g.fillStyle = '#f1fcfc';
    for (let n = 0; n < 7; n++) {
      const a = vqRand(n, s + 11) * TAU;
      const d = 23 + vqRand(n, s + 12) * 6;
      const r = 1 + vqRand(n, s + 13) * 1.7;
      g.beginPath();
      g.ellipse(Math.cos(a) * d, Math.sin(a) * d * 0.74, r, r * 0.8, 0, 0, TAU);
      g.fill();
    }
  });
}
// 벌어지는 물마루 한 가닥(가로로 길다. 위쪽이 솟은 등)
// 배가 지나간 자리의 성긴 거품(5장): 구름처럼 뭉치지 않고 레이스처럼 비친다
export function vqLace(i) {
  const n = ((i % 5) + 5) % 5;
  return vqBake(`lace${n}`, 64, 48, 2, g => {
    g.scale(1, 0.75);
    for (let j = 0; j < 26; j++) {
      const a = vqRand(j, n) * TAU;
      const d = 29 * Math.sqrt(vqRand(j, n + 9));
      const r = (1 + vqRand(j, n + 21) * 3.4) * (1.15 - d / 42);
      g.globalAlpha = 0.5 + 0.5 * (1 - d / 30);
      g.fillStyle = j % 3 ? '#f4fdfd' : '#c9ebf0';
      g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, r * 1.25, r, a, 0, TAU); g.fill();
    }
    g.strokeStyle = '#eefafb';
    for (let j = 0; j < 6; j++) {
      const a = vqRand(j, n + 40) * TAU;
      const d = 8 + vqRand(j, n + 50) * 17;
      g.globalAlpha = 0.55;
      g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(Math.cos(a) * d * 0.7, Math.sin(a) * d * 0.7, 5 + vqRand(j, n + 60) * 5, 3.4 + vqRand(j, n + 70) * 3, a, 0.4, 0.4 + 3.6 + vqRand(j, n) * 2); g.stroke();
    }
    g.globalAlpha = 1;
  });
}
export function vqCrest() {
  return vqBake('crest', 48, 20, 2, g => {
    g.fillStyle = '#f2fdfd';
    g.beginPath();
    g.moveTo(-22, 4);
    g.quadraticCurveTo(-4, -9, 22, 2);
    g.quadraticCurveTo(-2, -2.6, -22, 4);
    g.fill();
    g.globalAlpha = 0.5;
    g.beginPath();
    g.moveTo(-15, 6);
    g.quadraticCurveTo(0, -1, 14, 5);
    g.quadraticCurveTo(0, 2, -15, 6);
    g.fill();
  });
}
// 물보라(8장): 휘어진 물줄기 여럿이 부챗살로 솟아 바깥으로 넘어가고, 끝에서 방울이 떨어져 나간다. 발치가 (0, 26)
// 곧고 뾰족한 물왕관은 얼음 조각으로 보였다(빙결 무기 곁에서 더 그랬다). 끝이 둥글게 휘어 넘어가야 물이다
export const VQ_SPLASH = 8;
// [수직에서 기운 각, 길이] — 뒤쪽 일곱은 높고 앞쪽 다섯은 낮다
const VQ_JETS = Object.freeze({ back: [[-1.28, 30], [-0.9, 43], [-0.5, 56], [0.02, 58], [0.46, 52], [0.92, 42], [1.27, 31]], front: [[-1.12, 23], [-0.56, 31], [0.1, 26], [0.62, 33], [1.16, 22]] });
export function vqSplash(f, tint = '#8cc6da') {
  const i = clamp(f, 0, VQ_SPLASH - 1);
  return vqBake(`splash${i}${tint}`, 96, 120, 2, g => {
    const k = (i + 0.5) / VQ_SPLASH;
    const fade = clamp((1 - k) * 2.6, 0, 1);
    const flat = 0.44;
    const R = 9 + 17 * k ** 0.7;
    const up = Math.sin(Math.min(1, k * 1.02 + 0.13) * Math.PI) ** 0.75;
    g.translate(0, 26);
    g.lineJoin = 'round';
    // 발치에서 번지는 물결 고리
    g.strokeStyle = '#ffffff';
    for (const [r, w, al] of [[R + 9, 3, 0.8], [R + 11 + 13 * k, 1.6, 0.5]]) {
      g.globalAlpha = al * fade;
      g.lineWidth = w * (1 - k * 0.6);
      g.beginPath(); g.ellipse(0, 1, r, r * flat, 0, 0, TAU); g.stroke();
    }
    // 물줄기 하나: 발치에서 곧게 솟다가 끝이 바깥으로 넘어간다
    const jet = ([lean, long], foot, grow) => {
      const out = Math.sin(lean);
      const h = long * up * Math.cos(lean * 0.62);
      const bx = out * R * 0.92;
      const by = foot * R * flat * Math.cos(lean);
      const cx = bx + out * 5;
      const cy = by - h * 0.92;
      const tx = bx + out * (9 + long * 0.34 * (0.4 + k));
      const ty = Math.min(by - 3, by - h + Math.abs(out) * (5 + 22 * k * k) + 3 * k);
      const w = (6.8 * (1 - 0.6 * k) + 1.2) * (long > 40 ? 1.12 : 1) + grow;
      const tip = 2.8 * (1 - 0.4 * k) + grow;
      const d = Math.hypot(tx - cx, ty - cy) || 1;
      const nx = (-(ty - cy) / d) * tip;
      const ny = ((tx - cx) / d) * tip;
      g.beginPath();
      g.moveTo(bx - w, by + 2 + grow);
      g.quadraticCurveTo(cx - w * 0.72, cy + 4, tx - nx, ty - ny);
      g.lineTo(tx + nx, ty + ny);
      g.quadraticCurveTo(cx + w * 0.72, cy + 4, bx + w, by + 2 + grow);
      g.closePath();
      g.fill();
      g.beginPath(); g.arc(tx, ty, tip, 0, TAU); g.fill();
      return [tx, ty, out];
    };
    const row = (list, foot, fill) => {
      g.fillStyle = tint;
      for (const item of list) jet(item, foot, 1.7);
      g.fillStyle = fill;
      return list.map(item => jet(item, foot, 0));
    };
    if (up > 0.12) {
      const far = g.createLinearGradient(0, -58, 0, 6);
      far.addColorStop(0, '#ffffff');
      far.addColorStop(1, '#a9d8e6');
      const near = g.createLinearGradient(0, -34, 0, 14);
      near.addColorStop(0, '#ffffff');
      near.addColorStop(1, '#d6eff5');
      g.globalAlpha = fade * 0.94;
      const tips = row(VQ_JETS.back, -1, far);
      g.globalAlpha = fade;
      tips.push(...row(VQ_JETS.front, 1, near));
      // 끝에서 떨어져 나가는 방울
      tips.forEach(([x, y, out], j) => {
        const gap = 4 + 11 * k + vqRand(j, 41) * 4;
        const r = (1.6 + vqRand(j, 42) * 1.6) * (1 - 0.3 * k);
        const dx = clamp(x + out * gap, -44, 44);
        const dy = y - gap * (0.9 - Math.abs(out) * 0.5) + 16 * k * k;
        g.fillStyle = tint;
        g.beginPath(); g.arc(dx + 0.5, dy + 0.7, r + 0.9, 0, TAU); g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(dx, dy, r, 0, TAU); g.fill();
      });
      // 발치에서 부글거리는 거품
      g.fillStyle = '#ffffff';
      for (let j = 0; j < 11; j++) {
        const a = (j / 11) * TAU + 0.2;
        const r = 3.2 + vqRand(j, 83) * 3.1;
        g.beginPath(); g.ellipse(Math.cos(a) * (R + 3), Math.sin(a) * (R + 3) * flat + 2, r * 1.3, r * 0.86, 0, 0, TAU); g.fill();
      }
    }
    g.globalAlpha = 1;
  });
}
// 작은 것이 물에 떨어진 자리: 동그란 물결만 번진다(6장)
export const VQ_RIPPLE = 6;
export function vqRipple(f) {
  const i = clamp(f, 0, VQ_RIPPLE - 1);
  return vqBake(`ripple${i}`, 56, 36, 2, g => {
    const k = (i + 0.5) / VQ_RIPPLE;
    g.strokeStyle = '#f2fdfd';
    for (const [r, w, a] of [[1, 2.2, 0.85], [0.55, 1.5, 0.6]]) {
      g.globalAlpha = a * (1 - k);
      g.lineWidth = w;
      g.beginPath(); g.ellipse(0, 0, 5 + 19 * k * r, (5 + 19 * k * r) * 0.5, 0, 0, TAU); g.stroke();
    }
    if (i < 3) { g.globalAlpha = 0.9; g.fillStyle = '#ffffff'; for (const [x, y] of [[-6, -5], [5, -7], [1, -10]]) { g.beginPath(); g.arc(x * (1 + k), y * (1 + k), 1.5, 0, TAU); g.fill(); } }
    g.globalAlpha = 1;
  });
}

// ── 포 ── 포구의 불꽃(3장): 오른쪽으로 내뿜는다. 포구가 (-32, 0), 그림은 112 × 60
export function vqMuzzle(f, foe = false) {
  const i = clamp(f, 0, 2);
  return vqBake(`muzzle${i}${foe ? 1 : 0}`, 112, 60, 2, g => {
    const [out, mid, hot] = foe ? ['#c8201c', '#ff6a3a', '#ffe0b8'] : ['#ff8a1e', '#ffd04a', '#fffbe6'];
    g.translate(-32, 0);
    const l = [46, 72, 62][i];
    const w = [15, 19, 11][i];
    const flame = (len, wide, color, a) => {
      g.globalAlpha = a;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(-2, -wide * 0.26);
      g.quadraticCurveTo(len * 0.25, -wide * 1.05, len * 0.52, -wide * 0.62);
      g.lineTo(len * 0.6, -wide * 1.05);
      g.lineTo(len * 0.7, -wide * 0.36);
      g.lineTo(len, 0);
      g.lineTo(len * 0.7, wide * 0.4);
      g.lineTo(len * 0.56, wide * 1.0);
      g.lineTo(len * 0.5, wide * 0.6);
      g.quadraticCurveTo(len * 0.24, wide * 1.05, -2, wide * 0.26);
      g.closePath();
      g.fill();
    };
    flame(l, w, out, [0.95, 0.9, 0.6][i]);
    flame(l * 0.8, w * 0.68, mid, [1, 0.95, 0.6][i]);
    flame(l * 0.55, w * 0.4, hot, [1, 1, 0.4][i]);
    if (i === 0) vqDisc(g, 4, 0, 20, [[0, '#ffffff'], [0.4, 'rgba(255,244,210,0.8)'], [1, 'rgba(255,210,120,0)']]);
  });
}
// 내 포탄: 검은 쇠공. big = 천자총통
export function vqMyBall() {
  return vqBake('ball', 28, 28, 3, g => {
    vqDisc(g, 0, 0, 13, [[0, 'rgba(255,170,60,0.75)'], [0.7, 'rgba(255,140,40,0.35)'], [1, 'rgba(255,120,30,0)']]);
    g.fillStyle = PEN_INK;
    g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.fill();
    vqDisc(g, 0, 0, 7.6, [[0, '#6b6474'], [0.55, '#3a3444'], [1, '#231d2c']]);
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.beginPath(); g.ellipse(-2.8, -3.2, 2.3, 1.5, -0.7, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,190,90,0.9)';
    g.lineWidth = 1.3;
    g.beginPath(); g.arc(0, 0, 7.2, 0.3, 1.9); g.stroke();
  });
}
// 적의 포탄: 붉게 달군 쇠공. 어느 물빛 위에서도 또렷하게 먹선 → 붉은 테 → 흰 심지
export function vqHotBall() {
  return vqBake('hot', 40, 40, 3, g => {
    vqDisc(g, 0, 0, 19, [[0, 'rgba(255,60,40,0.8)'], [0.55, 'rgba(255,40,40,0.36)'], [1, 'rgba(255,30,40,0)']]);
    g.fillStyle = '#2a0410';
    g.beginPath(); g.arc(0, 0, 10.2, 0, TAU); g.fill();
    g.fillStyle = '#ff2f34';
    g.beginPath(); g.arc(0, 0, 8.6, 0, TAU); g.fill();
    vqDisc(g, -0.6, -0.8, 6.6, [[0, '#fffbe8'], [0.45, '#ffd98a'], [1, '#ff6a3c']]);
  });
}
// 물마루 한 토막(무쇠집게 · 이무기 · 폭풍 바다의 물결 벽): 가로로 이어 붙이면 한 줄의 파도가 된다. 한 토막은 46, 그림은 92 × 84
//   몸은 바닷물이고 앞쪽 끝만 붉게 달아 있다: 온통 붉으면 물이 아니라 벽돌담으로 보였다
const VQ_SURGE = 46;
export function vqSurge(f = 0) {
  const n = ((f % 4) + 4) % 4;
  return vqBake(`surge${n}`, 92, 84, 2, g => {
    const half = VQ_SURGE / 2 + 0.7;
    const wave = (x, amp, k) => amp * Math.sin((x / VQ_SURGE) * TAU + k); // 이웃 토막과 이어진다
    const foot = x => 19 + wave(x, 3.4, 0.4 + n * 0.5);
    const crest = x => -25 + wave(x, 3, 2.2 + n * 0.5) + wave(x * 2, 1.6, 0.7);
    const line = (fn, from = -half, to = half) => { for (let i = 0; i <= 14; i++) { const x = from + ((to - from) * i) / 14; g.lineTo(x, fn(x)); } };
    // 앞에 드리운 붉은 빛
    vqDisc(g, 0, 18, 42, [[0, 'rgba(255,48,58,0.5)'], [0.5, 'rgba(255,48,58,0.22)'], [1, 'rgba(255,48,58,0)']]);
    g.lineCap = 'butt';
    const body = g.createLinearGradient(0, -28, 0, 20);
    body.addColorStop(0, '#d9f6f6');
    body.addColorStop(0.2, '#7cc9d6');
    body.addColorStop(0.52, '#2f7fa4');
    body.addColorStop(0.82, '#16456f');
    body.addColorStop(1, '#1b2150');
    g.fillStyle = body;
    g.beginPath();
    line(crest);
    line(foot, half, -half);
    g.closePath();
    g.fill();
    // 말려 넘어오는 물살: 밝은 결과 그늘이 번갈아 휜다
    for (let i = 0; i < 5; i++) {
      const x = -half + 3 + i * 9.4;
      const lean = 7 + vqRand(i, n) * 4;
      g.fillStyle = i % 2 ? 'rgba(214,248,250,0.7)' : 'rgba(10,36,78,0.42)';
      g.beginPath();
      g.moveTo(x - 1.4, -23);
      g.quadraticCurveTo(x + lean, -6, x + 3, 14 + vqRand(i, n + 9) * 3);
      g.quadraticCurveTo(x + lean - 4.6, -6, x - 5, -23);
      g.fill();
    }
    // 앞 끝: 붉게 단 선과 흰 심
    for (const [w, color] of [[8.4, '#4a0a20'], [5.6, '#ff3a42'], [2, '#ffd0c2']]) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.beginPath();
      line(foot);
      g.stroke();
    }
    // 부서지는 물마루: 크기가 다른 거품 덩이가 앞으로 쏟아진다
    for (const [color, grow] of [['#0f2f55', 2.4], ['#bfe7ee', 0.6], ['#ffffff', -1.1]]) {
      g.fillStyle = color;
      for (let i = 0; i <= 9; i++) {
        const x = -half + (i / 9) * half * 2;
        const j = i % 9;
        const r = 4.6 + vqRand(j, n + 20) * 4.4 + grow;
        g.beginPath();
        g.arc(x, crest(x) - 0.6 + vqRand(j, n + 26) * 4 - (grow < 0 ? 1.2 : 0), r, 0, TAU);
        g.fill();
      }
    }
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(-half + 3 + i * 7, -37 - vqRand(i, n + 30) * 4.4, 0.9 + vqRand(i, n + 31) * 1.7, 0, TAU); g.fill(); }
  });
}
// 이무기가 뱉는 물덩이: 붉은 보랏빛
export function vqSpit() {
  return vqBake('spit', 54, 54, 2.4, g => {
    vqDisc(g, 0, 0, 26, [[0, 'rgba(255,60,110,0.8)'], [0.55, 'rgba(255,40,90,0.32)'], [1, 'rgba(255,40,90,0)']]);
    g.fillStyle = '#360820';
    g.beginPath(); g.arc(0, 0, 14.6, 0, TAU); g.fill();
    g.fillStyle = '#e8285a';
    g.beginPath(); g.arc(0, 0, 12.8, 0, TAU); g.fill();
    g.fillStyle = '#ff7d8c';
    g.beginPath(); g.arc(-1.6, -2, 9.2, 0, TAU); g.fill();
    g.fillStyle = '#ffe3dc';
    g.beginPath(); g.ellipse(-4, -5, 4.2, 3, -0.6, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,220,220,0.8)';
    g.lineWidth = 1.4;
    g.beginPath(); g.arc(0, 0, 9, 0.4, 2.2); g.stroke();
  });
}

// ── 부서진 조각 ── 0~3 널빤지 · 4 돛 조각 · 5 통 뚜껑. ghost = 유령선의 빛깔
export const VQ_SCRAPS = 6;
export function vqScrap(kind, ghost = false) {
  return vqBake(`scrap${kind}${ghost ? 1 : 0}`, 44, 22, 2.4, g => {
    const [wood, lit, dark, cloth] = ghost ? ['#3f8f92', '#8fe0d0', '#24444e', '#a9e8dc'] : ['#7d4632', '#b8734a', '#3f2024', '#463349'];
    g.strokeStyle = PEN_INK;
    if (kind < 4) {
      const l = [17, 12, 8, 15][kind];
      const w = [3.6, 3.2, 3, 2.6][kind];
      const path = () => {
        g.beginPath();
        g.moveTo(-l, -w + 1);
        g.lineTo(l * 0.7, -w);
        g.lineTo(l, -w * 0.2);
        g.lineTo(l * 0.78, w * 0.3);
        g.lineTo(l * 0.9, w);
        g.lineTo(-l * 0.8, w);
        g.lineTo(-l * 0.94, w * 0.1);
        g.closePath();
      };
      path();
      g.lineWidth = 3.4;
      g.stroke();
      g.fillStyle = wood;
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = lit;
      g.fillRect(-l, -w, l * 2, w * 0.8);
      g.strokeStyle = dark;
      g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(-l, w * 0.3); g.lineTo(l, w * 0.1); g.stroke();
      g.restore();
    } else if (kind === 4) {
      g.beginPath();
      g.moveTo(-14, -6); g.lineTo(-3, -8); g.lineTo(12, -5); g.lineTo(9, 0); g.lineTo(14, 5); g.lineTo(2, 4); g.lineTo(-3, 8); g.lineTo(-6, 3); g.lineTo(-13, 4);
      g.closePath();
      g.lineWidth = 3;
      g.stroke();
      g.fillStyle = cloth;
      g.fill();
      g.strokeStyle = ghost ? '#ffffff' : '#d04a3c';
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(-12, -3); g.quadraticCurveTo(0, -5, 10, -2); g.stroke();
    } else {
      g.beginPath(); g.ellipse(0, 0, 9, 7, 0, 0, TAU);
      g.lineWidth = 3;
      g.stroke();
      g.fillStyle = wood;
      g.fill();
      g.strokeStyle = lit;
      g.lineWidth = 1.6;
      g.stroke();
      g.strokeStyle = dark;
      g.lineWidth = 0.9;
      for (const x of [-3.4, 0, 3.4]) { g.beginPath(); g.moveTo(x, -6); g.lineTo(x, 6); g.stroke(); }
    }
  });
}

// ── 떠다니는 것 ── 바다마다 다르다(판정 없음). 물에 잠긴 것은 옅게
export const VQ_FLOTSAM = Object.freeze({
  fleet: ['foam', 'kelp', 'barrel', 'kelp', 'foam', 'planks'],
  reef: ['shoal', 'coral', 'shoal', 'kelp', 'coral'],
  graves: ['mast', 'ribs', 'planks', 'kelp', 'barrel'],
  fog: ['planks', 'foam', 'mast', 'foam', 'kelp'],
  glow: ['glow', 'glow', 'foam', 'glow', 'kelp'],
  whirl: ['foam', 'planks', 'foam', 'barrel', 'foam'],
  storm: ['foam', 'foam', 'planks', 'foam', 'barrel'],
  armada: ['fire', 'planks', 'fire', 'barrel', 'mast'],
  dawn: ['foam', 'kelp', 'foam', 'foam', 'kelp'],
});
const vqWater = (g, w) => { // 물에 잠긴 밑동을 흐린다
  g.save();
  g.globalCompositeOperation = 'destination-out';
  const fade = g.createLinearGradient(0, 2, 0, 11);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = fade;
  g.fillRect(-w, 2, w * 2, 60);
  g.restore();
  g.strokeStyle = 'rgba(240,252,252,0.75)';
  g.lineWidth = 1.7;
  g.setLineDash([9, 6, 3, 7]);
  g.beginPath(); g.ellipse(0, 6, w, w * 0.32, 0, 0, TAU); g.stroke();
  g.setLineDash([]);
};
export function vqFloat(kind) {
  return vqBake(`float-${kind}`, 150, 130, 1.6, g => {
    g.strokeStyle = PEN_INK;
    if (kind === 'planks') {
      for (const [x, y, a, s] of [[-14, 6, 0.3, 0], [12, -4, -0.5, 3], [6, 12, 1.1, 1], [-20, -8, 2.0, 2]]) { g.save(); g.translate(x, y); g.rotate(a); g.scale(1.25, 1.25); g.globalAlpha = 0.9; g.drawImage(vqScrap(s), -22, -11, 44, 22); g.restore(); }
    } else if (kind === 'barrel') {
      g.save();
      g.rotate(-0.24);
      g.fillStyle = '#7d4a2c';
      g.beginPath(); g.ellipse(0, 0, 16, 10.5, 0, 0, TAU);
      g.lineWidth = 3.6; g.stroke(); g.fill();
      g.save(); g.clip();
      g.fillStyle = '#a9673c'; g.fillRect(-17, -11, 34, 9);
      g.strokeStyle = '#3d2a2c'; g.lineWidth = 2.4;
      for (const x of [-8, 7]) { g.beginPath(); g.ellipse(x, 0, 3, 11, 0, 0, TAU); g.stroke(); }
      g.restore();
      g.restore();
      vqWater(g, 21);
    } else if (kind === 'mast') { // 가라앉은 배의 돛대: 찢긴 깃발
      g.save();
      g.rotate(0.2);
      g.lineWidth = 11; g.beginPath(); g.moveTo(0, 14); g.lineTo(0, -48); g.stroke();
      g.strokeStyle = '#5a3a30'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 14); g.lineTo(0, -48); g.stroke();
      g.strokeStyle = '#8a5b45'; g.lineWidth = 2; g.beginPath(); g.moveTo(-1.8, 12); g.lineTo(-1.8, -46); g.stroke();
      g.strokeStyle = PEN_INK; g.lineWidth = 8; g.beginPath(); g.moveTo(-22, -26); g.lineTo(24, -31); g.stroke();
      g.strokeStyle = '#6d4838'; g.lineWidth = 4.6; g.beginPath(); g.moveTo(-22, -26); g.lineTo(24, -31); g.stroke();
      g.fillStyle = '#3f3446';
      g.beginPath(); g.moveTo(-19, -25); g.lineTo(20, -29); g.lineTo(17, -10); g.lineTo(9, -17); g.lineTo(4, -2); g.lineTo(-4, -14); g.lineTo(-10, -3); g.lineTo(-17, -12); g.closePath();
      g.strokeStyle = PEN_INK; g.lineWidth = 2.4; g.stroke(); g.fill();
      g.restore();
      vqWater(g, 17);
    } else if (kind === 'ribs') { // 물 위로 드러난 갈비뼈 같은 늑재
      for (let i = 0; i < 5; i++) {
        const x = -34 + i * 17;
        const h = 26 + Math.sin((i / 4) * Math.PI) * 16;
        for (const [w, c] of [[9, PEN_INK], [5.4, '#5d4036'], [1.8, '#90644c']]) {
          g.strokeStyle = c; g.lineWidth = w;
          g.beginPath(); g.moveTo(x, 12); g.quadraticCurveTo(x - 5, -h * 0.6, x + 7, -h); g.stroke();
        }
      }
      vqWater(g, 46);
    } else if (kind === 'kelp') {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + vqRand(i, 1);
        const d = 6 + vqRand(i, 2) * 20;
        g.save();
        g.translate(Math.cos(a) * d, Math.sin(a) * d * 0.6);
        g.rotate(a + 0.6);
        g.globalAlpha = 0.62;
        g.fillStyle = i % 2 ? '#2d7a5c' : '#3f9a6a';
        g.beginPath(); g.moveTo(-12, 0); g.quadraticCurveTo(-3, -6, 12, -1); g.quadraticCurveTo(-2, 3, -12, 0); g.fill();
        g.restore();
      }
    } else if (kind === 'foam') {
      for (const [x, y, s, i] of [[-28, -4, 1.1, 0], [4, 6, 1.4, 1], [32, -6, 0.9, 2]]) { g.globalAlpha = 0.42; g.drawImage(vqLace(i), x - 32 * s, y - 24 * s, 64 * s, 48 * s); }
    } else if (kind === 'shoal') { // 물 밑 모래톱
      vqDisc(g, 0, 0, 58, [[0, 'rgba(196,240,206,0.5)'], [0.6, 'rgba(150,226,204,0.26)'], [1, 'rgba(120,214,200,0)']]);
      g.globalAlpha = 0.4;
      g.strokeStyle = '#eefff2';
      g.lineWidth = 1.4;
      for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(0, 0, 14 + i * 8, (14 + i * 8) * 0.5, 0.2, 3.4 + i * 0.2, 5.6 + i * 0.12); g.stroke(); }
    } else if (kind === 'coral') {
      for (let i = 0; i < 6; i++) {
        const x = (vqRand(i, 1) - 0.5) * 70;
        const y = (vqRand(i, 2) - 0.5) * 36;
        g.globalAlpha = 0.46;
        g.strokeStyle = ['#ff9c86', '#ffc27a', '#e07fb0'][i % 3];
        g.lineWidth = 4;
        for (let b = -2; b <= 2; b++) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + b * 4, y - 6, x + b * 7, y - 12 + Math.abs(b) * 3); g.stroke(); }
      }
    } else if (kind === 'glow') { // 빛나는 물말
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) vqDisc(g, (vqRand(i, 1) - 0.5) * 74, (vqRand(i, 2) - 0.5) * 40, 20 + vqRand(i, 3) * 16, [[0, 'rgba(70,240,255,0.34)'], [1, 'rgba(40,200,255,0)']]);
      for (let i = 0; i < 22; i++) { g.fillStyle = '#c8fdff'; g.globalAlpha = 0.5 + vqRand(i, 6) * 0.5; g.beginPath(); g.arc((vqRand(i, 4) - 0.5) * 110, (vqRand(i, 5) - 0.5) * 60, 0.8 + vqRand(i, 7) * 1.6, 0, TAU); g.fill(); }
    } else if (kind === 'fire') { // 불타는 잔해(불꽃은 판에서 일렁인다)
      vqDisc(g, 0, 2, 54, [[0, 'rgba(255,130,50,0.55)'], [0.5, 'rgba(255,90,50,0.24)'], [1, 'rgba(255,80,50,0)']]);
      for (const [x, y, a, s] of [[-10, 4, 0.2, 0], [10, 0, -0.4, 3], [0, 10, 0.9, 1]]) { g.save(); g.translate(x, y); g.rotate(a); g.scale(1.3, 1.3); g.drawImage(vqScrap(s), -22, -11, 44, 22); g.restore(); }
    }
  });
}
// 물 위의 불꽃(6장)
export function vqFlame(f) {
  const i = ((f % 6) + 6) % 6;
  return vqBake(`flame${i}`, 40, 56, 2, g => {
    g.translate(0, 22);
    const lick = (w, h, color, k) => {
      const s = Math.sin((i / 6) * TAU + k);
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(-w, 0);
      g.quadraticCurveTo(-w * 1.15, -h * 0.45, -w * 0.35 + s * 3, -h * 0.66);
      g.quadraticCurveTo(-w * 0.1 + s * 2, -h * 0.8, s * 6, -h);
      g.quadraticCurveTo(w * 0.5 + s * 2, -h * 0.72, w * 0.66 - s * 2, -h * 0.5);
      g.quadraticCurveTo(w * 1.2, -h * 0.3, w, 0);
      g.quadraticCurveTo(0, 7, -w, 0);
      g.fill();
    };
    lick(13, 42, '#ff5a22', 0);
    lick(9.4, 30, '#ffa62e', 0.8);
    lick(5.2, 18, '#fff0a8', 1.6);
  });
}

// 용이 뿜는 불길 한 덩이(5장): 흰 심 → 주황 → 붉은빛 → 그을음. 가장자리가 울퉁불퉁해 겹치면 한 줄기 불이 된다
export function vqFireball(f) {
  const i = clamp(f, 0, 4);
  return vqBake(`fireball${i}`, 80, 80, 1.6, g => {
    const blob = (r, k, color) => {
      g.fillStyle = color;
      g.beginPath();
      for (let j = 0; j <= 40; j++) {
        const a = (j / 40) * TAU;
        const q = r * (1 + 0.13 * Math.sin(a * 5 + k + i) + 0.07 * Math.sin(a * 9 - k * 2));
        if (j) g.lineTo(Math.cos(a) * q, Math.sin(a) * q);
        else g.moveTo(Math.cos(a) * q, Math.sin(a) * q);
      }
      g.fill();
    };
    const [rim, mid, core, heart] = [['#ff9a2e', '#ffc94a', '#fff0a8', '#ffffff'], ['#f2641e', '#ff9a2e', '#ffd45a', '#fff6c8'], ['#d63a1c', '#f7701f', '#ffa838', '#ffe08a'], ['#8f2420', '#d2421e', '#f2742a', '#ffb24a'], ['#4a2430', '#7c2c2a', '#b2412a', '#e0672e']][i];
    blob(31, 0, rim);
    blob(23, 1.3, mid);
    blob(15, 2.6, core);
    blob(7.4, 4, heart);
  });
}

// ── 하늘에서 오는 것 ── 안개 한 장(이어진다)
export const VQ_FOG = 512;
export function vqFog() {
  return vqBake('fog', VQ_FOG, VQ_FOG, 0.5, g => {
    g.translate(-VQ_FOG / 2, -VQ_FOG / 2);
    for (let i = 0; i < 26; i++) {
      const x = vqRand(i, 1) * VQ_FOG;
      const y = vqRand(i, 2) * VQ_FOG;
      const r = 60 + vqRand(i, 3) * 90;
      const a = 0.16 + vqRand(i, 4) * 0.2;
      for (const ox of [-VQ_FOG, 0, VQ_FOG]) for (const oy of [-VQ_FOG, 0, VQ_FOG]) {
        if (x + ox < -r * 1.8 || x + ox > VQ_FOG + r * 1.8 || y + oy < -r || y + oy > VQ_FOG + r) continue;
        g.save();
        g.translate(x + ox, y + oy);
        g.scale(1.8, 0.8);
        vqDisc(g, 0, 0, r, [[0, `rgba(226,238,244,${a})`], [0.6, `rgba(214,230,240,${a * 0.5})`], [1, 'rgba(210,226,238,0)']]);
        g.restore();
      }
    }
  });
}
export const VQ_RAIN = 256;
export function vqRain() {
  return vqBake('rain', VQ_RAIN, VQ_RAIN, 1, g => {
    g.translate(-VQ_RAIN / 2, -VQ_RAIN / 2);
    g.strokeStyle = '#dbe8f4';
    for (let i = 0; i < 40; i++) {
      const x = vqRand(i, 1) * VQ_RAIN;
      const y = vqRand(i, 2) * VQ_RAIN;
      const l = 22 + vqRand(i, 3) * 34;
      g.globalAlpha = 0.2 + vqRand(i, 4) * 0.4;
      g.lineWidth = 0.8 + vqRand(i, 5);
      for (const ox of [-VQ_RAIN, 0, VQ_RAIN]) for (const oy of [-VQ_RAIN, 0, VQ_RAIN]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox - l * 0.3, y + oy + l); g.stroke(); }
    }
  });
}

// ── 갈림길 팻말 ── 바다의 그림과 이름
const VQ_SIGNS = Object.freeze({
  reef(g) { for (const [x, h] of [[-9, 13], [1, 20], [10, 11]]) { g.fillStyle = '#6e687f'; g.beginPath(); g.moveTo(x - 8, 8); g.lineTo(x - 1, 8 - h); g.lineTo(x + 7, 8); g.fill(); g.fillStyle = '#aaa4b6'; g.beginPath(); g.moveTo(x - 8, 8); g.lineTo(x - 1, 8 - h); g.lineTo(x - 1, 8); g.fill(); } },
  graves(g) { g.strokeStyle = '#8a5b45'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(-3, 9); g.lineTo(2, -14); g.moveTo(-9, -4); g.lineTo(12, -7); g.stroke(); g.fillStyle = '#4b3d54'; g.beginPath(); g.moveTo(-7, -4); g.lineTo(11, -6); g.lineTo(8, 3); g.lineTo(2, -1); g.lineTo(-3, 4); g.fill(); },
  fog(g) { g.strokeStyle = '#e6f0f5'; g.lineWidth = 3.2; for (const [y, a, b] of [[-9, -10, 6], [-2, -14, 13], [5, -8, 14]]) { g.beginPath(); g.moveTo(a, y); g.quadraticCurveTo((a + b) / 2, y - 5, b, y); g.stroke(); } },
  glow(g) { g.fillStyle = '#c9a2ff'; g.beginPath(); g.moveTo(-10, -1); g.quadraticCurveTo(-10, -15, 0, -15); g.quadraticCurveTo(10, -15, 10, -1); g.quadraticCurveTo(0, 3, -10, -1); g.fill(); g.strokeStyle = '#e6d2ff'; g.lineWidth = 2; for (const x of [-6, 0, 6]) { g.beginPath(); g.moveTo(x, 1); g.quadraticCurveTo(x + 3, 6, x - 1, 11); g.stroke(); } },
  storm(g) { g.fillStyle = '#7f8ea6'; for (const [x, y, r] of [[-7, -6, 6], [1, -9, 8], [9, -5, 5.6]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } g.fillRect(-10, -6, 22, 6); g.fillStyle = '#ffd84a'; g.beginPath(); g.moveTo(3, -2); g.lineTo(-4, 6); g.lineTo(0, 6); g.lineTo(-3, 14); g.lineTo(7, 3); g.lineTo(2, 3); g.closePath(); g.fill(); },
});
export function vqSign(id, name, side) {
  return vqBake(`sign-${id}-${side}`, 224, 86, 2, g => {
    // 뜬 부표 위의 화살 팻말. side 0 = 왼쪽을 가리킨다
    const s = side ? 1 : -1;
    const board = () => {
      g.beginPath();
      g.moveTo(-92 * s, -26);
      g.lineTo(80 * s, -26);
      g.lineTo(106 * s, 0);
      g.lineTo(80 * s, 26);
      g.lineTo(-92 * s, 26);
      g.quadraticCurveTo(-100 * s, 0, -92 * s, -26);
      g.closePath();
    };
    board();
    g.strokeStyle = PEN_INK;
    g.lineWidth = 7;
    g.stroke();
    g.fillStyle = '#8d5836';
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = '#a86d43';
    g.fillRect(-110, -26, 220, 15);
    g.strokeStyle = 'rgba(50,24,16,0.5)';
    g.lineWidth = 1.4;
    for (const y of [-9, 9]) { g.beginPath(); g.moveTo(-110, y); g.quadraticCurveTo(0, y + 3, 110, y - 1); g.stroke(); }
    g.restore();
    board();
    g.strokeStyle = '#e2b468';
    g.lineWidth = 2.4;
    g.stroke();
    g.save();
    g.translate(-68 * s, 2);
    g.fillStyle = 'rgba(28,14,24,0.55)';
    g.beginPath(); g.arc(0, 0, 21, 0, TAU); g.fill();
    if (VQ_SIGNS[id]) VQ_SIGNS[id](g);
    g.restore();
    g.font = '800 23px Afterlight, "Noto Sans KR", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 5;
    g.strokeStyle = '#2c150f';
    g.strokeText(name, 18 * s, 1);
    g.fillStyle = '#fff3d6';
    g.fillText(name, 18 * s, 1);
  });
}
// ── 바다의 몹 ── 판(voyageFx.js)과 도감(codexArt.js)이 같은 그림을 쓴다. 가운데가 (0, 0)
// 상어: 뱃머리 쪽이 위. swim = 꼬리가 휘는 만큼, wild = 달려들 때
export function vqShark(g, { swim = 0, wild = false, white = false } = {}) {
  const body = grow => {
    g.beginPath();
    g.moveTo(0, -36 - grow);
    g.bezierCurveTo(13 + grow, -26, 14 + grow, 2, 5 + swim * 0.4, 26);
    g.lineTo(13 + swim + grow, 44 + grow);
    g.lineTo(swim, 36);
    g.lineTo(-13 + swim - grow, 44 + grow);
    g.lineTo(-5 + swim * 0.4, 26);
    g.bezierCurveTo(-14 - grow, 2, -13 - grow, -26, 0, -36 - grow);
    g.closePath();
    g.moveTo(10, -8); g.lineTo(27 + grow, 8); g.lineTo(9, 5);
    g.moveTo(-10, -8); g.lineTo(-27 - grow, 8); g.lineTo(-9, 5);
  };
  body(3);
  g.fillStyle = PEN_INK;
  g.fill();
  body(0);
  g.fillStyle = white ? '#ffffff' : wild ? '#7f94ad' : '#4a627e';
  g.fill();
  g.fillStyle = 'rgba(214,230,240,0.55)';
  g.beginPath(); g.ellipse(-4, -10, 3.2, 17, 0.06, 0, TAU); g.fill();
  // 등지느러미
  g.fillStyle = PEN_INK;
  g.beginPath(); g.moveTo(-2.5, 12); g.quadraticCurveTo(-1, -14, 7, -17); g.quadraticCurveTo(5, 0, 4.5, 12); g.closePath(); g.fill();
  g.fillStyle = '#93a9c0';
  g.beginPath(); g.moveTo(-0.5, 9); g.quadraticCurveTo(0.5, -9, 5, -12); g.quadraticCurveTo(3.4, 0, 3, 9); g.closePath(); g.fill();
  g.fillStyle = wild ? '#ff3b3f' : '#ffe08a';
  for (const side of [-1, 1]) { g.beginPath(); g.arc(side * 6, -23, 2.2, 0, TAU); g.fill(); }
}
// 복어: 가시를 세우고 떠 있다
export function vqPuffer(g, white = false) {
  const spikes = (inner, outer) => {
    g.beginPath();
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU + 0.13; const r = i % 2 ? inner : outer; g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.94); }
    g.closePath();
    g.fill();
  };
  g.fillStyle = PEN_INK;
  spikes(15, 23.5);
  g.fillStyle = '#ffb648';
  spikes(13, 20);
  g.fillStyle = white ? '#ffffff' : '#f0862e';
  g.beginPath(); g.arc(0, 0, 13.6, 0, TAU); g.fill();
  g.fillStyle = '#ffe6b4';
  g.beginPath(); g.ellipse(0, 5, 10, 7.4, 0, 0, TAU); g.fill();
  g.fillStyle = '#ffffff';
  for (const side of [-1, 1]) { g.beginPath(); g.arc(side * 6, -3.5, 4, 0, TAU); g.fill(); }
  g.fillStyle = PEN_INK;
  for (const side of [-1, 1]) { g.beginPath(); g.arc(side * 5.4, -3, 1.9, 0, TAU); g.fill(); }
  g.strokeStyle = PEN_INK;
  g.lineWidth = 1.6;
  g.beginPath(); g.ellipse(0, 5, 3, 2.4, 0, 0, TAU); g.stroke();
}
// 암초 위의 대포. recoil = 쏜 뒤에 밀린 만큼
export function vqBattery(g, { recoil = 0, white = false } = {}) {
  const part = (path, fill, line = 3.4) => { g.beginPath(); path(); g.strokeStyle = PEN_INK; g.lineWidth = line; g.stroke(); g.fillStyle = white ? '#ffffff' : fill; g.fill(); };
  part(() => g.ellipse(0, 6, 27, 11, 0, 0, TAU), '#5a3a34');
  part(() => { g.moveTo(-17, 5); g.lineTo(-11, -12); g.lineTo(10, -12); g.lineTo(16, 5); g.closePath(); }, '#8f2f33');
  g.save();
  g.translate(0, -12);
  g.rotate(-0.86);
  part(() => { g.moveTo(-14 - recoil, -10); g.lineTo(26 - recoil, -8); g.lineTo(26 - recoil, 8); g.lineTo(-14 - recoil, 10); g.quadraticCurveTo(-22 - recoil, 0, -14 - recoil, -10); }, '#6f7482');
  part(() => g.rect(20 - recoil, -10.5, 8, 21), '#8f95a6', 2.6);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fillRect(-10 - recoil, -6.4, 28, 3);
  g.restore();
}
export const vqDropAll = () => { for (const canvas of vqStore.values()) canvas.width = canvas.height = 0; vqStore.clear(); };
