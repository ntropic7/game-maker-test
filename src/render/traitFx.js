// v0.33 진화한 무기의 속성 특기를 판 안에 그린다(움직임 core/traits.js, 조각 traitArt.js). toolFx.js가 품고 함께 부른다.
// 한 번에 큰 것 하나씩: 무엇이 어디서 때렸는지 보인다. 전에는 맞은 적마다 작은 번개 · 터짐이 튀어 화면만 어지러웠다(오너 테스트 #10, 메모 #12).
// 서 있는 것(얼음 기둥)은 몹과 같은 줄에 세우고, 떠다니는 것(독구름 · 회오리)은 비치게 그린다. 빨강은 쓰지 않는다.
import { TAU, clamp } from '../core/math.js';
import { isOnScreen } from './camera.js';
import { taIceStar, taWhirl } from './toolArt.js';
import { TR_BOLT, trBolt, trCloud, trFireBed, trFlames, trFuse, trPillar } from './traitArt.js';
import { vxBlast } from './vfxArt.js';

const TX_MAX = 26;

export function createTraitFx({ ctx, camera, particles, strikes }) {
  let clock = 0;
  let items = []; // { kind, t, dur, x, y, r, seed }
  const near = (x, y, r = 60) => isOnScreen(camera, x, y, r);
  const push = item => {
    if (items.length >= TX_MAX) items.shift();
    items.push({ t: 0, seed: Math.floor(Math.random() * 997), ...item });
  };

  function handle(event) {
    const { x, y, r } = event;
    switch (event.type) {
      case 'traitBolt':
        if (!near(x, y, 340)) return true;
        push({ kind: 'bolt', dur: TR_BOLT, x, y });
        strikes.strike(x, y, r * 0.8, '#ffe95c', { power: 0.8, dust: 3 });
        return true;
      case 'traitSpikes':
        if (near(x, y, r)) for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU;
          particles.spawn({ kind: 'spark', x: x + Math.cos(a) * r * 0.7, y: y + Math.sin(a) * r * 0.6, vx: Math.cos(a) * 60, vy: -120 - Math.random() * 90, gravity: 380, life: 0.5, size: 2.4, color: '#e9fbff' });
        }
        return true;
      case 'traitShatter':
        if (!near(x, y, r + 30)) return true;
        push({ kind: 'ice', dur: 0.32, x, y: y - 20, r: r * 1.35 });
        particles.burst(x, y - 24, 7, { kind: 'spark', speed: 210, life: 0.4, size: 2.8, color: '#c9f1ff', gravity: 420 });
        return true;
      case 'traitBoom':
        if (!near(x, y, r + 40)) return true;
        push({ kind: 'boom', dur: 0.46, x, y, r });
        strikes.strike(x, y, r * 0.62, '#ff8ad6', { power: 1.1, dust: 5 });
        particles.burst(x, y, 12, { speed: 260, life: 0.6, size: 3, color: '#ffd25a', gravity: 210 });
        return true;
      case 'traitGust':
        if (near(x, y, r)) particles.burst(x, y, 6, { kind: 'smoke', speed: 90, life: 0.4, size: 7, color: 'rgba(214,255,240,0.4)' });
        return true;
      case 'traitFire':
      case 'traitCloud':
      case 'traitQuake':
        return true;
      default:
        return false;
    }
  }
  function update(dt) {
    clock += dt;
    for (let i = items.length - 1; i >= 0; i--) {
      items[i].t += dt;
      if (items[i].t >= items[i].dur) items.splice(i, 1);
    }
  }

  const gone = (item, t, fade) => clamp((t - item.at) / 0.18, 0, 1) * clamp((item.until - t) / fade, 0, 1);
  const scorch = (x, y, r, color, alpha) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.74, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  function drawUnder(state) {
    const { elems } = state;
    if (!elems) return;
    for (const fire of elems.fires) if (near(fire.x, fire.y, fire.r + 20)) trFireBed(ctx, fire.x, fire.y, fire.r, clock, fire.id, gone(fire, state.t, 0.5));
    for (const cloud of elems.clouds) if (near(cloud.x, cloud.y, cloud.r + 20)) scorch(cloud.x, cloud.y + 10, cloud.r * 0.86, '#12240a', 0.34 * gone(cloud, state.t, 0.6));
    for (const spike of elems.spikes) if (state.t >= spike.at && near(spike.x, spike.y, 60)) scorch(spike.x, spike.y + 3, spike.r * 1.24, '#0e2c44', 0.42);
  }
  // 얼음 기둥: 몹 · 나무와 같은 줄에 선다
  function collect(add, state, kind) {
    if (state.elems) for (const spike of state.elems.spikes) if (state.t >= spike.at && near(spike.x, spike.y, 90)) add(spike.y, spike, kind);
  }
  const drawPillar = (spike, state) => trPillar(ctx, spike.x, spike.y, spike.r, state.t - spike.at, spike.until - state.t, spike.id);

  function drawWorld(state) {
    const { elems } = state;
    if (!elems) return;
    for (const fire of elems.fires) if (near(fire.x, fire.y, fire.r + 20)) trFlames(ctx, fire.x, fire.y, fire.r, clock, fire.id, gone(fire, state.t, 0.5));
    for (const cloud of elems.clouds) if (near(cloud.x, cloud.y, cloud.r + 30)) trCloud(ctx, cloud.x, cloud.y, cloud.r, clock, cloud.id, gone(cloud, state.t, 0.6));
    for (const gust of elems.gusts) if (near(gust.x, gust.y, gust.r + 60)) taWhirl(ctx, gust.x, gust.y, gust.r, clock, 0.95 * gone(gust, state.t, 0.4), gust.id);
    for (const quake of elems.quakes) if (near(quake.x, quake.y, quake.r)) trFuse(ctx, quake.x, quake.y - 6, quake.r, (state.t - quake.at) / quake.spec.delay, clock, quake.x);
  }
  function drawFx() {
    for (const it of items) {
      if (it.kind === 'bolt') trBolt(ctx, it.x, it.y, it.t, it.seed);
      else if (it.kind === 'ice') taIceStar(ctx, it.x, it.y, it.r, it.t / it.dur);
      else vxBlast(ctx, it.x, it.y, it.r, it.t / it.dur, '#ff8ad6', 0.2, it.seed);
    }
  }
  function addLights(lighting, state) {
    const { elems } = state;
    if (!elems) return;
    for (const fire of elems.fires) if (near(fire.x, fire.y, 160)) lighting.add(fire.x, fire.y - 6, fire.r * 1.7, 0.85 * gone(fire, state.t, 0.5), '#ff9a4a', 0.26);
    for (const gust of elems.gusts) if (near(gust.x, gust.y, 120)) lighting.add(gust.x, gust.y - 20, 90, 0.5 * gone(gust, state.t, 0.4), '#d6fff0', 0.12);
    let used = 0;
    for (const it of items) {
      if (it.kind === 'ice' || used >= 5) continue;
      const k = 1 - it.t / it.dur;
      if (it.kind === 'bolt') lighting.add(it.x, it.y - 20, 120, 0.9 * k, '#ffe95c', 0.3 * k);
      else lighting.add(it.x, it.y, it.r * 1.4, 0.85 * k, '#ff9de0', 0.26 * k);
      used++;
    }
  }
  return { handle, update, drawUnder, collect, drawPillar, drawWorld, drawFx, addLights, reset: () => { items = []; } };
}
