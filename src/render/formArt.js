// v0.27 진화 갈래 그림(설계 docs/design/afterlight-v027-embers.md §6): 진화를 고르는 창(ui/formCards.js)의 움직이는 그림 24장.
// 글을 읽지 않아도 두 갈래가 어떻게 다른지 보여야 한다: 같은 무기 · 같은 주인공 · 같은 적을 놓고 공격하는 모양만 바꾼다.
// 100×100 칸에 그린다(부르는 쪽이 크기를 맞춘다). 조각은 emberArt.js와 무기 그림(rosterFx · arsenalFx)을 그대로 쓴다. 상태는 모른다.
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { eaGlow, eaFlame, eaBurst, eaRingWave, eaSprite, eaHero, eaEnemy, eaBack, eaLoop, eaPulse, eaBake, eaPut } from './emberArt.js';
import { rxBolt, rxSnowSprite, rxCrystalSprite, rxFirebirdSprite, rxLanternSprite, rxBeaconSprite, rxWispSprite } from './rosterFx.js';
import { axScarecrowSprite, axStreakSprite, axShardSprite } from './arsenalFx.js';
import { starSprite } from './golden.js';

// ── 조각 ──
// 적 하나: at초에 맞아 사라지고, 고리가 다시 돌면 톡 나타난다
export function faFoe(g, x, y, s, clock, seed, now, at = 99) {
  const back = clamp(now / 0.25, 0, 1);
  if (now >= at + 0.12) return;
  eaEnemy(g, x, y, s * (0.4 + 0.6 * easeOutCubic(back)), clock, seed, now >= at ? 0.55 : 0);
  if (now >= at) eaGlow(g, '#ffffff', x, y - 8 * s, 16 * s + 4, 0.9);
}
export function faLine(g, x0, y0, x1, y1, width, color, alpha) {
  if (alpha <= 0.01) return;
  g.save();
  g.globalAlpha *= alpha;
  g.lineCap = 'round';
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
  g.restore();
}
// 등대 불빛 한 줄기(오른쪽으로): 등불에서 좁게 나와 넓어지고 가장자리와 끝이 부드럽게 사라진다. 칼날처럼 보이지 않게 한 줄씩 칠한다
function faRaySprite() {
  return eaBake('beamRay', 200, 44, 2, c => {
    for (let x = 0; x < 200; x++) {
      const half = 20 * (0.42 + 0.58 * easeOutCubic(clamp(x / 70, 0, 1)));
      const k = easeOutCubic(clamp(x / 18, 0, 1)) * (1 - clamp((x - 128) / 72, 0, 1) ** 1.6);
      const fill = c.createLinearGradient(0, -half, 0, half);
      for (const [at, color, alpha] of [[0, '255,140,40', 0], [0.16, '255,160,54', 0.22], [0.3, '255,200,90', 0.6], [0.42, '255,240,190', 0.95], [0.5, '255,255,244', 1]]) {
        fill.addColorStop(at, `rgba(${color},${alpha * k})`);
        if (at < 0.5) fill.addColorStop(1 - at, `rgba(${color},${alpha * k})`);
      }
      c.fillStyle = fill;
      c.fillRect(x - 100, -half, 1.06, half * 2);
    }
  });
}
// 도는 빛줄기의 뒷빛: 방금 지나온 부채꼴이 옅게 남는다(오른쪽으로 뻗은 줄기 기준, 돌아온 쪽 = 위)
const FA_WAKE = 0.62; // 부채꼴 폭(라디안)
function faWakeSprite() {
  return eaBake('beamWake', 200, 200, 1.5, c => {
    const cut = 26;
    for (let i = 0; i < cut; i++) {
      const fade = (1 - i / cut) ** 1.7;
      const light = c.createRadialGradient(0, 0, 6, 0, 0, 98);
      light.addColorStop(0, `rgba(255,206,110,${0.5 * fade})`);
      light.addColorStop(0.7, `rgba(255,176,70,${0.32 * fade})`);
      light.addColorStop(1, 'rgba(255,150,40,0)');
      c.fillStyle = light;
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 98, -((i + 1.06) / cut) * FA_WAKE, -(i / cut) * FA_WAKE);
      c.closePath();
      c.fill();
    }
  });
}
// 등대처럼 도는 빛기둥: 앞뒤 두 줄기와 지나온 자리의 뒷빛. a = 지금 각도, width = 맞는 폭, from = 몸에서 띄우는 거리(피오가 빛에 묻히지 않게)
export function faSweep(g, x, y, a, length, width, alpha = 1, from = 0) {
  if (alpha <= 0.01) return;
  const wake = faWakeSprite();
  const ray = faRaySprite();
  for (const side of [a, a + Math.PI]) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha *= alpha;
    g.translate(x, y);
    g.rotate(side);
    g.drawImage(ray, from, -width * 0.95, length * 1.12 - from, width * 1.9);
    g.globalAlpha *= 0.8;
    g.drawImage(wake, -length, -length, length * 2, length * 2);
    g.restore();
  }
}
// 장판(누운 타원): 불 · 얼음 · 번개
const FA_FIELD = Object.freeze({
  fire: Object.freeze({ in: 'rgba(255,140,50,0.62)', out: 'rgba(200,60,20,0.3)', rim: '#ffb45a' }),
  ice: Object.freeze({ in: 'rgba(170,226,255,0.55)', out: 'rgba(70,140,220,0.32)', rim: '#dff4ff' }),
  zap: Object.freeze({ in: 'rgba(255,232,130,0.5)', out: 'rgba(140,100,230,0.34)', rim: '#ffe27a' }),
});
function faField(g, x, y, rx, kind, t, alpha = 1) {
  const look = FA_FIELD[kind];
  const ry = rx * 0.62;
  g.save();
  g.globalAlpha *= alpha;
  const fill = g.createRadialGradient(x, y, 1, x, y, rx);
  fill.addColorStop(0, look.in);
  fill.addColorStop(1, look.out);
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fill();
  g.strokeStyle = look.rim;
  g.lineWidth = 1.7 + 0.4 * Math.sin(t * 6);
  g.stroke();
  g.restore();
}
function faBolt(g, x0, y0, x1, y1, seed, alpha, wide = 1) {
  if (alpha <= 0.02) return;
  const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 9));
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (const [width, color, a] of [[5.2, '#8a6cff', 0.5], [2.6, '#ffe27a', 0.95], [1.1, '#ffffff', 1]]) {
    g.globalAlpha = Math.min(1, alpha) * a;
    g.lineWidth = width * wide;
    g.strokeStyle = color;
    g.beginPath();
    rxBolt(g, x0, y0, x1, y1, n, 4.4, seed, false);
    g.stroke();
  }
  g.restore();
}
function faStar(g, x, y, s, turn, tint = 'gold') {
  const canvas = starSprite(tint, Math.floor(eaLoop(turn, 1) * 6) % 6);
  g.drawImage(canvas, x - s, y - s, s * 2, s * 2);
}
export function faLantern(g, x, y, s) {
  eaGlow(g, '#ffc860', x, y, 11 * s, 0.85);
  g.drawImage(rxLanternSprite(), x - 7 * s, y - 9 * s, 14 * s, 18 * s);
}
export function faWisp(g, x, y, a, s) {
  eaGlow(g, '#5ff0ff', x, y, 10 * s, 0.7);
  eaPut(g, rxWispSprite(false), x, y, 24 * s, 14 * s, a);
}
// 포탑: 받침 + 포신. fat이면 굵은 대포
export function faTurret(g, x, y, s, aim, fat, kick = 0) {
  eaSprite(g, 'turretBase', x, y, s);
  g.save();
  g.translate(x - Math.cos(aim) * kick * 3, y - 14 * s - Math.sin(aim) * kick * 3);
  g.rotate(aim);
  if (Math.cos(aim) < 0) g.scale(1, -1);
  eaSprite(g, 'cannon', 0, 0, s * (fat ? 1.55 : 0.95), { variant: 1 });
  g.restore();
}
export function faScarecrow(g, x, y, s, rot, evil) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.drawImage(axScarecrowSprite(evil, false, 2), -18 * s, -55 * s, 36 * s, 60 * s);
  g.restore();
}
function faMine(g, x, y, s, t, seed) {
  eaSprite(g, 'mineEgg', x, y, s);
  eaGlow(g, '#ff9a3a', x, y - 13 * s, 8 * s + 3, 0.55 + 0.4 * Math.sin(t * 9 + seed));
}
// 언 적: 적 위에 푸른 얼음 덩이
export function faIced(g, x, y, s, t, seed, k) {
  eaEnemy(g, x, y, s, k > 0 ? 0 : t, seed);
  if (k <= 0) return;
  g.save();
  g.globalAlpha *= Math.min(1, k * 1.4);
  g.fillStyle = 'rgba(150,214,255,0.55)';
  g.strokeStyle = '#eefaff';
  g.lineWidth = 1.1;
  g.lineJoin = 'round';
  const w = 13 * s * (0.6 + 0.4 * easeOutCubic(Math.min(1, k)));
  g.beginPath();
  g.moveTo(x, y - 25 * s); g.lineTo(x + w * 0.8, y - 19 * s); g.lineTo(x + w, y - 7 * s); g.lineTo(x + w * 0.5, y + 2 * s);
  g.lineTo(x - w * 0.6, y + 2 * s); g.lineTo(x - w, y - 8 * s); g.lineTo(x - w * 0.7, y - 20 * s);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
  if (k < 1) eaGlow(g, '#dff6ff', x, y - 10 * s, 22 * s * k + 6, 1 - k);
}
// 불기둥: 땅에서 솟은 높은 불길(판 안에서도 쓴다). k = 0~1(솟았다 사그라든다)
export function faPillar(g, x, y, r, h, k, t) {
  if (k <= 0 || k >= 1) return;
  const up = easeOutCubic(clamp(k / 0.24, 0, 1));
  const fade = 1 - clamp((k - 0.55) / 0.45, 0, 1);
  const tall = h * up;
  eaGlow(g, '#ff8a2a', x, y - tall * 0.35, r * 1.5 + tall * 0.35, 0.75 * fade);
  g.save();
  g.globalCompositeOperation = 'lighter';
  const fill = g.createLinearGradient(0, y, 0, y - tall);
  fill.addColorStop(0, 'rgba(255,250,214,0.95)');
  fill.addColorStop(0.35, 'rgba(255,190,84,0.8)');
  fill.addColorStop(0.75, 'rgba(255,110,34,0.42)');
  fill.addColorStop(1, 'rgba(255,80,20,0)');
  g.globalAlpha *= fade;
  g.fillStyle = fill;
  const w = r * 0.5 * (1 - 0.35 * k);
  const sway = Math.sin(t * 11) * r * 0.08;
  g.beginPath();
  g.moveTo(x - w, y);
  g.bezierCurveTo(x - w * 1.2, y - tall * 0.4, x - w * 0.5 + sway, y - tall * 0.7, x + sway, y - tall);
  g.bezierCurveTo(x + w * 0.5 + sway, y - tall * 0.7, x + w * 1.2, y - tall * 0.4, x + w, y);
  g.closePath();
  g.fill();
  g.restore();
  for (let i = 0; i < 5; i++) eaFlame(g, x + (i - 2) * r * 0.34, y + 2 + (i % 2) * 2, h * 0.36 * up * (1 - Math.abs(i - 2) * 0.13), t, i, fade);
}
// 회오리: (x, y) 둘레를 안쪽으로 감기며 도는 바람 줄기(판 안에서도 쓴다)
export function faSwirl(g, x, y, r, t, alpha) {
  if (alpha <= 0.02) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.translate(x, y);
  g.scale(1, 0.62);
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const k = eaLoop(t * 0.55 + i / 6, 1); // 0 = 바깥, 1 = 가운데
    const d = r * (1 - k * 0.86);
    const a = i * 1.9 + t * 3.4 + k * 2.6;
    g.globalAlpha = alpha * Math.sin(k * Math.PI) * 0.85;
    for (const [width, color] of [[4.6, '#ff8a3a'], [1.9, '#ffe2a0']]) {
      g.strokeStyle = color;
      g.lineWidth = width * (0.5 + 0.5 * (1 - k)) * Math.max(0.5, r / 60);
      g.beginPath();
      for (let j = 0; j <= 8; j++) {
        const q = j / 8;
        const px = Math.cos(a - q * 1.5) * (d + q * r * 0.13);
        const py = Math.sin(a - q * 1.5) * (d + q * r * 0.13);
        if (j) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
      g.stroke();
    }
  }
  g.restore();
}
// 대포알: 검은 쇠공과 타는 심지
export function faShell(g, x, y, r, t) {
  eaGlow(g, '#ff9a3a', x, y, r * 2.6, 0.75);
  const canvas = eaBake('shell', 24, 24, 4, c => {
    const body = c.createRadialGradient(-3, -4, 1, 0, 0, 10);
    body.addColorStop(0, '#8a8496');
    body.addColorStop(0.5, '#3a3446');
    body.addColorStop(1, '#17121f');
    c.fillStyle = body;
    c.beginPath();
    c.arc(0, 0, 9.4, 0, TAU);
    c.fill();
    c.strokeStyle = '#0d0912';
    c.lineWidth = 1.4;
    c.stroke();
    c.strokeStyle = '#ffb45a';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 6.6, 0.5, 2.3);
    c.stroke();
  });
  eaPut(g, canvas, x, y, r * 2.5, r * 2.5, t * 7);
}

