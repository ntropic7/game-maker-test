// v0.35 배에 단 장비가 움직이는 모습(규칙 core/voyageParts.js, 배에 실린 모습 voyageGear.js):
//   용머리의 불길 · 신기전 로켓 · 작살 밧줄 · 비격진천뢰 · 북소리 물결 · 방패에 튄 불꽃 · 가시에 부딪친 순간.
// 물보라 · 연기 · 고리 · 폭발은 바다 것(voyageFx.js)을 함께 쓴다. 상태는 읽기만 한다.
import { VOYAGE_SHIPS } from '../core/voyageTable.js';
import { voyDeck } from '../core/voyageHull.js';
import { TAU, clamp, lerp } from '../core/math.js';
import { addFlash, addTrauma, isOnScreen, punchCamera } from './camera.js';
import { glowSprite } from './particles.js';
import { PEN_INK } from './pen.js';
import { vqFireball, vqMyBall } from './voyageBits.js';

const VJ_HOOK = Object.freeze([[-12, 8], [-15, 8], [-31, 6], [-34, 4]]); // 작살이 놓인 자리 [s, f](voyageGear.js VG_AT.harpoon)
const vjAt = { x: 0, y: 0 };

// 신기전 한 발: 오른쪽이 앞. flick = 불꼬리의 일렁임
export function vjRocket(ctx, x, y, a, flick) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = 'rgba(255,120,40,0.85)';
  ctx.beginPath(); ctx.moveTo(-9, -4.4); ctx.quadraticCurveTo(-22 * flick, -3, -36 * flick, 0); ctx.quadraticCurveTo(-22 * flick, 3, -9, 4.4); ctx.fill();
  ctx.fillStyle = '#fff0b0';
  ctx.beginPath(); ctx.moveTo(-9, -2.4); ctx.lineTo(-22 * flick, 0); ctx.lineTo(-9, 2.4); ctx.fill();
  ctx.lineCap = 'round';
  ctx.strokeStyle = PEN_INK; ctx.lineWidth = 6.4;
  ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(12, 0); ctx.stroke();
  ctx.strokeStyle = '#e8d2a0'; ctx.lineWidth = 2.8;
  ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(12, 0); ctx.stroke();
  ctx.strokeStyle = '#e2503a'; ctx.lineWidth = 4.6;
  ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(3, 0); ctx.stroke();
  ctx.fillStyle = '#f4f7fb';
  ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(9, -4.4); ctx.lineTo(9, 4.4); ctx.closePath(); ctx.fill();
  ctx.restore();
}
// 작살과 밧줄. sag = 밧줄이 늘어진 만큼
export function vjHook(ctx, x0, y0, x1, y1, sag) {
  for (const [w, color] of [[6, PEN_INK], [3, '#e6c88a']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag, x1, y1);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
  ctx.beginPath();
  ctx.moveTo(16, 0); ctx.lineTo(-6, -10); ctx.lineTo(-2, 0); ctx.lineTo(-6, 10); ctx.closePath();
  ctx.lineWidth = 5; ctx.strokeStyle = PEN_INK; ctx.stroke();
  ctx.fillStyle = '#f2f6fb'; ctx.fill();
  ctx.restore();
}

export function createVoyageGearFx({ ctx, camera, particles, water }) {
  const { splash, scatter, smoke, ring, blast, boom } = water;
  const fires = []; // 용의 불길 한 덩이씩 { x, y, vx, vy, t, d, s }
  const guards = []; // 방패에 튄 자리
  let clock = 0;
  let emitLeft = 0;
  let beat = 0;

  function reset() {
    fires.length = guards.length = 0;
    clock = emitLeft = beat = 0;
  }

  function handle(event, state) {
    const near = event.x === undefined || isOnScreen(camera, event.x, event.y, 120);
    switch (event.type) {
      case 'voyPart':
        ring(event.x, event.y, 30, 150, 0.6, '#ffe08a', 9);
        particles.burst(event.x, event.y - 20, 26, { kind: 'spark', color: '#ffe08a', speed: 330, life: 0.55, size: 3 });
        addFlash(camera, 0.16, '#fff2cc');
        return true;
      case 'voyCannon':
        blast(event.x + event.dx * 26, event.y - 14 + event.dy * 22, 46, 'fire', 0.34);
        smoke(event.x + event.dx * 24, event.y - 12 + event.dy * 20, 9, 22, { dx: event.dx * 1.6, dy: event.dy * 1.6, life: 1.1, spread: 20 });
        ring(event.x, event.y, 14, 70, 0.32, '#ffe3a8', 7);
        punchCamera(camera, -event.dx, -event.dy, 3.6);
        addTrauma(camera, 0.2);
        return true;
      case 'voyRocket':
        smoke(event.x, event.y, 1, 9, { life: 0.6, spread: 6, lift: 30 });
        return true;
      case 'voyRocketHit':
        if (near) {
          blast(event.x, event.y - 6, event.r * 0.8, 'fire', 0.34);
          particles.burst(event.x, event.y - 6, 5, { kind: 'spark', color: '#ffc46a', speed: 210, life: 0.3, size: 2.4 });
        }
        return true;
      case 'voyThorn':
        ring(event.x, event.y, 18, 120, 0.4, '#f0f5fb', 11);
        scatter(event.x, event.y, 16, 1.1);
        particles.burst(event.x, event.y - 12, 26, { kind: 'spark', color: '#ffffff', speed: 400, life: 0.4, size: 3.2 });
        for (let i = 0; i < 4; i++) splash(event.x + (Math.random() - 0.5) * 60, event.y + (Math.random() - 0.5) * 40, 1, i * 0.03);
        addTrauma(camera, 0.3);
        return true;
      case 'voyHook':
        smoke(event.x, event.y - 14, 2, 10, { life: 0.5 });
        return true;
      case 'voyHooked':
        particles.burst(event.x, event.y - 12, 10, { kind: 'spark', color: '#f4f7fb', speed: 240, life: 0.3, size: 2.6 });
        scatter(event.x, event.y - 8, 4, 0.6);
        return true;
      case 'voyDrum':
        beat = clock;
        return true;
      case 'voyBombs':
        smoke(event.x, event.y - 10, 3, 14, { life: 0.6 });
        return true;
      case 'voyBombHit':
        boom(event.x, event.y, event.r);
        return true;
      case 'voyBlock':
        guards.push({ x: event.x, y: event.y, a: event.a, t: 0 });
        particles.burst(event.x, event.y, 9, { kind: 'spark', color: '#ffe08a', speed: 260, life: 0.3, size: 2.6 });
        return true;
      case 'voyFlame':
        return true;
      default:
        void state;
        return false;
    }
  }

  function update(dt, state) {
    const { voyage, player } = state;
    clock += dt;
    // 불길: 입에서 부채로 뿜는다. 갓 나온 것은 희고 멀어질수록 붉게 부푼다
    if (voyage.flame > 0.15 && dt > 0) {
      const ship = VOYAGE_SHIPS[voyage.stage];
      emitLeft += dt * 62 * voyage.flame;
      voyDeck(vjAt, player.x, player.y, voyage.turn, 0, ship.bow + 14);
      while (emitLeft >= 1) {
        emitLeft -= 1;
        if (fires.length > 90) fires.shift();
        const a = voyage.turn - Math.PI / 2 + (Math.random() + Math.random() - 1) * 0.42;
        const v = 330 + Math.random() * 130;
        fires.push({ x: vjAt.x, y: vjAt.y - 16, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.86 + voyage.vy, t: 0, d: 0.4 + Math.random() * 0.12, s: 0.85 + Math.random() * 0.4, r: Math.random() * TAU });
      }
    } else emitLeft = 0;
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i];
      f.t += dt;
      if (f.t >= f.d) { fires.splice(i, 1); continue; }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      const q = Math.exp(-1.5 * dt);
      f.vx *= q;
      f.vy = (f.vy - voyage.vy) * q + voyage.vy;
    }
    for (let i = guards.length - 1; i >= 0; i--) if ((guards[i].t += dt) > 0.3) guards.splice(i, 1);
    for (const shot of voyage.rockets) if (dt > 0 && Math.random() < dt * 34) smoke(shot.x - Math.cos(shot.a) * 14, shot.y - 8 - Math.sin(shot.a) * 12, 1, 7, { life: 0.5, spread: 4, lift: 8, color: '#e6dcd6' });
  }

  // 배보다 아래(물 위): 북소리의 물결
  function drawUnder(state) {
    const { voyage, player } = state;
    if (!voyage.parts.drum || voyage.drumUntil <= state.t) return;
    const left = clamp((voyage.drumUntil - state.t) / 0.6, 0, 1);
    const ship = VOYAGE_SHIPS[voyage.stage];
    for (let i = 0; i < 2; i++) {
      const k = ((clock - beat) / 0.62 + i * 0.5) % 1;
      const r = ship.half + 14 + k * (74 + 90 * voyage.drumK);
      ctx.globalAlpha = (1 - k) * 0.7 * left;
      ctx.strokeStyle = i ? '#ff8a4a' : '#ffd36a';
      ctx.lineWidth = 7 * (1 - k) + 1.5;
      ctx.beginPath();
      ctx.ellipse(player.x, player.y + 6, r, r * 0.8, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // 배보다 위 · 어둠 위
  function drawOver(state) {
    const { voyage, player } = state;
    // 작살 밧줄
    if (voyage.hook) {
      const { hook } = voyage;
      const [s, f] = VJ_HOOK[voyage.stage];
      voyDeck(vjAt, player.x, player.y, voyage.turn, s, f);
      const x0 = vjAt.x;
      const y0 = vjAt.y - 14;
      const k = clamp(hook.t / 0.16, 0, 1);
      const x1 = lerp(x0, hook.x, k);
      const y1 = lerp(y0, hook.y - 14, k);
      const taut = hook.hit ? 2 * Math.sin(clock * 60) : 12 * (1 - k);
      vjHook(ctx, x0, y0, x1, y1, taut);
    }
    // 용의 불길: 먼저 나온(멀리 간) 것부터
    if (fires.length) {
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.5;
      const warm = glowSprite('#ff8a3a');
      for (let i = 0; i < fires.length; i += 6) { const f = fires[i]; ctx.drawImage(warm, f.x - 70, f.y - 60, 140, 120); }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      for (const f of fires) {
        const k = f.t / f.d;
        const r = (9 + 30 * k ** 0.8) * f.s;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.r + clock * 3);
        ctx.globalAlpha = k > 0.72 ? (1 - k) / 0.28 : 1;
        ctx.drawImage(vqFireball(Math.floor(k * 5)), -r * 1.25, -r * 1.25, r * 2.5, r * 2.5);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    for (const g of guards) {
      const k = g.t / 0.3;
      ctx.globalAlpha = 1 - k;
      for (const [w, color] of [[10 * (1 - k) + 3, 'rgba(214,60,44,0.85)'], [4, '#ffe9b0']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.arc(g.x - Math.cos(g.a) * 40, g.y - Math.sin(g.a) * 40, 40 + 18 * k, g.a - 0.62, g.a + 0.62);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // 날아가는 것: 로켓과 폭탄
  function drawShots(state) {
    const { voyage } = state;
    for (const shot of voyage.rockets) {
      if (!isOnScreen(camera, shot.x, shot.y, 40)) continue;
      vjRocket(ctx, shot.x, shot.y - 8, shot.a, 0.75 + 0.45 * Math.sin(clock * 70 + shot.i * 2));
    }
    const ball = vqMyBall();
    for (const bomb of voyage.bombs) {
      ctx.fillStyle = 'rgba(6,10,24,0.4)';
      ctx.beginPath(); ctx.ellipse(bomb.x, bomb.y + 3, 11, 6, 0, 0, TAU); ctx.fill();
      ctx.save();
      ctx.translate(bomb.x, bomb.y - bomb.z);
      ctx.rotate(clock * 11);
      ctx.drawImage(ball, -21, -21, 42, 42);
      ctx.fillStyle = Math.sin(clock * 50) > 0 ? '#fff2b0' : '#ff9a3a';
      ctx.beginPath(); ctx.arc(11, -9, 4.4, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  function addLights(lighting, state) {
    for (let i = 0; i < fires.length; i += 9) lighting.add(fires[i].x, fires[i].y, 120, 0.8, '#ff9a4a', 0.25);
    for (const shot of state.voyage.rockets) lighting.add(shot.x, shot.y, 46, 0.7);
  }

  return { reset, handle, update, drawUnder, drawOver, drawShots, addLights };
}
