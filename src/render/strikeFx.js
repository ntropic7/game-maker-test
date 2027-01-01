// v0.31 한 방의 무게(오너 테스트 #10 "공격들이 하나도 타격감 있는 이펙트가 없다").
// 어떤 무기든 "쾅" 하고 때리는 순간은 여기 한 군데서 그린다: 흰 섬광(두 프레임) → 바깥으로 뻗는 빛살 → 충격 고리 하나 → 땅에 남는 자국.
// 전부 0.35초 안에 끝난다. 큰 것은 한꺼번에 넷까지만 온전히 그리고, 그 뒤는 섬광과 빛살만 남긴다(화면이 이펙트로 덮이지 않게).
// 화면은 때린 쪽으로 3~4px만 밀린다. 온 화면을 멈추는 정지 프레임은 쓰지 않는다(오너: 이동이 뻑뻑하다).
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { liCanvas, liDisc, liRgba, liRing, liTail } from './lightArt.js';
import { penHash } from './pen.js';
import { vxPalette } from './vfxArt.js';
import { addTrauma, isOnScreen, punchCamera } from './camera.js';

const SK_MAX = 14;
const SK_FULL = 4; // 온전히 그리는 큰 한 방의 수
const SK_LIFE = 0.34;
const SK_MARK = 0.75; // 땅에 남는 자국
const SK_AGAIN = 0.4; // 이 안에 같은 자리에서 또 터지면 잇단 한 방

const skSprites = new Map();
function skBake(key, side, draw) {
  let canvas = skSprites.get(key);
  if (!canvas) {
    canvas = liCanvas(side, side);
    const g = canvas.getContext('2d');
    g.translate(side / 2, side / 2);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    draw(g, side / 2);
    skSprites.set(key, canvas);
  }
  return canvas;
}
// 하얀 섬광(반지름 1 = 78px)
const skFlash = color => skBake(`flash|${color}`, 176, g => {
  const P = vxPalette(color);
  liDisc(g, 0, 0, 88, [[0, '#ffffff'], [0.46, '#ffffff'], [0.68, liRgba(P[4], 0.86)], [0.84, liRgba(P[3], 0.34)], [1, liRgba(P[2], 0)]]);
});
// 바깥으로 튀어 나가는 빛살 아홉 개(길고 가늘게, 길이가 저마다 다르다)
const skRays = (color, seed) => skBake(`rays|${color}|${seed}`, 280, g => {
  const P = vxPalette(color);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + (penHash(i, 61 + seed) - 0.5) * 0.5;
    const len = 30 + penHash(i, 65 + seed) * 58;
    g.save();
    g.rotate(a);
    g.translate(50 + len, 0);
    liTail(g, len, 3.4 + penHash(i, 67 + seed) * 2.2, P[4], P[2]);
    liTail(g, len * 0.7, 1.8 + penHash(i, 67 + seed), '#ffffff', P[4]);
    g.restore();
  }
});
// 땅이 갈라진 자국: 가운데가 눌리고 금이 여섯 갈래로 뻗는다(먹선이 아니라 옅은 그늘)
const skCrack = seed => skBake(`crack|${seed}`, 220, g => {
  liDisc(g, 0, 0, 74, [[0, 'rgba(10,12,22,0.5)'], [0.55, 'rgba(10,12,22,0.3)'], [1, 'rgba(10,12,22,0)']]);
  for (let i = 0; i < 7; i++) {
    let a = (i / 7) * TAU + (penHash(i, 31 + seed) - 0.5) * 0.7;
    let x = Math.cos(a) * 16;
    let y = Math.sin(a) * 16;
    const far = 62 + penHash(i, 33 + seed) * 40;
    const n = 4;
    for (let j = 1; j <= n; j++) {
      a += (penHash(i * 7 + j, 35 + seed) - 0.5) * 0.9;
      const nx = x + Math.cos(a) * (far / n);
      const ny = y + Math.sin(a) * (far / n);
      g.strokeStyle = 'rgba(8,9,18,0.62)';
      g.lineWidth = 5.4 * (1 - (j - 0.5) / (n + 0.4));
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(nx, ny);
      g.stroke();
      x = nx;
      y = ny;
    }
  }
});

// 한 색의 섬광과 빛살을 미리 굽는다(한 번에 하나). 남은 일이 있으면 true
export function skWarm(color) {
  if (!skSprites.has(`flash|${color}`)) { skFlash(color); return true; }
  for (let seed = 0; seed < 3; seed++) if (!skSprites.has(`rays|${color}|${seed}`)) { skRays(color, seed); return true; }
  return false;
}
// 상태 없이 그리는 한 방(카드 속 그림이 쓴다). t = 때린 뒤 흐른 초
export function skStrike(g, x, y, r, t, color = 'light', turn = 0.4) {
  if (t < 0 || t >= SK_LIFE) return;
  const was = g.globalAlpha;
  const f = 1 - t / 0.085;
  if (f > 0) {
    const s = r * 2.2;
    g.globalAlpha = was * Math.min(1, f * 1.5);
    g.drawImage(skFlash(color), x - s / 2, y - s / 2, s, s);
  }
  const k = t / SK_LIFE;
  if (t < 0.2) {
    const s = r * 2.9 * (0.56 + 0.5 * easeOutCubic(t / 0.2));
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.globalAlpha = was * (1 - (t / 0.2) ** 2);
    g.drawImage(skRays(color, 0), -s / 2, -s / 2, s, s);
    g.restore();
  }
  g.globalAlpha = was;
  liRing(g, x, y, r * (0.52 + 0.62 * easeOutCubic(k)), r * 0.2 * (1 - k) + 1, vxPalette(color), clamp((1 - k) * 1.15, 0, 1) * 0.95);
}

