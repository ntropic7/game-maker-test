// v0.36 전용 무기를 판 위에 놓는 그림(생김새 armoryHero.js, 큰 한 방 armoryVfx.js). 판(charFx.js) · 카드 장면 · 아이콘이 함께 부른다.
// 여기 함수는 상태를 모른다: 자리 · 크기 · 진행도만 받는다. P = vxPalette 다섯 색, look = 대장간 모습 0~2.
import { TAU, clamp, easeOutBack, easeOutCubic, lerp } from '../core/math.js';
import { penHash } from './pen.js';
import { liDisc, liRgba, liRing, liTail } from './lightArt.js';
import { arPut } from './armoryArt.js';
import { AR_FOOT } from './armoryHero.js';
import { avChain, avPlunge, avTrail } from './armoryVfx.js';
import { vxPalette } from './vfxArt.js';

// 빛 줄 하나: 번짐 · 몸 · 하얀 심
export function hvCord(g, x0, y0, x1, y1, w, P, alpha = 1, bow = 0) {
  if (alpha <= 0.02) return;
  const base = g.globalAlpha;
  const mx = (x0 + x1) / 2 - (y1 - y0) * bow;
  const my = (y0 + y1) / 2 + (x1 - x0) * bow;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x0, y0);
  if (bow) g.quadraticCurveTo(mx, my, x1, y1);
  else g.lineTo(x1, y1);
  for (const [k, color, a] of [[3.2, P[2], 0.26], [1.5, P[2], 0.9], [0.62, '#ffffff', 1]]) {
    g.globalAlpha = base * alpha * a;
    g.strokeStyle = color;
    g.lineWidth = Math.max(0.8, w * k);
    g.stroke();
  }
  g.globalAlpha = base;
}
const hvStand = (g, id, x, y, u, color, look, sx = 1, sy = 1, tilt = 0) => { // 발밑(x, y)에 세운다. 눌리고 늘어나도 발은 땅에 붙는다
  g.save();
  g.translate(x, y);
  if (tilt) g.rotate(tilt);
  arPut(g, id, 0, -(AR_FOOT[id] / 100) * u * sy, u, 0, color, look, sx, sy);
  g.restore();
};

// ───────── 피오 ─────────
// 총: 겨누는 쪽으로 돌고, 쏘면 뒤로 밀린다. 왼쪽을 볼 때는 뒤집어 조준경이 늘 위다
export function hvRifle(g, x, y, a, u, kick, color, look, alpha = 1) {
  if (alpha <= 0.02) return;
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha;
  const back = kick * u * 0.42;
  arPut(g, 'rifle', x + Math.cos(a) * (u * 0.62 - back), y + Math.sin(a) * (u * 0.62 - back), u, a - (Math.cos(a) < 0 ? -1 : 1) * kick * 0.16, color, look, 1, Math.cos(a) < 0 ? -1 : 1);
  g.globalAlpha = base;
}
// 별자리: 별 다섯을 별 모양으로 잇는 빛 줄. shown 0~1
export function hvConstellation(g, posts, t, u, color, look, alpha = 1, hitAt = null, now = 0) {
  const P = vxPalette(color);
  const n = posts.length;
  const base = g.globalAlpha;
  for (let i = 0; i < n; i++) {
    const a = posts[i];
    const b = posts[(i + 2) % n];
    hvCord(g, a.x, a.y, b.x, b.y, 1.8, P, alpha * (0.42 + 0.14 * Math.sin(t * 5 + i)));
  }
  for (let i = 0; i < n; i++) {
    const lit = hitAt ? clamp(1 - (now - hitAt[i]) / 0.3, 0, 1) : 0;
    g.globalAlpha = base * alpha;
    arPut(g, 'star', posts[i].x, posts[i].y, u * (1 + 0.45 * lit), Math.sin(t * 1.3 + i * 2) * 0.2 + lit * 1.2, color, look);
  }
  g.globalAlpha = base;
}
// 수호신: 몸은 뒤에 서고, 큰 칼이 k(0~1)를 따라 a ± half를 벤다. spin = 벤 방향
export function hvGuardian(g, x, y, a, half, r, k, spin, t, color, look, alpha = 1) {
  if (alpha <= 0.02) return;
  const base = g.globalAlpha;
  const lean = Math.cos(a) * 7 + spin * (k - 0.5) * 9;
  const bob = Math.sin(t * 5) * 2;
  g.globalAlpha = base * alpha * 0.42;
  const P = vxPalette(color);
  liDisc(g, x, y - 66, 128, [[0, liRgba(P[2], 0.8)], [0.55, liRgba(P[2], 0.3)], [1, liRgba(P[2], 0)]]);
  g.globalAlpha = base * alpha * 0.94;
  arPut(g, 'guardian', x + lean, y - 74 + bob, 54, lean * 0.004, color, look);
  const to = a + spin * (k * 2 - 1) * half;
  const u = r * 0.4;
  const px = x + Math.cos(to) * 16;
  const py = y - 26 + Math.sin(to) * 12;
  g.globalAlpha = base * alpha;
  arPut(g, 'swatter', px + Math.cos(to) * u * 1.1, py + Math.sin(to) * u * 1.1, u, to, color, look, 1, 1.12);
  g.globalAlpha = base;
}

