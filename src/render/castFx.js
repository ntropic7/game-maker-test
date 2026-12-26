// v0.31 진화한 무기 열셋을 판 위에 그린다(움직임 core/evoTools.js · casts.js, 모습 castArt.js, 때리는 순간 strikeFx.js).
// 늘 떠 있는 것: 비룡(tools.coil.dragon) · 토네이도(tools.top.storm) · 훌라후프(tools.hoop.ring) · 해와 달(tools.sky). 나타났다 사라지는 것: tools.casts.
// 층: 바닥에 깔리는 것(안개 · 불길 · 그림자)은 인물 아래, 산 · 소독차 · 토네이도 · 방망이는 몹과 앞뒤를 가려(renderer type 20), 나머지는 조명 위.
// 한 번에 여러 개가 나와도 읽히게: 내 몸에 겹치면 옅어지고, 때린 뒤의 여운은 0.4초를 넘기지 않는다(오너 테스트 #10 "이펙트가 너무 정신없어").
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { evoSpec, KIT_ELEMENTS, KIT_WEAPONS, fusedEl } from '../core/kit.js';
import { isOnScreen } from './camera.js';
import { liDisc } from './lightArt.js';
import {
  caBell, caBloom, caBreath, caClub, caComet, caDragon, caErupt, caFireball, caFlames, caFog, caHands, caHula, caMoon, caOrb, caRipple, caRocket, caSplash, caStorm, caTruck, caVent, caWarm, caWhale,
} from './castArt.js';
import { lyWave } from './toolLight.js';
import { taColor } from './toolArt.js';
import { vxPalette } from './vfxArt.js';

const CF_MAX = 60;
const CF_WARM = Object.freeze(KIT_WEAPONS.map(weapon => weapon.id));
const CF_ELEMENTS = Object.freeze(KIT_ELEMENTS.map(el => el.id));