export function createStrikeFx({ ctx, camera, particles }) {
  let list = []; // { x, y, r, color, t, seed, full, a, ground }
  let water = false; // v0.35 물 위에서는 땅이 갈라지지 않고 흙먼지도 일지 않는다

  // 한 방. r = 닿는 반지름, power = 1이 보통(섬광 · 흔들림의 세기), a = 때린 방향(있으면 화면이 그쪽으로 밀린다)
  function strike(x, y, r, color = 'light', { power = 1, a = null, ground = true, dust = 6, rays = true, delay = 0 } = {}) {
    if (!isOnScreen(camera, x, y, r + 40)) return;
    if (list.length >= SK_MAX) list.shift();
    let busy = 0;
    for (const it of list) if (it.full && it.t < 0.2) busy++;
    const full = busy < SK_FULL;
    // 방금 번쩍인 자리에서 또 터지면 섬광은 옅게: 쉬지 않고 때리는 무기가 보스를 하얀 덩어리로 덮었다(v0.40)
    const again = list.some(it => it.t < SK_AGAIN && Math.hypot(it.x - x, it.y - y) < Math.max(r, it.r) * 0.8);
    list.push({ x, y, r, color, t: -delay, seed: Math.floor(Math.random() * 3), full, turn: Math.random() * TAU, ground: ground && full && !water, rays, power, dust: full && !water ? dust : 0, a, hit: false, flash: again ? 0.38 : 1 });
    if (!delay) land(list[list.length - 1]);
  }
  function land(it) {
    it.hit = true;
    if (it.full) {
      if (it.a !== null) punchCamera(camera, Math.cos(it.a), Math.sin(it.a), 1.8 + it.power * 1.5);
      if (it.power >= 1) addTrauma(camera, 0.05 * it.power);
    }
    for (let i = 0; i < it.dust; i++) {
      const a = it.turn + (i / it.dust) * TAU;
      particles.spawn({ kind: 'smoke', x: it.x + Math.cos(a) * it.r * 0.6, y: it.y + Math.sin(a) * it.r * 0.46, vx: Math.cos(a) * it.r * 2.3, vy: Math.sin(a) * it.r * 1.6 - 14, drag: 5, size: it.r * 0.1, endSize: it.r * 0.26, life: 0.4 + Math.random() * 0.14, color: 'rgba(186,176,160,0.42)', additive: false });
    }
  }
  function update(dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i];
      it.t += dt;
      if (!it.hit && it.t >= 0) land(it);
      if (it.t >= (it.ground ? SK_MARK : SK_LIFE)) list.splice(i, 1);
    }
  }
  // 땅에 남는 자국(인물 아래)
  function drawUnder() {
    for (const it of list) {
      if (!it.ground || it.t < 0) continue;
      const k = it.t / SK_MARK;
      const s = it.r * 2.1 * (0.86 + 0.14 * easeOutCubic(Math.min(1, it.t / 0.08)));
      ctx.globalAlpha = Math.min(1, (1 - k) * 1.8) * 0.9;
      ctx.drawImage(skCrack(it.seed), it.x - s / 2, it.y - s * 0.4, s, s * 0.8);
    }
    ctx.globalAlpha = 1;
  }
  function draw() {
    for (const it of list) {
      if (it.t < 0 || it.t >= SK_LIFE) continue;
      const k = it.t / SK_LIFE;
      const { x, y, r, color } = it;
      // 섬광: 두 프레임 꽉 찼다가 바로 꺼진다
      const f = 1 - it.t / 0.085;
      if (f > 0) {
        const s = r * 2.2 * (0.74 + 0.36 * Math.min(1, it.t / 0.04));
        ctx.globalAlpha = Math.min(1, f * 1.5) * Math.min(1, 0.7 + it.power * 0.2) * it.flash;
        ctx.drawImage(skFlash(color), x - s / 2, y - s / 2, s, s);
      }
      const e = easeOutCubic(Math.min(1, it.t / 0.2));
      if (it.rays && it.t < 0.2) {
        const s = r * 2.9 * (0.56 + 0.5 * e);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(it.turn);
        ctx.globalAlpha = 1 - (it.t / 0.2) ** 2;
        ctx.drawImage(skRays(color, it.seed), -s / 2, -s / 2, s, s);
        ctx.restore();
      }
      if (it.full) {
        ctx.globalAlpha = 1;
        liRing(ctx, x, y, r * (0.52 + 0.62 * easeOutCubic(k)), r * 0.2 * (1 - k) + 1, vxPalette(color), clamp((1 - k) * 1.15, 0, 1) * 0.95);
      }
    }
    ctx.globalAlpha = 1;
  }
  function addLights(lighting) {
    let used = 0;
    for (const it of list) {
      if (it.t < 0 || it.t > 0.2 || used >= 5) continue;
      const k = 1 - it.t / 0.2;
      lighting.add(it.x, it.y, it.r * 1.9, 0.9 * k, vxPalette(it.color)[2], 0.22 * k);
      used++;
    }
  }
  return { strike, update, drawUnder, draw, addLights, reset: () => { list = []; }, onWater: on => { water = on; } };
}