// 큰 별 하나가 비스듬히 떨어진다(k = 0~1)
export function faBigStar(g, x, y, r, k, t) {
  const e = k * k;
  const hx = lerp(x + r * 1.5, x, e);
  const hy = lerp(y - r * 4.2, y - r * 0.3, e);
  const a = Math.atan2(r * 3.9, -r * 1.5);
  const s = r * (0.5 + 0.28 * e);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha *= 0.5 + 0.5 * k;
  g.translate(hx, hy);
  g.rotate(a);
  g.drawImage(axStreakSprite('warm'), -r * 3.4, -s * 1.15, r * 3.4, s * 2.3);
  g.restore();
  eaGlow(g, '#ffc04a', hx, hy, s * 2.3, 0.9);
  faStar(g, hx, hy, s * 1.45, t * 1.6);
}

const FA_FOES = Object.freeze([[62, 30], [82, 44], [88, 70], [70, 54]]);
// 주인공 자리: 왼쪽 아래에서 오른쪽 위를 본다
const faHero = (g, char, t, x = 20, y = 90, moving = false) => eaHero(g, char, x, y, 0.56, t, moving);

const FA_SCENES = {
  'split:a'(g, time, char) {
    const t = eaLoop(time, 1.6);
    eaBack(g, '#7a4a1c');
    for (let i = 0; i < 5; i++) {
      const a = -0.92 + (i - 2) * 0.27;
      const k = eaPulse(t, 0.1, 0.62);
      const d = 12 + k * 82;
      const x = 24 + Math.cos(a) * d;
      const y = 72 + Math.sin(a) * d;
      if (k > 0 && k < 1) {
        faLine(g, x - Math.cos(a) * 15, y - Math.sin(a) * 15, x, y, 3.6, '#ffc24a', 0.9);
        eaGlow(g, '#ffd45a', x, y, 9, 0.9);
      }
      // 꿰뚫은 자리에서 별가루가 흩어진다
      const s = eaPulse(t, 0.42 + i * 0.05, 0.7);
      if (s > 0 && s < 1) for (let j = 0; j < 3; j++) {
        const q = a + (j - 1) * 1.1 + i;
        faStar(g, 24 + Math.cos(a) * 52 + Math.cos(q) * s * 22, 72 + Math.sin(a) * 52 + Math.sin(q) * s * 22, 4.6 * (1 - s), time + j / 3);
      }
    }
    FA_FOES.forEach(([x, y], i) => faFoe(g, x, y, 0.42, time, i, t, 0.36 + i * 0.08));
    faHero(g, char, time);
  },
  'split:b'(g, time, char) {
    // 피오가 가운데 서고 빛줄기가 등대처럼 돈다. 줄기가 지나간 자리의 적이 차례로 쓰러진다
    const turn = 1.5; // 반 바퀴에 걸리는 초
    const start = -1.45;
    const a = start + (time / turn) * Math.PI;
    eaBack(g, '#7a4a1c');
    [-1.05, -0.3, 0.42, 1.12].forEach((dir, i) => {
      for (const side of [0, Math.PI]) {
        // 줄기가 이 적을 지난 뒤 흐른 시간: 0이면 막 맞았고, 한 박자 쉬었다가 다시 나타난다
        const since = eaLoop(time - ((dir - start) / Math.PI) * turn, turn);
        const d = 34 + ((i * 7 + (side ? 5 : 0)) % 11);
        faFoe(g, 50 + Math.cos(dir + side) * d, 54 + Math.sin(dir + side) * d * 0.92 + 5, 0.4, time, i + (side ? 4 : 0), since < 0.12 ? 9 + since : since < 0.55 ? 99 : since - 0.55, 9);
      }
    });
    faSweep(g, 50, 54, a, 60, 14, 1);
    faHero(g, char, time, 50, 70);
  },
  'firefly:a'(g, time, char) {
    const t = eaLoop(time, 1.7);
    eaBack(g, '#1c4a62');
    [[64, 28, 0], [84, 54, 0.12], [58, 62, 0.24], [86, 84, 0.36]].forEach(([x, y, d], i) => {
      const k = eaPulse(t, 0.1 + d, 0.5);
      faFoe(g, x, y + 6, 0.42, time, i, t, 0.6 + d);
      if (k > 0 && k < 1) {
        const px = lerp(24, x, k);
        const py = lerp(68, y, k) - Math.sin(k * Math.PI) * 14;
        faWisp(g, px, py, Math.atan2(y - 68, x - 24) + (0.5 - k) * 0.8, 0.8);
      }
      eaBurst(g, x, y, 19, (t - 0.6 - d) / 0.45, '#5ff0ff');
    });
    faHero(g, char, time);
  },
  // 튀는 반딧불은 판 안에서처럼 연둣빛이다(푸른 도깨비불은 첫째 진화의 것)
  'firefly:b'(g, time, char) {
    const t = eaLoop(time, 2.5);
    eaBack(g, '#2c5230');
    const path = [[24, 66], [44, 44], [66, 60], [58, 26], [84, 36], [82, 66], [62, 86]];
    const leg = 0.24;
    path.forEach(([x, y], i) => { if (i) faFoe(g, x, y + 6, 0.42, time, i, t, 0.2 + i * leg); });
    const run = clamp((t - 0.2) / leg, 0, path.length - 1);
    const n = Math.min(path.length - 2, Math.floor(run));
    // 지나온 길이 꺾인 선으로 남는다
    for (let i = 0; i <= n; i++) {
      const end = i === n ? run - n : 1;
      const [x0, y0] = path[i];
      const [x1, y1] = path[i + 1];
      const fade = clamp(1 - (run - i - 1) * 0.16, 0.25, 1) * clamp((2.35 - t) / 0.4, 0, 1);
      faLine(g, x0, y0, lerp(x0, x1, end), lerp(y0, y1, end), 3.4, '#86d834', 0.55 * fade);
      faLine(g, x0, y0, lerp(x0, x1, end), lerp(y0, y1, end), 1.3, '#f6ffdc', 0.9 * fade);
    }
    if (run < path.length - 1) {
      const [x0, y0] = path[n];
      const [x1, y1] = path[n + 1];
      const fx = lerp(x0, x1, run - n);
      const fy = lerp(y0, y1, run - n);
      eaGlow(g, '#b8ff5a', fx, fy, 13, 0.95);
      eaGlow(g, '#ffffff', fx, fy, 5, 1);
    }
    faHero(g, char, time);
  },
  'orbit:a'(g, time, char) {
    const t = eaLoop(time, 2.4);
    eaBack(g, '#7a3a1c');
    const r = 25 + 13 * Math.sin((t / 2.4) * TAU);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = '#ff9a3a';
    g.globalAlpha = 0.55;
    g.lineWidth = 6;
    g.beginPath();
    g.arc(50, 58, r, 0, TAU);
    g.stroke();
    g.strokeStyle = '#ffe8a8';
    g.globalAlpha = 0.85;
    g.lineWidth = 1.8;
    g.stroke();
    g.restore();
    [[14, 30], [86, 28], [90, 82], [12, 86]].forEach(([x, y], i) => faFoe(g, x, y + 5, 0.38, time, i, t, 0.55));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + time * 2.6;
      const x = 50 + Math.cos(a) * r;
      const y = 58 + Math.sin(a) * r;
      eaFlame(g, x, y - 3, 13, time, i, 1);
      faLantern(g, x, y, 0.66);
    }
    eaHero(g, char, 50, 74, 0.5, time);
  },
  'orbit:b'(g, time, char) {
    const t = eaLoop(time, 1.9);
    eaBack(g, '#7a3a1c');
    const k = Math.sin(eaPulse(t, 0.35, 1.2) * Math.PI);
    const r = 15 + 34 * k;
    [[10, 24], [90, 22], [94, 80], [8, 86], [50, 10]].forEach(([x, y], i) => faFoe(g, x, y + 5, 0.38, time, i, t, 0.72));
    for (let i = 0; i < 5; i++) {
      const at = q => {
        const kk = Math.sin(eaPulse(t - q, 0.35, 1.2) * Math.PI);
        const a = (i / 5) * TAU + (time - q) * 2.2;
        return [50 + Math.cos(a) * (15 + 34 * kk), 58 + Math.sin(a) * (15 + 34 * kk)];
      };
      // 날아가는 등불 뒤로 끌리는 빛 꼬리
      for (let j = 5; j >= 1; j--) {
        const [x0, y0] = at(j * 0.045);
        const [x1, y1] = at((j - 1) * 0.045);
        faLine(g, x0, y0, x1, y1, 5.4 - j * 0.7, '#ffb44a', (0.75 - j * 0.12) * (0.35 + 0.65 * k));
      }
      const [x, y] = at(0);
      faLantern(g, x, y, 0.72 + 0.34 * k);
    }
    if (r > 0) eaHero(g, char, 50, 74, 0.5, time);
  },
  'meteor:a'(g, time, char) {
    eaBack(g, '#3a2a62');
    const len = 1.5;
    for (let i = 0; i < 8; i++) {
      const t = eaLoop(time + i * 0.187, len);
      const x = [30, 74, 52, 90, 14, 64, 40, 84][i];
      const y = [40, 34, 62, 66, 74, 84, 90, 90][i];
      const k = eaPulse(t, 0, 0.42);
      if (k > 0 && k < 1) {
        const e = k * k;
        const hx = lerp(x + 20, x, e);
        const hy = lerp(y - 62, y, e);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.translate(hx, hy);
        g.rotate(Math.atan2(62, -20));
        g.drawImage(axStreakSprite('cool'), -34, -3.4, 34, 6.8);
        g.restore();
        faStar(g, hx, hy, 5.4, time * 2 + i, 'silver');
      }
      eaBurst(g, x, y, 11, (t - 0.42) / 0.4, '#bfd4ff', 7);
      if (i < 5) faFoe(g, x + 6, y + 8, 0.34, time, i, t, 0.42);
    }
    eaHero(g, char, 50, 94, 0.44, time);
  },
  'meteor:b'(g, time) {
    const t = eaLoop(time, 2.9);
    eaBack(g, '#5a2c1c');
    const land = 0.75;
    // 타는 구덩이
    const burn = clamp((t - land) / 0.15, 0, 1) * clamp((2.75 - t) / 0.4, 0, 1);
    if (burn > 0) {
      g.save();
      g.globalAlpha = 0.7 * burn;
      g.fillStyle = '#1a0a0c';
      g.beginPath();
      g.ellipse(50, 70, 31, 17, 0, 0, TAU);
      g.fill();
      g.restore();
      eaGlow(g, '#ff7a2a', 50, 68, 40, 0.6 * burn);
    }
    [[34, 62], [52, 56], [68, 64], [42, 78], [62, 80]].forEach(([x, y], i) => faFoe(g, x, y + 3, 0.42, time, i, t, land));
    if (burn > 0) for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      eaFlame(g, 50 + Math.cos(a) * 24, 72 + Math.sin(a) * 11, 13 + (i % 3) * 4, time, i, burn);
    }
    if (t < land) {
      g.save();
      g.globalAlpha = 0.35 + 0.4 * (t / land);
      g.strokeStyle = '#ffd45a';
      g.lineWidth = 1.6;
      g.beginPath();
      g.ellipse(50, 70, 32, 18, 0, 0, TAU);
      g.stroke();
      g.restore();
      faBigStar(g, 50, 70, 17, t / land, time);
    }
    eaBurst(g, 50, 64, 50, (t - land) / 0.6, '#ffc04a', 14);
  },
  'silk:a'(g, time, char) {
    const t = eaLoop(time, 2.6);
    eaBack(g, '#4a2a72');
    faField(g, 50, 60, 27, 'fire', time, 1);
    [[42, 58], [58, 62], [50, 70], [88, 38], [12, 42], [88, 86]].forEach(([x, y], i) => faFoe(g, x, y, 0.38, time, i, t, i < 3 ? 1.3 : 1.55));
    // 장판 안을 한 번 더 감는다
    const k = clamp(t / 1.25, 0, 1);
    if (t < 1.3) {
      g.save();
      g.strokeStyle = '#d8b0ff';
      g.lineWidth = 3;
      g.lineCap = 'round';
      g.beginPath();
      g.ellipse(50, 60, 17, 10.5, 0, -Math.PI / 2, -Math.PI / 2 + k * TAU);
      g.stroke();
      g.restore();
      const a = -Math.PI / 2 + k * TAU;
      eaHero(g, char, 50 + Math.cos(a) * 17, 62 + Math.sin(a) * 10.5, 0.42, time, true, Math.sin(a) > 0);
    } else eaHero(g, char, 50, 52, 0.42, time);
    const b = (t - 1.3) / 0.8;
    if (b > 0 && b < 1) for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const d = 8 + 50 * easeOutCubic(b);
      faStar(g, 50 + Math.cos(a) * d, 60 + Math.sin(a) * d * 0.8, 6.4 * (1 - b * 0.7), time + i / 6);
    }
    eaBurst(g, 50, 60, 44, b, '#d8b0ff', 12);
  },
  'silk:b'(g, time, char) {
    const t = eaLoop(time, 3.6);
    eaBack(g, '#4a2a72');
    const at = q => [50 + Math.sin(q * 1.9) * 33, 82 - q * 17 + Math.sin(q * 3.1) * 5];
    const head = Math.min(3.9, t * 1.7);
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [width, color, alpha] of [[6.5, '#8a4cff', 0.4], [3, '#d8b0ff', 0.95], [1.1, '#ffffff', 0.9]]) {
      g.strokeStyle = color;
      g.globalAlpha = alpha * clamp((3.5 - t) / 0.3, 0, 1);
      g.lineWidth = width;
      g.beginPath();
      for (let q = 0; q <= head; q += 0.08) {
        const [x, y] = at(q);
        if (q) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
    g.restore();
    // 실에 걸린 적은 감겨서 멈춘다
    [0.5, 1.25, 2.1, 2.95].forEach((q, i) => {
      const [x, y] = at(q);
      const caught = head > q + 0.2;
      eaEnemy(g, x, y + 5, 0.42, caught ? i * 2 + Math.sin(time * 26) * 0.05 : time, i);
      if (caught) {
        g.save();
        g.strokeStyle = '#e8d0ff';
        g.lineWidth = 1.4;
        for (let j = 0; j < 3; j++) {
          g.beginPath();
          g.ellipse(x, y - 6 + j * 4.4, 7.4, 2.5, 0.18 * (j % 2 ? 1 : -1), 0, TAU);
          g.stroke();
        }
        g.restore();
      }
    });
    const [hx, hy] = at(head);
    eaHero(g, char, hx, hy + 7, 0.44, time, head < 3.9, Math.cos(head * 1.9) < 0);
  },
  'blaze:a'(g, time) {
    const t = eaLoop(time, 2.8);
    eaBack(g, '#7a2c16');
    const live = clamp((1.05 - t) / 0.2, 0, 1);
    if (live > 0) {
      faField(g, 50, 60, 26, 'fire', time, live);
      for (let i = 0; i < 6; i++) eaFlame(g, 50 + Math.cos(i * 1.05) * 17, 64 + Math.sin(i * 1.05) * 9, 13, time, i, live);
    }
    [[20, 38], [82, 44], [52, 88]].forEach(([x, y], i) => {
      const k = eaPulse(t, 1, 0.3);
      if (k > 0 && k < 1) eaFlame(g, lerp(50, x, k), lerp(60, y, k) - Math.sin(k * Math.PI) * 16, 12, time, i, 1);
      const on = clamp((t - 1.3) / 0.15, 0, 1) * clamp((2.7 - t) / 0.3, 0, 1);
      faFoe(g, x, y + 3, 0.4, time, i, t, 1.75);
      if (on > 0) {
        faField(g, x, y, 15, 'fire', time, on);
        for (let j = 0; j < 5; j++) eaFlame(g, x + Math.cos(j * 1.26) * 9, y + 3 + Math.sin(j * 1.26) * 5, 13, time, j + i, on);
      }
    });
  },
  'blaze:b'(g, time) {
    const t = eaLoop(time, 2);
    eaBack(g, '#7a2c16');
    faField(g, 50, 72, 38, 'fire', time, 1);
    for (let i = 0; i < 7; i++) eaFlame(g, 50 + Math.cos(i * 0.9) * 31, 75 + Math.sin(i * 0.9) * 15, 8, time, i, 0.7);
    [[33, 70, 0.3], [64, 78, 1.2]].forEach(([x, y, at], i) => {
      faFoe(g, x - 7, y, 0.4, time, i, t, at + 0.05);
      faFoe(g, x + 7, y + 4, 0.4, time, i + 3, t, at + 0.05);
      faPillar(g, x, y + 4, 17, 66, (t - at) / 0.75, time);
    });
  },
  'iceField:a'(g, time) {
    const t = eaLoop(time, 2.2);
    eaBack(g, '#1c4a72');
    faField(g, 50, 60, 33, 'ice', time, 1);
    const spots = [[36, 56], [60, 52], [50, 72]];
    spots.forEach(([x, y], i) => {
      const at = 1 + i * 0.16;
      if (t < at) faIced(g, x, y, 0.44, time, i, eaPulse(t, 0.25, 0.3));
      const k = (t - at) / 0.65;
      if (k > 0 && k < 1) for (let j = 0; j < 7; j++) {
        const a = (j / 7) * TAU + i;
        const d = 5 + 42 * easeOutCubic(k);
        g.save();
        g.globalAlpha = 1 - k * k;
        eaPut(g, axShardSprite(), x + Math.cos(a) * d, y - 6 + Math.sin(a) * d, 13, 5, a);
        g.restore();
      }
      eaBurst(g, x, y - 6, 15, (t - at) / 0.35, '#dff4ff', 7);
    });
    for (let i = 0; i < 9; i++) {
      const k = eaLoop(time * 0.42 + i * 0.111, 1);
      g.globalAlpha = Math.sin(k * Math.PI);
      const s = 3.4 + (i % 3);
      g.drawImage(rxSnowSprite(), ((i * 37) % 100) + Math.sin(time + i) * 5 - s, k * 104 - s, s * 2, s * 2);
    }
    g.globalAlpha = 1;
  },
  'iceField:b'(g, time) {
    const t = eaLoop(time, 2.7);
    eaBack(g, '#1c4a72');
    const spots = [[50, 56, 0], [34, 44, 1, 0], [66, 46, 1, 0], [50, 76, 1, 0], [16, 32, 2, 1], [16, 62, 2, 1], [84, 30, 2, 2], [86, 60, 2, 2], [30, 88, 2, 3], [74, 88, 2, 3]];
    const at = gen => 0.3 + gen * 0.45;
    const melt = clamp((2.6 - t) / 0.2, 0, 1);
    // 얼음이 옮겨 가는 길
    for (const [x, y, gen, from] of spots) {
      if (from === undefined) continue;
      const k = eaPulse(t, at(gen) - 0.22, 0.22) * melt;
      if (k <= 0) continue;
      const [fx, fy] = spots[from];
      faLine(g, fx, fy, lerp(fx, x, k), lerp(fy, y, k), 5, '#6fb8ff', 0.4);
      faLine(g, fx, fy, lerp(fx, x, k), lerp(fy, y, k), 1.7, '#f0fbff', 0.95);
      const cs = 9 * k;
      g.drawImage(rxCrystalSprite(), (fx + x) / 2 - cs / 2, (fy + y) / 2 - cs * 0.8, cs, cs * 1.14);
    }
    spots.forEach(([x, y, gen], i) => faIced(g, x, y + 5, 0.4, time, i, eaPulse(t, at(gen), 0.25) * melt));
  },
  'zapField:a'(g, time) {
    const t = eaLoop(time, 1.6);
    eaBack(g, '#3c2c72');
    const hit = 0.5;
    faField(g, 50, 70, 34, 'zap', time, 1);
    [[36, 66], [60, 64], [50, 80], [70, 78], [28, 78]].forEach(([x, y], i) => faFoe(g, x, y, 0.4, time, i, t, hit));
    const k = (t - hit) / 0.36;
    if (k > 0 && k < 1) {
      faBolt(g, 62, -4, 50, 70, Math.floor(t * 24), 1.1 - k, 1.9);
      faBolt(g, 40, -4, 50, 70, Math.floor(t * 24) + 5, 0.7 - k, 1);
      eaGlow(g, '#fff0c0', 50, 68, 46, 1 - k);
    }
    eaRingWave(g, 50, 70, 40, (t - hit) / 0.5, '#ffe27a');
  },
  'zapField:b'(g, time) {
    eaBack(g, '#3c2c72');
    const nodes = [[22, 34], [80, 28], [54, 82]];
    const t = eaLoop(time, 1.8);
    for (const [x, y] of nodes) faField(g, x, y, 15, 'zap', time, 1);
    [[50, 34], [38, 58], [68, 56]].forEach(([x, y], i) => faFoe(g, x, y + 5, 0.4, time, i, t, 0.55 + i * 0.12));
    const beat = 0.75 + 0.25 * Math.sin(time * 19);
    nodes.forEach(([x, y], i) => {
      const [bx, by] = nodes[(i + 1) % 3];
      faBolt(g, x, y, bx, by, Math.floor(time * 13) + i * 7, beat, 1.25);
      eaGlow(g, '#fff0b0', x, y, 13, 0.9);
    });
  },
  'turret:a'(g, time) {
    const t = eaLoop(time, 1.3);
    eaBack(g, '#7a3a1c');
    const a = -0.42;
    [40, 60, 80].forEach((d, i) => faFoe(g, 26 + Math.cos(a) * d, 70 + Math.sin(a) * d + 6, 0.42, time, i, t, 0.12 + d / 118));
    faFoe(g, 80, 80, 0.36, time, 5, 1);
    const k = t / 0.95;
    if (k < 1) {
      const d = 14 + k * 96;
      const x = 26 + Math.cos(a) * d;
      const y = 70 + Math.sin(a) * d;
      faLine(g, x - Math.cos(a) * 30, y - Math.sin(a) * 30, x, y, 7, '#ff7a2a', 0.45);
      eaGlow(g, '#ff9a3a', x, y, 19, 0.9);
      eaPut(g, rxFirebirdSprite(Math.floor(time * 12) % 2), x, y, 38, 26, a);
    }
    faTurret(g, 26, 90, 1.05, a, false, clamp(1 - t / 0.12, 0, 1));
    eaFlame(g, 14, 78, 15, time, 1, 0.9);
    eaFlame(g, 38, 80, 13, time, 4, 0.9);
  },
  'turret:b'(g, time) {
    const t = eaLoop(time, 1.8);
    eaBack(g, '#7a3a1c');
    const fly = eaPulse(t, 0.12, 0.62);
    const tx = 74;
    const ty = 54;
    [[62, 50], [76, 44], [86, 58], [68, 66], [80, 72]].forEach(([x, y], i) => faFoe(g, x, y, 0.4, time, i, t, 0.74));
    faTurret(g, 24, 92, 1.12, -0.86, true, clamp(1 - Math.abs(t - 0.16) / 0.1, 0, 1));
    if (t > 0.1 && t < 0.3) eaGlow(g, '#ffd27a', 37, 60, 17, 1 - (t - 0.1) / 0.2);
    if (fly > 0 && fly < 1) faShell(g, lerp(36, tx, fly), lerp(62, ty, fly) - Math.sin(fly * Math.PI) * 34, 5.4, time);
    eaBurst(g, tx, ty, 34, (t - 0.74) / 0.55, '#ff9a3a', 12);
    eaRingWave(g, tx, ty, 30, (t - 0.74) / 0.5, '#ffc860');
  },
  'mine:a'(g, time) {
    const t = eaLoop(time, 2.6);
    eaBack(g, '#7a3a1c');
    const spots = [[18, 76], [40, 56], [64, 66], [86, 48]];
    for (let i = 1; i < spots.length; i++) faLine(g, spots[i - 1][0], spots[i - 1][1] - 4, spots[i][0], spots[i][1] - 4, 1.6, '#c89a5a', t < 0.5 + i * 0.22 ? 0.8 : 0);
    spots.forEach(([x, y], i) => {
      const at = 0.5 + i * 0.22;
      faFoe(g, x + 5, y - 14, 0.36, time, i, t, at);
      if (t < at) faMine(g, x, y, 1.05, time, i);
      const fire = clamp((t - at - 0.1) / 0.15, 0, 1) * clamp((2.45 - t) / 0.4, 0, 1);
      if (fire > 0) for (let j = 0; j < 4; j++) eaFlame(g, x + (j - 1.5) * 6.5, y + 2 + (j % 2) * 3, 14, time, j + i, fire);
      eaBurst(g, x, y - 5, 25, (t - at) / 0.45, '#ff9a3a', 10);
    });
  },
  'mine:b'(g, time) {
    const t = eaLoop(time, 2.1);
    eaBack(g, '#7a3a1c');
    const boom = 0.45;
    const pop = 1.05;
    const spots = [[20, 34], [82, 36], [84, 88], [18, 88]];
    if (t < boom) faMine(g, 50, 66, 1.3, time, 0);
    faFoe(g, 52, 48, 0.4, time, 9, t, boom);
    eaBurst(g, 50, 60, 26, (t - boom) / 0.4, '#ff9a3a', 10);
    spots.forEach(([x, y], i) => {
      const at = pop + i * 0.06;
      faFoe(g, x, y - 2, 0.4, time, i, t, at);
      const k = eaPulse(t, boom, 0.42);
      if (k > 0 && t < at) faMine(g, lerp(50, x, k), lerp(64, y, k) - Math.sin(k * Math.PI) * 20, 0.72, time, i);
      eaBurst(g, x, y - 5, 21, (t - at) / 0.42, '#ffb04a', 8);
    });
  },
  'totem:a'(g, time) {
    const t = eaLoop(time, 1.3);
    eaBack(g, '#7a4a18');
    [[14, 44], [86, 42], [12, 86], [88, 88]].forEach(([x, y], i) => faFoe(g, x, y, 0.38, time, i, t, 0.42));
    eaRingWave(g, 50, 76, 52, t / 0.8, '#ff9a3a');
    eaRingWave(g, 50, 76, 40, (t - 0.18) / 0.8, '#ffd27a');
    g.drawImage(rxBeaconSprite(), 50 - 17, 82 - 62, 34, 66);
    eaGlow(g, '#ffb04a', 50, 26, 34, 0.8);
    for (let i = 0; i < 4; i++) eaFlame(g, 50 + (i - 1.5) * 6, 31, 27 - Math.abs(i - 1.5) * 6, time, i, 1);
  },
  'totem:b'(g, time) {
    const t = eaLoop(time, 2.4);
    eaBack(g, '#7a4a18');
    faSwirl(g, 50, 74, 50, time, 1);
    // 적이 소용돌이를 따라 빨려 든다
    for (let i = 0; i < 6; i++) {
      const k = clamp(t / 2, 0, 1);
      const a = (i / 6) * TAU + k * 3.4;
      const d = lerp(47, 12, k * k);
      faFoe(g, 50 + Math.cos(a) * d, 76 + Math.sin(a) * d * 0.62, 0.38, time, i, t, 2.02);
    }
    eaSprite(g, 'totem', 50, 80, 1.12);
    for (let i = 0; i < 3; i++) eaFlame(g, 50 + (i - 1) * 6, 38, 22 - Math.abs(i - 1) * 6, time, i, 1);
    eaBurst(g, 50, 70, 30, (t - 2) / 0.4, '#ff9a3a', 10);
  },
  'scarecrow:a'(g, time) {
    const t = eaLoop(time, 2.4);
    eaBack(g, '#1c3a6a');
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.5;
      const k = clamp(t / 1, 0, 1);
      const d = lerp(46, 17, k);
      faFoe(g, 50 + Math.cos(a) * d, 74 + Math.sin(a) * d * 0.6, 0.38, time, i, t, 1.2);
    }
    if (t < 1.2) {
      faScarecrow(g, 50, 84, 1.1, Math.sin(time * 30) * 0.05 * clamp((t - 0.7) * 3, 0, 1), true);
      eaGlow(g, '#6fb8ff', 50, 50, 34, 0.5);
    }
    eaBurst(g, 50, 62, 34, (t - 1.2) / 0.4, '#7fc8ff', 12);
    eaBurst(g, 50, 62, 48, (t - 1.55) / 0.5, '#7fc8ff', 14);
    const fire = clamp((t - 1.6) / 0.15, 0, 1) * clamp((2.3 - t) / 0.3, 0, 1);
    if (fire > 0) for (let i = 0; i < 12; i++) eaFlame(g, 50 + Math.cos((i / 12) * TAU) * 34, 74 + Math.sin((i / 12) * TAU) * 19, 14, time, i, fire);
  },
  'scarecrow:b'(g, time) {
    const t = eaLoop(time, 2.8);
    eaBack(g, '#7a4a18');
    const x = lerp(14, 84, t / 2.8);
    const hop = Math.abs(Math.sin(t * TAU * 1.07));
    const step = Math.floor(t / 0.467);
    const land = t - step * 0.467;
    // 쿵쿵 걸으며 발을 구르고, 적이 뒤를 따라온다
    [[36, 62], [58, 92], [74, 60]].forEach(([fx, fy], i) => faFoe(g, fx, fy, 0.38, time, i, t, 0.7 + i * 0.72));
    for (let i = 0; i < 3; i++) eaEnemy(g, x - 15 - i * 11 + Math.sin(time * 3 + i) * 2, 74 + (i % 2) * 12, 0.36, time, i + 4);
    if (step > 0 && land < 0.35) eaRingWave(g, lerp(14, 84, (step * 0.467) / 2.8), 84, 30, land / 0.35, '#ffd27a');
    faScarecrow(g, x, 86 - hop * 7, 1.05, Math.sin(t * TAU * 1.07) * 0.16, false);
  },
};
// 움직임 줄이기: 그 갈래가 가장 잘 보이는 순간 한 장
const FA_STILL = Object.freeze({
  'split:a': 0.55, 'split:b': 0.62, 'firefly:a': 0.5, 'firefly:b': 1.3, 'orbit:a': 0.6, 'orbit:b': 0.8, 'meteor:a': 1, 'meteor:b': 0.6, 'silk:a': 1.6, 'silk:b': 2.3,
  'blaze:a': 1.7, 'blaze:b': 0.55, 'iceField:a': 1.35, 'iceField:b': 1.4, 'zapField:a': 0.58, 'zapField:b': 0.5, 'turret:a': 0.55, 'turret:b': 0.5, 'mine:a': 0.95, 'mine:b': 0.8,
  'totem:a': 0.35, 'totem:b': 1.1, 'scarecrow:a': 1.4, 'scarecrow:b': 1.45,
});
export const FA_IDS = Object.freeze(Object.keys(FA_SCENES));
// size×size 칸에 갈래 그림 한 장을 그린다. id = '무기:a' | '무기:b', t = 초(null이면 멈춘 한 장)
export function faDraw(g, id, size, t = null, char = 'pio') {
  const scene = FA_SCENES[id];
  if (!scene) return;
  g.save();
  g.scale(size / 100, size / 100);
  g.beginPath();
  g.rect(0, 0, 100, 100);
  g.clip();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  scene(g, t === null ? FA_STILL[id] : t, char);
  g.restore();
}
