// v0.38 거북에 단 장비가 움직이는 모습(규칙 core/voyageParts.js, 등딱지에 실린 모습 turtleArt.js):
//   거북이 뿜는 불길 · 신기전 로켓 · 천자총통의 포탄 · 비격진천뢰 · 북소리 물결 · 등딱지에서 솟는 철갑 가시.
// 물보라 · 연기 · 고리 · 폭발은 바다 것(voyageFx.js)을 함께 쓴다. 상태는 읽기만 한다.
import { SEA_SHELL } from '../core/voyageTable.js';
import { SHELL_X, SHELL_Y } from '../core/voyageHull.js';
import { TAU, clamp } from '../core/math.js';
import { addTrauma, isOnScreen, punchCamera } from './camera.js';
import { glowSprite } from './particles.js';
import { PEN_INK } from './pen.js';
import { vqFireball, vqMyBall } from './voyageBits.js';

const VJ_THORN = 0.42; // 가시가 솟았다 들어가는 시간
const VJ_SPIKES = 22;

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
// 날아가는 포탄: 불꼬리를 끄는 무쇠 공. a = 가는 쪽
export function vjShell(ctx, x, y, a, k = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.scale(k, k);
  const tail = ctx.createLinearGradient(-70, 0, 0, 0);
  tail.addColorStop(0, 'rgba(255,140,40,0)');
  tail.addColorStop(0.6, 'rgba(255,170,70,0.7)');
  tail.addColorStop(1, 'rgba(255,236,170,0.95)');
  ctx.fillStyle = tail;
  ctx.beginPath();
  ctx.moveTo(-70, 0);
  ctx.quadraticCurveTo(-24, -13, 0, -12);
  ctx.lineTo(0, 12);
  ctx.quadraticCurveTo(-24, 13, -70, 0);
  ctx.fill();
  ctx.drawImage(vqMyBall(), -27, -27, 54, 54);
  ctx.restore();
}

// 등딱지에서 솟은 가시. out = 솟은 만큼(0~1)
export function vjThorns(ctx, out) {
  for (let pass = 0; pass < 2; pass++) {
    ctx.fillStyle = pass ? '#e8eff8' : PEN_INK;
    ctx.beginPath();
    for (let i = 0; i < VJ_SPIKES; i++) {
      const a = (i / VJ_SPIKES) * TAU + 0.1;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const x = SHELL_X + c * SEA_SHELL.rx * 0.98;
      const y = SHELL_Y + s * SEA_SHELL.ry * 0.98;
      const len = (34 + (i % 3) * 7) * out + (pass ? 0 : 4);
      const w = pass ? 5 : 8;
      ctx.moveTo(x - s * w, y + c * w);
      ctx.lineTo(x + c * len, y + s * len * 0.9);
      ctx.lineTo(x + s * w, y - c * w);
      ctx.closePath();
    }
    ctx.fill();
  }
}

