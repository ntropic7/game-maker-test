// 진화한 무기를 판 위에 그린다(움직임 core/evoTools.js · armory.js · casts.js, 생김새 armoryArt.js, 큰 한 방 armoryVfx.js, 때리는 순간 strikeFx.js).
// v0.36 오너 테스트 #13 "진화해도 멋도맛도없고" → 겨누는 동안은 곧 무엇이 올지 보이고, 때리는 순간은 굵고 하얀 것 하나가 화면을 가로지르고, 0.4초 안에 걷힌다.
// 늘 떠 있는 것: 용(tools.coil.dragon) · 태풍(tools.top.storm) · 천검(tools.hoop.ring) · 행성(tools.sky). 나타났다 사라지는 것: tools.casts.
// 층: 바닥에 깔리는 것(그림자 · 불길)은 인물 아래, 화산은 몹과 앞뒤를 가려(renderer type 20), 나머지는 조명 위.
// 캐릭터 무기(연꽃 · 만천화우 · 봉황 …)는 charFx.js가 그린다.
import { TAU, clamp, easeInCubic, easeOutBack, easeOutCubic, lerp } from '../core/math.js';
import { evoSpec, KIT_AWAKE, KIT_ELEMENTS, KIT_WEAPONS, fusedEl, fusePlus } from '../core/kit.js';
import { forgeLook, forgeStar } from '../core/items.js';
import { META } from '../core/config.js';
import { addTrauma, isOnScreen } from './camera.js';
import { liDisc } from './lightArt.js';
import { arPut } from './armoryArt.js';
import { avBeam, avCharge, avClaw, avCut, avCutLine, avCyclone, avHole, avNova, avPlunge, avRoar, avTrail, avWave, avWarm } from './armoryVfx.js';
import { gfDrop, gfMark, gfShardAt, gfWarm } from './finishFx.js';
import { caBreath, caDragon, caErupt, caFireball, caFlames, caVent, caWarm } from './castArt.js';
import { taColor, taTint } from './toolArt.js';
import { skWarm } from './strikeFx.js';
import { VX_FORGED, vxAwake, vxPalette } from './vfxArt.js';
import { evoAlive } from '../core/evoTools.js';

const CF_MAX = 48;
const CF_NOVA = 4; // 한꺼번에 온전히 그리는 큰 폭발
const CF_WARM = Object.freeze(KIT_WEAPONS.map(weapon => weapon.id));
const CF_ELEMENTS = Object.freeze(KIT_ELEMENTS.map(el => el.id));

