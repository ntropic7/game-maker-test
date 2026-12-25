// v0.27 불씨 능력 그림(설계 docs/design/afterlight-v027-embers.md §4).
// 1) 판 안에서 쓰는 조각(미리 구운 캔버스): 구르는 밤송이 · 금빛 거미줄 · 아기 거미 · 불나방 친구 · 가시 · 불덩이
// 2) 능력 카드의 움직이는 작은 그림 16장(eaDraw): 글을 안 읽어도 무엇을 하는 능력인지 보이게, 판 안 그림을 그대로 써서 되풀이한다.
//    100×100 칸에 그린다(부르는 쪽이 크기를 맞춘다). char = 'pio' | 'daol' | 'dodam': 카드 속 주인공도 지금 고른 사람이다.
// 이 파일은 상태를 바꾸지 않는다. 판 안에 놓는 일은 emberFx.js.
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { penAir, penMirror } from './pen.js';
import { GAIT_STRIDE, hopPose } from './gait.js';
import { spriteSpec } from './sprites.js';
import { HERO_WALK, chTurn } from './heroLook.js';
import { glowSprite } from './particles.js';
import { mbDrawWhole } from './mobArt.js';
import { rxFlameSprite } from './rosterFx.js';
import { vxBand, vxBlast } from './vfxArt.js';

const EA_INK = '#1a0f12';
const eaBaked = new Map();
// w×h 칸(가운데가 원점)을 px배로 한 번만 굽는다
export function eaBake(key, w, h, px, draw) {
  let canvas = eaBaked.get(key);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const g = canvas.getContext('2d');
  g.scale(px, px);
  g.translate(w / 2, h / 2);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  draw(g);
  eaBaked.set(key, canvas);
  return canvas;
}
export function eaPut(g, canvas, x, y, w, h, a = 0, flip = false) {
  g.save();
  g.translate(x, y);
  if (a) g.rotate(a);
  if (flip) g.scale(-1, 1);
  g.drawImage(canvas, -w / 2, -h / 2, w, h);
  g.restore();
}
export function eaGlow(g, color, x, y, r, alpha) {
  if (alpha <= 0.01 || r <= 0) return;
  const was = g.globalCompositeOperation;
  const base = g.globalAlpha;
  g.globalCompositeOperation = 'screen';
  g.globalAlpha = base * Math.min(1, alpha) * 0.62; // v0.29 번짐은 모양을 거들기만 한다(겹쳐도 하얗게 타지 않게)
  g.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  g.globalAlpha = base;
  g.globalCompositeOperation = was;
}

// ── 불꽃 혀 하나: (x, y)가 뿌리, h = 높이. seed마다 흔들림이 다르다
export function eaFlame(g, x, y, h, t, seed = 0, alpha = 1) {
  if (alpha <= 0.02 || h <= 0.5) return;
  const sway = Math.sin(t * 9 + seed * 2.4) * 0.12;
  const tall = h * (1 + Math.sin(t * 13 + seed * 4.1) * 0.12);
  const w = h * 0.66;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.transform(1, 0, -sway, 1, 0, 0);
  g.drawImage(rxFlameSprite(false), -w / 2, -tall * 0.92, w, tall);
  g.restore();
}

// ── 구르는 밤송이(지름 약 2r): 내 편이라 금빛으로 달아오른 몸에 밝은 테를 두른다. 적 밤송이는 풀빛 몸에 먹선이라 헷갈리지 않는다.
// 돌려 그려도 자연스럽게 얼굴은 없다
export function eaRoller(g, x, y, r, a) {
  const canvas = eaBake('roller', 76, 76, 3, c => {
    const glow = c.createRadialGradient(0, 0, 12, 0, 0, 38);
    glow.addColorStop(0, 'rgba(255,190,70,0.75)');
    glow.addColorStop(1, 'rgba(255,150,40,0)');
    c.fillStyle = glow;
    c.fillRect(-38, -38, 76, 76);
    const n = 15;
    const spine = (turn, grow) => {
      c.save();
      c.rotate(turn);
      c.beginPath();
      c.moveTo(12, -5.2 - grow);
      c.quadraticCurveTo(22, -2.4 - grow, 32 + grow * 1.4, 0);
      c.quadraticCurveTo(22, 2.4 + grow, 12, 5.2 + grow);
      c.closePath();
      c.restore();
      c.fill();
    };
    // 밝은 테 → 가시 → 몸
    c.fillStyle = '#fff4c8';
    for (let i = 0; i < n; i++) spine((i / n) * TAU, 1.5);
    c.beginPath();
    c.arc(0, 0, 21, 0, TAU);
    c.fill();
    const thorn = c.createRadialGradient(0, 0, 14, 0, 0, 32);
    thorn.addColorStop(0, '#c4501a');
    thorn.addColorStop(0.55, '#ff9a2e');
    thorn.addColorStop(1, '#ffe48a');
    c.fillStyle = thorn;
    for (let i = 0; i < n; i++) spine((i / n) * TAU, 0);
    const body = c.createRadialGradient(-6, -7, 2, 0, 0, 20);
    body.addColorStop(0, '#fff0a8');
    body.addColorStop(0.45, '#ffb63c');
    body.addColorStop(1, '#d8631a');
    c.beginPath();
    c.arc(0, 0, 18, 0, TAU);
    c.fillStyle = body;
    c.fill();
    c.lineWidth = 1.4;
    c.strokeStyle = '#8a3510';
    c.stroke();
    // 속이 비치는 금
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(-13, -5); c.lineTo(-5, -1); c.lineTo(-2, -10); c.lineTo(5, -13);
    c.moveTo(-5, -1); c.lineTo(1, 7); c.lineTo(11, 5); c.lineTo(14, -2);
    c.moveTo(1, 7); c.lineTo(-4, 13);
    c.stroke();
  });
  eaPut(g, canvas, x, y, r * 2.9, r * 2.9, a);
}