export function createVoyageGearFx({ ctx, camera, particles, water, mouth }) {
  const { splash, scatter, smoke, ring, blast, boom } = water;
  const fires = []; // 거북의 불길 한 덩이씩 { x, y, vx, vy, t, d, s }
  const at = { x: 0, y: 0 };
  let clock = 0;
  let emitLeft = 0;
  let beat = 0;
  let thornAt = -9;

  function reset() {
    fires.length = 0;
    clock = emitLeft = beat = 0;
    thornAt = -9;
  }

  function handle(event) {
    const near = event.x === undefined || isOnScreen(camera, event.x, event.y, 120);
    switch (event.type) {
      case 'voyCannon':
        blast(event.x + event.dx * 22, event.y - 8 + event.dy * 18, 46, 'fire', 0.34);
        smoke(event.x + event.dx * 20, event.y - 8 + event.dy * 16, 9, 22, { dx: event.dx * 1.6, dy: event.dy * 1.6, life: 1.1, spread: 20 });
        ring(event.x, event.y, 14, 70, 0.32, '#ffe3a8', 7);
        punchCamera(camera, -event.dx, -event.dy, 2.4);
        addTrauma(camera, 0.12);
        return true;
      case 'voyShellHit':
        if (!near) return true;
        blast(event.x, event.y - 8, 44, 'fire', 0.36);
        scatter(event.x, event.y, 5, 0.8, { cloth: false });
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
        thornAt = clock;
        ring(SHELL_X, SHELL_Y, SEA_SHELL.rx, SEA_SHELL.rx + 46, 0.34, '#eef4fb', 7);
        for (let i = 0; i < 9; i++) { const a = i * 2.4 + clock; particles.burst(SHELL_X + Math.cos(a) * SEA_SHELL.rx * 1.12, SHELL_Y + Math.sin(a) * SEA_SHELL.ry * 1.12, 2, { kind: 'spark', color: '#ffffff', speed: 240, life: 0.26, size: 2.6 }); }
        return true;
      case 'voyDrum':
        beat = clock;
        return true;
      case 'voyBombs':
        smoke(event.x, event.y - 60, 4, 14, { life: 0.6 });
        return true;
      case 'voyBombHit':
        boom(event.x, event.y, event.r);
        return true;
      case 'voyFlame':
        return true;
      default:
        return false;
    }
  }

  function update(dt, state) {
    const { voyage } = state;
    clock += dt;
    // 불길: 거북의 입에서 부채로 뿜는다. 갓 나온 것은 희고 멀어질수록 붉게 부푼다
    if (voyage.flame > 0.15 && voyage.parts.dragon && dt > 0 && state.phase === 'playing') {
      emitLeft += dt * 62 * voyage.flame;
      mouth(at);
      while (emitLeft >= 1) {
        emitLeft -= 1;
        if (fires.length > 90) fires.shift();
        const a = voyage.flameA + (Math.random() + Math.random() - 1) * 0.42;
        const v = 330 + Math.random() * 130;
        fires.push({ x: at.x + Math.cos(a) * 8, y: at.y + Math.sin(a) * 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, d: 0.46 + Math.random() * 0.14, s: 0.85 + Math.random() * 0.4, r: Math.random() * TAU });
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
      f.vy *= q;
    }
    for (const shot of voyage.rockets) if (dt > 0 && Math.random() < dt * 34) smoke(shot.x - Math.cos(shot.a) * 14, shot.y - 8 - Math.sin(shot.a) * 12, 1, 7, { life: 0.5, spread: 4, lift: 8, color: '#e6dcd6' });
    for (const s of voyage.shells) if (dt > 0 && Math.random() < dt * 40) splash(s.x + (Math.random() - 0.5) * 16, s.y + 8, 0.6);
  }

  // 거북보다 아래(물 위): 북소리의 물결
  function drawUnder(state) {
    const { voyage } = state;
    if (!voyage.parts.drum || voyage.drumUntil <= state.t) return;
    const left = clamp((voyage.drumUntil - state.t) / 0.6, 0, 1);
    for (let i = 0; i < 2; i++) {
      const k = ((clock - beat) / 0.62 + i * 0.5) % 1;
      const r = SEA_SHELL.rx + 10 + k * (90 + 90 * voyage.drumK);
      ctx.globalAlpha = (1 - k) * 0.7 * left;
      ctx.strokeStyle = i ? '#ff8a4a' : '#ffd36a';
      ctx.lineWidth = 8 * (1 - k) + 1.5;
      ctx.beginPath();
      ctx.ellipse(SHELL_X, SHELL_Y + 6, r, r * 0.84, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // 등딱지 둘레에서 솟는 무쇠 가시(거북을 그린 다음)
  function drawThorns() {
    const t = (clock - thornAt) / VJ_THORN;
    if (t >= 0 && t < 1) vjThorns(ctx, t < 0.22 ? t / 0.22 : 1 - ((t - 0.22) / 0.78) ** 2);
  }

  // 어둠 위: 거북의 불길. 먼저 나온(멀리 간) 것부터
  function drawOver() {
    if (!fires.length) return;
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

  // 날아가는 것: 포탄 · 로켓 · 폭탄
  function drawShots(state) {
    const { voyage } = state;
    for (const s of voyage.shells) if (isOnScreen(camera, s.x, s.y, 80)) vjShell(ctx, s.x, s.y - 8, Math.atan2(s.vy, s.vx));
    for (const shot of voyage.rockets) {
      if (!isOnScreen(camera, shot.x, shot.y, 40)) continue;
      vjRocket(ctx, shot.x, shot.y - 8, shot.a, 0.75 + 0.45 * Math.sin(clock * 70 + shot.i * 2));
    }
    const ball = vqMyBall();
    for (const bomb of voyage.bombs) {
      if (state.t < bomb.at) continue;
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
    for (const s of state.voyage.shells) lighting.add(s.x, s.y, 110, 0.8, '#ffb860', 0.2);
  }

  return { reset, handle, update, drawUnder, drawThorns, drawOver, drawShots, addLights };
}
