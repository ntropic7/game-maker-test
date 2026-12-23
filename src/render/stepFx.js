// v0.27 스테이지 단계의 규칙을 그린다(움직임은 core/stepRules.js): 돌풍 · 별똥별 · 꺼져 가는 등대.
// 규칙은 글로 설명하기 전에 보여야 한다: 바람은 부는 쪽으로 잎과 바람결이 흐르고, 별은 떨어질 자리(빨간 원)로 내려오고, 등대는 정말로 어두워진다.
// 인터페이스(renderer.js): reset · handle(event, state) → 이 모듈만 쓰는 사건이면 true · update(dt, state) · tint(state, out) · beaconK(state)
//   · addLights(lighting, state) · drawWorld(state)(조명 위). 상태는 읽기만 한다.
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';
import { windNow } from '../core/stepRules.js';
import { stepInfo } from '../core/difficulty.js';
import { eaGlow } from './emberArt.js';

const SF_STREAKS = 30;
const SF_LEAVES = 26;
const SF_LEAF = Object.freeze(['#e9a64e', '#b9cf6a', '#d9824a', '#8fbf72']);
const SF_FALL = 0.95; // 별이 보이기 시작해 땅에 닿기까지(초)
// 단계마다 밤 색이 다르다(어둠 막에 섞는 색 · 세기)
const SF_TINT = Object.freeze({
  wind: Object.freeze({ r: 8, g: 24, b: 26, k: 0.55, dark: 0 }),
  star: Object.freeze({ r: 14, g: 10, b: 46, k: 0.6, dark: 0.02 }),
  dim: Object.freeze({ r: 14, g: 9, b: 12, k: 0.55, dark: 0 }),
});

