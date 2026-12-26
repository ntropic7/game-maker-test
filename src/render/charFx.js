// v0.31 캐릭터마다 따로 나오는 무기와 그 진화를 판 위에 놓는다(움직임 core/charTools.js, 모습 charArt.js · buildArt.js, 때리는 순간 strikeFx.js).
// 피오: 산탄 → 해바라기 · 저격 → 빛의 창 · 핑퐁 → 핀볼 · 분신 → 수호신 / 다올: 실 → 오로라 · 장판 → 꽃밭 · 바늘 → 재봉틀 · 올가미 → 실뜨기 · 연 → 봉황
// 도담: 모루 → 초가집 · 수레 → 기관차. 진화 전에는 언제나 금빛('light'), 진화하면 속성 색이다.
// 층: 눕는 것(장판 · 해바라기 · 철길 · 땀 · 그림자)은 인물 아래, 서 있는 것(분신 · 모루 · 초가집 · 수레 · 기둥)은 몹과 앞뒤를 가리고, 나머지는 조명 위.
// evoFx.js가 castFx.js와 함께 부른다. 인터페이스도 castFx와 같다. 상태는 읽기만 한다.
import { TAU, clamp, easeOutCubic, lerp } from '../core/math.js';
import { evoSpec, KIT_ELEMENTS, KIT_WEAPONS, TOOL_SPEC, fusedEl, kitDef, kitFor } from '../core/kit.js';
import { itemChar } from '../core/items.js';
import { trainAt } from '../core/charTools.js';
import { isOnScreen, punchCamera } from './camera.js';
import { GAIT_STRIDE, gaitTurn } from './gait.js';
import { buAnvil, buCart, buHouse, buPuff, buRails, buShade, buTrain, buWarm } from './buildArt.js';
import {
  chAimLine, chAurora, chBall, chBeam, chCradle, chFeather, chFlare, chFlower, chGuardian, chKite, chLace, chLasso, chMeadow, chMuzzle, chNeedle, chPetals, chPhoenix, chPost, chReticle, chSeam, chSeed, chSew, chShot, chSpear, chSpiritPut, chSteel, chStitches, chSunflower, chWarm,
} from './charArt.js';
import { lyCord } from './toolLight.js';
import { taColor } from './toolArt.js';
import { vxPalette } from './vfxArt.js';

const HX_MAX = 40;
const HX_KINDS = new Set(['snipe', 'spear', 'guardian', 'field', 'garden', 'post', 'petal', 'stab', 'seam', 'lasso', 'cradle', 'feather', 'anvil', 'house', 'cart', 'bloom', 'flare', 'sew', 'phoenix', 'train']);
const HX_IDS = Object.freeze(KIT_WEAPONS.filter(weapon => weapon.chars).map(weapon => weapon.id));
const HX_ELEMENTS = Object.freeze(KIT_ELEMENTS.map(el => el.id));
const hxFall = k => 1 - k * k; // 떨어지는 높이: 천천히 떨어지기 시작해 바닥에서 가장 빠르다

