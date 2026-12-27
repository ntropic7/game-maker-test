// v0.31 보스에게서 얻는 능력의 그림 조각. 판(emberFx.js)과 카드(emberArt.js)가 같은 그림을 쓴다.
// 오너 테스트 #10: "왕밤송이 굴러다니는 스킬은 내 스킬인데 몹 같아서 계속 피하게 된다"
// → 구르는 밤송이 · 가시 · 거미줄 · 새끼 거미 · 나방처럼 적과 같은 모양은 모두 없앴다. 내 것은 언제나 빛으로 된 물건이다.
import { TAU, clamp } from '../core/math.js';
import { liBody, liDisc, liPut, liRgba, liRing, liTail } from './lightArt.js';
import { penHash } from './pen.js';
import { lyHalo } from './toolLight.js';
import { vxBoomFrames, vxPalette } from './vfxArt.js';

const PW = vxPalette('light');
const PW_FIRE = vxPalette('flame');

// ── 불덩이: 머리가 a 쪽. 불 결이 구르며 돌고, 뒤로 불 혀 셋이 날린다 ──
export function pwFireball(g, x, y, r, a, t, alpha = 1) {
  if (alpha <= 0.02) return;
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  lyHalo(g, x, y, r * 2.4, PW_FIRE[2], 0.55);
  g.save();
  g.translate(x, y);
  g.rotate(a);
  for (const [dy, len, w] of [[-0.44, 3, 0.4], [0.46, 2.7, 0.38], [0, 3.9, 0.66]]) {
    g.save();
    g.translate(-r * 0.12, dy * r + Math.sin(t * 17 + dy * 9) * r * 0.08);
    liTail(g, r * len, r * w, PW_FIRE[3], PW_FIRE[2]);
    g.restore();
  }
  g.restore();
  g.save();
  g.translate(x, y);
  g.rotate(t * 8);
  const s = r * 3.8;
  g.drawImage(vxBoomFrames('flame')[1 + (Math.floor(t * 16) % 2)], -s / 2, -s / 2, s, s);
  g.restore();
  g.globalAlpha = was;
}

// ── 빛 화살(머리가 a 쪽) ──
const pwArrowBody = () => liBody('pw-arrow', 68, 34, 2, PW, c => {
  c.beginPath();
  c.moveTo(28, 0); c.lineTo(9, -10); c.lineTo(13, -2.6); c.lineTo(-17, -2.2); c.lineTo(-17, 2.2); c.lineTo(13, 2.6); c.lineTo(9, 10);
  c.closePath();
  c.fill();
  for (const x of [-26, -20]) {
    c.beginPath();
    c.moveTo(x, -8.6); c.lineTo(x + 9, -1.4); c.lineTo(x + 9, 1.4); c.lineTo(x, 8.6); c.lineTo(x + 3.4, 0);
    c.closePath();
    c.fill();
  }
}, { rim: 3, glow: 5 });
export function pwArrow(g, x, y, a, s, alpha = 1) {
  if (alpha <= 0.02) return;
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  liTail(g, 62 * s, 5 * s, PW[3], PW[2]);
  g.restore();
  liPut(g, pwArrowBody(), x, y, 68 * s, 34 * s, a);
  g.globalAlpha = was;
}

// ── 끈끈이: 바닥에 눌어붙은 꿀빛 덩어리. 거미줄처럼 줄이 뻗지 않고, 둥글게 번들거린다 ──
const pwGooBody = seed => liBody(`pw-goo|${seed}`, 120, 120, 1.6, PW, c => {
  c.beginPath();
  const n = 9;
  const at = i => {
    const a = (i / n) * TAU + seed;
    const d = 34 + 12 * penHash(i, 11 + seed);
    return [Math.cos(a) * d, Math.sin(a) * d];
  };
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  c.moveTo(...mid(at(n - 1), at(0)));
  for (let i = 0; i < n; i++) c.quadraticCurveTo(...at(i), ...mid(at(i), at((i + 1) % n)));
  c.fill();
  for (let i = 0; i < 4; i++) { // 옆에 튄 방울
    const a = penHash(i, 31 + seed) * TAU;
    c.beginPath();
    c.arc(Math.cos(a) * 49, Math.sin(a) * 49, 3 + penHash(i, 37 + seed) * 3.4, 0, TAU);
    c.fill();
  }
}, { rim: 13, glow: 5, core: PW[3], veil: 0.42 });
export function pwGoo(g, x, y, r, alpha, id = 0, grow = 1) {
  if (alpha <= 0.02) return;
  const seed = Math.abs(Math.round(id)) % 3;
  const s = r * 2.5 * (0.5 + 0.5 * grow);
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  liPut(g, pwGooBody(seed), x, y, s, s * 0.72);
  // 번들거리는 자리 셋
  g.fillStyle = 'rgba(255,255,255,0.75)';
  for (const [px, py, w] of [[-0.34, -0.3, 0.17], [0.2, -0.36, 0.09], [0.36, 0.06, 0.07]]) {
    g.beginPath();
    g.ellipse(x + px * r, y + py * r * 0.72, r * w, r * w * 0.42, -0.3, 0, TAU);
    g.fill();
  }
  g.globalAlpha = was;
}
// 발이 붙은 적: 발밑에서 몸으로 늘어난 가닥 셋
export function pwGum(g, x, y, r, t, seed, alpha = 1) {
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.fillStyle = PW[2];
  g.beginPath();
  g.ellipse(x, y + 1, r * 0.95, r * 0.36, 0, 0, TAU);
  g.fill();
  g.strokeStyle = PW[3];
  g.lineCap = 'round';
  g.lineWidth = Math.max(1.6, r * 0.17);
  g.beginPath();
  for (const side of [-1, 0, 1]) {
    const sway = Math.sin(t * 9 + seed + side) * r * 0.1;
    g.moveTo(x + side * r * 0.66, y);
    g.quadraticCurveTo(x + side * r * 0.36 + sway, y - r * 0.4, x + side * r * 0.34 + sway, y - r * (side ? 0.72 : 0.9));
  }
  g.stroke();
  g.globalAlpha = was;
}

