// v0.38 판 위의 바다 적(갯마을). 그림은 seaMobArt.js · shoreMobArt.js, 굽는 창고는 voyageBake.js, 움직임은 core/voyageFoes.js.
//   위에서 본 것(상어 · 바다뱀 · 불가사리 · 날치)은 가는 쪽으로 몸을 돌리고, 앞에서 본 것(게 · 문어 · 해파리 · 복어 · 소라게 · 아귀)은 좌우만 바꾼다.
//   물에 잠긴 밑동은 물결 고리로 덮는다. 떠오르는 것은 물 밑의 그늘과 거품으로 먼저 보인다.
//   불빛에 든 적은 금빛으로 달아오르고 불티가 튄다: 등대 불빛이 적을 태운다는 것이 눈으로 보여야 한다.
//   나를 해치는 것은 빨간 예고를 먼저 그린다(drawTele): 상어의 길 · 복어와 해파리의 고리. 둥근 자리와 띠는 renderer · moveFx.js가 그린다.
import { SEA_HOME, VOYAGE_FOES } from '../core/voyageTable.js';
import { TAU, clamp } from '../core/math.js';
import { addTrauma, isOnScreen } from './camera.js';
import { glowSprite } from './particles.js';
import { PEN_INK } from './pen.js';
import { VX_FOE, vxHitState } from './vfxArt.js';
import { mbDrawCrab, mbDrawJelly, mbDrawOcto } from './shoreMobArt.js';
import { SM_ROD, smAngler, smEel, smHermit, smLure, smPuffer, smShark, smStar } from './seaMobArt.js';
import { nsLurker, nsMarlin, nsNova } from './nightSeaArt.js';
import { yardFrame, yardPeek, yardWarm } from './voyageBake.js';
import { vqLace } from './voyageBits.js';

const sxBox = (x, y, w, h) => Object.freeze({ x, y, w, h });
const sxLand = draw => (g, f, pose) => draw(g, pose, f); // 뭍의 몹 그림은 (붓, 자세, 장) 차례로 받는다
// top = 위에서 본 그림 · hz = 1초에 도는 몸짓 · size = 그리는 크기 · wade = 물결 고리의 반지름 · body = 발밑에서 몸 가운데까지의 높이
const SX_ART = Object.freeze({
  shark: Object.freeze({ draw: smShark, box: sxBox(-46, -60, 92, 122), poses: 2, top: true, hz: 1.5, size: 1, wade: 0, body: 0 }),
  eel: Object.freeze({ draw: smEel, box: sxBox(-36, -64, 72, 146), poses: 2, top: true, hz: 1.7, size: 1, wade: 0, body: 0 }),
  star: Object.freeze({ draw: smStar, box: sxBox(-30, -30, 60, 60), poses: 2, top: true, hz: 0.9, size: 1, wade: 0, body: 0 }),
  puffer: Object.freeze({ draw: smPuffer, box: sxBox(-42, -58, 84, 82), poses: 2, hz: 1.1, size: 1, wade: 17, body: 14 }),
  hermit: Object.freeze({ draw: smHermit, box: sxBox(-64, -86, 142, 104), poses: 2, hz: 1, size: 1.06, wade: 44, body: 34 }),
  angler: Object.freeze({ draw: smAngler, box: sxBox(-80, -100, 146, 130), poses: 2, hz: 0.8, size: 1.14, wade: 56, body: 36 }),
  crab: Object.freeze({ draw: sxLand(mbDrawCrab), box: sxBox(-40, -48, 84, 58), poses: 1, hz: 1.7, size: 1.06, wade: 18, body: 14 }),
  octo: Object.freeze({ draw: sxLand(mbDrawOcto), box: sxBox(-44, -50, 88, 64), poses: 1, hz: 1.1, size: 1.12, wade: 24, body: 20 }),
  // v0.39 단계의 새 적(core/voyageNight.js)
  marlin: Object.freeze({ draw: nsMarlin, box: sxBox(-34, -76, 68, 130), poses: 1, top: true, hz: 2.4, size: 0.96, wade: 0, body: 0 }),
  nova: Object.freeze({ draw: nsNova, box: sxBox(-54, -76, 108, 96), poses: 2, hz: 1, size: 1.04, wade: 20, body: 18 }),
  lurker: Object.freeze({ draw: nsLurker, box: sxBox(-44, -74, 96, 90), poses: 2, hz: 1.3, size: 1.06, wade: 24, body: 16 }),
  jelly: Object.freeze({ draw: sxLand(mbDrawJelly), box: sxBox(-35, -60, 70, 72), poses: 1, hz: 0.54, size: 1.12, wade: 14, body: 24 }),
});
const SX_NIGHT = Object.freeze({ wind: ['marlin'], star: ['nova'], dim: ['lurker'], moon: ['marlin', 'nova', 'lurker'] });
const SX_BRUSH = 1.4;
const SX_POP = 0.26; // 떠오른 순간 몸이 부풀었다 돌아오는 시간

