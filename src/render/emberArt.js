// v0.27 불씨 능력 그림(설계 docs/design/afterlight-v027-embers.md §4).
// 1) 카드 · 도감 · 이야기 그림이 함께 쓰는 바탕(땅 · 사람 · 나방 · 불꽃 · 터짐). 판 안에 놓이는 능력 그림은 powerArt.js(v0.31).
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
import { caBloom, caFlames } from './castArt.js';
import { pwArrow, pwBubble, pwFireball, pwGoo, pwGum, pwHearth, pwLamp, pwOrb, pwPearl, pwPlane, pwRise, pwSplash, pwSwirl, pwWake } from './powerArt.js';
import { skStrike } from './strikeFx.js';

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
    for (let i = 1; i <= 12; i++) {
      const p = at(now - i * 0.28);
      items.push({ y: p.y, draw: () => caFlames(g, p.x, p.y + 3, 10 * (1 - i / 15), t, i, 'flame', 0.95) });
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
    for (let i = 5; i >= 1; i--) {
      const k = clamp(n - (i - 1), 0, 1);
      if (k <= 0) continue;
      const x = 72 - i * 13.4;
      eaSprite(g, 'villager', x, 86 + (i % 2) * 2 - (1 - k) * 10, 0.5 * k, { variant: i, lit: 1 }, eaBeat(time + i * 0.4, false));
      eaGlow(g, '#ffd27a', x, 72, 9 * k, 0.6);
    }
    eaHero(g, char, 72, 87, 0.56, time);
    pwRise(g, 72, 86, power, time, 7);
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
    const t = eaLoop(time, 2.0);
    eaBack(g, '#7a2c16');
    const spots = [[18, 66], [36, 50], [42, 78], [60, 60], [80, 48], [78, 82]];
    spots.forEach(([x, y], i) => eaEnemy(g, x, y, 0.42, t, i, t > 0.75 + i * 0.13 ? 1 : 0));
    spots.forEach(([x, y], i) => skStrike(g, x, y - 5, 17, t - 0.75 - i * 0.13, 'flame', i));
  },
  posts(g, time) {
    const t = eaLoop(time, 1.7);
    eaBack(g);
    eaSprite(g, 'stone', 24, 90, 0.86, { variant: 0 });
    pwLamp(g, 24, 56, clamp(1 - Math.min(Math.abs(t - 0.1), Math.abs(t - 0.55)) / 0.14, 0, 1));
    [[80, 46, 0.1], [72, 84, 0.55]].forEach(([x, y, at], i) => {
      const k = eaPulse(t, at, 0.42);
      eaEnemy(g, x, y, 0.46, time, i, t > at + 0.42 ? 1 : 0);
      if (k > 0 && k < 1) pwFireball(g, lerp(24, x, k), lerp(54, y - 6, k), 5, Math.atan2(y - 60, x - 24), time);
      skStrike(g, x, y - 6, 19, t - at - 0.42, 'flame', i);
    });
  },
  walker(g, time, char) {
    const t = eaLoop(time, 1.4);
    eaBack(g, '#7a4a18');
    eaBeams(g, 50, 60, 58, time * 1.7, 0.7);
    [[14, 44], [88, 50], [22, 90], [82, 92]].forEach(([x, y], i) => eaEnemy(g, x, y, 0.36, time, i, clamp((t - 0.5) * 3, 0, 1) * (t < 1.2 ? 1 : 0)));
    skStrike(g, 50, 66, 40, t - 0.36);
    eaHero(g, char, 50, 82, 0.6, time);
  },
  // 레벨이 오르는 순간(발밑의 금빛 고리) 둘레의 적마다 하늘에서 불꽃이 떨어진다
  popup(g, time, char) {
    const t = eaLoop(time, 2.2);
    eaBack(g, '#3a2460');
    const spots = [[22, 42, 0.3], [79, 38, 0.42], [16, 80, 0.56], [84, 76, 0.7], [50, 26, 0.86]];
    spots.forEach(([x, y, at], i) => eaEnemy(g, x, y, 0.4, time, i, clamp((t - at - 0.3) * 6, 0, 1) * (t < 1.9 ? 1 : 0)));
    const lift = clamp(t / 0.45, 0, 1);
    if (lift < 1) {
      g.save();
      g.globalAlpha = 1 - lift;
      g.strokeStyle = '#ffe27a';
      g.lineWidth = 3 - lift * 2;
      g.beginPath();
      g.ellipse(50, 85, 8 + 28 * lift, 3.4 + 12 * lift, 0, 0, TAU);
      g.stroke();
      g.restore();
    }
    eaHero(g, char, 50, 86, 0.58, time);
    spots.forEach(([x, y, at], i) => {
      const fall = eaPulse(t, at, 0.3);
      if (fall > 0 && fall < 1) pwOrb(g, x, lerp(-8, y - 4, fall * fall), 3, time, i, 0, 1);
      caBloom(g, x, y - 4, 19, (t - at - 0.3) / 0.8, i % 2 ? 'flame' : 'light', i);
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
      let go = 0;
      if (i === 0) {
        const k = eaPulse(t, 1.05, 0.45);
        if (k >= 1 && t < 2.3) continue;
        go = k > 0 && k < 1 ? 1 : 0;
        x = lerp(x, 84, k);
        y = lerp(y, 38, k);
      }
      pwOrb(g, x, y, 4, time, i, go * 42, go * -20);
    }
    skStrike(g, 84, 38, 19, t - 1.5);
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
    pwHearth(g, 50, 76, 12 + 30 * easeOutCubic(clamp(t / 2.4, 0, 1)), time, 1 - eaPulse(t, 2.9, 0.3), 0.55);
    eaHero(g, char, 50, 80, 0.62, time);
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
    const k = (t - 0.35) / 0.5;
    [[14, 40], [87, 44], [16, 88], [86, 86]].forEach(([x, y], i) => {
      eaEnemy(g, x, y, 0.4, time, i, t > 0.68 && t < 1.35 ? 1 : 0);
      skStrike(g, x, y - 5, 12, t - 0.66, 'light', i);
    });
    eaHero(g, char, 50, 85, 0.58, time);
    if (k > 0 && k < 1) for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.2;
      const d = 12 + 54 * easeOutCubic(k);
      pwArrow(g, 50 + Math.cos(a) * d, 62 + Math.sin(a) * d * 0.9, a, 0.34, Math.min(1, (1 - k) * 3));
    }
  },
  roller(g, t) {
    eaBack(g);
    const fold = (v, len) => {
      const q = eaLoop(v, len * 2);
      return q < len ? q : len * 2 - q;
    };
    const at = q => ({ x: 20 + fold(q * 66 + 10, 60), y: 22 + fold(q * 47 + 30, 56) });
    const p = at(t);
    const was = at(t - 0.02);
    [[24, 34], [80, 30], [50, 62], [22, 88], [82, 84]].forEach(([x, y], i) => {
      const d = Math.hypot(x - p.x, y - 6 - p.y);
      const push = clamp(1 - d / 27, 0, 1);
      eaEnemy(g, x + ((x - p.x) / (d || 1)) * push * 13, y + ((y - p.y) / (d || 1)) * push * 13, 0.38, t, i, 0);
      if (push > 0.35) eaGlow(g, '#fff0c0', x, y - 6, 12, push);
    });
    pwFireball(g, p.x, p.y, 10.5, Math.atan2(p.y - was.y, p.x - was.x), t);
  },
  webs(g, t, char) {
    const run = t * 40;
    eaBackRoll(g, '#6a4a1c', run);
    const drift = eaLoop(run, 30); // 지나온 자리의 끈끈이는 땅과 함께 뒤로 간다
    const step = Math.floor(run / 30);
    for (let i = 0; i < 4; i++) {
      const x = 72 - i * 30 - drift + 30;
      pwGoo(g, x, 80 + ((i + step) % 2) * 6, 13, clamp((x + 14) / 26, 0, 0.95), i + step, clamp((84 - x) / 16, 0, 1));
    }
    [[0, 0.42], [1, 0.44]].forEach(([i, s]) => {
      const x = 48 - i * 30 - drift + 24;
      const y = 78 + i * 6;
      eaEnemy(g, x + Math.sin(t * 22 + i) * 1.1, y, s, t * 0.35, i, clamp((14 - x) / 14, 0, 1));
      pwGum(g, x, y + 1, 8, t, i, clamp(x / 14, 0, 0.9));
    });
    eaHero(g, char, 80, 86, 0.6, t, eaTurn(run, char, 0.6));
  },
  brood(g, time, char) {
    const t = eaLoop(time, 1.7);
    eaBack(g, '#27466e');
    eaEnemy(g, 80, 62, 0.62, time, 1, 0);
    eaHero(g, char, 24, 86, 0.54, time);
    for (let i = 0; i < 3; i++) {
      const at = 0.2 + i * 0.36;
      const go = eaPulse(t, at, 0.3);
      const back = eaPulse(t, at + 0.34, 0.42);
      const hx = 40 + i * 6 + Math.sin(time * 3 + i * 2) * 2;
      const hy = 44 + i * 13 + Math.cos(time * 3.4 + i) * 2;
      const fly = go > 0 && go < 1;
      const x = back > 0 ? lerp(80, hx, back) : lerp(hx, 80, go);
      const y = back > 0 ? lerp(56, hy, back) - Math.sin(back * Math.PI) * 24 : lerp(hy, 56, go);
      const a = back > 0 && back < 1 ? Math.PI - 0.5 + back : fly ? Math.atan2(56 - hy, 80 - hx) : -0.14;
      pwPlane(g, x, y, 0.36, a, 1, fly ? 1 : 0);
    }
    for (let i = 0; i < 3; i++) skStrike(g, 80, 55, 14, t - 0.5 - i * 0.36, 'light', i);
  },
  // v0.33 갯마을 보스의 능력
  // 점점 빨리 달리다가 멈추는 순간 물결이 터져 뒤쫓던 적이 밀려난다. 땅은 한 바퀴에 꼭 200만큼 흘러 되풀이할 때 튀지 않는다
  surf(g, time, char) {
    const t = eaLoop(time, 2.6);
    const RUN = 1.6;
    const run = Math.min(t, RUN) / RUN;
    const shift = 200 * run * (0.45 + 0.55 * run);
    eaBackRoll(g, '#1c5a72', shift);
    const k = (t - RUN) / 0.6;
    const going = t < RUN;
    const speed = going ? run : 0;
    pwWake(g, 54, 84, 0, clamp(speed * 1.2, 0, 1), time, 0.8);
    [[16, 66], [10, 90], [30, 44]].forEach(([x, y], i) => {
      const push = clamp(k * 1.6, 0, 1);
      eaEnemy(g, x + (going ? (1 - run) * -10 : 0) - push * 26, y + (y - 74) * push * 0.6, 0.4, time, i, clamp((t - RUN - 0.3) / 0.25, 0, 1));
    });
    eaHero(g, char, 56, 85, 0.62, time, going ? eaTurn(shift, char, 0.62) : false);
    pwSplash(g, 56, 74, 50, k, 1);
  },
  // 날아온 가시를 방울이 대신 맞고 터진다. 조금 뒤 새 방울이 부푼다
  guard(g, time, char) {
    const t = eaLoop(time, 2.6);
    const HIT = 0.9;
    eaBack(g, '#1c5a72');
    eaEnemy(g, 84, 40, 0.5, time, 1, t > HIT ? clamp((t - HIT - 0.12) / 0.25, 0, 1) * (t < 2.3 ? 1 : 0) : 0);
    eaHero(g, char, 40, 88, 0.62, time);
    const up = t < HIT ? 1 : eaPulse(t, 1.75, 0.5);
    pwBubble(g, 40, 70, 27 * easeOutCubic(up), time, up < 1 ? 0.6 + 0.4 * up : 1);
    if (t > 0.35 && t < HIT) {
      // 적의 공격은 언제나 빨강
      const u = (t - 0.35) / (HIT - 0.35);
      const x = lerp(80, 62, u);
      const y = lerp(42, 58, u);
      eaGlow(g, '#ff5a4a', x, y, 11, 0.9);
      g.fillStyle = '#ff4a48';
      g.beginPath();
      g.arc(x, y, 3.6, 0, TAU);
      g.fill();
    }
    pwSplash(g, 40, 70, 46, (t - HIT) / 0.55, 2);
  },
  // 흩어진 적이 소용돌이에 끌려 한곳에 모이고, 물이 솟구친다
  swirl(g, time) {
    const t = eaLoop(time, 2.05);
    eaBack(g, '#1c5a72');
    const pull = easeOutCubic(eaPulse(t, 0.3, 1.1));
    const boom = (t - 1.45) / 0.55;
    if (t < 1.6) pwSwirl(g, 50, 58, 42 * easeOutCubic(eaPulse(t, 0.1, 0.35)), time, 0.95 * clamp((1.6 - t) / 0.2, 0, 1));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.5 + pull * 1.7;
      const d = lerp(41, 11, pull);
      eaEnemy(g, 50 + Math.cos(a) * d, 62 + Math.sin(a) * d * 0.86, 0.4, time, i, clamp((boom - 0.05) / 0.35, 0, 1));
    }
    pwSplash(g, 50, 58, 42, boom, 3);
  },
  // 진주를 하나씩 주울 때마다 목걸이에 꿰이고, 쏘는 화살이 커진다
  pearl(g, time, char) {
    const t = eaLoop(time, 3);
    eaBack(g, '#6a4a5c');
    const n = Math.min(5, Math.floor(t / 0.4));
    const next = clamp((t - n * 0.4) / 0.4, 0, 1);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.94 - 0.22 * i);
      const x = 34 + Math.cos(a) * 25;
      const y = 40 - Math.sin(a) * 21;
      if (i < n) pwPearl(g, x, y, 4.4);
      else if (i === n && t < 2) pwPearl(g, lerp(72, x, easeOutCubic(next)), lerp(88, y, easeOutCubic(next)), 4.4);
    }
    eaEnemy(g, 84, 62, 0.62, time, 1, clamp((t - 2.55) / 0.2, 0, 1));
    eaHero(g, char, 34, 88, 0.6, time);
    const shot = eaPulse(t, 2.1, 0.34);
    if (shot > 0 && shot < 1) pwArrow(g, lerp(44, 80, shot), lerp(68, 58, shot), -0.26, 0.6);
    skStrike(g, 82, 56, 26, t - 2.44, 'light', 2);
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
export function eaHeart(g, x, y, s) {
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
const EA_STILL = Object.freeze({ trail: 1.3, crowd: 3.2, solo: 0.35, chain: 1.12, posts: 0.33, walker: 0.35, popup: 0.98, friend: 0.6, glass: 0.4, greed: 0.7, stand: 2.4, quick: 0.8, spikes: 0.6, roller: 0.92, webs: 0.8, brood: 0.62, surf: 1.72, guard: 0.95, swirl: 1.1, pearl: 1.5 });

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