// ── 금빛 거미줄(반지름 r). 적의 거미줄은 희끄무레하고 이쪽은 늘 금빛이라 밟아도 되는 것이 색으로 갈린다
export function eaWeb(g, x, y, r, alpha, turn = 0) {
  if (alpha <= 0.02) return;
  const canvas = eaBake('web', 96, 96, 2, c => {
    const spokes = 9;
    const at = (i, d) => {
      const a = (i / spokes) * TAU + Math.sin(i * 3.7) * 0.12;
      const k = d * (0.92 + 0.08 * Math.sin(i * 5.3));
      return [Math.cos(a) * k, Math.sin(a) * k];
    };
    const paint = (width, color) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      for (let i = 0; i < spokes; i++) {
        const [px, py] = at(i, 46);
        c.moveTo(0, 0);
        c.lineTo(px, py);
      }
      for (const d of [11, 21, 32, 42]) {
        for (let i = 0; i < spokes; i++) {
          const [ax, ay] = at(i, d);
          const [bx, by] = at((i + 1) % spokes, d);
          c.moveTo(ax, ay);
          c.quadraticCurveTo((ax + bx) * 0.42, (ay + by) * 0.42, bx, by);
        }
      }
      c.stroke();
    };
    paint(3.4, 'rgba(255,150,50,0.3)');
    paint(1.3, 'rgba(255,214,140,0.95)');
  });
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.scale(1, 0.78); // 바닥에 누운 거미줄
  g.rotate(turn);
  g.drawImage(canvas, -r * 1.04, -r * 1.04, r * 2.08, r * 2.08);
  g.restore();
}

// ── 아기 거미(발밑 (x, y), s배): 둥근 배에 불씨 무늬, 큰 두 눈. frame 0/1 걷기, 2 = 뛰어오름
export function eaSpider(g, x, y, s, frame = 0, flip = false) {
  const canvas = eaBake(`spider${frame}`, 48, 38, 4, c => {
    c.translate(0, 4);
    c.strokeStyle = '#9a4f1e';
    c.lineWidth = 2.7;
    c.beginPath();
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const root = side * (3 + i * 1.4);
        const lift = frame === 2 ? -9 - i * 2 : -7 + ((i + frame) % 2) * 2.4;
        const foot = frame === 2 ? 3 - i * 4 : 12;
        const reach = side * (9.5 + i * 3.6);
        c.moveTo(root, 1);
        c.quadraticCurveTo(reach * 0.72, lift, reach, frame === 2 ? foot : foot - i * 1.7);
      }
    }
    c.stroke();
    const belly = c.createRadialGradient(-3, -6, 1, 0, -2, 11);
    belly.addColorStop(0, '#ffe39a');
    belly.addColorStop(1, '#e27a26');
    c.fillStyle = belly;
    c.beginPath();
    c.ellipse(-3.5, -3, 10, 8.8, -0.12, 0, TAU);
    c.fill();
    c.lineWidth = 1.2;
    c.strokeStyle = EA_INK;
    c.stroke();
    c.fillStyle = '#fff6d0';
    c.beginPath();
    c.moveTo(-6, -9.4);
    c.quadraticCurveTo(-1.6, -5, -4.8, -0.4);
    c.quadraticCurveTo(-10.4, -4, -6, -9.4);
    c.fill();
    c.fillStyle = '#f39a3c';
    c.beginPath();
    c.ellipse(7.6, 1, 6.6, 5.8, 0, 0, TAU);
    c.fill();
    c.stroke();
    for (const ex of [5.8, 10.6]) {
      c.fillStyle = '#fff6dc';
      c.beginPath();
      c.arc(ex, -0.4, 2.5, 0, TAU);
      c.fill();
      c.fillStyle = '#2a1408';
      c.beginPath();
      c.arc(ex + 0.6, 0, 1.4, 0, TAU);
      c.fill();
    }
  });
  g.save();
  g.translate(x, y);
  g.scale(flip ? -s : s, s);
  g.drawImage(canvas, -24, -31, 48, 38);
  g.restore();
}

// ── 불나방 친구: 적 나방(잿빛 날개 · 분홍 눈)과 헷갈리지 않게 날개가 온통 금빛 불꽃이다
export function eaFireMoth(g, x, y, s, t, seed = 0, a = 0) {
  const frame = Math.floor(t * 16 + seed * 3) % 4;
  const canvas = eaBake(`moth${frame}`, 40, 30, 4, c => {
    const open = [1, 0.72, 0.4, 0.72][frame];
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side * open, 1);
      for (const [top, color] of [[1, '#ff8a2a'], [0.72, '#ffc44e'], [0.4, '#fff3c0']]) {
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(1, 1);
        c.bezierCurveTo(5 * top, -13 * top, 17 * top, -14 * top, 18 * top, -6 * top);
        c.bezierCurveTo(18 * top, 0, 10 * top, 3 * top, 6 * top, 3 * top);
        c.bezierCurveTo(12 * top, 5 * top, 11 * top, 12 * top, 5 * top, 10 * top);
        c.bezierCurveTo(2, 8 * top, 1, 5 * top, 1, 1);
        c.fill();
      }
      c.restore();
    }
    c.fillStyle = '#5a2a10';
    c.beginPath();
    c.ellipse(0, 1.5, 2.3, 6.2, 0, 0, TAU);
    c.fill();
    c.strokeStyle = '#ffdf9a';
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(-0.8, -4.4); c.quadraticCurveTo(-2.6, -8, -4.8, -8.6);
    c.moveTo(0.8, -4.4); c.quadraticCurveTo(2.6, -8, 4.8, -8.6);
    c.stroke();
  });
  eaPut(g, canvas, x, y, 40 * s, 30 * s, a);
}