// 한 장(판 · 도감이 함께 쓴다)
export function sxFrame(kind, f = 0, pose = 0) {
  const art = SX_ART[kind];
  const key = `sea|${kind}|${pose}|${f}`;
  const ready = yardPeek(key);
  if (ready) return ready;
  // 아직 굽지 않은 장은 같은 자세의 옆 장으로 때우고, 줄의 맨 앞에 세운다
  for (let d = 1; d <= 4; d++) for (const s of [-d, d]) {
    const other = yardPeek(`sea|${kind}|${pose}|${(f + s + 8) % 8}`);
    if (!other) continue;
    yardWarm(key, art.box, g => art.draw(g, f, pose), SX_BRUSH, true);
    return other;
  }
  return yardFrame(key, art.box, g => art.draw(g, f, pose), SX_BRUSH);
}
// 창고에 넣지 않고 그 자리에 바로 그린다(도감 · 카드)
export function sxPaint(g, kind, f = 0, pose = 0) {
  SX_ART[kind].draw(g, f, pose);
}
export const sxKinds = Object.freeze(Object.keys(SX_ART));
export function sxWarm(kinds = sxKinds) {
  for (const kind of kinds) {
    const art = SX_ART[kind];
    for (let pose = 0; pose < art.poses; pose++) for (const f of [0, 4, 2, 6, 1, 3, 5, 7]) yardWarm(`sea|${kind}|${pose}|${f}`, art.box, g => art.draw(g, f, pose), SX_BRUSH);
  }
}