export function createCharFx({ ctx, camera, particles, strikes }) {
  let clock = 0;
  let items = []; // 때린 뒤의 여운 { kind, t, dur, … }
  let puffs = []; // 기관차가 남긴 연기 { x, y, t, color }
  let puffAt = 0;
  let veilK = 0; // 오로라가 서는 정도
  const warmed = new Set();
  const spot = { x: 0, y: 0, a: 0 };

  function reset() {
    items = [];
    puffs = [];
    puffAt = 0;
    veilK = 0;
  }
  const near = (x, y, r = 60) => isOnScreen(camera, x, y, r);
  function push(item) {
    if (items.length >= HX_MAX) items.shift();
    item.t = 0;
    items.push(item);
  }
  const colorOf = (state, weapon) => taColor(fusedEl(state, weapon)) || 'light';
  const has = (state, weapon) => state.cards.owned[weapon] > 0;
  const bare = (state, weapon) => has(state, weapon) && !fusedEl(state, weapon);
  // 내 몸에 겹치면 옅게: 어디서든 주인공은 보인다
  const offHero = (player, x, y, inner, span, least = 0.3) => clamp((Math.hypot(x - player.x, y - player.y + 18) - inner) / span, least, 1);

  // ── 사건 ──
  function handle(event, state) {
    const { type, kind } = event;
    if ((type !== 'castHit' && type !== 'castStart') || !HX_KINDS.has(kind)) return false;
    if (type === 'castStart') {
      if (kind === 'spear' && near(event.x, event.y)) particles.burst(event.x, event.y, 4, { kind: 'spark', speed: 200, life: 0.2, size: 2, color: '#ffffff' });
      return true;
    }
    const { x, y, r } = event;
    if (!near(x, y, r + 80)) return true;
    const color = colorOf(state, event.weapon);
    const power = event.power || 1;
    switch (kind) {
      case 'snipe':
        if (event.hits) strikes.strike(x, y, r, color, { power, ground: false, dust: 0, a: event.a });
        break;
      case 'guardian':
        strikes.strike(x + Math.cos(event.a) * r * 0.62, y + Math.sin(event.a) * r * 0.62, r * 0.46, color, { power, dust: 8, a: event.a });
        break;
      case 'field':
      case 'garden':
        strikes.strike(x, y, r * 0.84, color, { power, dust: 3, rays: false, ground: false });
        break;
      case 'post':
        strikes.strike(x, y, r * 0.84, color, { power, ground: false, dust: 2 });
        break;
      case 'petal':
        push({ kind: 'petals', dur: 0.5, x, y: y - 10, r: r * 1.1, color, seed: Math.floor(Math.random() * 97) });
        strikes.strike(x, y - 8, r * 0.5, color, { power, ground: false, dust: 0, rays: false });
        break;
      case 'stab':
        strikes.strike(x, y, r * 0.66, color, { power, dust: 2 });
        break;
      case 'seam': // 실이 한 번에 당겨진다: 땀을 따라 가운데에서 양 끝으로 번쩍인다
        for (const k of [0, -0.42, 0.42, -0.84, 0.84]) strikes.strike(x + Math.cos(event.a) * r * k, y + Math.sin(event.a) * r * k, 46, color, { power: k ? 0.5 : power, ground: false, dust: k ? 2 : 4, rays: !k, delay: Math.abs(k) * 0.06 });
        break;
      case 'lasso':
        strikes.strike(x, y, r, color, { power, dust: 6 });
        break;
      case 'cradle':
        strikes.strike(x, y, r, color, { power, dust: 10 });
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU;
          particles.spawn({ kind: 'spark', x: x + Math.cos(a) * r * 0.5, y: y + Math.sin(a) * r * 0.4, vx: Math.cos(a) * 330, vy: Math.sin(a) * 280, drag: 3, size: 2.6, life: 0.34, color: '#ffffff' });
        }
        break;
      case 'feather':
        strikes.strike(x, y, r * 0.78, color, { power, ground: false, dust: 2 });
        break;
      case 'anvil':
        strikes.strike(x, y, r, color, { power, dust: 9 });
        punchCamera(camera, 0, 1, 2.4 * power);
        break;
      case 'house':
        strikes.strike(x, y, event.second ? r * 0.92 : r, color, { power, dust: event.second ? 14 : 10, rays: !event.second, ground: !event.second });
        punchCamera(camera, 0, 1, event.second ? 2 : 5);
        break;
      case 'cart':
        strikes.strike(x, y - 8, r, color, { power, dust: 7 });
        particles.burst(x, y - 14, 8, { speed: 230, life: 0.45, size: 3, color: vxPalette(color)[3], gravity: 420 });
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
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.t += dt / 0.8;
      p.y -= 26 * dt;
      if (p.t >= 1) puffs.splice(i, 1);
    }
    const tools = state && state.tools;
    if (!tools || !state.draft) return;
    const veil = fusedEl(state, 'silk') && state.thread && state.thread.points.length > 6;
    veilK += ((veil ? 1 : 0) - veilK) * (1 - Math.exp(-6 * dt));
    puffAt -= dt;
    if (puffAt <= 0) {
      puffAt = 0.07;
      for (const it of tools.casts) {
        if (it.kind !== 'train' || it.s < 10 || it.s > it.long || puffs.length > 26) continue;
        const { x, y, a } = trainAt(it, it.s, spot);
        const s = it.r / 30;
        puffs.push({ x: x + Math.cos(a) * 14 * s, y: y + Math.sin(a) * 14 * s - 54 * s, t: 0, color: colorOf(state, 'cart') });
      }
    }
    warm(state);
  }
  // 이 캐릭터가 뽑을 수 있는 무기는 판이 시작되고 나서, 진화한 모습은 짝이 모여 갈 때 미리 굽는다(한 프레임에 하나씩)
  function warm(state) {
    const { owned } = state.cards;
    const char = itemChar(state);
    for (const id of HX_IDS) {
      if (!kitFor(kitDef(id), char)) continue;
      const mine = fusedEl(state, id);
      const list = [];
      if (!mine && (owned[id] || state.t > 2)) list.push('light');
      if (mine) list.push(taColor(mine));
      else if ((owned[id] || 0) >= 4) for (const el of HX_ELEMENTS) if ((owned[el] || 0) >= 2) list.push(taColor(el));
      for (const color of list) {
        const key = `${id}|${color}`;
        if (warmed.has(key)) continue;
        if (!chWarm(id, color) && !buWarm(id, color)) warmed.add(key);
        return;
      }
    }
  }

  // ── 인물 아래 ──
  function shade(x, y, rx, a) {
    ctx.fillStyle = `rgba(6,8,18,${a})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, rx * 0.4, 0, 0, TAU);
    ctx.fill();
  }
  const fieldK = (state, it) => clamp((state.t - it.at) / 0.18, 0, 1) * clamp((it.until - state.t) / 0.4, 0, 1);
  function drawUnder(state) {
    if (!state.draft || !state.tools || state.phase === 'fallen') return;
    const { tools, player } = state;
    for (const it of tools.casts) {
      if (it.kind !== 'train' && it.kind !== 'sew' && !near(it.x, it.y, 190)) continue;
      const color = colorOf(state, it.weapon);
      switch (it.kind) {
        case 'field':
          if (state.t >= it.at) chLace(ctx, it.x, it.y, it.r * (0.7 + 0.3 * easeOutCubic(clamp((state.t - it.at) / 0.16, 0, 1))), clock * 0.35 + it.id, color, 0.95 * fieldK(state, it));
          break;
        case 'garden': {
          const k = fieldK(state, it);
          chMeadow(ctx, it.x, it.y, it.r, color, 0.8 * k);
          for (let i = 0; i < it.flowers.length; i++) {
            const flower = it.flowers[i];
            chFlower(ctx, flower.x, flower.y + 8, 0.74, clamp((state.t - flower.at) / 0.28 + 0.5, 0, 1), clock, i + it.id, color, k);
          }
          break;
        }
        case 'sprout':
          chFlower(ctx, it.x, it.y + 6, 0.74, clamp((state.t - it.t0) / Math.max(0.06, it.at - it.t0), 0, 1), clock, it.id, color, 1);
          break;
        case 'anvil':
          if (!it.hit) buShade(ctx, it.x, it.y, it.r, clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1));
          break;
        case 'house':
          if (!it.hit) buShade(ctx, it.x, it.y, it.r, clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1));
          break;
        case 'phoenix':
          if (Math.abs(it.k * 2 - 1) < 0.8) shade(it.x, it.cy + 34, 70, 0.26);
          break;
        case 'cart':
          shade(it.x, it.y + 2, it.r * 0.9, 0.3);
          break;
        case 'train': {
          const lay = Math.max(0.05, it.go - it.t0);
          const cars = evoSpec(state, 'cart').cars * evoSpec(state, 'cart').gap;
          buRails(ctx, it, it.long * easeOutCubic(clamp((state.t - it.t0) / lay, 0, 1)), Math.max(0, it.s - cars - 24), color, 0.8);
          break;
        }
        case 'sew': {
          const done = clamp((it.i - 1) / (it.n - 1), 0, 1) * it.len;
          const out = it.pulled ? 1 - clamp((state.t - it.pullAt - 0.08) / 0.26, 0, 1) : 1;
          chStitches(ctx, it.x0, it.y0, it.a, done, it.pullAt ? clamp((state.t - it.pullAt + 0.12) / 0.12, 0, 1) : 0, color, out);
          break;
        }
        default:
          break;
      }
    }
    if (fusedEl(state, 'scatter') && tools.scatter && tools.scatter.bloom) {
      const { bloom } = tools.scatter;
      const hot = bloom.left > 0 ? 1 : clamp(1 - (state.t - bloom.at - evoSpec(state, 'scatter').span) / 0.3, 0, 1) * (bloom.at > 0 ? 1 : 0);
      chSunflower(ctx, player.x, player.y - 2, 58, clock * 0.4 + hot * clock * 1.6, clamp((state.t - bloom.born) / 0.4, 0, 1), hot, colorOf(state, 'scatter'), 0.6 + 0.35 * hot);
    }
    if (bare(state, 'needle') && tools.needle) {
      for (const seam of tools.needle.seams) {
        const k = seam.until === Infinity ? 1 : clamp((seam.until - state.t) / 0.35, 0, 1);
        if (near((seam.x0 + seam.x1) / 2, (seam.y0 + seam.y1) / 2, 190)) chSeam(ctx, seam.x0, seam.y0, seam.x1, seam.y1, clock, 'light', 0.62 * k, 2.6);
      }
    }
    if (bare(state, 'pong') && tools.pong) for (const ball of tools.pong.list) if (near(ball.x, ball.y)) shade(ball.x, ball.y + 12, 9, 0.28);
    if (has(state, 'kite') && tools.kite) for (const kite of tools.kite.list) if (near(kite.x, kite.y)) shade(kite.x, kite.y + 46, 16, 0.18);
  }

  function addLights(lighting, state) {
    if (!state.draft || !state.tools) return;
    const { tools, player } = state;
    let used = 0;
    const lit = (x, y, r, a, color, warmth = 0.18) => {
      if (used >= 26 || !near(x, y, r)) return;
      used++;
      lighting.add(x, y, r, a, vxPalette(color)[2], warmth);
    };
    for (const it of tools.casts) {
      const color = colorOf(state, it.weapon);
      switch (it.kind) {
        case 'field': lit(it.x, it.y, it.r * 1.35, 0.85 * fieldK(state, it), color, 0.12); break;
        case 'garden': lit(it.x, it.y, it.r * 1.4, 0.85 * fieldK(state, it), color, 0.14); break;
        case 'sprout': lit(it.x, it.y, 40, 0.6, color, 0.08); break;
        case 'spear': lit(it.x, it.y, 90, 0.9, color); break;
        case 'guardian': lit(it.x, it.y - 60, 200, 0.85, color, 0.12); break;
        case 'sew': lit(it.x, it.y - 30, 150, 0.95, color, 0.16); break;
        case 'lasso':
        case 'cradle': lit(it.x, it.y, it.r * 1.25, 0.8, color, 0.12); break;
        case 'phoenix': lit(it.x, it.y, 190, 1, color, 0.24); break;
        case 'feather': lit(it.x, it.y - 20, 50, 0.7, color, 0.1); break;
        case 'anvil': lit(it.x, it.y - 20, it.r * 1.6, 0.85, color, 0.12); break;
        case 'house': lit(it.x, it.y - 50, it.r * 1.5, 0.95, color, 0.16); break;
        case 'cart': lit(it.x, it.y - 16, 84, 0.9, color); break;
        case 'train':
          for (let i = 0; i < evoSpec(state, 'cart').cars; i += 2) {
            const s = it.s - i * evoSpec(state, 'cart').gap;
            if (s < 0 || s > it.long) continue;
            const { x, y, a } = trainAt(it, s, spot);
            lit(x, y, 90, 0.95, color);
            if (!i) lit(x + Math.cos(a) * 110, y + Math.sin(a) * 110, 90, 0.7, color, 0.1);
          }
          break;
        default: break;
      }
    }
    if (tools.scatter && has(state, 'scatter')) {
      for (let i = 0; i < tools.scatter.list.length; i += 4) lit(tools.scatter.list[i].x, tools.scatter.list[i].y, 40, 0.5, colorOf(state, 'scatter'), 0.06);
      if (tools.scatter.bloom && fusedEl(state, 'scatter')) lit(player.x, player.y, 110, 0.6, colorOf(state, 'scatter'), 0.1);
    }
    if (tools.pong && has(state, 'pong')) {
      for (const ball of tools.pong.list) lit(ball.x, ball.y, 44, 0.7, 'light', 0.08);
      if (tools.pong.table && fusedEl(state, 'pong')) {
        for (const post of tools.pong.table.posts) lit(post.x, post.y, 52, 0.7, colorOf(state, 'pong'), 0.1);
        lit(tools.pong.ball.x, tools.pong.ball.y, 90, 0.95, colorOf(state, 'pong'));
      }
    }
    if (tools.twin && bare(state, 'twin')) for (const twin of tools.twin.list) lit(twin.x, twin.y - 20, 60, 0.7, 'light', 0.08);
    if (tools.kite && bare(state, 'kite')) for (const kite of tools.kite.list) lit(kite.x, kite.y, 60, 0.75, 'light', 0.08);
    if (tools.needle && bare(state, 'needle')) for (const seam of tools.needle.seams) for (const k of [0.25, 0.75]) lit(lerp(seam.x0, seam.x1, k), lerp(seam.y0, seam.y1, k), 60, 0.4, 'light', 0.04);
    if (veilK > 0.05 && state.thread) {
      const { points } = state.thread;
      for (let i = 0; i < points.length; i += 14) lit(points[i].x, points[i].y - 24, 66, 0.7 * veilK, colorOf(state, 'silk'), 0.1);
    }
  }

  // ── 몹과 앞뒤를 가리는 것 ──
  function collect(add, state) {
    const { tools } = state;
    if (!state.draft || !tools || state.phase === 'fallen') return;
    if (tools.twin && bare(state, 'twin')) for (const twin of tools.twin.list) if (near(twin.x, twin.y)) add(twin.y - 0.4, twin, 0);
    for (const it of tools.casts) {
      if (it.kind === 'anvil') { if (near(it.x, it.y, 340)) add(it.y + 2, it, 1); } else if (it.kind === 'house') { if (near(it.x, it.y, 420)) add(it.y + 8, it, 2); } else if (it.kind === 'cart' && near(it.x, it.y, 80)) add(it.y + 2, it, 3);
    }
    if (tools.pong && tools.pong.table && fusedEl(state, 'pong')) for (const post of tools.pong.table.posts) if (near(post.x, post.y)) add(post.y, post, 4);
  }
  function drawItem(item, state) {
    const it = item.ref;
    switch (item.a) {
      case 0: {
        const turn = gaitTurn(it, GAIT_STRIDE.pio, clock);
        const name = it.moving ? `w${Math.floor((((turn % 1) + 1) % 1) * 12) % 12}` : `i${Math.floor(clock * 2.4 + it.id) % 4}`;
        const kick = clamp(1 - (state.t - it.shotAt) / 0.1, 0, 1);
        chSpiritPut(ctx, 'pio', name, it.x - it.facing * kick * 2.4, it.y, 0.9, 'light', it.facing < 0, 0.78 * offHero(state.player, it.x, it.y - 18, 8, 30, 0.35), true);
        break;
      }
      case 1: {
        const k = clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1);
        const after = state.t - it.at;
        buAnvil(ctx, it.x, it.y, it.r * 0.7, it.hit ? 0 : 300 * hxFall(k), colorOf(state, 'anvil'), it.hit ? 1 - clamp((after - 0.16) / 0.26, 0, 1) : clamp(k * 4, 0, 1), it.hit ? Math.exp(-after * 14) * Math.cos(after * 34) : -0.3 * k);
        break;
      }
      case 2: {
        const evo = evoSpec(state, 'anvil');
        const k = clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1);
        const after = state.t - it.at;
        // 떨어져 납작해졌다가 한 번 퉁 튀어 오르고, 두 번째로 내려앉은 뒤 사라진다
        const hop = after > 0 && after < evo.second ? Math.sin((after / evo.second) * Math.PI) * 34 : 0;
        const last = after - (after >= evo.second ? evo.second : 0);
        buHouse(ctx, it.x, it.y, it.r, it.hit ? hop : 420 * hxFall(k), colorOf(state, 'anvil'), it.hit === 2 ? 1 - clamp((last - 0.18) / 0.3, 0, 1) : clamp(k * 4, 0, 1), it.hit ? Math.exp(-last * 13) * Math.cos(last * 30) * (after >= evo.second ? 0.6 : 1) : -0.24 * k);
        break;
      }
      case 3:
        buCart(ctx, it.x, it.y + 4, it.r * 0.76, it.a, clock, colorOf(state, 'cart'), clamp((state.t - it.t0) / 0.1, 0, 1));
        break;
      case 4:
        chPost(ctx, it.x, it.y, 0.82, state.t - it.hitAt, colorOf(state, 'pong'), 0.95 * offHero(state.player, it.x, it.y, 16, 40, 0.5));
        break;
      default:
        break;
    }
  }

  // ── 조명 위 ──
  function drawWorld(state) {
    if (!state.draft || !state.tools || state.phase === 'fallen') return;
    const { tools, player } = state;
    const hx = player.x + (player.facing < 0 ? -6 : 6); // 실과 줄을 쥔 손
    const hy = player.y - 22;
    // 연줄 · 연
    if (tools.kite && bare(state, 'kite')) {
      for (const kite of tools.kite.list) {
        ctx.globalAlpha = 0.72;
        lyCord(ctx, hx, hy, kite.x, kite.y, clock, undefined, 2.2);
        ctx.globalAlpha = 1;
        if (near(kite.x, kite.y)) chKite(ctx, kite.x, kite.y, kite.r * 0.7, kite.a, clock + kite.id, 'light', 0.94 * offHero(player, kite.x, kite.y, 10, 40, 0.4));
      }
    }
    if (tools.scatter && has(state, 'scatter')) {
      const evo = fusedEl(state, 'scatter');
      const color = colorOf(state, 'scatter');
      for (const shot of tools.scatter.list) {
        if (!near(shot.x, shot.y, 30)) continue;
        const a = Math.atan2(shot.vy, shot.vx);
        const out = clamp(shot.left / 46, 0, 1);
        if (shot.seed) { if (evo) chSeed(ctx, shot.x, shot.y, a, shot.r, color, out); } else if (!evo) chShot(ctx, shot.x, shot.y, a, shot.r * 0.86, color, out);
      }
    }
    if (tools.twin && bare(state, 'twin')) for (const shot of tools.twin.shots) if (near(shot.x, shot.y, 30)) chShot(ctx, shot.x, shot.y, Math.atan2(shot.vy, shot.vx), shot.r * 0.8, 'light', 0.92 * clamp(shot.left / 40, 0, 1));
    if (tools.snipe && has(state, 'snipe')) {
      if (!fusedEl(state, 'snipe')) {
        for (const aim of tools.snipe.aims) {
          if (aim.hit || state.t < aim.t0) continue;
          const k = clamp((state.t - aim.t0) / Math.max(0.05, aim.at - aim.t0), 0, 1);
          const tx = aim.x + Math.cos(aim.a) * aim.d;
          const ty = aim.y + Math.sin(aim.a) * aim.d;
          chAimLine(ctx, aim.x + Math.cos(aim.a) * 22, aim.y + Math.sin(aim.a) * 22, tx, ty, clock, 'light', 0.6 * Math.min(1, k * 3));
          chReticle(ctx, tx, ty, 21, k, 'light', Math.min(1, k * 3));
        }
      } else if (tools.snipe.spears) {
        const color = colorOf(state, 'snipe');
        for (const spear of tools.snipe.spears) {
          const k = clamp((state.t - spear.t0) / Math.max(0.1, spear.readyAt - spear.t0), 0, 1);
          if (k > 0) chSpear(ctx, spear.x, spear.y + Math.sin(clock * 3 + spear.a * 5) * 2.4, spear.a, 0.4 * (0.4 + 0.6 * easeOutCubic(k)), color, (state.t >= spear.readyAt ? 0.95 : 0.5) * k);
        }
      }
    }
    if (tools.pong && has(state, 'pong')) {
      if (!fusedEl(state, 'pong')) {
        for (const ball of tools.pong.list) {
          if (!near(ball.x, ball.y)) continue;
          const up = Math.sin(clamp(ball.run / ball.leg, 0, 1) * Math.PI) * Math.min(38, ball.leg * 0.24);
          chBall(ctx, ball.x, ball.y - up, ball.r, clock * 12 + ball.id, ball.vx, ball.vy, 'light', offHero(player, ball.x, ball.y, 6, 24, 0.5));
        }
      } else if (tools.pong.ball && tools.pong.table) {
        const { ball } = tools.pong;
        chSteel(ctx, ball.x, ball.y, ball.r * 0.86, ball.vx, ball.vy, colorOf(state, 'pong'), offHero(player, ball.x, ball.y, 14, 46, 0.42));
      }
    }
    if (tools.needle && bare(state, 'needle')) for (const item of tools.needle.list) if (near(item.x, item.y)) chNeedle(ctx, item.x, item.y, item.a, 0.78, 'light', 1);
    // 오로라: 실 위에 선 장막과 그 위를 달리는 빛
    if (veilK > 0.03 && state.thread && fusedEl(state, 'silk')) {
      const color = colorOf(state, 'silk');
      chAurora(ctx, state.thread.points, 100 * (0.4 + 0.6 * veilK), clock, color, 0.86 * veilK);
      const { flare } = tools.silk || {};
      if (flare && near(flare.x, flare.y, 90)) chFlare(ctx, flare.x, flare.y, 46, 116, color);
    }
    for (const it of tools.casts) if (it.kind === 'feather' && near(it.x, it.y, 150)) chFeather(ctx, it.x, it.y, 96 * clamp((it.at - state.t) / 0.5, 0, 1), clock, it.id, colorOf(state, 'kite'), clamp((state.t - it.t0) / 0.1, 0, 1));
    for (const p of puffs) if (near(p.x, p.y)) buPuff(ctx, p.x, p.y, clamp(p.t, 0.001, 0.999), p.color);
    for (const it of tools.casts) if (HX_KINDS.has(it.kind)) drawCast(it, state, hx, hy);
  }
  function drawCast(it, state, hx, hy) {
    const color = colorOf(state, it.weapon);
    const { player } = state;
    switch (it.kind) {
      case 'field': // 날아가 깔리기 전: 빙글빙글 도는 작은 깔개
      case 'garden': {
        if (state.t >= it.at) break;
        const k = clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1);
        const x = lerp(it.x0, it.x, k);
        const y = lerp(it.y0, it.y, k) - Math.sin(k * Math.PI) * 54;
        if (it.kind === 'field') chLace(ctx, x, y, lerp(9, it.r * 0.7, k * k), clock * 16, color, 0.95);
        else chFlower(ctx, x, y + 10, 0.9 + k * 0.5, 1, clock, it.id, color, 1);
        break;
      }
      case 'spear':
        if (near(it.x, it.y, 200)) chSpear(ctx, it.x, it.y, it.a, 0.6, color, clamp(it.left / 60, 0, 1), 1);
        break;
      case 'guardian': {
        const evo = evoSpec(state, 'twin');
        const lead = 0.13; // 때리기 이만큼 앞서 휘두르기 시작한다
        const n = clamp(Math.floor((state.t - it.at + lead) / evo.gap), 0, evo.swings - 1);
        const k = clamp((state.t - (it.at + n * evo.gap - lead)) / 0.25, 0, 1);
        const fade = clamp((state.t - it.t0) / 0.16, 0, 1) * clamp((it.end - state.t) / 0.2, 0, 1);
        chGuardian(ctx, it.x, it.y, it.a, evo.half, it.r, k * k * (3 - 2 * k), n % 2 ? -it.side : it.side, clock, color, fade);
        break;
      }
      case 'sew': {
        const evo = evoSpec(state, 'needle');
        const live = it.i > 0 && it.i < it.n;
        const since = it.stabAt === undefined ? 0 : clamp((state.t - it.stabAt) / evo.gap, 0, 1);
        const k = live ? Math.min(1, (it.i - 1 + since) / (it.n - 1)) : it.i ? 1 : 0;
        const x = it.x0 + Math.cos(it.a) * it.len * k;
        const y = it.y0 + Math.sin(it.a) * it.len * k;
        const out = clamp((state.t - it.t0) / 0.1, 0, 1) * (it.pulled ? 1 - clamp((state.t - it.pullAt) / 0.22, 0, 1) : 1);
        if (near(x, y, 180)) chSew(ctx, x, y, 0.72, live ? Math.sin(since * Math.PI) : it.i ? 0.7 : 1, Math.cos(it.a) < 0 ? -1 : 1, color, out);
        break;
      }
      case 'lasso': {
        const k = clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1);
        const r = state.t < it.at ? it.r * (0.3 + 0.7 * k) : it.now;
        const x = lerp(it.x0, it.x, k);
        const y = lerp(it.y0, it.y, k) - Math.sin(k * Math.PI) * 40;
        if (near(x, y, 160)) chLasso(ctx, x, y, r, clock, hx, hy, color, 0.95);
        break;
      }
      case 'cradle': {
        const evo = evoSpec(state, 'lasso');
        const shown = clamp((state.t - it.at) / evo.weave, 0, 1) * it.n;
        const tight = clamp((state.t - it.tightAt) / Math.max(0.05, it.until - it.tightAt), 0, 1);
        if (near(it.x, it.y, 220)) chCradle(ctx, it.x, it.y, it.now, it.a + tight * 0.5, it.n, shown, tight, clock, color, 0.95);
        break;
      }
      case 'phoenix': {
        const u = it.k * 2 - 1;
        const out = clamp(it.k / 0.12, 0, 1) * clamp((1 - it.k) / 0.12, 0, 1);
        const a = Math.atan2(it.vy, Math.abs(it.vx) || 1) * (1 - 0.3 * Math.abs(u)); // 오른쪽을 볼 때의 기울기
        if (near(it.x, it.y, 260)) chPhoenix(ctx, it.x, it.y, 0.94, it.dir < 0 ? -a : a, it.dir, clock, color, out * offHero(player, it.x, it.y, 30, 70, 0.6));
        break;
      }
      case 'train':
        buTrain(ctx, it, evoSpec(state, 'cart').cars, evoSpec(state, 'cart').gap, it.r * 0.94, clock, color, 1);
        break;
      default:
        break;
    }
  }

  // ── 폭발 층 ──
  function drawFx(state) {
    if (!state.draft || !state.tools) return;
    const { tools, player } = state;
    if (tools.scatter && bare(state, 'scatter') && tools.scatter.shotAt !== undefined) chMuzzle(ctx, player.x + Math.cos(tools.scatter.a) * 16, player.y - 12 + Math.sin(tools.scatter.a) * 16, tools.scatter.a, 74, state.t - tools.scatter.shotAt);
    if (tools.snipe && bare(state, 'snipe')) for (const aim of tools.snipe.aims) if (aim.hit) chBeam(ctx, aim.x + Math.cos(aim.a) * 14, aim.y + Math.sin(aim.a) * 14, aim.a, aim.len, TOOL_SPEC.snipe.w, state.t - aim.at);
    for (const it of items) if (it.kind === 'petals' && near(it.x, it.y, it.r)) chPetals(ctx, it.x, it.y, it.r, clamp(it.t / it.dur, 0.001, 0.999), it.seed, it.color);
  }
  return { reset, handle, update, drawUnder, collect, drawItem, addLights, drawWorld, drawFx };
}