// ───────── 다올 ─────────
// 꽃 문양 진(장판): 꽃이 바닥에 새겨져 돈다
export function hvBed(g, x, y, r, t, color, k = 1, look = 0) {
  if (k <= 0.02) return;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  const s = 0.6 + 0.4 * easeOutBack(clamp(k, 0, 1));
  g.save();
  g.translate(x, y);
  g.scale(1, 0.88);
  g.globalAlpha = base * k * 0.5;
  liDisc(g, 0, 0, r * 1.06, [[0, liRgba(P[2], 0.5)], [0.7, liRgba(P[2], 0.55)], [0.93, liRgba(P[3], 0.8)], [1, liRgba(P[2], 0)]]);
  g.globalAlpha = base * k * 0.72;
  arPut(g, 'lotus', 0, 0, r * 0.84 * s, t * 0.7, color, look);
  g.globalAlpha = base * k;
  liRing(g, 0, 0, r * s, r * 0.05 + 1.4, P, 0.9);
  for (let i = 0; i < 6; i++) { // 테를 도는 빛 점
    const a = -t * 1.5 + (i / 6) * TAU;
    liDisc(g, Math.cos(a) * r * s, Math.sin(a) * r * s, 6, [[0, '#ffffff'], [0.5, P[3]], [1, liRgba(P[2], 0)]]);
  }
  g.restore();
  g.globalAlpha = base;
}
// 연꽃: open 0(봉오리) ~ 1(활짝). glow = 활짝 핀 뒤 빛나는 정도
export function hvLotus(g, x, y, r, open, turn, color, look, alpha = 1) {
  if (alpha <= 0.02) return;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  g.save();
  g.translate(x, y);
  g.scale(1, 0.9);
  g.globalAlpha = base * alpha * 0.55;
  liDisc(g, 0, 0, r * 1.25, [[0, liRgba(P[3], 0.9)], [0.5, liRgba(P[2], 0.5)], [1, liRgba(P[2], 0)]]);
  g.globalAlpha = base * alpha;
  // 겹꽃: 바깥 겹은 늦게 벌어진다
  const outer = clamp(open * 1.25 - 0.25, 0, 1);
  if (outer > 0.02) arPut(g, 'lotus', 0, 0, r * 0.94 * (0.4 + 0.6 * easeOutBack(outer)), turn, color, look);
  if (open < 0.999) arPut(g, 'lotus', 0, 0, r * 0.62 * (0.3 + 0.7 * open), -turn * 1.4 + open, color, look);
  g.restore();
  g.globalAlpha = base;
}
// 날아가는 꽃잎 칼날 n장
export function hvPetals(g, x, y, a, d, r, n, t, color, alpha = 1) {
  if (alpha <= 0.02) return;
  const base = g.globalAlpha;
  for (let i = 0; i < n; i++) {
    const to = a + (i / n) * TAU;
    const px = x + Math.cos(to) * d;
    const py = y + Math.sin(to) * d;
    avTrail(g, px, py, to, r * 3.6, r * 0.62, t + i, color, alpha * 0.8);
    g.globalAlpha = base * alpha;
    arPut(g, 'petal', px, py, r * 1.25, to, color);
  }
  g.globalAlpha = base;
}
// 땅에 꽂힌 침 하나. fall = 막 꽂힌 뒤 0~1(떨어진 자취가 걷힌다)
export function hvPin(g, x, y, u, tilt, fall, color, look, alpha = 1) {
  if (alpha <= 0.02) return;
  const base = g.globalAlpha;
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  if (fall < 1) avPlunge(g, 0, 0, u * 0.62, u * 6.4 * (1 - fall * 0.5), color, alpha * (1 - fall));
  g.globalAlpha = base * alpha;
  arPut(g, 'needle', 0, -u * 0.94 - (1 - Math.min(1, fall * 5)) * u, u, Math.PI / 2, color, look);
  g.restore();
  g.globalAlpha = base;
}
// 올가미: 손에서 뻗은 사슬 끝에 갈고리 고리
export function hvSnare(g, x, y, r, hx, hy, color, look, alpha = 1) {
  if (alpha <= 0.02) return;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha * 0.34;
  liDisc(g, x, y, r, [[0, liRgba(P[2], 0.1)], [0.7, liRgba(P[2], 0.5)], [1, liRgba(P[2], 0)]]);
  g.globalAlpha = base * alpha;
  const d = Math.hypot(hx - x, hy - y) || 1;
  avChain(g, hx, hy, x + ((hx - x) / d) * r, y + ((hy - y) / d) * r * 0.86, 9, 0.5, look);
  arPut(g, 'snare', x, y, r, 0, color, look);
  g.globalAlpha = base;
}
// 하늘 그물: 마디 n개에 쇠추, 마디 사이는 사슬, 안은 별 모양 빛 줄. shown = 걸린 줄 수, tight 0~1
export function hvNet(g, x, y, r, a, n, shown, tight, t, color, look, alpha = 1) {
  if (alpha <= 0.02) return;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  const at = i => { const to = a + (i / n) * TAU; return [x + Math.cos(to) * r, y + Math.sin(to) * r * 0.9]; };
  g.globalAlpha = base * alpha * (0.26 + 0.3 * tight);
  liDisc(g, x, y, r * 1.02, [[0, liRgba(P[2], 0.55)], [0.75, liRgba(P[2], 0.4)], [1, liRgba(P[2], 0)]]);
  g.globalAlpha = base;
  const whole = Math.min(n, shown);
  for (let i = 0; i < Math.ceil(whole); i++) {
    const [x0, y0] = at((i * 3) % n);
    const [x1, y1] = at((i * 3 + 3) % n);
    const k = Math.min(1, whole - i);
    hvCord(g, x0, y0, lerp(x0, x1, k), lerp(y0, y1, k), 2.6 + 2.4 * tight, P, alpha);
  }
  if (whole >= n) for (const q of [0.36, 0.64]) { // 가로로 엮은 줄
    g.beginPath();
    for (let i = 0; i <= n; i++) { const to = a + 0.22 + (i / n) * TAU; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(to) * r * q, y + Math.sin(to) * r * q * 0.9); }
    g.globalAlpha = base * alpha * 0.8;
    g.strokeStyle = P[3];
    g.lineWidth = 1.8;
    g.stroke();
  }
  g.globalAlpha = base * alpha;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = at(i);
    const [x1, y1] = at(i + 1);
    if (i < whole) avChain(g, x0, y0, x1, y1, 9, 0, look);
  }
  for (let i = 0; i < n; i++) {
    const [px, py] = at(i);
    arPut(g, 'hook', px, py, 17 + 3 * tight, a + (i / n) * TAU + t * (tight ? 9 : 0), color, look);
  }
  g.globalAlpha = base;
}
// 날개 달린 것(위에서 본 모습). flap = 날갯짓 -1~1
export function hvBird(g, id, x, y, u, a, flap, color, look, alpha = 1) {
  if (alpha <= 0.02) return;
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha;
  arPut(g, id, x, y, u, a, color, look, 1, 0.82 + 0.18 * flap);
  g.globalAlpha = base;
}

