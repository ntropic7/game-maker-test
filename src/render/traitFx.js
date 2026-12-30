// v0.36 속성에 걸린 몹과 그 뒤에 일어나는 일을 그린다(움직임 core/traits.js, 그림 afflictArt.js). toolFx.js가 품고 함께 부른다.
// 몸에 입히는 것: 얼음 덩어리 · 불길 · 감전 · 독 · 바람 줄 · 불씨. 몹마다 하나만(여럿이 겹치면 얼음 → 불씨 → 불 → 감전 → 독 차례로 이긴다).
// 뒤따르는 것: 벼락 줄 · 불 터짐 · 얼음 파편 · 독구름 · 들이받기 · 연쇄 폭발. 큰 터짐은 한꺼번에 넷까지만 온전히 그린다.
import { TAU, clamp } from '../core/math.js';
import { isOnScreen, punchCamera } from './camera.js';
import { taColor } from './toolArt.js';
import { avNova } from './armoryVfx.js';
import { afArcPut, afChain, afCloudPut, afFlamePut, afFusePut, afIcePut, afShatter, afSickPut, afWarm, afWindPut } from './afflictArt.js';
import { KIT_ELEMENTS } from '../core/kit.js';

const TX_MAX = 40;
const TX_FULL = 4;
const TX_BODY = 90; // 한 번에 몸에 입히는 몹 수