export function createCastFx({ ctx, camera, particles, strikes }) {
  let clock = 0;
  let items = []; // 때린 뒤의 여운 { kind, t, dur, x, y, r, color }
  const warmed = new Set();
  const faces = new Map(); // 등장할 때 서서히 켜지는 정도

  function reset() {
    items = [];
    faces.clear();
  }
  const near = (x, y, r = 60) => isOnScreen(camera, x, y, r);
  function push(item) {
    if (items.length >= CF_MAX) items.shift();
    if (item.t === undefined) item.t = 0;
    if (item.kind === 'nova' && items.reduce((n, it) => n + (it.kind === 'nova' && it.t < 0.3 ? 1 : 0), 0) >= CF_NOVA) return;
    items.push(item);
  }
  const colorOf = (state, weapon) => taTint(state, weapon) || '#ffd25a';
  const finOf = (state, weapon) => taTint(state, weapon) || 'onyx'; // 필살의 빛: 진화했으면 그 속성, 아니면 흑금
  const lookOf = (state, weapon) => forgeLook(forgeStar(state, weapon));
  // 내 몸에 겹치면 옅게: 어디서든 주인공은 보인다
  const offHero = (player, x, y, inner, span, least = 0.3) => clamp((Math.hypot(x - player.x, y - player.y + 18) - inner) / span, least, 1);
  const chips = (x, y, n, color, speed = 260) => particles.burst(x, y, n, { kind: 'spark', speed, life: 0.34, size: 2.6, color, gravity: 240 });

  function handle(event, state) {
    if (event.type === 'castStart') {
      if (event.kind === 'moon' || event.kind === 'arrow') {
        if (near(event.x, event.y)) chips(event.x, event.y - 14, 5, '#fffbe6', 170);
      } else if (event.kind === 'vent' && near(event.x, event.y)) {
        particles.burst(event.x, event.y, 5, { kind: 'smoke', color: 'rgba(196,180,164,0.4)', speed: 70, life: 0.4, size: 5, endSize: 13, additive: false });
      }
      return true;
    }
    if (event.type !== 'castHit') return false;
    const { kind, x, y, r } = event;
    if (!near(x, y, kind === 'cut' ? event.len / 2 + 60 : r + 60)) return true;
    const color = kind === 'finish' ? finOf(state, event.weapon) : colorOf(state, event.weapon);
    const power = event.power || 1;
    switch (kind) {
      case 'finish': { // 대장간 ★5 필살: 거대한 무기가 꽂힌다
        push({ kind: 'nova', dur: 0.62, x, y: y - 4, r: r * 1.08, color, seed: 5 });
        push({ kind: 'roar', dur: 0.5, x, y, r: r * 1.3, color });
        strikes.strike(x, y, r * 1.1, color, { power, dust: 14 });
        addTrauma(camera, 0.16);
        const gold = vxPalette('onyx');
        for (let i = 0; i < 16; i++) {
          const [px, py, a] = gfShardAt(x, y, r, i, 16);
          particles.spawn({ kind: 'spark', x: px, y: py, vx: Math.cos(a) * 420, vy: Math.sin(a) * 300 - 120, gravity: 520, size: 3, life: 0.5, color: i % 3 ? gold[3] : gold[2] });
        }
        break;
      }
      case 'cut': // 첫 칼은 조용히 갈라지고, 둘째에 그 줄이 터진다
        if (event.second) {
          const cos = Math.cos(event.a);
          const sin = Math.sin(event.a);
          for (let i = 0; i < 5; i++) {
            const at = ((i - 2) / 4) * Math.min(event.len, 520) * 0.86;
            push({ kind: 'nova', t: -0.02 * Math.abs(i - 2), dur: 0.42, x: x + cos * at, y: y + sin * at, r: r * (i === 2 ? 1.5 : 1.16), color, seed: i });
          }
          strikes.strike(x, y, r * 1.8, color, { power, dust: 9, a: event.a });
          for (let i = -2; i <= 2; i++) chips(x + cos * i * 90, y + sin * i * 90, 4, '#ffffff', 330);
        } else strikes.strike(x, y, r * 0.9, color, { power: 0.8, ground: false, dust: 0, a: event.a, rays: false });
        break;
      case 'tide':
        strikes.strike(x, y, r * 0.5, color, { power: power * 0.7, ground: false, dust: 0, rays: false });
        for (let i = 0; i < 9; i++) {
          const side = (Math.random() - 0.5) * r * 1.7;
          particles.spawn({ kind: 'dot', x: x - Math.sin(event.a) * side, y: y + Math.cos(event.a) * side, vx: Math.cos(event.a) * 260 * Math.random(), vy: -150 - Math.random() * 200, gravity: 620, size: 2 + Math.random() * 2.4, life: 0.6, color: Math.random() < 0.5 ? '#ffffff' : color });
        }
        break;
      case 'storm': // 태풍이 떼를 덮쳤다
        strikes.strike(x, y - 8, r * 0.9, color, { power, ground: false, dust: 6, rays: false });
        chips(x, y - 20, 8, '#ffffff', 360);
        break;
      case 'smite':
        if (event.second) push({ kind: 'roar', dur: 0.42, x, y, r: r * 1.06, color });
        else {
          push({ kind: 'nova', dur: 0.46, x, y: y - 8, r: r * 0.92, color, seed: 1 });
          strikes.strike(x, y, r * 1.1, color, { power, dust: 12 });
          chips(x, y - 6, 12, '#fff3c4', 380);
        }
        break;
      case 'tiger':
        strikes.strike(x, y - 40, r, color, { power: 1, ground: false, dust: 0 });
        break;
      case 'claw':
        strikes.strike(x, y, r * 0.8, color, { power: power * 0.9, dust: 5, a: event.a, rays: false });
        chips(x, y, 6, '#ffffff', 300);
        break;
      case 'hole':
        push({ kind: 'nova', dur: 0.5, x, y, r: r * 0.98, color, seed: 2 });
        strikes.strike(x, y, r * 0.96, color, { power, dust: 10 });
        chips(x, y, 12, '#ffffff', 420);
        break;
      case 'arrow':
        push({ kind: 'pop', dur: 0.3, x, y: y - 4, r: r * 0.95, color, seed: Math.floor(Math.random() * 90) });
        strikes.strike(x, y - 4, r * 0.5, color, { power: 0.5, ground: false, dust: 2, rays: false });
        break;
      case 'comet':
        push({ kind: 'nova', dur: 0.56, x, y: y - 6, r: r * 1.02, color, seed: 3 });
        strikes.strike(x, y, r * 1.06, color, { power, dust: 14 });
        chips(x, y - 6, 14, '#fff3c4', 440);
        break;
      case 'beam':
        strikes.strike(x, y, r * 1.4, color, { power, ground: false, dust: 0, a: event.a, rays: false });
        break;
      case 'nova':
        push({ kind: 'nova', dur: 0.56, x, y, r: r * 1.04, color, seed: event.a, rays: evoSpec(state, 'scatter') });
        strikes.strike(x, y, r * 0.9, color, { power, dust: 10 });
        chips(x, y, 14, '#ffffff', 480);
        break;
      case 'thrust':
        strikes.strike(x, y, r * 0.5, color, { power: 0.8, ground: false, dust: 0, rays: false });
        break;
      case 'vent':
        push({ kind: 'erupt', dur: 0.78, x, y: y - 40, r: r * 0.86, color });
        push({ kind: 'nova', dur: 0.4, x, y: y - 6, r: r * 0.8, color, seed: 4 });
        strikes.strike(x, y - 6, r * 0.96, color, { power, dust: 9 });
        break;
      case 'lava':
        push({ kind: 'pop', dur: 0.3, x, y: y - 4, r: r * 0.9, color, seed: Math.floor(Math.random() * 90) });
        strikes.strike(x, y, r * 0.86, color, { power, dust: 3 });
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
    for (const dragon of evoAlive(state, 'coil')) dragon.fire = (dragon.fire || 0) + ((dragon.breath > 0 ? 1 : 0) - (dragon.fire || 0)) * (1 - Math.exp(-14 * dt));
    warm(state);
  }
  // 곧 진화할 수 있는 짝(무기 4단계부터 · 속성 2단계부터)은 모습을 미리 굽는다: 진화하는 순간 멈칫하지 않게 한 프레임에 하나씩
  function warm(state) {
    const { owned } = state.cards;
    for (const id in owned) { // 다 벼린 무기: 떨어질 큰 그림을 미리 굽는다
      if (forgeStar(state, id) < META.forge.max || warmed.has(`fin|${id}`)) continue;
      warmed.add(`fin|${id}`);
      gfWarm(id);
      return;
    }
    for (const id of CF_WARM) { // 가진 무기의 지금 빛(대장간 별을 따라 은빛 · 흑금)
      const tint = VX_FORGED[lookOf(state, id)];
      const key = `bare|${id}|${tint}`;
      if (!owned[id] || fusedEl(state, id) || warmed.has(key)) continue;
      if (!avWarm(id, tint) && !skWarm(tint)) warmed.add(key);
      return;
    }
    for (const id of CF_WARM) {
      const mine = fusedEl(state, id);
      if (!mine && (owned[id] || 0) < 4) continue;
      for (const el of mine ? [mine] : CF_ELEMENTS) {
        const key = `${id}|${el}`;
        if (warmed.has(key) || (!mine && (owned[el] || 0) < 2)) continue;
        if (!avWarm(id, taColor(el)) && !caWarm(id, taColor(el))) warmed.add(key);
        return;
      }
      if (!mine || fusePlus(state, id) < KIT_AWAKE.at - 1 || warmed.has(`${id}|gold`)) continue; // 각성을 앞두었다
      const tint = vxAwake(taColor(mine));
      if (!avWarm(id, tint) && !caWarm(id, tint)) warmed.add(`${id}|gold`);
      return;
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
  const windup = (state, it) => clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1);
  // 떨어질 자리: 어두운 바닥에 빛 테가 좁아 든다
  function target(x, y, r, k, color) {
    const P = vxPalette(color);
    ctx.globalAlpha = 0.28 + 0.3 * k;
    ctx.fillStyle = '#0a0c18';
    ctx.beginPath();
    ctx.ellipse(x, y, r * (0.5 + 0.5 * k), r * (0.5 + 0.5 * k) * 0.72, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.9 * k;
    ctx.strokeStyle = P[3];
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y, r * (1.5 - 0.5 * k), r * (1.5 - 0.5 * k) * 0.72, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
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
      const color = colorOf(state, it.weapon);
      switch (it.kind) {
        case 'scorch': {
          if (!near(it.x, it.y, it.r + 20)) break;
          const k = clamp((it.until - state.t) / 0.45, 0, 1);
          liDisc(ctx, it.x, it.y, it.r, [[0, `rgba(20,8,6,${0.5 * k})`], [0.7, `rgba(20,8,6,${0.3 * k})`], [1, 'rgba(20,8,6,0)']]);
          break;
        }
        case 'smite':
          if (!it.n && near(it.x, it.y, it.r)) target(it.x, it.y, it.r, windup(state, it), color);
          break;
        case 'finish':
          if (!it.hit && near(it.x, it.y, it.r)) gfMark(ctx, it.x, it.y, it.r, clamp(1 - (it.at - state.t) / META.forge.finish.drop, 0, 1), finOf(state, it.weapon));
          break;
        case 'comet':
          if (near(it.tx, it.ty, it.boomR)) target(it.tx, it.ty, it.boomR * 0.8, 1 - it.left / it.from, color);
          break;
        case 'arrow':
          if (state.t >= it.t0 && near(it.x, it.y)) shade(it.x, it.y, 9, 0.2);
          break;
        case 'lava':
        case 'moon':
          if (near(it.x, it.y, 90)) shade(it.x, it.y + (it.kind === 'moon' ? 24 : 4), it.kind === 'moon' ? it.r * 0.7 : 11, 0.24);
          break;
        default:
          break;
      }
    }
    for (const dragon of evoAlive(state, 'coil')) for (let i = 0; i < dragon.seg.length; i += 2) shade(dragon.seg[i].x, dragon.seg[i].y + 36, 15 - i * 0.6, 0.2);
    for (const storm of evoAlive(state, 'top')) {
      if (!near(storm.x, storm.y, storm.pull)) continue;
      // 빨아들이는 범위: 안으로 감기는 옅은 줄기 넷
      const P = vxPalette(colorOf(state, 'top'));
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const k = (clock * 0.8 + i / 5) % 1;
        const a = i * 1.257 + clock * 1.8;
        const d = storm.pull * (1 - k * 0.66);
        ctx.globalAlpha = 0.3 * Math.sin(k * Math.PI);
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
      switch (it.kind) {
        case 'cut': {
          const k = it.n ? 1 : windup(state, it) * 0.4;
          for (let i = -1; i <= 1; i++) lit(it.x + Math.cos(it.a) * i * 150, it.y + Math.sin(it.a) * i * 150, 150, 0.9 * k, color, 0.2 * k);
          break;
        }
        case 'tide': lit(it.x - Math.cos(it.a) * 40, it.y - Math.sin(it.a) * 40, it.half * 1.3, 0.9, color, 0.16); break;
        case 'smite': lit(it.x, it.y - 20, it.r * 1.2, it.n ? 0.9 * clamp(1 - (state.t - it.at) / 0.4, 0, 1) : 0.7 * windup(state, it), color); break;
        case 'finish': lit(it.x, it.y - 60, it.r * 1.3, it.hit ? 0.8 * clamp(1 - (state.t - it.at) / 0.5, 0, 1) : 0.5, finOf(state, it.weapon)); break;
        case 'tiger': lit(it.x, it.y - 60, 150, 0.9, color); break;
        case 'hole': lit(it.x, it.y, it.pull * 0.8, 0.85, color, 0.2); break;
        case 'arrow': if (state.t >= it.t0 && it.id % 2) lit(it.x, it.y - it.z, 60, 0.8, color, 0.14); break;
        case 'comet': lit(it.x, it.y, 170, 1, color, 0.3); break;
        case 'beam':
          if (it.lit) for (let i = 0; i < 4; i++) lit(it.x + Math.cos(it.a) * (60 + i * 120), it.y + Math.sin(it.a) * (60 + i * 120), 130, 1, color, 0.26);
          else lit(it.x, it.y, 110, windup(state, it), color);
          break;
        case 'nova': if (!it.hit) lit(it.x, it.y, 150, windup(state, it), color, 0.3); break;
        case 'moon': lit(it.x, it.y, 120, 0.95, color); break;
        case 'thrust': lit(it.x, it.y, lerp(it.r, it.to, it.k) * 1.15, 0.8, color, 0.1); break;
        case 'scorch': lit(it.x, it.y - 8, it.r * 1.7, 0.85 * clamp((it.until - state.t) / 0.4, 0, 1), color, 0.28); break;
        case 'vent': lit(it.x, it.y - 30, it.goneAt ? 170 : 120, 1, color, 0.2); break;
        default: break;
      }
    }
    for (const it of items) if (it.t > 0) lit(it.x, it.y, it.r * 1.6, 0.95 * (1 - it.t / it.dur), it.color, 0.26 * (1 - it.t / it.dur));
    const has = id => fusedEl(state, id);
    for (const { seg, a, fire = 0 } of evoAlive(state, 'coil')) {
      for (let i = 0; i < seg.length; i += 3) lit(seg[i].x, seg[i].y, 78, 0.8, colorOf(state, 'coil'), 0.16);
      if (fire > 0.1 && seg.length) lit(seg[0].x + Math.cos(a) * 130, seg[0].y + Math.sin(a) * 130, 150, 0.9 * fire, colorOf(state, 'coil'), 0.26);
    }
    for (const storm of evoAlive(state, 'top')) lit(storm.x, storm.y - 50, 150, 0.8, colorOf(state, 'top'), 0.14);
    if (has('orbit') && tools.sky) for (const orb of tools.sky.list) lit(orb.x, orb.y, 110, 0.95, colorOf(state, 'orbit'));
    if (has('hoop') && tools.hoop.ring) lit(tools.hoop.ring.x, tools.hoop.ring.y, tools.hoop.ring.r * 1.18, 0.6, colorOf(state, 'hoop'), 0.06);
  }

  // ── 몹과 앞뒤를 가리는 것(renderer type 20) ──
  function collect(add, state) {
    const { tools } = state;
    if (!state.draft || !tools || state.phase === 'fallen') return;
    for (const it of tools.casts) if (it.kind === 'vent' && near(it.x, it.y, 110)) add(it.y - 2, it, 0);
  }
  function drawItem(item, state) {
    const it = item.ref;
    const grow = easeOutCubic(clamp((state.t - it.t0) / 0.34, 0, 1));
    const boom = it.goneAt ? clamp(1 - (state.t - it.boomAt) / 0.7, 0, 1) : 0;
    const fade = it.goneAt ? clamp((it.goneAt - state.t) / 0.4, 0, 1) : 1;
    caVent(ctx, it.x, it.y, 0.94, clock, colorOf(state, it.weapon), { grow, boom, alpha: fade * offHero(state.player, it.x, it.y - 20, 16, 34, 0.55) });
  }

  // ── 조명 위 ──
  function drawWorld(state) {
    if (!state.draft || !state.tools || state.phase === 'fallen') return;
    const { tools, player } = state;
    const has = id => fusedEl(state, id);
    for (const it of tools.casts) if (it.kind === 'scorch' && near(it.x, it.y, 90)) {
      caFlames(ctx, it.x, it.y, it.r * 0.92, clock, it.id, colorOf(state, it.weapon), 0.8 * clamp((state.t - it.t0) / 0.12, 0, 1) * clamp((it.until - state.t) / 0.45, 0, 1));
    }
    if (has('hoop') && tools.hoop.ring) drawSwords(state, tools);
    const storms = evoAlive(state, 'top');
    if (storms.length) {
      const k = rise('top');
      for (const s of storms) {
        if (!near(s.x, s.y, 200)) continue;
        const color = colorOf(state, 'top');
        const look = lookOf(state, 'top');
        ctx.globalAlpha = 0.96 * k * offHero(player, s.x, s.y, 26, 60, 0.4);
        avCyclone(ctx, s.x, s.y + 8, s.core * 0.96, 168, clock, color, 1, (g, px, py, a, size) => arPut(g, 'millsail', px, py, 15 * size, clock * 14 + a, color, look));
        ctx.globalAlpha = 1;
      }
    }
    if (has('orbit') && tools.sky) drawPlanets(state, tools.sky);
    const dragons = evoAlive(state, 'coil');
    if (dragons.length) {
      const color = colorOf(state, 'coil');
      const evo = evoSpec(state, 'coil');
      const k = rise('coil');
      for (const d of dragons) {
        if (d.seg.length < 2) continue;
        const { fire = 0 } = d;
        if (fire > 0.04) caBreath(ctx, d.x, d.y, d.a, evo.range, evo.half, clock, color, fire * 0.92);
        caDragon(ctx, d.seg, d.a, clock, color, { alpha: k * offHero(player, d.x, d.y, 10, 40, 0.55), s: 0.96, fire });
      }
    }
    for (const it of tools.casts) drawCast(state, it);
  }
  // 천검: 뻗어 나가는 동안은 고리의 칼이 곧 그 칼이다
  function drawSwords(state, tools) {
    const { ring } = tools.hoop;
    const evo = evoSpec(state, 'hoop');
    const color = colorOf(state, 'hoop');
    const look = lookOf(state, 'hoop');
    const out = tools.casts.find(it => it.kind === 'thrust');
    if (out) faces.set('hoop', 0.2);
    const k = out ? 0 : rise('hoop');
    if (k <= 0) return;
    const P = vxPalette(color);
    ctx.globalAlpha = 0.3 * k;
    ctx.strokeStyle = P[2];
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.8 * k;
    ctx.strokeStyle = P[4];
    ctx.lineWidth = 1.6;
    ctx.stroke();
    for (let i = 0; i < evo.swords; i++) {
      const a = ring.a + (i / evo.swords) * TAU;
      ctx.globalAlpha = k;
      arPut(ctx, 'blade', ring.x + Math.cos(a) * ring.r, ring.y + Math.sin(a) * ring.r, 32, a + 0.55, color, look);
    }
    ctx.globalAlpha = 1;
  }
  function drawPlanets(state, sky) {
    const color = colorOf(state, 'orbit');
    const look = lookOf(state, 'orbit');
    const P = vxPalette(color);
    const k = rise('orbit');
    const { player } = state;
    sky.list.forEach((orb, i) => {
      if (!near(orb.x, orb.y, 100)) return;
      const far = Math.hypot(orb.x - player.x, orb.y - player.y + 14);
      ctx.lineCap = 'round';
      for (let j = 0; j < 3; j++) { // 지나온 길: 굵은 데서 가는 데로
        ctx.globalAlpha = k * (0.34 - j * 0.1);
        ctx.strokeStyle = j ? P[2] : P[3];
        ctx.lineWidth = orb.r * (0.9 - j * 0.24);
        ctx.beginPath();
        ctx.arc(player.x, player.y - 14, far, (orb.a || 0) - 0.3 - j * 0.26, (orb.a || 0) - 0.04 - j * 0.22);
        ctx.stroke();
      }
      ctx.globalAlpha = k;
      arPut(ctx, 'planet', orb.x, orb.y, orb.r * 1.34 * (0.6 + 0.4 * k), i % 2 ? 0.5 : -0.32, color, look, i % 2 ? -1 : 1, 1);
    });
    ctx.globalAlpha = 1;
  }

  function drawCast(state, it) {
    const { player } = state;
    const color = colorOf(state, it.weapon);
    const look = lookOf(state, it.weapon);
    const { t } = state;
    switch (it.kind) {
      case 'finish': // 꽂힌 뒤는 터지는 빛 위에(drawFx)
        if (!it.hit && near(it.x, it.y - 120, 320)) gfDrop(ctx, it.weapon, it.x, it.y, it.r, clamp(1 - (it.at - t) / META.forge.finish.drop, 0, 1), 0, META.forge.finish.stay, finOf(state, it.weapon), clock);
        break;
      case 'cut': {
        if (!near(it.x, it.y, it.len / 2)) break;
        if (t < it.at) {
          const k = windup(state, it);
          avCutLine(ctx, it.x, it.y, it.a, it.len, k, color);
        } else {
          const k = (t - it.at) / 0.46;
          avCut(ctx, it.x, it.y, it.a, it.len * 1.1, it.half * 1.25, k, color);
          // 큰 칼이 줄을 따라 지나간다
          const go = clamp((t - it.at) / 0.13, 0, 1);
          if (go < 1) arPut(ctx, 'swatter', it.x + Math.cos(it.a) * it.len * (go - 0.5) * 0.9, it.y + Math.sin(it.a) * it.len * (go - 0.5) * 0.9, 92, it.a, color, look);
        }
        break;
      }
      case 'tide': {
        if (!near(it.x, it.y, it.half + 120)) break;
        const gone = it.run - it.left;
        const k = clamp(gone / 130, 0, 1) * clamp(it.left / 150, 0, 1);
        avWave(ctx, it.x, it.y, it.a, it.half * (0.72 + 0.28 * k), it.crest ? 108 : 146, color, k * (it.crest ? 0.8 : 1), true, clock);
        break;
      }
      case 'smite': {
        if (!near(it.x, it.y, 260)) break;
        const R = it.r * 0.86;
        const ground = it.y + 12;
        if (t < it.at) { // 하늘에 떠올랐다가 마지막 삼 분의 일에 내리꽂힌다
          const k = windup(state, it);
          const drop = k < 0.66 ? 1 : 1 - easeInCubic((k - 0.66) / 0.34);
          const high = 250 * drop * (0.84 + 0.16 * easeOutCubic(Math.min(1, k * 1.8)));
          if (k > 0.66) avPlunge(ctx, it.x, ground - high - R * 0.9, R * 1.3, 260, color, (k - 0.66) / 0.34);
          ctx.globalAlpha = clamp(k * 3.4, 0, 1);
          arPut(ctx, 'hammer', it.x, ground - high - R * 0.84, R, 0, color, look);
          ctx.globalAlpha = 1;
        }
        break; // 내리꽂힌 뒤의 망치는 터지는 빛 위에(drawFx)
      }
      case 'tiger': {
        const k = windup(state, it);
        const after = clamp((t - it.at) / 0.6, 0, 1);
        const big = it.hit ? 1.16 - 0.1 * easeOutCubic(clamp((t - it.at) / 0.2, 0, 1)) : 0.62 + 0.38 * easeOutBack(k);
        const shake = it.hit && after < 0.6 ? Math.sin(clock * 90) * 2.4 : 0;
        ctx.globalAlpha = it.hit ? 1 - clamp((after - 0.55) / 0.45, 0, 1) : clamp(k * 2.4, 0, 1);
        arPut(ctx, 'tiger', it.x + shake, it.y - 118, 66 * big, 0, color, look); // 주인공 머리 위: 얼굴이 몸을 가리지 않는다
        ctx.globalAlpha = 1;
        break;
      }
      case 'toll':
        avRoar(ctx, it.x, it.y, it.max, clamp(it.r / it.max, 0.01, 0.99) * 0.8, color);
        break;
      case 'claw':
        if (t > it.at - 0.05 && near(it.x, it.y, it.r)) avClaw(ctx, it.x, it.y, it.r * 1.16, it.a, clamp((t - it.at + 0.05) / 0.46, 0.001, 0.999), color);
        break;
      case 'hole': {
        if (!near(it.x, it.y, it.pull)) break;
        const evo = evoSpec(state, 'bubble');
        const k = easeOutCubic(clamp((t - it.t0) / evo.grow, 0, 1));
        const end = clamp((it.until - t) / 0.16, 0, 1); // 터지기 직전 한 점으로 오그라든다
        avHole(ctx, it.x, it.y, it.pull * 0.86 * (0.3 + 0.7 * end), clock, color, k);
        break;
      }
      case 'arrow': {
        if (t < it.t0 || !near(it.x, it.y - it.z, 60)) break;
        const evo = evoSpec(state, 'firefly');
        const vy = (it.y1 - it.y0) - evo.high * 4 * (1 - 2 * it.k);
        const a = Math.atan2(vy, it.x1 - it.x0);
        avTrail(ctx, it.x, it.y - it.z, a, 52, 8, clock + it.id, color, clamp(it.k * 6, 0, 1));
        arPut(ctx, 'arrow', it.x, it.y - it.z, 21, a, color, look);
        break;
      }
      case 'comet': {
        if (!near(it.x, it.y, 420)) break;
        const k = clamp((1 - it.left / it.from) * 5, 0, 1);
        avTrail(ctx, it.x, it.y, it.a, 250, it.r * 0.95, clock, color, k);
        ctx.globalAlpha = k;
        arPut(ctx, 'meteor', it.x, it.y, it.r * 1.16, clock * 7, color, look);
        ctx.globalAlpha = 1;
        break;
      }
      case 'beam': {
        const cos = Math.cos(it.a);
        const sin = Math.sin(it.a);
        if (!it.lit) avCharge(ctx, it.x + cos * 26, it.y + sin * 26, 42, windup(state, it), clock, color);
        else avBeam(ctx, it.x + cos * 26, it.y + sin * 26, it.a, it.len, it.half * 0.92, clock, color, clamp((t - it.at) / 0.06, 0, 1) * clamp((it.until - t) / 0.14, 0, 1));
        break;
      }
      case 'nova':
        if (!it.hit) avCharge(ctx, it.x, it.y, 92, windup(state, it), clock, color);
        break;
      case 'thrust': {
        const evo = evoSpec(state, 'hoop');
        const at = lerp(it.r, it.to, easeOutCubic(it.k));
        const P = vxPalette(color);
        for (let i = 0; i < evo.swords; i++) {
          const a = it.a + (i / evo.swords) * TAU;
          const x = it.x + Math.cos(a) * at;
          const y = it.y + Math.sin(a) * at;
          if (!near(x, y, 70)) continue;
          ctx.globalAlpha = 1 - clamp((it.k - 0.72) / 0.28, 0, 1);
          avTrail(ctx, x + Math.cos(a) * 18, y + Math.sin(a) * 18, a, 40 + (at - it.r) * 1.1, 11, clock + i, color, 0.8);
          arPut(ctx, 'blade', x, y, 44, a, color, look);
        }
        ctx.globalAlpha = 0.5 * (1 - it.k);
        ctx.strokeStyle = P[4];
        ctx.lineWidth = 10 * (1 - it.k) + 1;
        ctx.beginPath();
        ctx.arc(it.x, it.y, at + 26, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
        break;
      }
      case 'moon': {
        if (!near(it.x, it.y, 130)) break;
        const a = Math.atan2(it.vy || 0, it.vx || 1);
        const v = clamp(Math.hypot(it.vx, it.vy) / 500, 0.1, 1.2);
        const dim = offHero(player, it.x, it.y, 20, 60);
        for (let i = 3; i >= 0; i--) {
          ctx.globalAlpha = dim * (i ? 0.34 - i * 0.08 : 1);
          arPut(ctx, 'moon', it.x - Math.cos(a) * i * 20 * v, it.y - Math.sin(a) * i * 20 * v, it.r * 1.02 * (1 - i * 0.05), a, color, look);
        }
        ctx.globalAlpha = 1;
        break;
      }
      case 'lava': {
        if (t < it.t0 || !near(it.x, it.y, 160)) break;
        const h = Math.sin(it.k * Math.PI) * 96 + 40 * (1 - it.k);
        const up = Math.cos(it.k * Math.PI) * 96 * Math.PI - 40;
        caFireball(ctx, it.x, it.y - h, 13, Math.atan2(it.y1 - it.y0 - up, it.x1 - it.x0), clock + it.id, color);
        break;
      }
      default:
        break;
    }
  }

  // ── 폭발 층 ──
  function drawFx(state) {
    if (!state.draft) return;
    for (const it of items) {
      if (it.t <= 0 || !near(it.x, it.y, it.r + 120)) continue;
      const k = clamp(it.t / it.dur, 0.001, 0.999);
      if (it.kind === 'erupt') caErupt(ctx, it.x, it.y, it.r, k, clock, it.color);
      else if (it.kind === 'roar') avRoar(ctx, it.x, it.y, it.r, k, it.color);
      else if (it.kind === 'pop') avNova(ctx, it.x, it.y, it.r, k, it.color, it.seed);
      else {
        if (it.rays) novaRays(it, k);
        avNova(ctx, it.x, it.y, it.r, k, it.color, it.seed);
      }
    }
    if (state.tools) for (const it of state.tools.casts) if (it.kind === 'finish' && it.hit && near(it.x, it.y, 260)) {
      const { player } = state;
      const over = Math.abs(player.x - it.x) < it.r * 0.7 && player.y < it.y + 20 && player.y > it.y - it.r * 1.5; // 주인공을 덮으면 옅게
      gfDrop(ctx, it.weapon, it.x, it.y, it.r, 1, Math.max(0.001, state.t - it.at), META.forge.finish.stay, finOf(state, it.weapon), clock, over ? 0.45 : 1);
    }
    if (fusedEl(state, 'flail') && state.tools) for (const it of state.tools.casts) if (it.kind === 'smite' && state.t >= it.at && near(it.x, it.y, 260)) drawStruck(it, state);
  }
  // 바닥에 꽂힌 망치: 눌렸다 펴지며 잠깐 서 있다가 사라진다
  function drawStruck(it, state) {
    const R = it.r * 0.86;
    const ground = it.y + 12;
    const gone = state.t - it.at;
    const color = colorOf(state, 'flail');
    const hop = gone < 0.1 ? 1 - gone / 0.1 : 0;
    ctx.globalAlpha = 1 - clamp((gone - 0.24) / 0.22, 0, 1);
    avPlunge(ctx, it.x, ground - R * 0.9, R * 1.3, 230, color, 1 - clamp(gone / 0.16, 0, 1));
    arPut(ctx, 'hammer', it.x, ground - R * 0.84 * (1 - 0.12 * hop), R, 0, color, forgeLook(forgeStar(state, 'flail')), 1 + 0.1 * hop, 1 - 0.12 * hop);
    ctx.globalAlpha = 1;
  }
  // 초신성의 빛살: 열 갈래 긴 빛이 화면 끝까지 뻗는다
  function novaRays(it, k) {
    const { rays, rayLen, rayHalf } = it.rays;
    for (let i = 0; i < rays; i++) avCut(ctx, it.x + Math.cos(it.seed + (i / rays) * TAU) * rayLen * 0.52, it.y + Math.sin(it.seed + (i / rays) * TAU) * rayLen * 0.52, it.seed + (i / rays) * TAU, rayLen, rayHalf * 0.8, k * 1.25, it.color);
  }
  return { reset, handle, update, drawUnder, collect, drawItem, addLights, drawWorld, drawFx };
}