export function createSeaMobFx({ ctx, camera, particles, sprites, water }) {
  let clock = 0;
  let now = 0; // 판의 시각
  const pops = new WeakMap(); // 적 → 떠오른 때(clock)
  const zaps = []; // 해파리가 번쩍인 자리
  const bites = []; // 등대를 문 자리의 튐

  function reset() {
    clock = 0;
    zaps.length = bites.length = 0;
  }
  const warm = () => sxWarm(['star', 'shark', 'crab', 'jelly', 'eel', 'puffer', 'octo', 'hermit', 'angler']);
  // 이 단계에만 나오는 것
  const warmNight = step => sxWarm(SX_NIGHT[step] || []);
  const seen = (foe, pad = 90) => isOnScreen(camera, foe.x, foe.y, pad);
  const isRising = foe => Boolean(foe.riseAt) && foe.riseAt > now;

  function handle(event, state) {
    const { x, y } = event;
    const near = x === undefined || isOnScreen(camera, x, y, 140);
    switch (event.type) {
      case 'voyRise': {
        const foe = state.enemies.find(e => e.id === event.id);
        if (foe) pops.set(foe, clock);
        if (!near) return true;
        const big = foe ? clamp(foe.radius / 26, 0.45, 1.7) : 0.6;
        water.splash(x, y, big);
        if (big > 0.8) { water.ring(x, y, 14, 60 + 44 * big, 0.5, '#eefafa', 5 + big * 3); addTrauma(camera, 0.1 * big); }
        return true;
      }
      case 'beamCatch':
        if (near && particles.count() < 520) particles.burst(x, y - 8, event.kind === 'moth' ? 2 : 6, { kind: 'spark', color: '#ffd36a', speed: 130, life: 0.32, size: 2.2 });
        return true;
      case 'voyDry': // 등대로 날아오던 먹물이 불빛에 말랐다
        if (!near) return true;
        water.smoke(x, y - 8, 3, 11, { color: '#e6dcef', life: 0.55 });
        particles.burst(x, y - 8, 6, { kind: 'spark', color: '#ffe08a', speed: 150, life: 0.3, size: 2.4 });
        return true;
      case 'voyKnock': {
        const heavy = event.kind === 'hermit' || event.kind === 'angler';
        bites.push({ x, y, t: 0, d: heavy ? 0.42 : 0.26, r: heavy ? 46 : 22 });
        particles.burst(x, y - 10, heavy ? 16 : 5, { kind: 'shard', color: heavy ? '#c9b8a0' : '#e8dcc8', speed: heavy ? 260 : 130, life: 0.45, size: heavy ? 3.4 : 2.2, gravity: 420, spin: 9, additive: false });
        if (heavy) { water.ring(x, y, 20, 96, 0.4, '#ffd0c0', 7); addTrauma(camera, 0.26); }
        return true;
      }
      case 'voyCling':
        particles.burst(x, y - 112, 9, { kind: 'spark', color: '#ff9a6a', speed: 150, life: 0.36, size: 2.4 });
        return true;
      case 'voySharkDash':
        water.splash(x, y, 1);
        return true;
      case 'voySharkBite':
        bites.push({ x, y, t: 0, d: 0.36, r: 36 });
        for (let i = 0; i < 3; i++) water.splash(x + (Math.random() - 0.5) * 44, y + (Math.random() - 0.5) * 30, 1, i * 0.03);
        addTrauma(camera, 0.2);
        return true;
      case 'voyFlinch':
        particles.burst(x, y - 8, event.light ? 14 : 10, { kind: 'star', color: event.light ? '#fff2c0' : '#ffe08a', speed: event.light ? 240 : 190, life: 0.5, size: 3 });
        if (event.light) water.ring(x, y, 10, 62, 0.34, '#fff0b8', 7); // 눈이 부셔 물러난다
        return true;
      case 'voyBurst': {
        if (!near) return true;
        water.blast(x, y - 8, event.r * (event.good ? 0.96 : 1.04), event.good ? 'gold' : 'foe', 0.46);
        water.ring(x, y, 20, event.r * 1.25, 0.4, event.good ? '#ffe6a0' : '#ffb0a0', 8);
        for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + x; water.splash(x + Math.cos(a) * event.r * 0.6, y + Math.sin(a) * event.r * 0.44, 0.85, 0.02 * i); }
        particles.burst(x, y - 10, 12, { kind: 'shard', color: '#ffe0a0', speed: 260, life: 0.5, size: 2.8, gravity: 300, spin: 11, additive: false });
        addTrauma(camera, event.good ? 0.12 : 0.24);
        return true;
      }
      case 'voyZap':
        if (near) zaps.push({ x, y, r: event.r, t: 0, d: 0.3, seed: event.id || 0 });
        return true;
      case 'voyPop':
        if (!near) return true;
        zaps.push({ x, y, r: event.r, t: 0, d: 0.36, seed: x, good: true });
        water.ring(x, y, 12, event.r, 0.36, '#e2c4ff', 5);
        return true;
      case 'voySpit':
        water.smoke(x, y - 18, 3, 9, { color: '#5a3a78', life: 0.5 });
        return true;
      case 'voyInk': // 먹물이 등대에 맞았다
        water.smoke(x, y - 40, 9, 16, { color: '#3a2458', life: 0.8, spread: 40 });
        particles.burst(x, y - 40, 12, { kind: 'dot', color: '#4a2a72', speed: 190, life: 0.6, size: 3.4, gravity: 320, additive: false });
        addTrauma(camera, 0.14);
        return true;
      case 'voySwallow':
        water.splash(x, y, 0.9);
        water.ring(x, y, 8, 52, 0.4, '#ffb0a0', 5);
        return true;
      case 'voyFreed':
        water.ring(x, y, 24, 190, 0.7, '#ffe6a0', 12);
        for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; water.splash(x + Math.cos(a) * 58, y + Math.sin(a) * 42, 1.1, i * 0.02); }
        addTrauma(camera, 0.3);
        return true;
      case 'voyUnmask': { // 함지박이 부서지고 정체가 드러난다
        const foe = state.enemies.find(e => e.id === event.id);
        if (foe) pops.set(foe, clock);
        if (!near) return true;
        water.scatter(x, y, 9, 0.9, { cloth: false });
        water.splash(x, y, 1.3);
        water.ring(x, y, 12, 74, 0.45, event.lit ? '#fff0b8' : '#c8ffb0', 7);
        if (event.lit) particles.burst(x, y - 12, 14, { kind: 'star', color: '#fff2c0', speed: 230, life: 0.5, size: 3 });
        addTrauma(camera, event.lit ? 0.08 : 0.2);
        return true;
      }
      case 'voyPodGo':
        if (near) for (let i = 0; i < 3; i++) water.splash(x + (Math.random() - 0.5) * 50, y + (Math.random() - 0.5) * 40, 1, i * 0.04);
        return true;
      case 'voyPodAim': case 'voyChomp': case 'voyPuff': case 'voySharkAim': case 'voyLatch': case 'voySchool': case 'voySiege': case 'voyLure':
        return true;
      default:
        return false;
    }
  }

  function update(dt, state) {
    clock += dt;
    now = state.t;
    for (const list of [zaps, bites]) for (let i = list.length - 1; i >= 0; i--) if ((list[i].t += dt) >= list[i].d) list.splice(i, 1);
    if (dt <= 0) return;
    // 불빛에 타는 적: 불티가 위로 튄다. 많아도 한 프레임에 여섯
    let room = 6;
    for (const foe of state.enemies) {
      if (room <= 0) break;
      if (foe.dead || isRising(foe)) continue;
      const lit = foe.litUntil > now;
      if (lit && Math.random() < dt * (foe.kind === 'moth' ? 3.4 : 9)) {
        room -= 1;
        const r = foe.radius * 0.8;
        particles.spawn({ kind: 'spark', x: foe.x + (Math.random() - 0.5) * r * 2, y: foe.y - 6 - Math.random() * r, vx: (Math.random() - 0.5) * 40, vy: -70 - Math.random() * 60, size: 1.8 + Math.random() * 1.6, life: 0.34 + Math.random() * 0.2, color: Math.random() < 0.5 ? '#ffc24a' : '#fff0b8' });
      }
      if (foe.burnUntil > now && Math.random() < dt * 14) { room -= 1; particles.spawn({ kind: 'spark', x: foe.x + (Math.random() - 0.5) * foe.radius, y: foe.y - foe.radius * 0.6, vy: -60 - Math.random() * 40, vx: (Math.random() - 0.5) * 30, size: 2.2, life: 0.35, color: '#ffb35c' }); }
      if (foe.kind === 'marlin' && foe.phase === 'dash' && !foe.dive && foe.z < 5 && Math.random() < dt * 12) water.splash(foe.x, foe.y, 0.42); // 뛰어올랐다 떨어지는 자리
      if (foe.kind === 'shark' && foe.phase === 'dash' && Math.random() < dt * 30) water.splash(foe.x - Math.cos(foe.aim) * 26, foe.y - Math.sin(foe.aim) * 22, 0.5);
    }
  }

  // 회오리 · 고래에 떠오른 높이와 도는 각도(mobGait.mobPose와 같은 셈)
  const toss = { up: 0, spin: 0 };
  function lift(foe) {
    toss.up = toss.spin = 0;
    if (foe.tossAt === undefined) return toss;
    const k = (now - foe.tossAt) / foe.tossFor;
    if (k <= 0 || k >= 1) return toss;
    toss.up = foe.tossH * 4 * k * (1 - k);
    toss.spin = ((foe.id || 0) % 2 ? 1 : -1) * k * k * (3 - 2 * k) * (foe.tossH > 26 ? TAU : 0.7 * Math.sin(k * Math.PI));
    return toss;
  }
  // 떠오른 순간의 부풀음(1 = 제 크기)
  function popOf(foe) {
    const at = pops.get(foe);
    const t = at === undefined ? 9 : clock - at;
    return t < SX_POP ? 0.55 + 0.45 * Math.min(1, t / 0.1) + Math.sin(clamp(t / SX_POP, 0, 1) * Math.PI) * 0.2 : 1;
  }
  const put = (frame, light) => {
    const { canvas, box } = frame;
    ctx.drawImage(canvas, box.x, box.y, box.w, box.h);
    if (light <= 0.02) return;
    const before = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = before * Math.min(1, light);
    ctx.drawImage(canvas, box.x, box.y, box.w, box.h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = before;
  };
  // 불빛에 달아오른 정도
  const heatOf = foe => (foe.litUntil > now ? 0.2 + 0.12 * Math.sin(clock * 17 + (foe.id || 0)) : 0);

  // ── 인물 아래 ── 그늘 · 물 밑에서 떠오르는 것 · 물자국
  function drawUnder(state) {
    now = state.t;
    ctx.fillStyle = '#04101f';
    for (const foe of state.enemies) {
      if (foe.dead || foe.bossPart || foe.midboss || !seen(foe, 60)) continue;
      const r = foe.radius * (foe.big ? 0.9 : 1);
      if (isRising(foe)) {
        const left = foe.riseAt - now;
        const k = clamp(1 - left / 1.1, 0, 1);
        ctx.globalAlpha = 0.2 + 0.3 * k;
        ctx.beginPath();
        ctx.ellipse(foe.x + Math.sin(clock * 3 + foe.id) * 3, foe.y, r * (0.7 + 0.7 * k), r * (0.42 + 0.42 * k), 0, 0, TAU);
        ctx.fill();
        // 올라오는 거품
        ctx.globalAlpha = 0.35 + 0.55 * k;
        ctx.strokeStyle = '#eafcff';
        ctx.lineWidth = 1.5;
        const n = foe.kind === 'moth' ? 2 : 5;
        for (let i = 0; i < n; i++) {
          const q = (clock * 1.5 + i / n + (foe.id || 0) * 0.37) % 1;
          const a = i * 2.4 + (foe.id || 0);
          ctx.beginPath();
          ctx.arc(foe.x + Math.cos(a) * r * 0.7 * (1 - q * 0.4), foe.y + Math.sin(a) * r * 0.4 - q * 8, 1.2 + q * r * 0.16, 0, TAU);
          ctx.stroke();
        }
        ctx.fillStyle = '#04101f';
        continue;
      }
      if (foe.phase === 'fake') continue;
      if (foe.kind === 'marlin') { // 뛰어오른 만큼 그늘이 떨어진다
        if (foe.phase === 'wait') continue;
        ctx.save();
        ctx.translate(foe.x + 5 + (foe.z || 0) * 0.2, foe.y + 6 + (foe.z || 0) * 0.3);
        ctx.scale(1, 0.84);
        ctx.rotate(foe.turn);
        ctx.globalAlpha = foe.dive ? 0.42 : 0.3;
        ctx.beginPath();
        ctx.ellipse(0, -6, 8, 42, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
        continue;
      }
      if (foe.z > 4 || foe.phase === 'climb' || foe.phase === 'knock') continue;
      const { up } = lift(foe);
      ctx.globalAlpha = 0.26 * (1 - clamp(up / 160, 0, 0.6));
      ctx.beginPath();
      ctx.ellipse(foe.x + 4, foe.y + 5, r * 1.05, r * 0.62, 0, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 빠른 것의 물자국
    for (const foe of state.enemies) {
      if (foe.dead || (foe.kind !== 'shark' && foe.kind !== 'eel') || foe.grip !== undefined || isRising(foe) || !seen(foe, 60)) continue;
      const dash = foe.phase === 'dash';
      const s = Math.sin(foe.turn);
      const c = -Math.cos(foe.turn);
      for (let i = 1; i <= (dash ? 5 : 3); i++) {
        const w = (dash ? 15 : 9) + i * 3.4;
        ctx.globalAlpha = (dash ? 0.85 : 0.5) * (1 - i / 6.5);
        ctx.drawImage(vqLace(i + Math.floor(clock * 6)), foe.x - s * (22 + i * 17) - w, foe.y - c * (18 + i * 14) - w * 0.7, w * 2, w * 1.4);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ── 몸 ── 그렸으면 true
  function drawEnemy(foe) {
    const art = SX_ART[foe.kind];
    if (!art) return foe.kind === 'claw' || foe.kind === 'arm'; // 보스의 몸은 voyageBossFx.js가 그린다
    if (isRising(foe)) return true;
    if (foe.kind === 'marlin' && (foe.phase === 'wait' || foe.dive)) return true;
    const hit = vxHitState(foe, clock);
    const cold = foe.frozenUntil > now;
    const id = foe.id || 0;
    const light = hit.white * 0.9 + heatOf(foe);
    const big = (foe.big || 1) * art.size * popOf(foe);
    const heavy = foe.radius > 28 ? 0.4 : 0.9;
    const { up, spin } = lift(foe);
    const beat = cold ? 0 : clock * art.hz * (foe.phase === 'dash' ? 2.4 : foe.phase === 'aim' ? 0.4 : 1) + id * 0.37;
    let f = Math.floor((beat - Math.floor(beat)) * 8) % 8;
    let pose = 0;
    let x = foe.x + hit.kx * 9 * hit.push * heavy;
    let y = foe.y + hit.ky * 6 * hit.push * heavy - up;
    let sx = big * (1 + 0.24 * hit.bend * heavy);
    let sy = big * (1 - 0.2 * hit.bend * heavy);
    let tilt = spin;
    if (art.top) {
      // 위에서 본 몸: 바다는 0.8로 눌려 있다
      if (foe.kind === 'shark') {
        if (foe.phase === 'aim') { x += Math.sin(clock * 62) * 1.6; pose = 1; }
        if (foe.phase === 'dash') pose = 1;
      } else if (foe.kind === 'marlin') {
        y -= foe.z || 0;
        const near = 1 + (foe.z || 0) * 0.006; // 뛰어오르면 눈앞으로 다가온다
        sx *= near;
        sy *= near;
      } else if (foe.kind === 'eel') pose = foe.grip !== undefined ? 1 : 0;
      else if (foe.kind === 'star') return drawStar(foe, x, y, sx, sy, light);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sx, sy * (up > 2 ? 1 : 0.84));
      ctx.rotate(foe.turn + tilt);
      ctx.globalAlpha = foe.kind === 'shark' && foe.phase === 'swim' ? 0.9 : 1;
      put(sxFrame(foe.kind, f, pose), light);
      ctx.restore();
      ctx.globalAlpha = 1;
      return true;
    }
    const flip = foe.kind === 'jelly' ? 1 : foe.facing < 0 ? -1 : 1;
    let dip = 0; // 물에 잠긴 깊이
    let wade = art.wade * (foe.big || 1);
    if (foe.kind === 'puffer') {
      if (foe.phase === 'fuse') {
        pose = 1;
        const k = clamp((now - foe.at) / VOYAGE_FOES.puffer.boom.fuse, 0, 1);
        const swell = 0.8 + 0.42 * k + Math.sin(clock * 44) * 0.035 * k;
        sx *= swell;
        sy *= swell;
        wade = 22;
      }
      y += Math.sin(clock * 1.8 + id) * 2;
    } else if (foe.kind === 'nova') {
      if (foe.phase === 'fuse') {
        pose = 1;
        const k = clamp((now - foe.at) / VOYAGE_FOES.nova.boom.fuse, 0, 1);
        const swell = 0.86 + 0.34 * k + Math.sin(clock * 44) * 0.03 * k;
        sx *= swell;
        sy *= swell;
      } else if (foe.calledAt && now - foe.calledAt < 0.6) { // 별을 부를 때 몸이 부푼다
        const k = Math.sin(((now - foe.calledAt) / 0.6) * Math.PI);
        sx *= 1 + 0.16 * k;
        sy *= 1 + 0.2 * k;
      }
      y += Math.sin(clock * 1.8 + id) * 2.4;
    } else if (foe.kind === 'lurker') {
      dip = 4;
      pose = foe.phase === 'snap' ? 1 : foe.snapAt && now - foe.snapAt < 0.26 ? 1 : 0;
      if (foe.phase === 'snap') { // 물러났다가 덥석
        const k = clamp((now - foe.at) / (VOYAGE_FOES.lurker.snap.warn + 0.1), 0, 1);
        const go = k < 0.7 ? -9 * (k / 0.7) : -9 + 40 * ((k - 0.7) / 0.3);
        const d = Math.hypot(foe.biteX - foe.x, foe.biteY - foe.y) || 1;
        x += ((foe.biteX - foe.x) / d) * go;
        y += ((foe.biteY - foe.y) / d) * go;
      } else if (foe.phase === 'daze') x += Math.sin(clock * 46) * 1.8;
    } else if (foe.kind === 'jelly') {
      const pulse = Math.sin(clock * 3.4 + id);
      sx *= 1 + 0.06 * pulse + 0.14 * (foe.warn || 0);
      sy *= 1 - 0.05 * pulse + 0.05 * (foe.warn || 0);
      y += pulse * 2.4;
      f = Math.floor((((now * 3.4 + id) / TAU) % 1) * 8) % 8;
    } else if (foe.kind === 'crab') {
      if (foe.phase === 'swim') dip = 9;
      else {
        wade = 0;
        if (foe.phase === 'knock') { // 두드린다: 몸을 뒤로 젖혔다가 박는다
          const k = clamp(1 - (foe.knockAt - now) / 0.24, 0, 1);
          const go = Math.sin(k * Math.PI);
          x += Math.sign(SEA_HOME.x - foe.x) * go * 6;
          y -= go * 3;
          tilt += Math.sign(SEA_HOME.x - foe.x) * go * 0.22;
        }
      }
    } else if (foe.kind === 'octo') {
      dip = 5;
      if (foe.phase === 'aim') {
        const k = clamp((now - foe.at) / VOYAGE_FOES.octo.spit.aim, 0, 1);
        sx *= 1 + 0.24 * k;
        sy *= 1 + 0.2 * k;
        x += Math.sin(clock * 50) * 1.4 * k;
      }
    } else if (foe.kind === 'hermit') {
      dip = 6;
      if (foe.phase === 'ram') {
        pose = foe.push < 0.72 ? 1 : 0;
        tilt += flip * (foe.push < 0.62 ? -0.16 * (foe.push / 0.62) : 0.2 * Math.sin(((foe.push - 0.62) / 0.38) * Math.PI));
      }
    } else if (foe.kind === 'angler') {
      dip = 8;
      const snap = foe.phase === 'bite' ? now - foe.at < 0.86 : foe.snapAt && now - foe.snapAt < 0.3 || foe.gulpAt && now - foe.gulpAt < 0.35;
      pose = snap ? 1 : 0;
      if (foe.phase === 'bite') { // 물러났다가 덥석
        const k = clamp((now - foe.at) / 0.86, 0, 1);
        const go = k < 0.7 ? -12 * (k / 0.7) : -12 + 44 * ((k - 0.7) / 0.3);
        const d = Math.hypot(foe.biteX - foe.x, foe.biteY - foe.y) || 1;
        x += ((foe.biteX - foe.x) / d) * go;
        y += ((foe.biteY - foe.y) / d) * go;
        tilt += flip * -0.08 * Math.sin(k * 3);
      }
      drawRod(foe, x, y + dip, flip, big);
    }
    const sway = cold ? 0 : Math.sin(clock * 1.7 + id) * 0.03;
    ctx.save();
    if (dip && up < 2) { // 물 아래는 보이지 않는다
      ctx.beginPath();
      ctx.rect(x - 160, y - 230, 320, 230 + wade * 0.34);
      ctx.clip();
    }
    ctx.translate(x, y + dip);
    ctx.rotate(tilt + sway);
    ctx.scale(sx * flip, sy);
    put(sxFrame(foe.kind, f, pose), light);
    ctx.restore();
    if (wade && up < 2) water.wadeRing(x, y + 1, wade, 0.9);
    return true;
  }
  // 불가사리: 빙글 돌며 헤엄쳐 와서 등대를 타고 올라 유리에 붙는다
  function drawStar(foe, x, y, sx, sy, light) {
    const id = foe.id || 0;
    const up = (foe.z || 0) * 1.17;
    const beat = clock * 0.9 + id * 0.3;
    const f = Math.floor((beat - Math.floor(beat)) * 8) % 8;
    const cling = foe.phase === 'cling';
    if (cling) { x += Math.sin(clock * 30 + id) * 0.8; const q = 1.16 + 0.07 * Math.sin(clock * 5 + id); sx *= q; sy *= q; }
    ctx.save();
    ctx.translate(x, y - up);
    ctx.scale(sx, sy * (foe.phase === 'swim' ? 0.84 : 1));
    ctx.rotate(foe.phase === 'swim' ? clock * 1.5 * (id % 2 ? 1 : -1) + id : (foe.side || 1) * 0.2 + Math.sin(clock * 3 + id) * 0.08);
    put(sxFrame('star', f, 0), light + (cling ? 0.1 : 0));
    ctx.restore();
    return true;
  }
  // 아귀의 낚싯대와 가짜 등불
  function drawRod(foe, x, y, flip, big) {
    if (foe.lureX === undefined) return;
    const bx = x + flip * SM_ROD[0] * big;
    const by = y + SM_ROD[1] * big;
    const lx = foe.lureX + Math.sin(clock * 1.3 + foe.id) * 5;
    const ly = foe.lureY - 34 + Math.sin(clock * 2.1 + foe.id) * 3;
    for (const [w, color] of [[7, PEN_INK], [3.8, '#7d62a8'], [1.4, '#c9b0f0']]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo((bx * 0.7 + lx * 0.3), Math.min(by, ly) - 38, lx, ly - 11);
      ctx.stroke();
    }
    const frame = yardFrame('sea|lure', { x: -34, y: -34, w: 68, h: 68 }, smLure);
    ctx.drawImage(frame.canvas, lx - 34, ly - 34, 68, 68);
  }

  // ── 작은 물고기 ── 위에서 본 몸을 가는 쪽으로 돌린다
  const look = { turn: 0, variant: 0, white: false, alpha: 1, flip: false, scale: 1 };
  function drawFish(fish, t, fade = 1) {
    now = t;
    if (isRising(fish)) return;
    const hit = vxHitState(fish, clock);
    const id = fish.id || 0;
    const { up, spin } = lift(fish);
    const s = popOf(fish) * (fish.elite ? 1.6 : 1);
    look.turn = (clock * (fish.grip !== undefined ? 4 : 2.2) + id * 0.37) % 1;
    look.white = false;
    look.alpha = fade * 0.97;
    ctx.save();
    ctx.translate(fish.x + hit.kx * 11 * hit.push, fish.y + hit.ky * 8 * hit.push - up);
    ctx.scale(s * (1 + 0.12 * hit.bend), s * (0.84 - 0.12 * hit.bend));
    ctx.rotate((fish.turn || 0) - Math.PI / 2 + spin + Math.sin(clock * 3 + id * 1.7) * 0.08);
    sprites.draw(ctx, 'fish', 0, 0, look);
    const white = Math.max(hit.white, fish.litUntil > now ? 0.2 + 0.14 * Math.sin(clock * 19 + id) : 0);
    if (white > 0.01) {
      look.white = true;
      look.alpha = white * fade;
      sprites.draw(ctx, 'fish', 0, 0, look);
    }
    ctx.restore();
  }

  // ── 어둠 위 ── 불빛에 타는 몸의 빛 · 번쩍인 해파리 · 등대를 문 자리
  function drawOver(state) {
    now = state.t;
    ctx.globalCompositeOperation = 'screen';
    const hot = glowSprite('#ffa838');
    let room = 34;
    for (const foe of state.enemies) {
      if (foe.dead || !(foe.litUntil > now) || isRising(foe) || room <= 0 || !seen(foe, 20)) continue;
      room -= 1;
      const r = foe.radius * (foe.kind === 'moth' ? 1.5 : 1.9);
      const { body = 0 } = SX_ART[foe.kind] || {};
      ctx.globalAlpha = 0.42 + 0.16 * Math.sin(clock * 13 + (foe.id || 0) * 2);
      ctx.drawImage(hot, foe.x - r, foe.y - body * (foe.big || 1) - (foe.z || 0) * 1.17 - r, r * 2, r * 2);
    }
    // 등대 불길로 뛰어드는 물고기(flare.js)
    for (const foe of state.enemies) {
      if (!foe.flare || foe.dead) continue;
      const dx = foe.flare.x - foe.x;
      const dy = foe.flare.y - foe.y;
      const d = Math.hypot(dx, dy) || 1;
      for (let k = 4; k >= 0; k--) { const q = 27 - k * 4; ctx.globalAlpha = 0.72 - k * 0.13; ctx.drawImage(hot, foe.x - (dx / d) * k * 9 - q / 2, foe.y - (dy / d) * k * 9 - q / 2, q, q); }
    }
    // 아귀의 등불: 어둠 속에서 사람이 켠 불처럼 보인다
    for (const foe of state.enemies) {
      if (foe.kind !== 'angler' || foe.dead || foe.lureX === undefined || isRising(foe)) continue;
      const r = 40 + 6 * Math.sin(clock * 4);
      ctx.globalAlpha = 0.75;
      ctx.drawImage(glowSprite('#ffb84a'), foe.lureX - r, foe.lureY - 34 - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    for (const z of zaps) drawZap(z);
    for (const b of bites) {
      const k = b.t / b.d;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = '#fff2dc';
      ctx.lineWidth = 3.4 * (1 - k) + 0.8;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + b.x; const r0 = b.r * (0.24 + 0.5 * k); const r1 = b.r * (0.5 + 0.6 * k); ctx.moveTo(b.x + Math.cos(a) * r0, b.y - 8 + Math.sin(a) * r0 * 0.8); ctx.lineTo(b.x + Math.cos(a) * r1, b.y - 8 + Math.sin(a) * r1 * 0.8); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // 해파리의 번쩍임: 몸에서 뻗는 들쭉날쭉한 번개. good = 내가 터뜨린 것(보랏빛), 아니면 빨간 기운
  function drawZap(z) {
    const k = z.t / z.d;
    const flick = Math.floor(z.t * 34);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const [w, color] of [[7, z.good ? 'rgba(168,96,255,0.5)' : 'rgba(255,60,70,0.5)'], [2.4, '#fff6ff']]) {
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = color;
      ctx.lineWidth = w * (1 - k * 0.5);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + z.seed;
        ctx.moveTo(z.x, z.y - 14);
        for (let j = 1; j <= 4; j++) {
          const r = z.r * (j / 4) * (0.7 + 0.3 * Math.min(1, k * 3));
          const off = Math.sin((i * 7 + j * 13 + flick * 5) * 1.7) * 0.34;
          ctx.lineTo(z.x + Math.cos(a + off) * r, z.y - 14 * (1 - j / 4) + Math.sin(a + off) * r * 0.9);
        }
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // ── 빨간 예고 ── 맨 위
  function dangerRing(x, y, r, k, hot) {
    ctx.fillStyle = VX_FOE.area;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = hot ? VX_FOE.fillHot : VX_FOE.fill;
    ctx.beginPath(); ctx.arc(x, y, r * clamp(k, 0, 1), 0, TAU); ctx.fill();
    ctx.strokeStyle = VX_FOE.ink;
    ctx.lineWidth = 6.4;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = hot ? VX_FOE.hot : VX_FOE.line;
    ctx.lineWidth = hot ? 4 : 2.8;
    ctx.stroke();
  }
  function drawTele(state, blinkOn) {
    now = state.t;
    for (const foe of state.enemies) {
      if (foe.dead) continue;
      if (foe.kind === 'jelly' && foe.warn > 0) {
        if (seen(foe, 80)) dangerRing(foe.x, foe.y, VOYAGE_FOES.jelly.zap.r, foe.warn, foe.warn > 0.7 && blinkOn);
      } else if ((foe.kind === 'puffer' || foe.kind === 'nova') && foe.phase === 'fuse') {
        const { boom } = VOYAGE_FOES[foe.kind];
        const k = (now - foe.at) / boom.fuse;
        dangerRing(foe.x, foe.y, boom.r, k, k > 0.55 && blinkOn);
      } else if (foe.kind === 'shark' && foe.phase === 'aim') {
        const k = clamp((now - foe.at) / (foe.aimFor || 1), 0, 1);
        const hot = k > 0.7 && blinkOn;
        const half = foe.radius + 3;
        ctx.save();
        ctx.translate(foe.x, foe.y);
        ctx.rotate(foe.aim);
        ctx.fillStyle = VX_FOE.area;
        ctx.fillRect(0, -half, foe.len, half * 2);
        ctx.fillStyle = hot ? VX_FOE.fillHot : VX_FOE.fill;
        ctx.fillRect(0, -half, foe.len * k, half * 2);
        ctx.strokeStyle = VX_FOE.ink;
        ctx.lineWidth = 6;
        ctx.strokeRect(0, -half, foe.len, half * 2);
        ctx.strokeStyle = hot ? VX_FOE.hot : VX_FOE.line;
        ctx.lineWidth = 2.8;
        ctx.strokeRect(0, -half, foe.len, half * 2);
        // 가는 쪽을 가리키는 꺾쇠
        ctx.strokeStyle = VX_FOE.arrow;
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        for (let u = ((clock * 150) % 46) + 20; u < foe.len - 14; u += 46) { ctx.beginPath(); ctx.moveTo(u - 8, -half * 0.55); ctx.lineTo(u + 4, 0); ctx.lineTo(u - 8, half * 0.55); ctx.stroke(); }
        ctx.restore();
      }
    }
  }

  function addLights(lighting, state) {
    let room = 26;
    for (const foe of state.enemies) {
      if (foe.dead || foe.bossPart || foe.midboss || !seen(foe, 60)) continue;
      const lit = foe.litUntil > now;
      if (foe.kind === 'moth') {
        if (room-- > 0) lighting.add(foe.x, foe.y, lit ? 40 : 34, lit ? 0.7 : 0.42);
      } else if (foe.kind === 'jelly') lighting.add(foe.x, foe.y - 16, 72 + 40 * (foe.warn || 0), 0.9, '#d2a0ff', 0.24);
      else if (foe.kind === 'nova') lighting.add(foe.x, foe.y - 18, 110, 0.95, '#c9a0ff', 0.3);
      else if (foe.kind === 'lurker') {
        if (foe.phase === 'fake') lighting.add(foe.x, foe.y - 14, 60, 0.9, '#b6ff8a', 0.22);
        else lighting.add(foe.x + (foe.facing < 0 ? -20 : 20), foe.y - 46, 70, 0.9, '#a8ff8a', 0.24);
      } else if (foe.kind === 'angler') {
        lighting.add(foe.x, foe.y - 34, 104, 0.6, '#c0a0ff', 0.1);
        if (foe.lureX !== undefined) lighting.add(foe.lureX, foe.lureY - 34, 96, 1, '#ffc46a', 0.36);
      } else lighting.add(foe.x, foe.y - 14 - (foe.z || 0), foe.radius * 2.4 + 22, lit ? 0.85 : 0.58, lit ? '#ffc060' : '#a8c4ff', lit ? 0.22 : 0.08);
    }
    for (const z of zaps) lighting.add(z.x, z.y, z.r * 1.4, 1 - z.t / z.d, z.good ? '#c08aff' : '#ff8a8a', 0.3 * (1 - z.t / z.d));
  }

  return { reset, handle, update, drawUnder, drawEnemy, drawFish, drawOver, drawTele, addLights, warm, warmNight };
}