// ── 가시 하나: a 방향으로 날아간다. 뿌리는 어둡고 끝은 불씨 빛
export function eaThorn(g, x, y, a, s) {
  const canvas = eaBake('thorn', 34, 12, 4, c => {
    const fill = c.createLinearGradient(-16, 0, 16, 0);
    fill.addColorStop(0, '#6a3a1a');
    fill.addColorStop(0.55, '#d88a3a');
    fill.addColorStop(1, '#fff3c4');
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(-15, -3.6);
    c.quadraticCurveTo(2, -3.4, 16, 0);
    c.quadraticCurveTo(2, 3.4, -15, 3.6);
    c.quadraticCurveTo(-11, 0, -15, -3.6);
    c.fill();
    c.lineWidth = 1;
    c.strokeStyle = EA_INK;
    c.stroke();
  });
  eaPut(g, canvas, x, y, 34 * s, 12 * s, a);
}

// ── 불덩이(등롱 포대): 머리가 a 방향
export function eaBall(g, x, y, a, s) {
  const canvas = eaBake('ball', 48, 22, 3, c => {
    c.translate(12, 0);
    for (const [head, tail, wide, color] of [[9, -34, 9, 'rgba(255,96,30,0.85)'], [7.4, -24, 6.8, 'rgba(255,176,64,0.95)'], [5, -12, 4.4, '#fff6d4']]) {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(head, 0);
      c.bezierCurveTo(head, -wide * 1.2, -wide * 0.7, -wide, tail, 0);
      c.bezierCurveTo(-wide * 0.7, wide, head, wide * 1.2, head, 0);
      c.fill();
    }
  });
  eaPut(g, canvas, x, y, 48 * s, 22 * s, a);
}

// ── 터지는 순간 하나(k 0 → 1)
// v0.29 빛 고리 + 바큇살 대신 먹선 테를 두른 터짐 그림(vfxArt.js). spokes는 옛 부르는 쪽을 위해 받기만 한다
export function eaBurst(g, x, y, r, k, color = '#ffb04a', spokes = 9) {
  if (k <= 0 || k >= 1) return;
  if (k < 0.5) eaGlow(g, color, x, y, r * 1.35, (1 - k * 2) * 0.7);
  vxBlast(g, x, y, r * 1.04, k, color, spokes > 10 ? 0.2 : 0.34, x * 0.1);
}

// 넓게 퍼지는 빛 띠(걷는 등대): 가운데를 채우지 않아 인물과 적이 그대로 보인다
export function eaRingWave(g, x, y, r, k, color = '#ffc860') {
  if (k <= 0 || k >= 1) return;
  vxBand(g, x, y, r * (0.22 + 0.78 * easeOutCubic(k)), r * 0.09 * (1 - k) + 1.4, color, (1 - k) * 0.9);
}