// ── 종이비행기(코가 a 쪽). 왼쪽을 보면 위아래를 뒤집어 접힌 날개가 늘 아래로 온다 ──
const pwPlaneBody = () => liBody('pw-plane', 76, 60, 2, PW, c => {
  c.beginPath();
  c.moveTo(30, -3); c.lineTo(-26, -21); c.lineTo(-15, -2); c.lineTo(-19, 17); c.lineTo(-6, 5); c.closePath();
  c.fill();
}, { rim: 2.4, glow: 6 });
export function pwPlane(g, x, y, s, a, alpha = 1, streak = 0) {
  if (alpha <= 0.02) return;
  const flip = Math.cos(a) < 0;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  if (streak > 0) {
    g.save();
    g.rotate(a);
    g.translate(-14 * s, 0);
    liTail(g, 58 * s * streak, 4.4 * s, PW[3], PW[2]);
    g.restore();
  }
  g.rotate(a);
  g.scale(s, flip ? -s : s);
  liPut(g, pwPlaneBody(), 0, 0, 76, 60);
  // 접힌 면: 종이로 읽히게 두 톤
  g.fillStyle = liRgba(PW[2], 0.62);
  g.beginPath();
  g.moveTo(30, -3); g.lineTo(-15, -2); g.lineTo(-19, 17); g.lineTo(-6, 5);
  g.closePath();
  g.fill();
  g.strokeStyle = liRgba(PW[1], 0.75);
  g.lineWidth = 1.3;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(30, -3); g.lineTo(-15, -2); g.lineTo(-26, -21);
  g.moveTo(-15, -2); g.lineTo(-19, 17);
  g.stroke();
  g.restore();
}

// ── 빛 구슬: 하얀 속에 별 하나가 반짝인다 ──
export function pwOrb(g, x, y, r, t, seed = 0, vx = 0, vy = 0) {
  lyHalo(g, x, y, r * 2.7, PW[2], 0.6);
  if (vx || vy) {
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(vy, vx));
    liTail(g, r * 6.4, r * 0.86, PW[3], PW[2]);
    g.restore();
  }
  liDisc(g, x, y, r, [[0, '#ffffff'], [0.5, '#ffffff'], [0.78, PW[3]], [1, liRgba(PW[2], 0.2)]]);
  // 십자로 반짝인다
  const k = 0.55 + 0.45 * Math.sin(t * 7 + seed * 2.1);
  g.strokeStyle = `rgba(255,255,255,${0.35 + 0.5 * k})`;
  g.lineWidth = Math.max(0.8, r * 0.2);
  g.lineCap = 'round';
  g.beginPath();
  const far = r * (1.15 + 0.6 * k);
  g.moveTo(x - far, y); g.lineTo(x + far, y);
  g.moveTo(x, y - far); g.lineTo(x, y + far);
  g.stroke();
}

// ── 응원: 발밑에서 위로 오르는 빛줄기(k = 세기 0~1). 불길을 두르면 다친 것처럼 보였다 ──
export function pwRise(g, x, y, k, t, n = 6) {
  if (k <= 0.03) return;
  lyHalo(g, x, y - 6, 30 + 24 * k, PW[2], 0.4 * k);
  const was = g.globalAlpha;
  g.fillStyle = PW[3];
  for (let i = 0; i < n; i++) {
    const u = (t * (0.9 + 0.12 * (i % 3)) + i / n) % 1;
    const px = x + Math.sin(i * 2.4) * 19;
    const h = (9 + 13 * k) * (1 - u * 0.5);
    g.globalAlpha = was * Math.min(1, k * 1.4) * Math.sin(u * Math.PI);
    g.beginPath();
    g.ellipse(px, y - 4 - u * 44, 1.9, h * 0.55, 0, 0, TAU);
    g.fill();
  }
  g.globalAlpha = was;
}