export function createCastFx({ ctx, camera, particles, strikes }) {
  let clock = 0;
  let items = []; // 때린 뒤의 여운 { kind, t, dur, x, y, r, color }
  const warmed = new Set();
  const faces = new Map(); // 등장할 때 서서히 켜지는 정도
  let breathK = 0;

  function reset() {
    items = [];
    faces.clear();
    breathK = 0;
  }
  const near = (x, y, r = 60) => isOnScreen(camera, x, y, r);
  function push(item) {
    if (items.length >= CF_MAX) items.shift();
    item.t = 0;
    items.push(item);
  }
  const colorOf = (state, weapon) => taColor(fusedEl(state, weapon)) || '#ffd25a';
  // 내 몸에 겹치면 옅게: 어디서든 주인공은 보인다
  const offHero = (player, x, y, inner, span, least = 0.3) => clamp((Math.hypot(x - player.x, y - player.y + 18) - inner) / span, least, 1);

  function handle(event, state) {
    if (event.type === 'castStart') {
      if (event.kind === 'moon' || event.kind === 'rocket') {
        if (near(event.x, event.y)) particles.burst(event.x, event.y - 14, 5, { kind: 'spark', speed: 170, life: 0.24, size: 2, color: '#fffbe6' });
      } else if (event.kind === 'vent' && near(event.x, event.y)) {
        particles.burst(event.x, event.y, 5, { kind: 'smoke', color: 'rgba(196,180,164,0.4)', speed: 70, life: 0.4, size: 5, endSize: 13, additive: false });
      }
      return true;
    }
    if (event.type !== 'castHit') return false;
    const { kind, x, y, r } = event;
    if (!near(x, y, r + 60)) return true;
    const color = colorOf(state, event.weapon);
    const power = event.power || 1;
    switch (kind) {
      case 'hands':
        strikes.strike(x, y, r * 1.05, color, { power, dust: 9 });
        break;
      case 'club':
        strikes.strike(x, y, r * 0.96, color, { power, dust: 9, a: Math.PI / 2 });
        break;
      case 'bell':
        strikes.strike(x, y - 14, r * 0.9, color, { power, ground: false, dust: 0 });
        break;
      case 'whale':
        push({ kind: 'splash', dur: 0.62, x, y, r, color, seed: event.down ? 3 : 0 });
        strikes.strike(x, y, r * 0.72, color, { power, dust: 0, rays: false });
        for (let i = 0; i < 9; i++) particles.spawn({ kind: 'dot', x: x + (Math.random() - 0.5) * r, y: y - 8, vx: (Math.random() - 0.5) * 250, vy: -160 - Math.random() * 190, gravity: 620, size: 2 + Math.random() * 2, life: 0.6, color: '#f2fbff' });
        break;
      case 'vent':
        push({ kind: 'erupt', dur: 0.78, x, y: y - 40, r: r * 0.86, color });
        strikes.strike(x, y - 6, r * 0.96, color, { power, dust: 7 });
        break;
      case 'lava':
        strikes.strike(x, y, r * 0.86, color, { power, dust: 3 });
        break;
      case 'rocket':
        push({ kind: 'bloom', dur: 0.52, x, y: y - 6, r: r * 1.12, color, seed: Math.floor(Math.random() * 90) });
        strikes.strike(x, y - 6, r * 0.46, color, { power, ground: false, dust: 0, rays: false });
        break;
      default:
        break;
    }
    return true;
  }

  function update(dt, state) {
    clock += dt;
    for (let i = items.length - 1; i >= 0; i--) {
      items[i].t += dt;
      if (items[i].t >= items[i].dur) items.splice(i, 1);
    }
    const tools = state && state.tools;
    if (!tools || !state.draft) return;
    const dragon = tools.coil && tools.coil.dragon;
    breathK += ((dragon && dragon.breath > 0 ? 1 : 0) - breathK) * (1 - Math.exp(-14 * dt));
    warm(state);
  }
  // 곧 진화할 수 있는 짝(무기 4단계부터 · 속성 2단계부터)은 모습을 미리 굽는다: 진화하는 순간 멈칫하지 않게 한 프레임에 하나씩
  function warm(state) {
    const { owned } = state.cards;
    for (const id of CF_WARM) {
      const mine = fusedEl(state, id);
      if (!mine && (owned[id] || 0) < 4) continue;
      for (const el of mine ? [mine] : CF_ELEMENTS) {
        const key = `${id}|${el}`;
        if (warmed.has(key) || (!mine && (owned[el] || 0) < 2)) continue;
        if (!caWarm(id, taColor(el))) warmed.add(key);
        return;
      }
    }
  }
  // 나타날 때 0.35초 동안 켜진다
  function rise(key, dt = 1 / 60) {
    const k = Math.min(1, (faces.get(key) || 0) + dt / 0.35);
    faces.set(key, k);
    return k;
  }

  // ── 인물 아래 ──
  function shade(x, y, rx, a) {
    ctx.fillStyle = `rgba(6,8,18,${a})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, rx * 0.4, 0, 0, TAU);
    ctx.fill();
  }
  function drawUnder(state) {
    if (!state.draft || !state.tools || state.phase === 'fallen') return;
    const { tools } = state;
    for (const enemy of state.enemies) { // 떠오른 몹의 그림자는 땅에 남는다
      if (enemy.tossAt === undefined || enemy.dead) continue;
      const k = (state.t - enemy.tossAt) / enemy.tossFor;
      if (k > 0 && k < 1 && near(enemy.x, enemy.y)) shade(enemy.x, enemy.y, enemy.radius * (1 - 0.3 * Math.sin(k * Math.PI)), 0.34);
    }
    for (const it of tools.casts) {
      if (!near(it.x, it.y, 150)) continue;
      const color = colorOf(state, it.weapon);
      switch (it.kind) {
        case 'fog':
          caFog(ctx, it.x, it.y, it.r, clock, it.id, color, clamp((state.t - it.t0) / 0.25, 0, 1) * clamp((it.until - state.t) / 0.7, 0, 1));
          break;
        case 'scorch': {
          const k = clamp((it.until - state.t) / 0.45, 0, 1);
          liDisc(ctx, it.x, it.y, it.r, [[0, `rgba(20,8,6,${0.5 * k})`], [0.7, `rgba(20,8,6,${0.3 * k})`], [1, 'rgba(20,8,6,0)']]);
          break;
        }
        case 'whale':
          if (!it.up) caRipple(ctx, it.x0, it.y0, it.r, clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1), color);
          else shade(it.x, it.y, 92 * (1 - 0.35 * Math.sin(it.k * Math.PI)), 0.34);
          break;
        case 'lava':
        case 'moon':
          shade(it.x, it.y + (it.kind === 'moon' ? 22 : 4), it.kind === 'moon' ? it.r * 0.6 : 11, 0.24);
          break;
        case 'club':
          if (!it.hit) shade(it.x, it.y, it.r * 0.8 * clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0.2, 1), 0.3);
          break;
        default:
          break;
      }
    }
    const dragon = tools.coil.dragon;
    if (dragon && fusedEl(state, 'coil')) for (let i = 0; i < dragon.seg.length; i += 2) shade(dragon.seg[i].x, dragon.seg[i].y + 34, 13 - i * 0.6, 0.17);
    const storm = tools.top.storm;
    if (storm && fusedEl(state, 'top') && near(storm.x, storm.y, storm.pull)) {
      // 빨아들이는 범위: 안으로 감기는 옅은 줄기 넷
      const color = colorOf(state, 'top');
      const P = vxPalette(color);
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const k = (clock * 0.8 + i / 5) % 1;
        const a = i * 1.257 + clock * 1.8;
        const d = storm.pull * (1 - k * 0.66);
        ctx.globalAlpha = 0.34 * Math.sin(k * Math.PI);
        ctx.strokeStyle = P[3];
        ctx.lineWidth = 5 * (1 - k * 0.5);
        ctx.beginPath();
        ctx.ellipse(storm.x, storm.y, d, d * 0.62, 0, a, a + 0.95);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function addLights(lighting, state) {
    if (!state.draft || !state.tools) return;
    const { tools } = state;
    let used = 0;
    const lit = (x, y, r, a, color, warm = 0.24) => {
      if (used >= 22 || !near(x, y, r)) return;
      used++;
      lighting.add(x, y, r, a, vxPalette(color)[2], warm);
    };
    for (const it of tools.casts) {
      const color = colorOf(state, it.weapon);
      if (it.kind === 'truck') { lit(it.x, it.y - 24, 110, 0.95, color); lit(it.x + it.dir * 110, it.y, 90, 0.7, color, 0.12); } else if (it.kind === 'whale') lit(it.x, it.y - 40, it.up ? 170 : 110, 0.9, color);
      else if (it.kind === 'comet') lit(it.x, it.y, 170, 1, color, 0.3);
      else if (it.kind === 'moon') lit(it.x, it.y, 100, 0.9, color);
      else if (it.kind === 'scorch') lit(it.x, it.y - 8, it.r * 1.7, 0.85 * clamp((it.until - state.t) / 0.4, 0, 1), color, 0.28);
      else if (it.kind === 'fog') { if (it.id % 2) lit(it.x, it.y, it.r * 1.6, 0.6, color, 0.08); } else if (it.kind === 'vent') lit(it.x, it.y - 30, it.goneAt ? 170 : 120, 1, color, 0.2);
      else if (it.kind === 'hands' || it.kind === 'club') lit(it.x, it.y - 30, 130, 0.7, color, 0.12);
      else if (it.kind === 'rocket') lit(it.x, it.y, 46, 0.8, color);
    }
    for (const it of items) if (it.kind !== 'splash') lit(it.x, it.y, it.r * 1.6, 0.9 * (1 - it.t / it.dur), it.color, 0.24 * (1 - it.t / it.dur));
    const has = id => fusedEl(state, id);
    if (has('coil') && tools.coil.dragon) {
      const { seg, a } = tools.coil.dragon;
      for (let i = 0; i < seg.length; i += 3) lit(seg[i].x, seg[i].y, 74, 0.8, colorOf(state, 'coil'), 0.16);
      if (breathK > 0.1 && seg.length) lit(seg[0].x + Math.cos(a) * 130, seg[0].y + Math.sin(a) * 130, 140, 0.9 * breathK, colorOf(state, 'coil'), 0.26);
    }
    if (has('top') && tools.top.storm) lit(tools.top.storm.x, tools.top.storm.y - 50, 130, 0.8, colorOf(state, 'top'), 0.14);
    if (has('orbit') && tools.sky) for (const orb of tools.sky.list) lit(orb.x, orb.y, 100, 0.95, colorOf(state, 'orbit'));
    if (has('hoop') && tools.hoop.ring) lit(tools.hoop.ring.x, tools.hoop.ring.y, tools.hoop.ring.r * 1.18, 0.6, colorOf(state, 'hoop'), 0.06);
  }

  // ── 몹과 앞뒤를 가리는 것(renderer type 20) ──
  function collect(add, state) {
    const { tools } = state;
    if (!state.draft || !tools || state.phase === 'fallen') return;
    for (const it of tools.casts) {
      if (it.kind === 'vent') { if (near(it.x, it.y, 110)) add(it.y - 2, it, 0); } else if (it.kind === 'truck' && near(it.x, it.y, 150)) add(it.y + 4, it, 1);
    }
  }
  function drawItem(item, state) {
    const it = item.ref;
    const color = colorOf(state, it.weapon);
    if (item.a === 0) {
      const grow = easeOutCubic(clamp((state.t - it.t0) / 0.34, 0, 1));
      const boom = it.goneAt ? clamp(1 - (state.t - it.boomAt) / 0.7, 0, 1) : 0;
      const fade = it.goneAt ? clamp((it.goneAt - state.t) / 0.4, 0, 1) : 1;
      caVent(ctx, it.x, it.y, 0.8, clock, color, { grow, boom, alpha: fade * offHero(state.player, it.x, it.y - 20, 16, 34, 0.55) });
    } else caTruck(ctx, it.x, it.y, 0.98, clock, it.dir, color, clamp(it.left / 70, 0, 1) * clamp((evoSpec(state, 'spray').run - it.left) / 70, 0, 1));
  }

  // ── 조명 위 ──
  function drawWorld(state) {
    if (!state.draft || !state.tools || state.phase === 'fallen') return;
    const { tools, player } = state;
    const has = id => fusedEl(state, id);
    for (const it of tools.casts) {
      if (!near(it.x, it.y, it.kind === 'comet' ? 420 : 190)) continue;
      const color = colorOf(state, it.weapon);
      switch (it.kind) {
        case 'scorch':
          caFlames(ctx, it.x, it.y, it.r * 0.92, clock, it.id, color, 0.8 * clamp((state.t - it.t0) / 0.12, 0, 1) * clamp((it.until - state.t) / 0.45, 0, 1));
          break;
        case 'moon':
          caMoon(ctx, it.x, it.y, it.r * 1.06, Math.atan2(it.vy || 0, it.vx || 1), clock, color, offHero(player, it.x, it.y, 20, 60), clamp(Math.hypot(it.vx, it.vy) / 420, 0.2, 1.1));
          break;
        case 'lava': {
          if (state.t < it.t0) break;
          const h = Math.sin(it.k * Math.PI) * 96 + 40 * (1 - it.k);
          const up = Math.cos(it.k * Math.PI) * 96 * Math.PI - 40;
          caFireball(ctx, it.x, it.y - h, 11, Math.atan2(it.y1 - it.y0 - up, it.x1 - it.x0), clock + it.id, color);
          break;
        }
        case 'rocket':
          caRocket(ctx, it.x, it.y, it.a, clock + it.id * 0.3, color);
          break;
        default:
          break;
      }
    }
    if (has('hoop') && tools.hoop.ring) {
      const ring = tools.hoop.ring;
      caHula(ctx, ring.x, ring.y, ring.r, ring.a, colorOf(state, 'hoop'), rise('hoop') * 0.96);
    }
    if (has('top') && tools.top.storm) {
      const s = tools.top.storm;
      if (near(s.x, s.y, 180)) caStorm(ctx, s.x, s.y + 6, s.core * 0.98, 150, clock, colorOf(state, 'top'), 0.94 * rise('top') * offHero(player, s.x, s.y, 26, 60, 0.35));
    }
    if (has('orbit') && tools.sky) for (const orb of tools.sky.list) if (near(orb.x, orb.y, 80)) caOrb(ctx, orb.x, orb.y, orb.r, clock, orb.sun, colorOf(state, 'orbit'), rise('orbit'));
    if (has('coil') && tools.coil.dragon && tools.coil.dragon.seg.length > 1) {
      const d = tools.coil.dragon;
      const color = colorOf(state, 'coil');
      const k = rise('coil');
      if (breathK > 0.04) caBreath(ctx, d.x, d.y, d.a, evoSpec(state, 'coil').range, evoSpec(state, 'coil').half, clock, color, breathK * 0.92);
      caDragon(ctx, d.seg, d.a, clock, color, { alpha: k * offHero(player, d.x, d.y, 10, 40, 0.55), s: 0.86, fire: breathK });
    }
    // 큰 것은 다른 이펙트보다 위에
    for (const it of tools.casts) {
      const color = colorOf(state, it.weapon);
      if (it.kind === 'toll') { if (near(it.x, it.y, it.r)) lyWave(ctx, it.x, it.y, it.r, it.max, vxPalette(color), 1.25); } else if (it.kind === 'whale' && it.up) {
        if (!near(it.x, it.y, 260)) continue;
        const h = evoSpec(state, 'bubble').high * 4 * it.k * (1 - it.k);
        const flip = it.x1 < it.x0;
        const rise0 = evoSpec(state, 'bubble').high * 4 * (1 - 2 * it.k);
        const run = Math.abs(it.x1 - it.x0) + 60;
        caWhale(ctx, it.x, it.y - h - 26, 0.86, -Math.atan2(rise0, run) * 0.72, clock, color, 1, flip);
      } else if (it.kind === 'comet' && near(it.x, it.y, 420)) caComet(ctx, it.x, it.y, it.r * 0.94, it.a, clock, color, clamp(it.left / 90, 0, 1), 1);
      else if (it.kind === 'hands' && near(it.x, it.y, 260)) {
        const k = it.hit ? 1 : clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1);
        const out = it.hit ? 1 - clamp((state.t - it.at - 0.1) / 0.22, 0, 1) : clamp(k * 3, 0, 1) * (0.5 + 0.5 * k);
        caHands(ctx, it.x, it.y - 12, it.rx, it.ry, k, color, out);
      } else if (it.kind === 'club' && near(it.x, it.y, 260)) {
        const k = it.hit ? 1 : clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1);
        const out = it.hit ? 1 - clamp((state.t - it.at - 0.1) / 0.18, 0, 1) : clamp(k * 3, 0, 1) * (0.55 + 0.45 * k);
        caClub(ctx, it.x, it.y - 6, it.r * 0.86, k, it.side, color, out);
      } else if (it.kind === 'bell') {
        const k = clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1);
        const out = clamp(k * 2, 0, 1) * clamp((it.at + 0.55 - state.t) / 0.25, 0, 1);
        caBell(ctx, it.x, it.y - 96 - 26 * (1 - easeOutCubic(k)), 0.62, state.t - it.at, color, out);
      }
    }
  }

  // ── 폭발 층 ──
  function drawFx(state) {
    if (!state.draft) return;
    for (const it of items) {
      const k = clamp(it.t / it.dur, 0.001, 0.999);
      if (!near(it.x, it.y, it.r + 120)) continue;
      if (it.kind === 'splash') caSplash(ctx, it.x, it.y, it.r * 0.98, k, it.color, it.seed);
      else if (it.kind === 'erupt') caErupt(ctx, it.x, it.y, it.r, k, clock, it.color);
      else if (it.kind === 'bloom') caBloom(ctx, it.x, it.y, it.r, k, it.color, it.seed);
    }
  }
  return { reset, handle, update, drawUnder, collect, drawItem, addLights, drawWorld, drawFx };
}