// ───────── 카드 속 작은 그림 ─────────
// 카드 · 소개 · 줄거리 속 인물과 몹은 한 장씩 구워 두고 붙인다. 획부터 매번 그리면 카드 창 하나에서 한 번에 스무 마리 가까이 그려져,
// 판에서 가장 먼저 뜨는 무기 창이 무거웠다. 칸 크기와 화면 배율이 제각각이라 굽는 배율은 √2 계단으로 올린다(늘 줄여 붙이니 흐려지지 않는다)
const EA_ACTORS = 260;
const EA_MOTH = Object.freeze({ w: 70, h: 64, foot: 55, art: 1 }); // 눈까지 갖춘 나방 한 마리의 칸
const eaActors = new Map();
function eaActor(g, key, spec, scale, flip, draw) {
  const m = g.getTransform();
  const px = Math.min(5, 2 ** (Math.ceil(Math.log2(Math.max(1, Math.hypot(m.a, m.b) * scale)) * 2 - 0.02) / 2));
  const id = `${key}|${flip ? 1 : 0}|${px.toFixed(2)}`;
  let canvas = eaActors.get(id);
  if (canvas) return canvas;
  if (eaActors.size >= EA_ACTORS) eaActors.delete(eaActors.keys().next().value); // 넘치면 먼저 구운 것부터
  canvas = document.createElement('canvas');
  canvas.width = Math.ceil(spec.w * px);
  canvas.height = Math.ceil(spec.h * px);
  const c = canvas.getContext('2d');
  c.scale(px, px);
  c.translate(spec.w / 2, spec.foot);
  if (flip) c.scale(-1, 1);
  c.scale(spec.art, spec.art);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  penMirror(flip ? 1 : 0); // 뒤집어도 달빛은 같은 쪽에서
  draw(c);
  penMirror(0);
  eaActors.set(id, canvas);
  return canvas;
}
const eaStand = (g, canvas, spec, x, y, scale) => g.drawImage(canvas, x - (spec.w / 2) * scale, y - spec.foot * scale, spec.w * scale, spec.h * scale);
export function eaSprite(g, kind, x, y, scale, opts = {}, frame = 0, flip = false) {
  const spec = spriteSpec(kind);
  if (!spec) return;
  const o = { moving: false, variant: 0, lit: 0, named: null, pose: null, white: false, skin: null, look: '', air: false, ...opts };
  const pace = spec.hero && o.moving ? HERO_WALK / 8 : 1; // 세 사람의 걸음은 장이 더 촘촘하다
  const f = spec.static ? 0 : chTurn(Math.floor(frame * pace), 8 * pace) / pace;
  const key = `${kind}|${f}|${o.moving ? 1 : 0}${o.air ? 'a' : ''}|${o.variant}|${o.lit}|${o.named}|${o.pose}|${o.skin}|${o.look}`;
  eaStand(g, eaActor(g, key, spec, scale, flip, c => { penAir(o.air); spec.draw(c, f, o); penAir(false); }), spec, x, y, scale);
}
// 사람이 지금 보일 장: 서 있을 때 눈은 네 바퀴에 한 번만 감는다(sprites.js spStep과 같은 박자).
// v0.30 moving에 수를 넘기면 걸음이 돈 바퀴 수다(eaTurn). 시계로만 다리를 돌리면 그림이 땅 위를 미끄러진다(오너 테스트 #9)
export function eaBeat(t, moving) {
  if (typeof moving === 'number') return chTurn(moving * 8, 8);
  if (moving) return chTurn(t * 10, 8);
  const n = Math.floor(t * 10);
  return chTurn(n, 8) === 5 && Math.floor(n / 8) % 4 ? 4 : chTurn(n, 8);
}
// 나아간 거리 dist(그림 단위)만큼 다리가 돈 바퀴 수. s = 그 그림에서 사람의 배율
export const eaTurn = (dist, char, s) => dist / ((GAIT_STRIDE[char] || GAIT_STRIDE.pio) * s);
// hop = 0~1이면 제자리에서 한 번 뛴다(그림자는 땅에 두고 몸만 굽혔다 뜬다). moving = 걷는가, 또는 걸음이 돈 바퀴 수(eaTurn)
export function eaHero(g, char, x, y, s, t, walk = false, flip = false, hop = 0) {
  const frame = eaBeat(t, walk);
  const moving = walk === 0 || Boolean(walk);
  const air = hop > 0 && hop < 1;
  eaGlow(g, '#ffdc96', x + (flip ? -6 : 6) * s, y - 26 * s, 34 * s, 0.55);
  g.save();
  g.translate(x, y);
  if (air) {
    const h = hopPose(hop, 13 * s);
    g.fillStyle = 'rgba(4,6,15,0.42)';
    g.beginPath();
    g.ellipse(0, 0, 13 * s * h.shadow, 4 * s * h.shadow, 0, 0, TAU);
    g.fill();
    g.translate(0, -h.up);
    g.scale(h.sx, h.sy);
  }
  if (char === 'dodam') eaSprite(g, 'dodam', 0, 0, s * 0.82, { moving, air }, frame, flip);
  else eaSprite(g, 'pio', 0, 0, s, { moving, air, variant: char === 'daol' ? 2 : 0 }, frame, flip);
  g.restore();
}
// 적 나방(판 안 그림 그대로). hurt > 0이면 하얗게 번쩍이며 사라진다
export function eaEnemy(g, x, y, s, t, seed, hurt = 0) {
  if (hurt >= 1) return;
  const f = Math.floor(t * 13 + seed * 2) % 8;
  const canvas = eaActor(g, `whole-moth|${f}`, EA_MOTH, s, false, c => mbDrawWhole(c, 'moth', 0, f));
  const was = g.globalAlpha;
  g.globalAlpha = was * (1 - hurt);
  eaStand(g, canvas, EA_MOTH, x, y + Math.sin(t * 6 + seed) * 1.2, s);
  g.globalAlpha = was;
}
// 밤 바탕: 가운데가 따뜻하다. 능력마다 warm 색만 조금 다르다
// 카드 속 땅: 판 안과 같은 달빛 풀밭 한 조각에 무기 · 속성 색(warm)을 섞는다(v0.29. 전에는 어두운 보라 하늘 밑 타원이라 판 안과 다른 곳 같았다)
const eaBackCache = new Map();
const eaRgb = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
// edge = 가장자리를 어둡게(멈춘 땅). false면 땅만: 옆으로 흐르는 땅(eaBackRoll)이 이어 붙인다
function eaGround(warm, edged = true) {
  const key = edged ? warm : `${warm}~`;
  let art = eaBackCache.get(key);
  if (!art) {
    art = document.createElement('canvas');
    art.width = art.height = 300;
    const c = art.getContext('2d');
    c.scale(3, 3);
    const W = eaRgb(warm);
    const mix = (base, k, gain = 1) => `rgb(${eaRgb(base).map((v, i) => Math.min(255, Math.round((v + (W[i] - v) * k) * gain))).join(',')})`;
    c.fillStyle = mix('#2f666a', 0.5);
    c.fillRect(0, 0, 100, 100);
    const patch = (color, x, y, rx, ry, rot) => {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(x, y, rx, ry, rot, 0, TAU);
      c.fill();
    };
    patch(mix('#2f666a', 0.5, 1.28), 52, 62, 46, 33, -0.06);
    patch(mix('#2f666a', 0.5, 0.82), 10, 18, 30, 12, -0.2);
    patch(mix('#2f666a', 0.5, 0.82), 90, 97, 34, 11, 0.1);
    patch(mix('#2f666a', 0.5, 1.5), 62, 46, 22, 7, -0.12);
    patch(mix('#2f666a', 0.5, 1.5), 32, 78, 20, 6.4, 0.14);
    // 풀포기 몇: 땅으로 읽히게
    for (const [x, y, s] of [[8, 40, 1], [93, 24, 0.9], [36, 16, 0.8], [90, 78, 1], [10, 95, 0.9], [44, 95, 0.8]]) {
      for (const [dx, h, lean] of [[-2.4, 5, -1.8], [2.2, 5.4, 1.8], [0, 7.4, 0.3]]) {
        c.fillStyle = dx ? mix('#4d8f7e', 0.4, 1.1) : mix('#6bae92', 0.4, 1.3);
        c.beginPath();
        c.moveTo(x + (dx - 1.2) * s, y);
        c.lineTo(x + (dx + lean) * s, y - h * s);
        c.lineTo(x + (dx + 1.2) * s, y);
        c.closePath();
        c.fill();
      }
    }
    if (edged) eaEdge(c);
    eaBackCache.set(key, art);
  }
  return art;
}
function eaEdge(c) {
  const edge = c.createRadialGradient(50, 54, 38, 50, 54, 78);
  edge.addColorStop(0, 'rgba(9,14,28,0)');
  edge.addColorStop(1, 'rgba(9,14,28,0.7)');
  c.fillStyle = edge;
  c.fillRect(0, 0, 100, 100);
}
export function eaBack(g, warm = '#7a3a1c') {
  g.drawImage(eaGround(warm), 0, 0, 100, 100);
}
// 주인공은 가운데 두고 땅이 뒤로 흐른다(달리는 모습). shift = 나아간 거리. 한 장과 그 거울상을 번갈아 이어 붙이면 이음매가 없다
export function eaBackRoll(g, warm, shift) {
  const art = eaGround(warm, false);
  const x = -eaLoop(shift, 200);
  for (let i = 0; i < 3; i++) {
    g.save();
    if (i % 2) { g.translate(x + i * 100 + 100, 0); g.scale(-1, 1); } else g.translate(x + i * 100, 0);
    g.drawImage(art, 0, 0, 100, 100);
    g.restore();
  }
  eaEdge(g);
}
export const eaLoop = (t, len) => ((t % len) + len) % len;
export const eaPulse = (t, at, dur) => clamp((t - at) / dur, 0, 1);