export function createTraitFx({ ctx, camera, particles, strikes }) {
  let clock = 0;
  let items = []; // { kind, t, dur, x, y, r, seed, small }
  const near = (x, y, r = 60) => isOnScreen(camera, x, y, r);
  const push = item => {
    if (items.length >= TX_MAX) items.shift();
    const next = { t: 0, seed: Math.floor(Math.random() * 997), ...item };
    if (next.kind === 'nova') next.small = items.reduce((n, it) => n + (it.kind === 'nova' && !it.small && it.t < 0.24 ? 1 : 0), 0) >= TX_FULL;
    if (next.kind === 'ice') next.small = items.reduce((n, it) => n + (it.kind === 'ice' && it.t < 0.3 ? 1 : 0), 0) >= 8;
    items.push(next);
  };

  function handle(event) {
    const { x, y, r } = event;
    switch (event.type) {
      case 'elChain': {
        const { points } = event;
        if (!points.some(p => near(p.x, p.y, 40))) return true;
        push({ kind: 'chain', dur: 0.32, points, x: points[0].x, y: points[0].y, r: 60 });
        const last = points[points.length - 1];
        particles.burst(last.x, last.y, 5, { kind: 'spark', speed: 230, life: 0.26, size: 2.6, color: '#fff6b0' });
        return true;
      }
      case 'elBurst':
        if (!near(x, y, r + 30)) return true;
        push({ kind: 'nova', dur: 0.42, x, y: y - 8, r: r * 0.9, color: '#ff7a1e' });
        particles.burst(x, y - 8, 6, { kind: 'spark', speed: 250, life: 0.4, size: 2.8, color: '#ffd27a', gravity: 160 });
        return true;
      case 'elShatter':
        if (!near(x, y, r + 30)) return true;
        push({ kind: 'ice', dur: 0.5, x, y: y - 8, r: event.big ? 62 : 44 });
        return true;
      case 'elBoom':
        if (!near(x, y, r + 40)) return true;
        push({ kind: 'nova', dur: 0.44, x, y: y - 6, r: r * 0.94, color: '#ff9de0' });
        if (!event.gen) strikes.strike(x, y, r * 0.6, '#ff9de0', { power: 0.8, dust: 4, rays: false });
        else punchCamera(camera, 0, 1, 1.1);
        particles.burst(x, y - 6, event.gen ? 5 : 9, { speed: 260, life: 0.5, size: 2.8, color: '#ffe08a', gravity: 220 });
        return true;
      case 'elCrash':
        if (!near(x, y, 40)) return true;
        push({ kind: 'crash', dur: 0.2, x, y: y - 10, r: 24 });
        return true;
      case 'elGust': // v0.35 바람을 머금은 배가 부서졌다: 돌풍이 사방으로 터진다
        if (!near(x, y, r + 30)) return true;
        push({ kind: 'gust', dur: 0.62, x, y: y - 6, r, color: taColor('gust') });
        punchCamera(camera, 0, -1, 1.6);
        return true;
      case 'elCloud':
        return true;
      default:
        return false;
    }
  }
  function update(dt, state) {
    clock += dt;
    for (let i = items.length - 1; i >= 0; i--) {
      items[i].t += dt;
      if (items[i].t >= items[i].dur) items.splice(i, 1);
    }
    // 속성을 들고 있으면 몸에 입힐 그림을 미리 굽는다(한 프레임에 하나)
    if (state && state.draft) for (const { id } of KIT_ELEMENTS) if ((state.cards.owned[id] || state.draft.fusions.some(f => f.el === id)) && afWarm(id)) break;
  }

  const cloudK = (cloud, t) => clamp((t - cloud.at) / 0.2, 0, 1) * clamp((cloud.until - t) / 0.6, 0, 1);
  function drawUnder(state) {
    const { elems } = state;
    if (!elems) return;
    for (const cloud of elems.clouds) { // 구름 밑의 짙은 웅덩이
      if (!near(cloud.x, cloud.y, cloud.r + 20)) continue;
      ctx.globalAlpha = 0.5 * cloudK(cloud, state.t);
      ctx.fillStyle = '#16300a';
      ctx.beginPath();
      ctx.ellipse(cloud.x, cloud.y + 8, cloud.r * 0.94, cloud.r * 0.68, 0, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // 바람 줄은 몸 뒤에 깔린다: 조명 위에서 먼저 그린다
  function drawBodies(state) {
    const { t } = state;
    let n = 0;
    let burning = 0;
    for (const enemy of state.enemies) {
      if (enemy.dead || n >= TX_BODY) continue;
      if (enemy.cracked && enemy.seaEl) { // v0.35 바다: 금이 간 배는 부서질 때까지 속성을 머금고 있다(부수면 터진다)
        if (near(enemy.x, enemy.y, 60)) { n++; drawCharged(enemy, t); }
        continue;
      }
      const frozen = enemy.frozenUntil > t;
      const fused = enemy.fuseEnd > t;
      const fire = enemy.burnUntil > t;
      const zap = enemy.zapUntil > t;
      const sick = Boolean(enemy.venom) || enemy.sickUntil > t;
      const flung = enemy.flungAt !== undefined && t - enemy.flungAt < 0.5;
      if (!frozen && !fused && !fire && !zap && !sick && !flung) continue;
      if (!near(enemy.x, enemy.y, 50)) continue;
      n++;
      const r = Math.min(46, Math.max(13, enemy.radius));
      const up = enemy.tossAt !== undefined && t < enemy.tossAt + enemy.tossFor ? tossUp(enemy, t) : 0;
      const x = enemy.x;
      const y = enemy.y - r * (enemy.midboss ? 0.9 : 0.7) - up;
      if (flung) {
        const v = Math.hypot(enemy.kvx, enemy.kvy);
        if (v > 150) afWindPut(ctx, x, y, r, enemy.kvx, enemy.kvy, clamp(v / 400, 0, 0.95));
      }
      if (frozen) {
        const age = t - (enemy.iceAt || 0);
        const left = enemy.frozenUntil - t;
        afIcePut(ctx, x + (left < 0.25 ? Math.sin(clock * 80) * 1.2 : 0), y, r, age < 0.12 ? 1.34 - 0.34 * (age / 0.12) : 1, enemy.id, 0.94);
      } else if (fused) afFusePut(ctx, x, y, r, clamp((t - enemy.fuseAt) / Math.max(0.05, enemy.fuseEnd - enemy.fuseAt), 0, 1), clock);
      else if (fire) { // 떼가 한꺼번에 타면 몇만 크게 타고 나머지는 작게: 불기둥이 벽처럼 서지 않게
        burning++;
        afFlamePut(ctx, x, y + (burning > 14 ? r * 0.2 : 0), burning > 14 ? r * 0.66 : r * 0.92, clock, enemy.id, (burning > 14 ? 0.8 : 0.95) * clamp((enemy.burnUntil - t) / 0.3, 0.3, 1));
      }
      else if (zap) afArcPut(ctx, x, y, r, clock, enemy.id, clamp((enemy.zapUntil - t) / 0.12, 0, 1));
      else if (sick) afSickPut(ctx, x, y, r, clock, enemy.id, 0.95);
    }
  }
  // 금이 간 배가 머금은 속성: 금빛은 그대로 두고(들이받으라는 뜻) 그 위에 얼음 · 불 · 벼락 · 독 · 바람 · 불씨가 얹힌다
  function drawCharged(enemy, t) {
    const r = clamp(enemy.radius, 22, 46);
    const { x } = enemy;
    const y = enemy.y - r * 0.55;
    const on = clamp((t - enemy.crackedAt) / 0.18, 0, 1);
    switch (enemy.seaEl) {
      case 'frost': afIcePut(ctx, x, y, r, 1.3 - 0.3 * on, enemy.id, 0.8); break;
      case 'flame': afFlamePut(ctx, x, y, r * 0.95, clock, enemy.id, 0.95 * on); break;
      case 'thunder': afArcPut(ctx, x, y, r, clock, enemy.id, on); break;
      case 'venom': afSickPut(ctx, x, y, r, clock, enemy.id, 0.95 * on); break;
      case 'blast': afFusePut(ctx, x, y, r, 0.35 + 0.15 * Math.sin(clock * 5 + enemy.id), clock, on); break;
      default: // 바람: 배 둘레를 감아 도는 세 줄기
        for (let i = 0; i < 3; i++) {
          const a = clock * 4.6 + enemy.id + (i * TAU) / 3;
          afWindPut(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.6, r * 0.42, -Math.sin(a) * 420, Math.cos(a) * 250, 0.8 * on);
        }
    }
  }
  const tossUp = (enemy, t) => {
    const k = clamp((t - enemy.tossAt) / enemy.tossFor, 0, 1);
    return enemy.tossH * 4 * k * (1 - k);
  };

  function drawWorld(state) {
    const { elems } = state;
    if (!elems) return;
    drawBodies(state);
    for (const cloud of elems.clouds) if (near(cloud.x, cloud.y, cloud.r + 30)) afCloudPut(ctx, cloud.x, cloud.y, cloud.r * (0.6 + 0.4 * clamp((state.t - cloud.at) / 0.25, 0, 1)), clock, cloud.id, 0.82 * cloudK(cloud, state.t));
  }
  function drawFx() {
    for (const it of items) {
      const k = clamp(it.t / it.dur, 0.001, 0.999);
      switch (it.kind) {
        case 'chain':
          afChain(ctx, it.points, k, it.seed + Math.floor(it.t * 24) * 7);
          break;
        case 'ice':
          afShatter(ctx, it.x, it.y, it.r, k, it.seed, it.small);
          break;
        case 'gust': { // 바깥으로 달리는 바람 줄 열과 밀려나는 물결 한 겹
          const out = 1 - (1 - k) ** 3;
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * TAU + it.seed;
            const d = it.r * (0.22 + 0.72 * out) * (i % 2 ? 0.8 : 1);
            afWindPut(ctx, it.x + Math.cos(a) * d, it.y + Math.sin(a) * d * 0.78, 17, Math.cos(a) * 560, Math.sin(a) * 440, 1 - k * k);
          }
          ctx.globalAlpha = 0.55 * (1 - k);
          ctx.strokeStyle = it.color;
          ctx.lineWidth = 2 + 9 * (1 - k);
          ctx.beginPath();
          ctx.ellipse(it.x, it.y, it.r * out, it.r * out * 0.78, 0, 0, TAU);
          ctx.stroke();
          ctx.globalAlpha = 1;
          break;
        }
        case 'crash': // 들이받은 자리의 하얀 별
          ctx.save();
          ctx.translate(it.x, it.y);
          ctx.rotate(it.seed);
          ctx.globalAlpha = 1 - k * k;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          for (let i = 0; i < 12; i++) {
            const d = it.r * (i % 2 ? 0.34 : 1) * (0.6 + 0.6 * k);
            ctx[i ? 'lineTo' : 'moveTo'](Math.cos((i / 12) * TAU) * d, Math.sin((i / 12) * TAU) * d);
          }
          ctx.fill();
          ctx.restore();
          ctx.globalAlpha = 1;
          break;
        default:
          avNova(ctx, it.x, it.y, it.small ? it.r * 0.6 : it.r, k, it.color, it.seed);
      }
    }
  }
  function addLights(lighting, state) {
    const { elems } = state;
    if (!elems) return;
    let used = 0;
    for (const it of items) {
      if (it.kind === 'crash' || used >= 6) continue;
      const k = 1 - it.t / it.dur;
      if (it.kind === 'chain') for (const p of it.points) lighting.add(p.x, p.y, 78, 0.85 * k, '#ffe95c', 0.2 * k);
      else lighting.add(it.x, it.y, it.r * 1.6, 0.85 * k, it.kind === 'ice' ? '#bfeaff' : it.color, 0.24 * k);
      used++;
    }
    for (const cloud of elems.clouds) if (near(cloud.x, cloud.y, cloud.r)) lighting.add(cloud.x, cloud.y, cloud.r * 1.3, 0.55 * cloudK(cloud, state.t), taColor('venom'), 0.1);
    let n = 0;
    for (const enemy of state.enemies) { // 타는 몹은 둘레를 밝힌다
      if (n >= 10) break;
      if (enemy.dead || !(enemy.burnUntil > state.t) || !near(enemy.x, enemy.y, 40)) continue;
      n++;
      lighting.add(enemy.x, enemy.y - 10, 52, 0.7, '#ff9a4a', 0.14);
    }
  }
  return { handle, update, drawUnder, drawWorld, drawFx, addLights, reset: () => { items = []; } };
}