export function createStepFx({ ctx, camera, particles }) {
  let clock = 0;
  let wind = 0; // 보이는 바람 세기 0~1(예고 0.25)
  let dirX = 1;
  let dirY = 0;
  let warnT = 0; // 예고 화살(남은 초)
  let warnMax = 1;
  let glow = 1; // 등대 밝기(꺼져 가는 밤) 0~1
  const streaks = Array.from({ length: SF_STREAKS }, () => sfStreak());
  const leaves = Array.from({ length: SF_LEAVES }, (_, i) => ({ u: Math.random() - 0.5, v: Math.random() - 0.5, spin: Math.random() * TAU, rate: 3 + Math.random() * 5, speed: 0.7 + Math.random() * 0.6, size: 4 + Math.random() * 3.5, color: SF_LEAF[i % SF_LEAF.length] }));
  let scars = []; // 별이 떨어진 자리의 남은 빛

  function sfStreak() {
    return { u: Math.random() - 0.5, v: Math.random() - 0.5, speed: 0.75 + Math.random() * 0.7, len: 70 + Math.random() * 110, wave: Math.random() * TAU, thick: 1.1 + Math.random() * 1.5 };
  }
  function reset() {
    wind = 0;
    warnT = 0;
    glow = 1;
    scars = [];
  }

  function handle(event) {
    switch (event.type) {
      case 'windWarn':
        dirX = event.dx;
        dirY = event.dy;
        warnT = warnMax = event.dur;
        return true;
      case 'windStart':
        dirX = event.dx;
        dirY = event.dy;
        addTrauma(camera, 0.14);
        return true;
      case 'windEnd':
      case 'starFall':
        return true;
      case 'starHit':
        scars.push({ x: event.x, y: event.y, r: event.r, t: 0 });
        if (scars.length > 10) scars.shift();
        if (isOnScreen(camera, event.x, event.y, 80)) {
          addTrauma(camera, 0.16);
          addFlash(camera, 0.1, '#e8dcff');
          particles.spawn({ kind: 'ring', x: event.x, y: event.y, size: event.r * 0.3, endSize: event.r * 1.35, life: 0.45, color: '#e6dcff', width: 5 });
          particles.burst(event.x, event.y - 4, 16, { kind: 'spark', speed: 330, life: 0.42, size: 3, color: '#fff2c8' });
          particles.burst(event.x, event.y - 4, 9, { speed: 120, life: 0.9, size: 3.4, color: '#cdbcff', gravity: -50 });
        }
        return true;
      default:
        return false;
    }
  }

  function update(dt, state) {
    clock += dt;
    if (warnT > 0) warnT -= dt;
    const now = state ? windNow(state) : null;
    const want = now ? (now.warn ? 0.28 : 0.35 + 0.65 * now.k) : 0;
    wind += (want - wind) * (1 - Math.exp(-(want > wind ? 6 : 2.6) * dt));
    if (now) {
      dirX = now.dx;
      dirY = now.dy;
    }
    if (wind > 0.02) {
      const w = camera.viewW * 1.25;
      const h = camera.viewH * 1.25;
      const go = 620 * dt * (0.35 + 0.65 * wind);
      for (const s of streaks) sfMove(s, (dirX * go * s.speed) / w, (dirY * go * s.speed) / h);
      for (const f of leaves) {
        sfMove(f, (dirX * go * 0.62 * f.speed) / w, (dirY * go * 0.62 * f.speed + Math.sin(clock * 3 + f.spin) * 26 * dt) / h);
        f.spin += f.rate * dt * (0.4 + wind);
      }
    }
    for (let i = scars.length - 1; i >= 0; i--) {
      scars[i].t += dt;
      if (scars[i].t > 1.8) scars.splice(i, 1);
    }
    if (state && stepInfo(state).id === 'dim') {
      const k = clamp(state.lighthouse.hp / state.lighthouse.maxHp, 0, 1);
      glow += (k - glow) * Math.min(1, dt * 3);
    } else glow = 1;
  }
  function sfMove(o, du, dv) {
    o.u += du;
    o.v += dv;
    if (o.u > 0.5) o.u -= 1;
    else if (o.u < -0.5) o.u += 1;
    if (o.v > 0.5) o.v -= 1;
    else if (o.v < -0.5) o.v += 1;
  }

  // 어둠 막의 색과 진하기: out { r, g, b, dark }를 고친다
  function tint(state, out) {
    const id = stepInfo(state).id;
    const look = SF_TINT[id];
    if (!look) return;
    out.r = lerp(out.r, look.r, look.k);
    out.g = lerp(out.g, look.g, look.k);
    out.b = lerp(out.b, look.b, look.k);
    out.dark += look.dark;
    if (id === 'dim') out.dark += 0.105 * (1 - glow);
  }
  // 등대 빛 세기 배율(꺼져 가는 밤: 남은 불빛만큼)
  const beaconK = state => (stepInfo(state).id === 'dim' ? 0.28 + 0.72 * glow : 1);

  // 떨어지는 별의 지금 자리: 오른쪽 위에서 비스듬히
  function sfStar(state, hazard) {
    const left = hazard.dur - hazard.t;
    if (left > SF_FALL || left < 0) return null;
    const k = 1 - left / SF_FALL;
    const e = k * k * (0.35 + 0.65 * k);
    return { x: hazard.x + 230 * (1 - e), y: hazard.y - 560 * (1 - e), k };
  }

  function addLights(lighting, state) {
    for (const hazard of state.hazards) {
      if (hazard.kind !== 'skyStar' || hazard.resolved) continue;
      const star = sfStar(state, hazard);
      if (star) lighting.add(star.x, star.y, 90 + 60 * star.k, 0.95, '#d8c8ff', 0.4);
    }
    for (const scar of scars) {
      const k = 1 - scar.t / 1.8;
      lighting.add(scar.x, scar.y, scar.r * 2, k, '#d8c8ff', 0.35 * k * k);
    }
  }

  function drawWorld(state) {
    drawScars();
    drawStars(state);
    drawWind(state);
  }

  function drawScars() {
    for (const scar of scars) {
      const k = 1 - scar.t / 1.8;
      eaGlow(ctx, '#b9a2ff', scar.x, scar.y, scar.r * (0.9 + 0.2 * k), 0.5 * k);
      eaGlow(ctx, '#fff0c0', scar.x, scar.y, scar.r * 0.42, 0.8 * k * k);
    }
  }
  function drawStars(state) {
    for (const hazard of state.hazards) {
      if (hazard.kind !== 'skyStar' || hazard.resolved) continue;
      const star = sfStar(state, hazard);
      if (!star || !isOnScreen(camera, star.x, star.y, 160)) continue;
      const dx = 230;
      const dy = -560;
      const d = Math.hypot(dx, dy);
      const tail = 150 * easeOutCubic(star.k) + 40;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const [width, color, part] of [[13, 'rgba(150,120,255,0.28)', 1], [6, 'rgba(214,196,255,0.6)', 0.72], [2.4, 'rgba(255,250,226,0.95)', 0.45]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(star.x, star.y);
        ctx.lineTo(star.x + (dx / d) * tail * part, star.y + (dy / d) * tail * part);
        ctx.stroke();
      }
      ctx.restore();
      eaGlow(ctx, '#c9b4ff', star.x, star.y, 40, 0.9);
      eaGlow(ctx, '#fff6d8', star.x, star.y, 19, 1);
      sfStarShape(star.x, star.y, 10, clock * 7);
    }
  }
  function sfStarShape(x, y, r, a) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = '#fffdf0';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const q = (i / 10) * TAU - Math.PI / 2;
      const rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(Math.cos(q) * rr, Math.sin(q) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawWind(state) {
    if (wind > 0.03) {
      const w = camera.viewW * 1.25;
      const h = camera.viewH * 1.25;
      const nx = -dirY;
      const ny = dirX;
      ctx.save();
      ctx.lineCap = 'round';
      // 바람결: 두 묶음으로 나눠 한 번에 긋는다
      for (let group = 0; group < 2; group++) {
        ctx.globalAlpha = (group ? 0.5 : 0.3) * wind;
        ctx.strokeStyle = group ? '#e4fff2' : '#a5ecc8';
        ctx.lineWidth = group ? 1.7 : 2.8;
        ctx.beginPath();
        const count = Math.round(streaks.length * (0.35 + 0.65 * wind));
        for (let i = group; i < count; i += 2) {
          const s = streaks[i];
          const x = camera.x + s.u * w;
          const y = camera.y + s.v * h;
          const len = s.len * (0.45 + 0.75 * wind);
          const bend = Math.sin(clock * 4 + s.wave) * 9;
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + dirX * len * 0.5 + nx * bend, y + dirY * len * 0.5 + ny * bend, x + dirX * len, y + dirY * len);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = Math.min(1, 0.35 + wind * 0.75);
      for (const f of leaves) {
        ctx.save();
        ctx.translate(camera.x + f.u * w, camera.y + f.v * h);
        ctx.rotate(f.spin);
        ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(f.spin * 1.7)));
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.moveTo(-f.size, 0);
        ctx.quadraticCurveTo(0, -f.size * 0.8, f.size, 0);
        ctx.quadraticCurveTo(0, f.size * 0.8, -f.size, 0);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    // 예고: 주인공 곁에서 바람이 갈 쪽으로 갈매기 무늬 셋이 차례로 밀려 나간다
    if (warnT > 0 && state.phase === 'playing') {
      const k = 1 - warnT / warnMax;
      const p = state.player;
      const a = Math.atan2(dirY, dirX);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < 3; i++) {
        const q = clamp(k * 2.4 - i * 0.3, 0, 1);
        const wave = 0.5 + 0.5 * Math.sin((k * 3 - i * 0.16) * TAU);
        const d = 58 + i * 25 + wave * 7;
        ctx.globalAlpha = q * clamp(warnT / 0.25, 0, 1) * (0.4 + 0.6 * wave);
        ctx.save();
        ctx.translate(p.x + dirX * d, p.y - 10 + dirY * d);
        ctx.rotate(a);
        for (const [width, color] of [[9, 'rgba(8,24,22,0.75)'], [5, '#c8ffe0']]) {
          ctx.lineWidth = width;
          ctx.strokeStyle = color;
          ctx.beginPath();
          ctx.moveTo(-8, -15);
          ctx.lineTo(6, 0);
          ctx.lineTo(-8, 15);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  return { reset, handle, update, tint, beaconK, addLights, drawWorld };
}