const EA_SCENES = {
  trail(g, t, char) {
    eaBack(g);
    const at = q => ({ x: 50 + Math.cos(q) * 31, y: 68 + Math.sin(q) * 20 });
    const now = t * 2.1;
    const items = [];
    for (let i = 1; i <= 17; i++) {
      const p = at(now - i * 0.2);
      items.push({ y: p.y, draw: () => eaFlame(g, p.x, p.y + 3, 19 * (1 - i / 21), t, i, 1) });
      eaGlow(g, '#ff8a3a', p.x, p.y, 15, 0.45 * (1 - i / 18));
    }
    const h = at(now);
    items.push({ y: h.y + 0.5, draw: () => eaHero(g, char, h.x, h.y + 3, 0.5, t, eaTurn(now * 26, char, 0.5), Math.sin(now) > 0) });
    items.sort((a, b) => a.y - b.y).forEach(item => item.draw());
  },
  crowd(g, time, char) {
    const t = eaLoop(time, 4.2);
    eaBack(g);
    const n = Math.min(5, t / 0.6);
    const power = n / 5;
    eaGlow(g, '#ffb24a', 72, 62, 18 + 30 * power, 0.35 + 0.5 * power);
    for (let i = 5; i >= 1; i--) {
      const k = clamp(n - (i - 1), 0, 1);
      if (k <= 0) continue;
      const x = 72 - i * 13.4;
      eaSprite(g, 'villager', x, 86 + (i % 2) * 2 - (1 - k) * 10, 0.5 * k, { variant: i, lit: 1 }, eaBeat(time + i * 0.4, false));
      eaGlow(g, '#ffd27a', x, 72, 9 * k, 0.6);
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + t * 1.6;
      eaFlame(g, 72 + Math.cos(a) * (13 + 5 * power), 84 + Math.sin(a) * 5, (5 + 13 * power), t, i, 0.35 + 0.65 * power);
    }
    eaHero(g, char, 72, 87, 0.56, time);
  },
  solo(g, t, char) {
    const run = t * 118; // 혼자면 빠르다: 땅이 뒤로 흐르는 만큼 다리가 돈다
    const turn = eaTurn(run, char, 0.62);
    eaBackRoll(g, '#1c4a62', run);
    const x = 58;
    g.strokeStyle = 'rgba(190,240,255,0.65)';
    g.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const k = eaLoop(t * 2.4 + i * 0.37, 1);
      const y = 26 + ((i * 37) % 62);
      g.globalAlpha = Math.sin(k * Math.PI) * 0.85;
      g.lineWidth = 1 + (i % 3) * 0.6;
      g.beginPath();
      g.moveTo(104 - k * 130, y);
      g.lineTo(104 - k * 130 + 18 + (i % 4) * 5, y);
      g.stroke();
    }
    g.globalAlpha = 1;
    for (let i = 3; i >= 1; i--) {
      g.save();
      g.globalAlpha = 0.3 - i * 0.07;
      eaHero(g, char, x - i * 12, 86, 0.62, t, Math.max(0, turn - i * 0.1));
      g.restore();
    }
    eaGlow(g, '#7fe6ff', x, 84, 24, 0.6);
    eaHero(g, char, x, 86, 0.62, t, turn);
  },
  chain(g, time) {
    const t = eaLoop(time, 2.4);
    eaBack(g, '#7a2c16');
    const spots = [[18, 66], [36, 50], [42, 78], [60, 60], [80, 48], [78, 82]];
    spots.forEach(([x, y], i) => {
      const at = 0.75 + i * 0.13;
      eaEnemy(g, x, y, 0.42, t, i, t > at ? 1 : 0);
      eaBurst(g, x, y - 5, 21, (t - at) / 0.42, '#ff8a3a');
    });
  },
  posts(g, time) {
    const t = eaLoop(time, 1.7);
    eaBack(g);
    eaSprite(g, 'stone', 24, 90, 0.86, { variant: 0 });
    eaGlow(g, '#ffb04a', 24, 56, 26, 0.9);
    eaFlame(g, 24, 62, 20, time, 1, 1);
    [[80, 46, 0.1], [72, 84, 0.55]].forEach(([x, y, at], i) => {
      const k = eaPulse(t, at, 0.42);
      const boom = (t - at - 0.42) / 0.45;
      eaEnemy(g, x, y, 0.46, time, i, boom > 0 ? 1 : 0);
      if (k > 0 && k < 1) {
        const a = Math.atan2(y - 6 - 54, x - 24);
        const bx = lerp(24, x, k);
        const by = lerp(54, y - 6, k);
        eaGlow(g, '#ff9a3a', bx, by, 14, 0.8);
        eaBall(g, bx, by, a, 0.62);
      }
      eaBurst(g, x, y - 6, 22, boom, '#ff9a3a');
    });
  },
  walker(g, time, char) {
    const t = eaLoop(time, 1.4);
    eaBack(g, '#7a4a18');
    eaBeams(g, 50, 60, 58, time * 1.7, 0.7);
    [[14, 44], [88, 50], [22, 90], [82, 92]].forEach(([x, y], i) => eaEnemy(g, x, y, 0.36, time, i, clamp((t - 0.5) * 3, 0, 1) * (t < 1.2 ? 1 : 0)));
    eaBurst(g, 50, 62, 47, t / 0.85, '#ffc860', 14);
    eaHero(g, char, 50, 82, 0.6, time);
  },
  popup(g, time) {
    const t = eaLoop(time, 2.2);
    eaBack(g, '#3a2460');
    const colors = ['#ff8ad0', '#ffd25a', '#7fe6ff', '#9affa0', '#ffa05a'];
    [[24, 34, 0], [70, 26, 0.22], [48, 56, 0.45], [82, 62, 0.68], [18, 72, 0.9]].forEach(([x, y, at], i) => {
      const up = eaPulse(t, at, 0.3);
      const boom = (t - at - 0.3) / 0.75;
      if (up > 0 && up < 1) {
        const py = lerp(104, y, easeOutCubic(up));
        eaGlow(g, '#fff0c0', x, py, 6, 0.9);
        g.strokeStyle = 'rgba(255,230,170,0.6)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(x, py);
        g.lineTo(x, py + 13);
        g.stroke();
      }
      eaFirework(g, x, y, 21, boom, colors[i]);
    });
  },
  friend(g, time, char) {
    const t = eaLoop(time, 2.6);
    eaBack(g);
    eaEnemy(g, 84, 44, 0.44, time, 1, t > 1.5 && t < 2.3 ? 1 : 0);
    eaHero(g, char, 42, 86, 0.6, time);
    for (let i = 0; i < 4; i++) {
      const a = time * 2.4 + (i / 4) * TAU;
      let x = 42 + Math.cos(a) * 25;
      let y = 60 + Math.sin(a) * 13;
      if (i === 0) {
        const k = eaPulse(t, 1.05, 0.45);
        if (k >= 1 && t < 2.3) continue;
        x = lerp(x, 84, k);
        y = lerp(y, 38, k);
      }
      eaGlow(g, '#ffa53a', x, y, 11, 0.75);
      eaFireMoth(g, x, y, 0.46, time, i);
    }
    eaBurst(g, 84, 38, 23, (t - 1.5) / 0.5, '#ffb04a');
  },
  glass(g, t) {
    eaBack(g, '#2a4a78');
    eaGlow(g, '#bfe6ff', 50, 44, 46, 0.55 + 0.12 * Math.sin(t * 4));
    // 깎은 유리 등불
    g.save();
    g.translate(50, 44);
    g.lineJoin = 'round';
    g.strokeStyle = '#e8f8ff';
    g.lineWidth = 1.8;
    g.fillStyle = 'rgba(170,222,255,0.3)';
    g.beginPath();
    g.moveTo(-9, -25); g.lineTo(9, -25); g.lineTo(21, -8); g.lineTo(16, 19); g.lineTo(-16, 19); g.lineTo(-21, -8);
    g.closePath();
    g.fill();
    g.stroke();
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(-9, -25); g.lineTo(-6, -8); g.lineTo(-16, 19); g.moveTo(9, -25); g.lineTo(6, -8); g.lineTo(16, 19);
    g.moveTo(-21, -8); g.lineTo(21, -8);
    g.stroke();
    g.restore();
    eaFlame(g, 50, 60, 31, t, 2, 1);
    const shine = eaLoop(t * 0.7, 1.6);
    if (shine < 0.5) eaGlow(g, '#ffffff', 38 + shine * 46, 28 + shine * 20, 9, Math.sin(shine * TAU));
    g.fillStyle = '#e8b06a';
    g.fillRect(38, 64, 24, 4);
    g.fillRect(41, 15, 18, 4);
    // 하트는 셋뿐
    for (let i = 0; i < 3; i++) eaHeart(g, 32 + i * 18, 82, 6.8 * (1 + 0.06 * Math.sin(t * 5 + i)));
  },
  greed(g, t, char) {
    eaBack(g, '#6a4a14');
    [[10, 30], [92, 34], [8, 78], [93, 80], [50, 14]].forEach(([x, y], i) => eaEnemy(g, x + Math.sin(t + i) * 2, y, 0.38, t, i));
    for (let i = 0; i < 16; i++) {
      const k = eaLoop(t * 0.85 + i * 0.137, 1);
      const a = i * 2.4;
      const d = (1 - k) * (30 + (i % 4) * 5);
      const x = 50 + Math.cos(a) * d;
      const y = 60 + Math.sin(a) * d * 0.8;
      eaGlow(g, '#ffe07a', x, y, 5 + 3 * k, Math.sin(k * Math.PI));
    }
    eaGlow(g, '#ffd24a', 50, 60, 30, 0.6);
    eaHero(g, char, 50, 85, 0.62, t);
  },
  stand(g, time, char) {
    const t = eaLoop(time, 3.2);
    eaBack(g);
    const r = 12 + 30 * easeOutCubic(clamp(t / 2.4, 0, 1));
    const fade = 1 - eaPulse(t, 2.9, 0.3);
    eaGlow(g, '#ff8a3a', 50, 74, r * 1.35, 0.55 * fade);
    const flames = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + time * 0.35;
      flames.push([50 + Math.cos(a) * r, 76 + Math.sin(a) * r * 0.55, i]);
    }
    flames.sort((a, b) => a[1] - b[1]);
    for (const [x, y, i] of flames) if (y <= 76) eaFlame(g, x, y, 15, time, i, fade);
    eaHero(g, char, 50, 80, 0.62, time);
    for (const [x, y, i] of flames) if (y > 76) eaFlame(g, x, y, 17, time, i, fade);
  },
  quick(g, time) {
    const t = eaLoop(time, 1.3);
    eaBack(g, '#1c5a56');
    const k = clamp(t / 0.95, 0, 1);
    eaBurst(g, 50, 40, 50, (t - 0.95) / 0.35, '#9ff0dc', 12);
    eaSprite(g, 'tower', 50, 96, 0.52);
    eaGlow(g, '#fff0c0', 50, 36, 14 + 18 * k, 0.5 + 0.5 * k);
    g.lineCap = 'round';
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(8,24,30,0.7)';
    g.beginPath();
    g.arc(50, 40, 32, 0, TAU);
    g.stroke();
    g.strokeStyle = '#9ff0dc';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(50, 40, 32, -Math.PI / 2, -Math.PI / 2 + TAU * k);
    g.stroke();
  },
  spikes(g, time, char) {
    const t = eaLoop(time, 1.5);
    eaBack(g);
    const k = (t - 0.35) / 0.55;
    [[14, 40], [87, 44], [16, 88], [86, 86]].forEach(([x, y], i) => eaEnemy(g, x, y, 0.4, time, i, t > 0.72 && t < 1.35 ? 1 : 0));
    if (k > 0 && k < 1) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + 0.2;
        const d = 10 + 56 * easeOutCubic(k);
        eaThorn(g, 50 + Math.cos(a) * d, 60 + Math.sin(a) * d * 0.9, a, 0.5 * (1 - k * 0.35));
      }
    }
    eaBurst(g, 50, 60, 20, k * 1.4, '#ffb04a', 0);
    // 가시 돋은 어깨
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      eaThorn(g, 50 + Math.cos(a) * 12, 66 + Math.sin(a) * 13, a, 0.34 * (1 + 0.15 * Math.sin(time * 6 + i)));
    }
    eaHero(g, char, 50, 85, 0.58, time);
  },
  roller(g, t) {
    eaBack(g);
    const fold = (v, len) => {
      const q = eaLoop(v, len * 2);
      return q < len ? q : len * 2 - q;
    };
    const at = q => ({ x: 20 + fold(q * 66 + 10, 60), y: 22 + fold(q * 47 + 30, 56) });
    for (let i = 7; i >= 1; i--) {
      const p = at(t - i * 0.05);
      eaGlow(g, '#ff8a3a', p.x, p.y, 17 - i * 1.4, 0.5 - i * 0.055);
      if (i % 2) eaFlame(g, p.x, p.y + 6, 16 - i, t, i, 0.75 - i * 0.08);
    }
    const p = at(t);
    eaRoller(g, p.x, p.y, 15, t * 7);
    [[24, 34], [80, 30], [50, 62], [22, 88], [82, 84]].forEach(([x, y], i) => {
      const d = Math.hypot(x - p.x, y - 6 - p.y);
      const push = clamp(1 - d / 27, 0, 1);
      eaEnemy(g, x + ((x - p.x) / (d || 1)) * push * 13, y + ((y - p.y) / (d || 1)) * push * 13, 0.38, t, i, 0);
      if (push > 0.35) eaGlow(g, '#fff0c0', x, y - 6, 12, push);
    });
  },
  webs(g, t, char) {
    const run = t * 40;
    eaBackRoll(g, '#6a4a1c', run);
    const drift = eaLoop(run, 30); // 지나온 자리의 거미줄은 땅과 함께 뒤로 간다
    for (let i = 0; i < 4; i++) {
      const x = 72 - i * 30 - drift + 30;
      eaWeb(g, x, 74 + (i % 2) * 7, 18, clamp((x + 14) / 26, 0, 0.95) * clamp((84 - x) / 16, 0, 1), i);
    }
    [[0, 0.4], [1, 0.42]].forEach(([i, s]) => {
      const x = 48 - i * 30 - drift + 24;
      eaEnemy(g, x + Math.sin(t * 22 + i) * 1.1, 74 + i * 6, s, t * 0.35, i, clamp((14 - x) / 14, 0, 1));
    });
    eaHero(g, char, 80, 86, 0.6, t, eaTurn(run, char, 0.6));
  },
  brood(g, time, char) {
    const t = eaLoop(time, 1.5);
    eaBack(g, '#4a2458');
    eaHero(g, char, 24, 84, 0.54, time);
    eaEnemy(g, 78, 62, 0.62, time, 1, 0);
    for (let i = 0; i < 3; i++) {
      const at = 0.15 + i * 0.34;
      const k = eaPulse(t, at, 0.3);
      const back = eaPulse(t, at + 0.36, 0.3);
      const hx = 38 + i * 9;
      const hy = 78 + i * 8;
      const go = k * (1 - back);
      const x = lerp(hx, 74 + i * 3, go);
      const y = lerp(hy, 60, go) - Math.sin(go * Math.PI) * 14;
      eaSpider(g, x, y, 0.62, go > 0.02 && go < 0.98 ? 2 : Math.floor(time * 8 + i) % 2, back > 0 && back < 1);
      eaBurst(g, 78, 52 + i * 3, 13, (t - at - 0.3) / 0.25, '#ffb04a', 6);
    }
  },
};