// ── 불길 고리(모닥불): 가운데는 비우고 둘레에만 낮은 불 ──
export function pwHearth(g, x, y, r, t, alpha = 1, squash = 1) {
  if (alpha <= 0.02 || r <= 2) return;
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.save();
  g.translate(x, y);
  g.scale(1, squash);
  liDisc(g, 0, 0, r * 1.1, [[0, liRgba(PW_FIRE[2], 0.02)], [0.72, liRgba(PW_FIRE[2], 0.08)], [0.91, liRgba(PW_FIRE[3], 0.46)], [1, liRgba(PW_FIRE[2], 0)]]);
  g.restore();
  const n = clamp(Math.round(r / 7), 8, 26);
  for (const [tone, q] of [[PW_FIRE[2], 1], [PW_FIRE[3], 0.66], ['#ffffff', 0.3]]) {
    g.fillStyle = tone;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + t * 0.3;
      const bx = x + Math.cos(a) * r;
      const by = y + Math.sin(a) * r * squash;
      const size = 9 + r * 0.045;
      const h = size * 2.1 * q * (0.86 + 0.24 * Math.sin(t * 12 + i * 2.3));
      const w = size * 0.62 * q;
      const lean = Math.sin(t * 8 + i * 1.7) * size * 0.3;
      g.moveTo(bx - w, by);
      g.bezierCurveTo(bx - w * 1.2, by - h * 0.45, bx + lean * 0.5 - w * 0.3, by - h * 0.6, bx + lean, by - h);
      g.bezierCurveTo(bx + lean * 0.4 + w * 0.5, by - h * 0.6, bx + w * 1.2, by - h * 0.4, bx + w, by);
      g.quadraticCurveTo(bx, by + w * 0.8, bx - w, by);
    }
    g.fill();
  }
  g.globalAlpha = was;
}

// ── 가로등 대포의 심지: 등 안의 빛이 쏘기 직전 부푼다 ──
export function pwLamp(g, x, y, kick) {
  lyHalo(g, x, y, 26 + 20 * kick, PW_FIRE[2], 0.6 + 0.4 * kick);
  liDisc(g, x, y, 7 + 5 * kick, [[0, '#ffffff'], [0.55, PW_FIRE[3]], [1, liRgba(PW_FIRE[2], 0)]]);
}