// ───────── 도담 ─────────
// 포탑 · 공성포. (x, y) = 발밑, kick = 쏜 직후 1 → 0
export function hvTurret(g, x, y, u, aim, kick, color, look, big = false) {
  const base = big ? 'siegeBase' : 'gunBase';
  const gun = big ? 'siege' : 'gun';
  hvStand(g, base, x, y, u, color, look, 1 + 0.06 * kick, 1 - 0.08 * kick);
  const back = kick * u * (big ? 0.34 : 0.2);
  const py = y - (AR_FOOT[base] / 100) * u - u * (big ? 0.5 : 0.36);
  const ahead = u * (big ? 0.2 : 0.16);
  arPut(g, gun, x + Math.cos(aim) * (ahead - back), py + Math.sin(aim) * (ahead - back), u, aim, color, look, 1, Math.cos(aim) < 0 ? -1 : 1);
}
// 서 있는 것 하나(토템 · 대장군 · 철갑병 · 거신): stomp = 땅을 친 직후 1 → 0, walk = 걸음 -1~1
export function hvStatue(g, id, x, y, u, t, color, look, { stomp = 0, walk = 0, flip = false, white = 0 } = {}) {
  const lift = Math.abs(walk) * u * 0.1;
  const s = 1 + 0.12 * stomp;
  hvStand(g, id, x, y - lift, u, color, look, (flip ? -1 : 1) * s, 1 - 0.14 * stomp + 0.012 * Math.sin(t * 3), walk * 0.06);
  if (white > 0.02) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha *= white;
    hvStand(g, id, x, y - lift, u, color, look, (flip ? -1 : 1) * s, 1 - 0.14 * stomp, walk * 0.06);
    g.restore();
  }
}
// 떨어지는 돌: h = 땅에서 높이, land = 박힌 뒤 0~1
export function hvFalling(g, id, x, y, u, h, spin, land, color, look, alpha = 1) {
  if (alpha <= 0.02) return;
  const base = g.globalAlpha;
  if (h > 4) avPlunge(g, x, y - h - u * 1.2, u * 1.9, 220, color, alpha * 0.9);
  g.globalAlpha = base * alpha;
  const squash = land > 0 ? Math.exp(-land * 9) * Math.cos(land * 26) * 0.16 : 0;
  hvStand(g, id, x, y - h, u, color, look, 1 + squash, 1 - squash, spin);
  g.globalAlpha = base;
}
// 기관차와 짐칸: at(s) → { x, y, a }. 뒤 칸부터 놓는다. s = 머리가 간 거리, long = 길의 길이
export function hvTrain(g, at, s, long, cars, gap, u, t, color, look, alpha = 1) {
  const base = g.globalAlpha;
  const P = vxPalette(color);
  for (let i = cars - 1; i >= 0; i--) {
    const d = s - i * gap;
    if (d < -gap * 0.6 || d > long + gap * 0.6) continue;
    const { x, y, a } = at(d);
    const fade = clamp((d + gap * 0.6) / 40, 0, 1) * clamp((long + gap * 0.6 - d) / 40, 0, 1);
    g.globalAlpha = base * alpha * fade * 0.4;
    g.fillStyle = '#05060f';
    g.save(); g.translate(x, y + u * 0.36); g.rotate(a); g.beginPath(); g.roundRect(-u * 1.2, -u * 0.6, u * 2.4, u * 1.2, u * 0.3); g.fill(); g.restore();
    if (!i) { // 앞을 비추는 불빛과 갈라지는 바람
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.globalAlpha = base * alpha * fade * 0.55;
      const cone = g.createLinearGradient(u, 0, u * 7, 0);
      cone.addColorStop(0, liRgba(P[4], 0.85)); cone.addColorStop(1, liRgba(P[3], 0));
      g.fillStyle = cone;
      g.beginPath(); g.moveTo(u * 1.2, -u * 0.36); g.lineTo(u * 7, -u * 2); g.lineTo(u * 7, u * 2); g.lineTo(u * 1.2, u * 0.36); g.closePath(); g.fill();
      for (const side of [-1, 1]) for (let j = 0; j < 3; j++) {
        const p = (t * 3.4 + j / 3) % 1;
        g.globalAlpha = base * alpha * fade * (1 - p) * 0.9;
        g.save(); g.translate(u * (1.5 - p * 2.6), side * u * (0.5 + p * 1.2)); g.rotate(side * 0.42 + Math.PI); g.scale(-1, 1); liTail(g, u * 1.3, 3.6, '#ffffff', P[2]); g.restore();
      }
      g.restore();
    }
    g.globalAlpha = base * alpha * fade;
    arPut(g, i ? 'wagon' : 'loco', x + Math.sin(t * 60 + i) * 0.6, y - 4 + Math.sin(t * 44 + i * 2) * 0.8, u, a, color, look);
  }
  g.globalAlpha = base;
}
// 불꽃 고리로 빙 두른 땅(토템 불길 · 대장군의 끌어당김): 안으로 감기는 빛줄
export function hvDraw(g, x, y, r, t, color, alpha = 1) {
  if (alpha <= 0.02) return;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  g.save();
  g.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const k = (t * 0.7 + i / 7) % 1;
    const a = i * 2.4 + t * 1.4;
    const d = r * (1 - k * 0.7);
    g.globalAlpha = base * alpha * 0.5 * Math.sin(k * Math.PI);
    g.strokeStyle = i % 2 ? P[3] : P[2];
    g.lineWidth = 6 * (1 - k * 0.5);
    g.beginPath();
    g.ellipse(x, y, d, d * 0.66, 0, a, a + 0.9);
    g.stroke();
  }
  g.restore();
  g.globalAlpha = base;
}
// 부서진 조각: 무기가 깨지며 튀는 쇳조각 · 돌조각 몇
export function hvShards(g, x, y, r, k, seed, color, n = 9) {
  if (k <= 0 || k >= 1) return;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  const e = easeOutCubic(k);
  g.globalAlpha = base * (1 - k * k);
  for (let i = 0; i < n; i++) {
    const a = penHash(i, seed) * TAU;
    const d = r * (0.3 + 0.9 * penHash(i, seed + 3)) * e;
    const s = (4 + 7 * penHash(i, seed + 5)) * (1 - k * 0.5);
    g.save();
    g.translate(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8 - Math.sin(k * Math.PI) * r * 0.36);
    g.rotate(a + k * 9 * (i % 2 ? 1 : -1));
    g.fillStyle = i % 3 ? P[3] : '#ffffff';
    g.strokeStyle = P[0];
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(-s, -s * 0.5); g.lineTo(s * 0.6, -s * 0.8); g.lineTo(s, s * 0.4); g.lineTo(-s * 0.3, s * 0.8); g.closePath(); g.stroke(); g.fill();
    g.restore();
  }
  g.globalAlpha = base;
}