// 등대 빛줄기 두 개(걷는 등대): 카드 그림과 판 안이 함께 쓴다
export function eaBeams(g, x, y, length, a, alpha) {
  if (alpha <= 0.02) return;
  const was = g.globalCompositeOperation;
  const base = g.globalAlpha;
  g.globalCompositeOperation = 'screen';
  g.globalAlpha = base * alpha;
  const grad = g.createRadialGradient(x, y, length * 0.06, x, y, length);
  grad.addColorStop(0, 'rgba(255,240,190,0.85)');
  grad.addColorStop(0.5, 'rgba(255,200,110,0.36)');
  grad.addColorStop(1, 'rgba(255,170,70,0)');
  g.fillStyle = grad;
  g.beginPath();
  for (const turn of [0, Math.PI]) {
    g.moveTo(x, y);
    g.arc(x, y, length, a + turn - 0.23, a + turn + 0.23);
    g.closePath();
  }
  g.fill();
  g.globalAlpha = base;
  g.globalCompositeOperation = was;
}
// 불꽃놀이 한 송이(k 0 → 1): 색 점들이 퍼졌다가 처지며 꺼진다
export function eaFirework(g, x, y, r, k, color) {
  if (k <= 0 || k >= 1) return;
  const e = easeOutCubic(k);
  eaGlow(g, color, x, y, r * (0.7 + e * 0.7), (1 - k) * 0.8);
  eaGlow(g, '#ffffff', x, y, r * 0.55 * (1 - k), 1 - k);
  const was = g.globalCompositeOperation;
  const base = g.globalAlpha;
  g.globalCompositeOperation = 'screen';
  g.lineCap = 'round';
  g.globalAlpha = base * (1 - k * k);
  for (let ring = 0; ring < 2; ring++) {
    const n = ring ? 9 : 14;
    const reach = r * (ring ? 0.58 : 1) * e;
    g.strokeStyle = ring ? '#fff6d8' : color;
    g.lineWidth = Math.max(0.7, r * 0.085 * (1 - k * 0.6));
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + ring * 0.3;
      const px = x + Math.cos(a) * reach;
      const py = y + Math.sin(a) * reach + r * 0.35 * k * k;
      g.moveTo(px, py);
      g.lineTo(px - Math.cos(a) * r * 0.24 * (1 - k), py - Math.sin(a) * r * 0.24 * (1 - k));
    }
    g.stroke();
  }
  g.globalAlpha = base;
  g.globalCompositeOperation = was;
}
function eaHeart(g, x, y, s) {
  g.fillStyle = '#ff6a86';
  g.strokeStyle = '#ffe2ea';
  g.lineWidth = 1.1;
  g.beginPath();
  g.moveTo(x, y + s);
  g.bezierCurveTo(x - s * 1.7, y - s * 0.2, x - s * 0.8, y - s * 1.3, x, y - s * 0.35);
  g.bezierCurveTo(x + s * 0.8, y - s * 1.3, x + s * 1.7, y - s * 0.2, x, y + s);
  g.fill();
  g.stroke();
}

// 가만히 보여 줄 때(움직임 줄이기 · 도감)의 한순간
const EA_STILL = Object.freeze({ trail: 1.3, crowd: 3.2, solo: 0.35, chain: 1.12, posts: 0.33, walker: 0.35, popup: 0.98, friend: 0.6, glass: 0.4, greed: 0.7, stand: 2.4, quick: 0.8, spikes: 0.6, roller: 0.92, webs: 0.8, brood: 0.62 });

// (0, 0)~(size, size)에 능력 그림 한 장. t = 초(null이면 멈춘 그림)
export function eaDraw(g, id, size, t = null, char = 'pio') {
  const scene = EA_SCENES[id];
  if (!scene) return false;
  g.save();
  g.beginPath();
  g.rect(0, 0, size, size);
  g.clip();
  g.scale(size / 100, size / 100);
  scene(g, t === null ? EA_STILL[id] ?? 0.5 : t, char);
  g.restore();
  return true;
}