// ── v0.33 갯마을 보스의 능력: 하늘빛 물 ──
const PW_SEA = vxPalette('#7fdcff');
// 물결 고리: 하얀 물마루가 바깥으로 밀려나고 물방울이 튄다. k 0 → 1
export function pwSplash(g, x, y, r, k, seed = 0) {
  if (k <= 0 || k >= 1) return;
  const out = 1 - (1 - k) ** 3;
  const far = r * (0.22 + 0.78 * out);
  const fade = 1 - k;
  liRing(g, x, y, far, r * 0.17 * (1 - k * 0.5) + 2, PW_SEA, fade * 0.95);
  g.lineCap = 'round';
  g.strokeStyle = `rgba(255,255,255,${0.95 * fade})`;
  g.lineWidth = Math.min(5.6, 0.6 + r * 0.05) * (0.25 + 0.75 * fade);
  g.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + seed;
    const d = far + r * (0.015 + 0.03 * penHash(i, 3));
    g.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    g.arc(x, y, d, a, a + 0.26 + 0.18 * penHash(i, 7));
  }
  g.stroke();
  g.fillStyle = PW_SEA[3];
  g.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + seed * 1.7 + penHash(i, 11) * 0.4;
    const d = far * (1.02 + 0.22 * penHash(i, 5)) + 4;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d - Math.sin(k * Math.PI) * (6 + 14 * penHash(i, 13));
    const size = (1.4 + 2.4 * penHash(i, 17)) * fade;
    g.moveTo(px + size, py);
    g.arc(px, py, size, 0, TAU);
  }
  g.fill();
}
// 물방울 하나가 몸을 감싼다: 속은 비치고 테두리와 반짝임만 또렷하다
export function pwBubble(g, x, y, r, t, alpha = 1) {
  if (alpha <= 0.02 || r <= 1) return;
  const was = g.globalAlpha;
  const wide = 1 + Math.sin(t * 2.6) * 0.035;
  g.globalAlpha = was * alpha;
  g.save();
  g.translate(x, y);
  g.scale(wide, 2 - wide);
  liDisc(g, 0, 0, r, [[0, liRgba(PW_SEA[3], 0.03)], [0.7, liRgba(PW_SEA[2], 0.1)], [0.92, liRgba(PW_SEA[3], 0.42)], [1, liRgba(PW_SEA[4], 0)]]);
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(236,251,255,0.9)';
  g.lineWidth = Math.max(1, r * 0.055);
  g.beginPath();
  g.arc(0, 0, r * 0.94, 0, TAU);
  g.stroke();
  g.strokeStyle = '#ffffff';
  g.lineWidth = Math.max(1.4, r * 0.12);
  g.beginPath();
  g.arc(0, 0, r * 0.72, -2.65, -1.95);
  g.moveTo(Math.cos(-1.66) * r * 0.72, Math.sin(-1.66) * r * 0.72);
  g.arc(0, 0, r * 0.72, -1.66, -1.6);
  g.stroke();
  g.restore();
  g.globalAlpha = was;
}
// 소용돌이: 깊은 물웅덩이 안에서 초승달 같은 물살이 가운데로 감겨 든다(땅에 깔린다)
export function pwSwirl(g, x, y, r, t, alpha = 1) {
  if (alpha <= 0.02 || r <= 2) return;
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  liDisc(g, x, y, r, [[0, 'rgba(8,36,62,0.92)'], [0.3, 'rgba(20,84,126,0.8)'], [0.78, 'rgba(46,140,186,0.55)'], [0.93, liRgba(PW_SEA[3], 0.62)], [1, liRgba(PW_SEA[3], 0)]]);
  const arms = 5;
  const n = 12;
  for (const [tone, w, lag] of [[PW_SEA[2], 0.075, 0], ['#ffffff', 0.026, 0.13]]) {
    g.fillStyle = tone;
    g.beginPath();
    for (let arm = 0; arm < arms; arm++) {
      const turn = (arm / arms) * TAU + t * 5 + lag;
      for (let i = 0; i <= n * 2 + 1; i++) {
        const q = i <= n ? i / n : (n * 2 + 1 - i) / n;
        const u = 0.15 + 0.76 * q;
        const half = r * w * Math.sin(Math.PI * q) * (i <= n ? 1 : -1);
        const a = turn - u * 3;
        const px = x + Math.cos(a) * (r * u + half);
        const py = y + Math.sin(a) * (r * u + half);
        if (i) g.lineTo(px, py); else g.moveTo(px, py);
      }
      g.closePath();
    }
    g.fill();
  }
  g.globalAlpha = was;
}
// 물 위를 달리는 발밑: 뒤로 갈라지는 하얀 물살(a = 나아가는 쪽, k = 빠르기 0~1)
export function pwWake(g, x, y, a, k, t, s = 1) {
  if (k <= 0.05) return;
  const was = g.globalAlpha;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(s, s);
  g.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const u = (t * 3.2 + i / 3) % 1;
      g.globalAlpha = was * k * (1 - u) * 0.95;
      g.strokeStyle = i % 2 ? PW_SEA[3] : '#ffffff';
      g.lineWidth = 3.4 * (1 - u * 0.6);
      const back = -8 - u * 44 * (0.6 + 0.4 * k);
      const wide = side * (6 + u * 22);
      g.beginPath();
      g.moveTo(back + 13, wide * 0.72);
      g.quadraticCurveTo(back + 5, wide * 0.94, back, wide * 1.12);
      g.stroke();
    }
  }
  g.restore();
  g.globalAlpha = was;
}
// 진주 한 알
export function pwPearl(g, x, y, r, alpha = 1) {
  if (alpha <= 0.02) return;
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.fillStyle = '#5a4a66';
  g.beginPath();
  g.arc(x, y, r + 1, 0, TAU);
  g.fill();
  liDisc(g, x, y, r, [[0, '#ffffff'], [0.5, '#fff2ec'], [0.86, '#f0c9d6'], [1, '#c9a2c4']]);
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(x - r * 0.34, y - r * 0.36, r * 0.28, 0, TAU);
  g.fill();
  g.globalAlpha = was;
}

// 구울 것을 미리 굽는다(처음 얻는 순간 끊기지 않게). 하나 구우면 true
const PW_BODIES = Object.freeze({ spikes: [pwArrowBody], webs: [() => pwGooBody(0), () => pwGooBody(1), () => pwGooBody(2)], brood: [pwPlaneBody] });
const pwDone = new Set();
export function pwWarm() {
  for (const [id, list] of Object.entries(PW_BODIES)) {
    for (let i = 0; i < list.length; i++) {
      if (pwDone.has(id + i)) continue;
      pwDone.add(id + i);
      list[i]();
      return true;
    }
  }
  return false;
}
