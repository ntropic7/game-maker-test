// 캐릭터마다 따로 나오는 무기와 그 진화를 판 위에 놓는다(움직임 core/charTools.js · armory.js · builder.js, 생김새 armoryHero.js, 놓는 그림 heroVfx.js, 때리는 순간 strikeFx.js).
// 피오: 탄환 → 섬광포(castFx.js) · 산탄 → 초신성(castFx.js) · 저격 → 빛의 창 · 연쇄탄 → 성좌 · 분신 → 수호신
// 다올: 실 → 오로라 · 장판 → 연꽃 · 은침 → 만천화우 · 올가미 → 천라지망 · 송골매 → 봉황 / 도담: 포탑 → 공성포 · 토템 → 대장군 · 철갑병 → 거신 · 바위 → 태산 · 충차 → 철마
// v0.36 오너 테스트 #13 "저격나가고 그거 창형태로되는거?말곤 무기진화해도 멋도없고" → 모두 몸이 있는 무기로 새로 그리고, 때리는 순간 굵고 하얀 것 하나가 지나간다.
// 층: 눕는 것(장판 · 연꽃 · 철길 · 그림자)은 인물 아래, 서 있는 것(분신 · 설치물 · 바위)은 몹과 앞뒤를 가리고, 나머지는 조명 위.
// evoFx.js가 castFx.js와 함께 부른다. 인터페이스도 castFx와 같다. 상태는 읽기만 한다.
import { TAU, clamp, easeInCubic, easeOutCubic, lerp } from '../core/math.js';
import { evoSpec, KIT_AWAKE, KIT_ELEMENTS, KIT_WEAPONS, TOOL_SPEC, fusedEl, fusePlus, kitDef, kitFor } from '../core/kit.js';
import { forgeLook, forgeStar, itemChar } from '../core/items.js';
import { trainAt } from '../core/charTools.js';
import { isOnScreen, punchCamera } from './camera.js';
import { GAIT_STRIDE, gaitTurn } from './gait.js';
import { arPut, arSprite } from './armoryArt.js';
import { avCut, avCutLine, avNova, avPlunge, avRoar, avSlash, avTrail, avWarm } from './armoryVfx.js';
import { afChain } from './afflictArt.js';
import { buPuff, buRails } from './buildArt.js';
import { vqFoam } from './voyageBits.js';
import { chAurora, chFlare, chReticle, chRibbon, chSpiritPut, chWarm } from './charArt.js';
import { hvBed, hvBird, hvConstellation, hvCord, hvDraw, hvFalling, hvGuardian, hvLotus, hvNet, hvPetals, hvPin, hvRifle, hvShards, hvSnare, hvStatue, hvTrain, hvTurret } from './heroVfx.js';
import { taColor, taTint } from './toolArt.js';
import { VX_FORGED, vxAwake, vxPalette, vxPlain } from './vfxArt.js';

const HX_MAX = 40;
const HX_NOVA = 4; // 한꺼번에 온전히 그리는 큰 폭발
const HX_KINDS = new Set(['snipe', 'spear', 'guardian', 'field', 'lotus', 'petals', 'embers', 'rain', 'drop', 'post', 'lasso', 'cradle', 'feather', 'anvil', 'house', 'cart', 'flare', 'phoenix', 'train']);
const HX_IDS = Object.freeze(KIT_WEAPONS.filter(weapon => weapon.chars).map(weapon => weapon.id));
const HX_ELEMENTS = Object.freeze(KIT_ELEMENTS.map(el => el.id));
// 미리 구울 그림: [진화 전, 진화 뒤]
const HX_ART = Object.freeze({
  split: [['bullet'], []], scatter: [['bullet'], []], snipe: [['rifle'], ['spear']], pong: [['chainorb'], ['star']], twin: [['bullet'], ['guardian', 'swatter']],
  silk: [[], []], blaze: [['lotus'], ['lotus', 'petal']], needle: [['needle'], ['needle']], lasso: [['snare'], ['hook']], kite: [['falcon'], ['phoenix', 'petal']],
  turret: [['gunBase', 'gun'], ['siegeBase', 'siege', 'bullet']], totem: [['totem'], ['general']], scarecrow: [['knight'], ['titan']], anvil: [['boulder'], ['mountain']], cart: [['ram'], ['loco', 'wagon']],
});
const hxDrop = k => 1 - k * k; // 떨어지는 높이: 천천히 떨어지기 시작해 바닥에서 가장 빠르다
const HX_SIEGE = 0.55; // 공성포 포탄이 나는 시간(WEAPON_FORMS.turret.flight)

export function createCharFx({ ctx, camera, particles, strikes }) {
  let clock = 0;
  let items = []; // 때린 뒤의 여운 { kind, t, dur, … }
  let puffs = []; // 철마가 남긴 연기 { x, y, t, color }
  let puffAt = 0;
  let veilK = 0; // 오로라가 서는 정도
  const warmed = new Set();
  const kicks = new Map(); // 포탑이 막 쏜 시각
  const born = new WeakMap(); // 설치물이 선 시각
  const spot = { x: 0, y: 0, a: 0 };

  function reset() {
    items = [];
    puffs = [];
    puffAt = 0;
    veilK = 0;
    kicks.clear();
  }
  const near = (x, y, r = 60) => isOnScreen(camera, x, y, r);
  function push(item) {
    if (items.length >= HX_MAX) items.shift();
    if (item.kind === 'nova' && items.reduce((n, it) => n + (it.kind === 'nova' && it.t < 0.3 ? 1 : 0), 0) >= HX_NOVA) return;
    if (item.t === undefined) item.t = 0;
    items.push(item);
  }
  const lookOf = (state, weapon) => forgeLook(forgeStar(state, weapon));
  const colorOf = (state, weapon) => taTint(state, weapon) || VX_FORGED[lookOf(state, weapon)]; // 진화 전에는 대장간 모습의 빛
  const has = (state, weapon) => state.cards.owned[weapon] > 0;
  const bare = (state, weapon) => has(state, weapon) && !fusedEl(state, weapon);
  // 내 몸에 겹치면 옅게: 어디서든 주인공은 보인다
  const offHero = (player, x, y, inner, span, least = 0.3) => clamp((Math.hypot(x - player.x, y - player.y + 18) - inner) / span, least, 1);
  const chips = (x, y, n, color, speed = 280) => particles.burst(x, y, n, { kind: 'spark', speed, life: 0.36, size: 2.6, color, gravity: 260 });
  const smoke = (x, y, n, speed = 70) => particles.burst(x, y, n, { kind: 'smoke', color: 'rgba(150,140,140,0.4)', speed, life: 0.6, size: 7, endSize: 18, additive: false, gravity: -20 });

  // ── 사건 ──
  function handle(event, state) {
    if (!state || !state.draft) return false;
    const { type, kind } = event;
    switch (type) {
      case 'turretShot':
        kicks.set(event.id, clock);
        if (near(event.x, event.y)) {
          const mx = event.x + Math.cos(event.aim) * 25;
          const my = event.y - 2 + Math.sin(event.aim) * 25;
          push({ kind: 'flash', dur: 0.1, x: mx, y: my, r: 17, a: event.aim, color: colorOf(state, 'turret') });
          particles.burst(mx, my, 2, { kind: 'spark', color: '#ffe0a0', speed: 260, life: 0.16, size: 2, angle: event.aim, spread: 0.5 });
        }
        return true;
      case 'shellShot': {
        kicks.set(event.id, clock);
        if (!near(event.x, event.y, 90)) return true;
        const a = Math.atan2(event.ty - event.y, event.tx - event.x);
        const color = colorOf(state, 'turret');
        const mx = event.x + Math.cos(a) * 52;
        const my = event.y - 18 + Math.sin(a) * 52;
        push({ kind: 'flash', dur: 0.18, x: mx, y: my, r: 46, a, color });
        chips(mx, my, 8, vxPalette(color)[3], 360);
        smoke(mx, my, 5, 90);
        punchCamera(camera, -Math.cos(a), -Math.sin(a), 1.6);
        return true;
      }
      case 'shellBoom': {
        const color = colorOf(state, 'turret');
        if (!near(event.x, event.y, event.r + 40)) return true;
        push({ kind: 'nova', dur: 0.48, x: event.x, y: event.y - 6, r: event.r * 1.04, color, seed: event.x % 7 });
        push({ kind: 'shards', dur: 0.6, x: event.x, y: event.y, r: event.r * 1.1, color, seed: Math.floor(event.x + event.y) % 90 });
        strikes.strike(event.x, event.y - 5, event.r * 0.96, color, { power: 1.4, dust: 10 });
        return true;
      }
      case 'totemPulse': {
        const color = colorOf(state, 'totem');
        const el = fusedEl(state, 'totem');
        if (!near(event.x, event.y, event.r)) return true;
        push({ kind: 'roar', dur: el ? 0.44 : 0.5, x: event.x, y: event.y, r: event.r, color });
        if (el) {
          push({ kind: 'nova', dur: 0.36, x: event.x, y: event.y - 4, r: event.r * 0.6, color, seed: 1 });
          strikes.strike(event.x, event.y, event.r * 0.6, color, { power: 0.9, dust: 6 });
        } else strikes.strike(event.x, event.y - 44, 30, color, { power: 0.4, dust: 0, ground: false });
        return true;
      }
      case 'crowStomp': {
        const color = colorOf(state, 'scarecrow');
        if (!near(event.x, event.y, event.r)) return true;
        push({ kind: 'roar', dur: 0.4, x: event.x, y: event.y, r: event.r * 1.1, color });
        push({ kind: 'shards', dur: 0.5, x: event.x, y: event.y, r: event.r, color, seed: Math.floor(event.x) % 90 });
        strikes.strike(event.x, event.y, event.r * 0.94, color, { power: 1.1, dust: 9 });
        return true;
      }
      case 'scarecrowBurst': {
        const color = colorOf(state, 'scarecrow');
        if (!near(event.x, event.y, event.r)) return true;
        push({ kind: 'nova', dur: 0.5, x: event.x, y: event.y - 10, r: event.r * 1.02, color, seed: 3 });
        push({ kind: 'shards', dur: 0.7, x: event.x, y: event.y - 14, r: event.r * 0.9, color, seed: 17 });
        strikes.strike(event.x, event.y - 8, event.r * 0.94, color, { power: 1.5, dust: 10 });
        return true;
      }
      case 'castHit':
      case 'castStart':
        break;
      default:
        return false;
    }
    if (!HX_KINDS.has(kind)) return false;
    if (type === 'castStart') {
      if (kind === 'spear' && near(event.x, event.y)) {
        push({ kind: 'flash', dur: 0.14, x: event.x + Math.cos(event.a) * 30, y: event.y + Math.sin(event.a) * 30, r: 34, a: event.a, color: colorOf(state, 'snipe') });
        chips(event.x, event.y, 4, '#ffffff', 220);
      }
      return true;
    }
    const { x, y, r } = event;
    if (!near(x, y, r + 80)) return true;
    const color = colorOf(state, event.weapon);
    const power = event.power || 1;
    switch (kind) {
      case 'snipe':
        if (event.hits) strikes.strike(x, y, r * 1.3, color, { power: power * 1.2, ground: false, dust: 0, a: event.a });
        break;
      case 'guardian':
        push({ kind: 'slash', dur: 0.4, x, y: y - 6, r: r * 1.06, a: event.a, flip: event.spin || 1, color });
        strikes.strike(x + Math.cos(event.a) * r * 0.62, y + Math.sin(event.a) * r * 0.62, r * 0.46, color, { power, dust: 8, a: event.a });
        punchCamera(camera, Math.cos(event.a), Math.sin(event.a), 2.6);
        break;
      case 'field':
        push({ kind: 'roar', dur: 0.36, x, y, r: r * 1.05, color });
        strikes.strike(x, y, r * 0.7, color, { power: power * 0.8, dust: 3, rays: false, ground: false });
        break;
      case 'lotus':
        push({ kind: 'nova', dur: 0.56, x, y: y - 6, r: r * 1.18, color, seed: event.a || 0 });
        strikes.strike(x, y, r * 0.95, color, { power, dust: 8 });
        chips(x, y, 12, '#ffffff', 420);
        break;
      case 'drop':
        strikes.strike(x, y, r * 0.7, color, { power, ground: false, dust: 1, rays: false });
        break;
      case 'rain':
        push({ kind: 'nova', dur: 0.56, x, y: y - 4, r: r * 1.08, color, seed: 2 });
        push({ kind: 'pins', dur: 0.4, x, y, r: r * 1.5, color, look: lookOf(state, 'needle'), seed: 5 });
        strikes.strike(x, y, r * 0.95, color, { power, dust: 8 });
        punchCamera(camera, 0, 1, 3);
        break;
      case 'post':
        push({ kind: 'pop', dur: 0.36, x, y, r: r * 1.02, color, seed: Math.floor(x) % 90 });
        strikes.strike(x, y, r * 0.8, color, { power, ground: false, dust: 2, rays: false });
        break;
      case 'lasso':
        push({ kind: 'pop', dur: 0.34, x, y, r: r * 0.96, color, seed: 7 });
        push({ kind: 'shards', dur: 0.4, x, y, r: r * 1.2, color, seed: 31 });
        strikes.strike(x, y, r, color, { power, dust: 6 });
        break;
      case 'cradle':
        push({ kind: 'nova', dur: 0.52, x, y, r: r * 1.12, color, seed: 1.4 });
        push({ kind: 'shards', dur: 0.6, x, y, r: r * 1.3, color, seed: 53 });
        strikes.strike(x, y, r, color, { power, dust: 10 });
        chips(x, y, 14, '#ffffff', 440);
        punchCamera(camera, 0, 1, 3);
        break;
      case 'feather':
        push({ kind: 'pop', dur: 0.32, x, y: y - 4, r: r * 1.05, color, seed: Math.floor(x) % 90 });
        strikes.strike(x, y, r * 0.78, color, { power, ground: false, dust: 2, rays: false });
        break;
      case 'anvil':
        push({ kind: 'roar', dur: 0.36, x, y, r: r * 1.24, color });
        push({ kind: 'shards', dur: 0.56, x, y, r: r * 1.3, color, seed: Math.floor(x) % 90 });
        strikes.strike(x, y, r, color, { power: power * 1.1, dust: 10 });
        punchCamera(camera, 0, 1, 2.8 * power);
        break;
      case 'house':
        if (event.second) push({ kind: 'roar', dur: 0.46, x, y, r: r * 1.04, color });
        else {
          push({ kind: 'nova', dur: 0.54, x, y: y - 6, r: r * 1.16, color, seed: 4 });
          push({ kind: 'shards', dur: 0.8, x, y, r: r * 1.5, color, seed: 71, n: 14 });
        }
        strikes.strike(x, y, event.second ? r * 0.92 : r, color, { power, dust: event.second ? 14 : 12, rays: !event.second, ground: !event.second });
        punchCamera(camera, 0, 1, event.second ? 2 : 6);
        break;
      case 'cart':
        push({ kind: 'pop', dur: 0.4, x, y: y - 6, r: r * 1.06, color, seed: 11 });
        push({ kind: 'shards', dur: 0.6, x, y: y - 6, r: r * 1.3, color, seed: Math.floor(x) % 90 });
        strikes.strike(x, y - 8, r, color, { power, dust: 7 });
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
      puffAt = 0.06;
      for (const it of tools.casts) {
        if (it.kind !== 'train' || it.s < 10 || it.s > it.long || puffs.length > 26) continue;
        const { x, y, a } = trainAt(it, it.s, spot);
        puffs.push({ x: x + Math.cos(a) * 26, y: y + Math.sin(a) * 26 - 20, t: 0, color: colorOf(state, 'cart') });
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
      if (!mine && (owned[id] || state.t > 2)) list.push(VX_FORGED[lookOf(state, id)]);
      if (mine) list.push(taColor(mine), ...(fusePlus(state, id) >= KIT_AWAKE.at - 1 ? [vxAwake(taColor(mine))] : [])); // 각성을 앞두면 금빛도
      else if ((owned[id] || 0) >= 4) for (const el of HX_ELEMENTS) if ((owned[el] || 0) >= 2) list.push(taColor(el));
      const look = lookOf(state, id);
      for (const color of list) {
        for (const art of HX_ART[id][vxPlain(color) ? 0 : 1]) {
          const key = `${art}|${color}|${look}`;
          if (warmed.has(key)) continue;
          warmed.add(key);
          arSprite(art, color, look);
          return;
        }
        const key = `${id}|${color}`;
        if (warmed.has(key)) continue;
        if (!chWarm(id, color) && !avWarm(id, color)) warmed.add(key);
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
  const windup = (state, it) => clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1);
  const fieldK = (state, it) => clamp((state.t - it.at) / 0.18, 0, 1) * clamp((it.until - state.t) / 0.4, 0, 1);
  // 떨어질 자리: 짙어지는 그림자에 빛 테가 좁아 든다
  function target(x, y, r, k, color) {
    const P = vxPalette(color);
    ctx.globalAlpha = 0.3 + 0.36 * k;
    ctx.fillStyle = '#080a16';
    ctx.beginPath();
    ctx.ellipse(x, y, r * (0.36 + 0.64 * k), r * (0.36 + 0.64 * k) * 0.72, 0, 0, TAU);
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
    const { tools, builds } = state;
    for (const it of tools.casts) {
      if (it.kind !== 'train' && !near(it.x, it.y, 230)) continue;
      const color = colorOf(state, it.weapon);
      const look = lookOf(state, it.weapon);
      switch (it.kind) {
        case 'field':
          if (state.t >= it.at) hvBed(ctx, it.x, it.y, it.r, clock + it.id, color, fieldK(state, it), look);
          break;
        case 'lotus':
          if (state.t >= it.at) hvLotus(ctx, it.x, it.y, it.r * 1.06, clamp((state.t - it.at) / Math.max(0.05, it.openAt - it.at), 0, 1) * 0.86, it.a + clock * 0.4, color, look, clamp((state.t - it.at) / 0.1, 0, 1));
          break;
        case 'embers': { // 활짝 핀 꽃이 바닥에 남아 태운다
          const k = clamp((it.until - state.t) / 0.5, 0, 1);
          const pop = clamp((state.t - it.t0) / 0.2, 0, 1);
          const calm = 1 - 0.6 * clamp((state.t - it.t0 - 0.25) / 0.35, 0, 1); // 터진 뒤에는 가라앉는다: 여럿이 피어 있으면 땅이 온통 꽃이었다
          hvLotus(ctx, it.x, it.y, it.r * 1.2 * (0.9 + 0.1 * pop), 1, clock * 0.5, color, look, 0.82 * k * calm);
          break;
        }
        case 'rain':
          if (!it.burst) target(it.x, it.y, it.r, clamp((state.t - it.t0) / 0.3, 0, 1), color);
          break;
        case 'anvil':
        case 'house':
          if (!it.hit) target(it.x, it.y, it.r, windup(state, it), color);
          break;
        case 'phoenix':
          if (Math.abs(it.k * 2 - 1) < 0.8) shade(it.x, it.cy + 34, 92, 0.3);
          break;
        case 'cart':
          shade(it.x, it.y + 4, it.r * 1.1, 0.34);
          break;
        case 'train': {
          const evo = evoSpec(state, 'cart');
          const lay = Math.max(0.05, it.go - it.t0);
          buRails(ctx, it, it.long * easeOutCubic(clamp((state.t - it.t0) / lay, 0, 1)), Math.max(0, it.s - evo.cars * evo.gap - 24), color, 0.95);
          break;
        }
        default:
          break;
      }
    }
    if (bare(state, 'needle') && tools.needle) {
      const P = vxPalette(colorOf(state, 'needle'));
      for (const seam of tools.needle.seams) {
        const k = seam.until === Infinity ? 1 : clamp((seam.until - state.t) / 0.35, 0, 1);
        if (near((seam.x0 + seam.x1) / 2, (seam.y0 + seam.y1) / 2, 190)) hvCord(ctx, seam.x0, seam.y0, seam.x1, seam.y1, 1.9, P, (0.6 + 0.2 * Math.sin(clock * 9 + seam.id)) * k);
      }
    }
    if (bare(state, 'pong') && tools.pong) for (const ball of tools.pong.list) if (near(ball.x, ball.y)) shade(ball.x, ball.y + 14, 12, 0.28);
    if (has(state, 'kite') && tools.kite) for (const kite of tools.kite.list) if (near(kite.x, kite.y)) shade(kite.x, kite.y + 48, 26, 0.2);
    if (!builds) return;
    for (const list of [builds.turrets, builds.totems, builds.scarecrows]) for (const item of list) if (near(item.x, item.y)) shade(item.x, item.y - 1, list === builds.turrets ? 24 : 20, 0.34);
    if (fusedEl(state, 'totem')) for (const totem of builds.totems) if (totem.swirl > 1 && near(totem.x, totem.y, totem.swirl)) hvDraw(ctx, totem.x, totem.y, totem.swirl * 0.9, clock, colorOf(state, 'totem'), 0.8 * clamp((totem.until - state.t) / 0.6, 0, 1));
    if (state.formFx) for (const shell of state.formFx.shells) {
      const k = clamp((state.t - shell.at) / (shell.hitAt - shell.at), 0, 1);
      if (near(shell.x, shell.y, shell.r)) target(shell.x, shell.y, shell.r * 0.8, k, colorOf(state, 'turret'));
    }
  }

  function addLights(lighting, state) {
    if (!state.draft || !state.tools) return;
    const { tools, player, builds } = state;
    let used = 0;
    const lit = (x, y, r, a, color, warmth = 0.18) => {
      if (used >= 26 || !near(x, y, r)) return;
      used++;
      lighting.add(x, y, r, a, vxPalette(color)[2], warmth);
    };
    for (const it of items) if (it.kind === 'nova' || it.kind === 'pop') lit(it.x, it.y, it.r * 1.6, 0.95 * (1 - it.t / it.dur), it.color, 0.24 * (1 - it.t / it.dur));
    for (const it of tools.casts) {
      const color = colorOf(state, it.weapon);
      switch (it.kind) {
        case 'field': lit(it.x, it.y, it.r * 1.35, 0.85 * fieldK(state, it), color, 0.12); break;
        case 'lotus': lit(it.x, it.y, it.r * 1.4, 0.95, color, 0.2); break;
        case 'embers': lit(it.x, it.y, it.r * 1.6, 0.9 * clamp((it.until - state.t) / 0.5, 0, 1), color, 0.16); break;
        case 'rain': lit(it.x, it.y, it.r * 1.3, 0.9, color, 0.14); break;
        case 'spear': lit(it.x, it.y, 100, 0.95, color); break;
        case 'guardian': lit(it.x, it.y - 60, 220, 0.95, color, 0.14); break;
        case 'lasso':
        case 'cradle': lit(it.x, it.y, it.r * 1.25, 0.85, color, 0.12); break;
        case 'phoenix': lit(it.x, it.y, 220, 1, color, 0.26); break;
        case 'feather': lit(it.x, it.y - 20, 50, 0.7, color, 0.1); break;
        case 'anvil': lit(it.x, it.y - 20, it.r * 1.6, 0.85, color, 0.12); break;
        case 'house': lit(it.x, it.y - 60, it.r * 1.7, 0.95, color, 0.18); break;
        case 'cart': lit(it.x, it.y - 10, 90, 0.9, color); break;
        case 'train':
          for (let i = 0; i < evoSpec(state, 'cart').cars; i++) {
            const s = it.s - i * evoSpec(state, 'cart').gap;
            if (s < 0 || s > it.long) continue;
            const { x, y, a } = trainAt(it, s, spot);
            lit(x, y, 90, 0.95, color);
            if (!i) lit(x + Math.cos(a) * 130, y + Math.sin(a) * 130, 110, 0.8, color, 0.12);
          }
          break;
        default: break;
      }
    }
    if (tools.scatter && bare(state, 'scatter')) for (let i = 0; i < tools.scatter.list.length; i += 4) lit(tools.scatter.list[i].x, tools.scatter.list[i].y, 40, 0.5, 'light', 0.06);
    if (tools.pong && has(state, 'pong')) {
      for (const ball of tools.pong.list) lit(ball.x, ball.y, 60, 0.8, 'light', 0.1);
      if (tools.pong.table && fusedEl(state, 'pong')) {
        for (const post of tools.pong.table.posts) lit(post.x, post.y, 60, 0.75, colorOf(state, 'pong'), 0.1);
        lit(tools.pong.ball.x, tools.pong.ball.y, 110, 0.95, colorOf(state, 'pong'));
      }
    }
    if (tools.snipe && tools.snipe.spears && fusedEl(state, 'snipe')) lit(player.x, player.y - 50, 90, 0.7, colorOf(state, 'snipe'), 0.12);
    if (tools.twin && bare(state, 'twin')) for (const twin of tools.twin.list) lit(twin.x, twin.y - 20, 60, 0.7, 'light', 0.08);
    if (tools.kite && bare(state, 'kite')) for (const kite of tools.kite.list) lit(kite.x, kite.y, 66, 0.8, 'light', 0.08);
    if (tools.needle && bare(state, 'needle')) for (const seam of tools.needle.seams) for (const k of [0.25, 0.75]) lit(lerp(seam.x0, seam.x1, k), lerp(seam.y0, seam.y1, k), 60, 0.4, 'light', 0.04);
    if (veilK > 0.05 && state.thread) {
      const { points, sea } = state.thread;
      if (sea) for (let i = 3; i < sea.points.length; i += 8) lit(sea.points[i].x, sea.points[i].y - 24, 74, 0.8 * veilK, colorOf(state, 'silk'), 0.12);
      for (let i = 0; i < points.length; i += 14) lit(points[i].x, points[i].y - 24, 66, 0.7 * veilK, colorOf(state, 'silk'), 0.1);
    }
    if (!builds) return;
    const each = (id, list, r, up) => { for (let i = 0; i < list.length && i < 6; i++) lit(list[i].x, list[i].y - up, fusedEl(state, id) ? r * 1.5 : r, 0.85, colorOf(state, id), 0.16); };
    each('turret', builds.turrets, 60, 10);
    each('totem', builds.totems, 70, 30);
    each('scarecrow', builds.scarecrows, 64, 24);
  }

  // ── 몹과 앞뒤를 가리는 것 ──
  function collect(add, state) {
    const { tools, builds } = state;
    if (!state.draft || !tools || state.phase === 'fallen') return;
    if (tools.twin && bare(state, 'twin')) for (const twin of tools.twin.list) if (near(twin.x, twin.y)) add(twin.y - 0.4, twin, 0);
    for (const it of tools.casts) {
      if (it.kind === 'anvil') { if (near(it.x, it.y, 340)) add(it.y + it.r * 0.3, it, 1); } else if (it.kind === 'house' && near(it.x, it.y, 420)) add(it.y + it.r * 0.4, it, 2);
    }
    if (!builds) return;
    for (const item of builds.turrets) if (near(item.x, item.y - 20, 90)) add(item.y - 0.5, item, 5);
    for (const item of builds.totems) if (near(item.x, item.y - 50, 110)) add(item.y - 0.5, item, 6);
    for (const item of builds.scarecrows) if (near(item.x, item.y - 40, 110)) add(item.y - 0.5, item, 7);
  }
  // 설치물: 서는 순간 톡 커지고, 사라지기 전 2초 동안 깜박인다
  function standing(item, state) {
    if (!born.has(item)) born.set(item, clock);
    const q = clamp((clock - born.get(item)) / 0.3, 0, 1);
    const left = item.until - state.t;
    ctx.globalAlpha = left < 2 && Math.floor(clock * (left < 0.7 ? 16 : 8)) % 2 ? 0.45 : 1;
    return q < 1 ? 1.18 * Math.sin(q * 1.9) / Math.sin(1.9) * (0.4 + 0.6 * q) + 0.02 : 1;
  }
  // v0.36 바다에 세운 것은 허리까지 잠겨 물살을 가른다: 발치를 거품이 두른다
  function seaFoot(state, x, y, wide, seed) {
    if (!state.voyage) return;
    const was = ctx.globalAlpha;
    ctx.globalAlpha = was * 0.92;
    for (let i = -1; i <= 1; i++) {
      const r = wide * (i ? 0.44 : 0.54) * (1 + 0.08 * Math.sin(clock * 5 + seed + i * 2));
      ctx.drawImage(vqFoam(seed + i + 4), x + i * wide * 0.56 - r, y - r * 0.62 + (i ? -2 : 2), r * 2, r * 1.5);
    }
    ctx.globalAlpha = was;
  }
  const sinceK = (from, span) => (from === undefined ? 0 : clamp(1 - (clock - from) / span, 0, 1));
  function drawItem(item, state) {
    const it = item.ref;
    switch (item.a) {
      case 0: {
        const turn = gaitTurn(it, GAIT_STRIDE.pio, clock);
        const name = it.moving ? `w${Math.floor((((turn % 1) + 1) % 1) * 12) % 12}` : `i${Math.floor(clock * 2.4 + it.id) % 4}`;
        const kick = clamp(1 - (state.t - it.shotAt) / 0.1, 0, 1);
        chSpiritPut(ctx, 'pio', name, it.x - it.facing * kick * 2.4, it.y, 0.9, colorOf(state, 'twin'), it.facing < 0, 0.78 * offHero(state.player, it.x, it.y - 18, 8, 30, 0.35), true);
        break;
      }
      case 1: {
        const k = windup(state, it);
        const after = state.t - it.at;
        hvFalling(ctx, 'boulder', it.x, it.y + it.r * 0.2, it.r * 0.78, it.hit ? 0 : 330 * hxDrop(k), it.hit ? 0 : (1 - k) * 1.4, it.hit ? after : 0, colorOf(state, 'anvil'), lookOf(state, 'anvil'), it.hit ? 1 - clamp((after - 0.2) / 0.22, 0, 1) : clamp(k * 4, 0, 1));
        break;
      }
      case 2: {
        const evo = evoSpec(state, 'anvil');
        const k = windup(state, it);
        const after = state.t - it.at;
        // 떨어져 박혔다가 한 번 퉁 튀고, 두 번째로 내려앉은 뒤 사라진다
        const hop = after > 0 && after < evo.second ? Math.sin((after / evo.second) * Math.PI) * 26 : 0;
        const last = after - (after >= evo.second ? evo.second : 0);
        hvFalling(ctx, 'mountain', it.x, it.y + it.r * 0.3, it.r * 0.44, it.hit ? hop : 460 * hxDrop(k), 0, it.hit ? Math.max(0.001, last) : 0, colorOf(state, 'anvil'), lookOf(state, 'anvil'), (it.hit === 2 ? 1 - clamp((last - 0.18) / 0.3, 0, 1) : clamp(k * 4, 0, 1)) * (it.hit ? offHero(state.player, it.x, it.y - 40, 30, 60, 0.5) : 1));
        break;
      }
      case 5: { // 포탑 · 공성포
        const el = fusedEl(state, 'turret');
        const s = standing(it, state);
        const level = state.cards.owned.turret || 1;
        const aim = it.aim === -Math.PI / 2 && !kicks.has(it.id) ? (it.id % 2 ? -0.42 : Math.PI + 0.42) : it.aim;
        hvTurret(ctx, it.x, it.y, el ? 33 * s * evoSpec(state, 'turret').body : (level >= 5 ? 23 : level >= 3 ? 21 : 19) * s, aim, sinceK(kicks.get(it.id), el ? 0.26 : 0.1), colorOf(state, 'turret'), lookOf(state, 'turret'), Boolean(el));
        seaFoot(state, it.x, it.y, el ? 40 : 24, it.id);
        break;
      }
      case 6: { // 토템 · 대장군
        const el = fusedEl(state, 'totem');
        const s = standing(it, state);
        const beat = it.pulseAt === undefined ? 9 : it.pulseAt - state.t;
        const every = Math.max(0.3, it.pulseGap || 0.8);
        const since = it.struckAt === undefined ? every - beat : state.t - it.struckAt; // 마지막으로 울린 뒤(대장군은 마지막으로 찍은 뒤)
        const stomp = clamp(1 - since / 0.24, 0, 1);
        hvStatue(ctx, el ? 'general' : 'totem', it.x, it.y, (el ? 34 * evoSpec(state, 'totem').body : 22) * s, clock + it.id, colorOf(state, 'totem'), lookOf(state, 'totem'), { stomp: since >= 0 ? stomp : 0, white: since >= 0 ? stomp * 0.5 : 0 });
        seaFoot(state, it.x, it.y, el ? 36 : 20, it.id);
        break;
      }
      case 7: { // 철갑병 · 거신
        const el = fusedEl(state, 'scarecrow');
        const s = standing(it, state);
        const stomp = it.stompedAt === undefined ? 0 : clamp(1 - (state.t - it.stompedAt) / 0.24, 0, 1);
        const shaky = it.touching > 0 ? Math.sin(clock * 34 + it.id) * 0.16 : 0;
        hvStatue(ctx, el ? 'titan' : 'knight', it.x, it.y, (el ? 38 * evoSpec(state, 'scarecrow').body : 25) * s, clock + it.id, colorOf(state, 'scarecrow'), lookOf(state, 'scarecrow'), { stomp, walk: it.walking && !stomp ? Math.sin(clock * 8 + it.id) : shaky, flip: Boolean(it.flip) });
        seaFoot(state, it.x, it.y, el ? 46 : 26, it.id);
        if (it.maxHp && it.hp < it.maxHp) health(it, el ? 124 * s : 66 * s, colorOf(state, 'scarecrow'));
        break;
      }
      default:
        break;
    }
    ctx.globalAlpha = 1;
  }
  function health(it, up, color) {
    const k = clamp(it.hp / it.maxHp, 0, 1);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#0b0e1c';
    ctx.beginPath(); ctx.roundRect(it.x - 17, it.y - up, 34, 6, 3); ctx.fill();
    ctx.fillStyle = vxPalette(color)[3];
    ctx.beginPath(); ctx.roundRect(it.x - 15.5, it.y - up + 1.5, 31 * k, 3, 1.5); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // ── 조명 위 ──
  function shot(x, y, vx, vy, u, color, look, alpha) {
    const a = Math.atan2(vy, vx);
    avTrail(ctx, x, y, a, u * 3.4, u * 0.42, clock + x * 0.01, color, alpha * 0.85);
    ctx.globalAlpha = alpha;
    arPut(ctx, 'bullet', x, y, u, a, color, look);
    ctx.globalAlpha = 1;
  }
  function drawWorld(state) {
    if (!state.draft || !state.tools || state.phase === 'fallen') return;
    const { tools, player } = state;
    const hx = player.x + (player.facing < 0 ? -6 : 6); // 실과 줄을 쥔 손
    const hy = player.y - 22;
    // 매 줄 · 송골매
    if (tools.kite && bare(state, 'kite')) {
      const tint = colorOf(state, 'kite');
      const P = vxPalette(tint);
      const look = lookOf(state, 'kite');
      for (const kite of tools.kite.list) {
        hvCord(ctx, hx, hy, kite.x, kite.y, 1.5, P, 0.6, 0.06 * Math.sin(clock * 2 + kite.id));
        if (!near(kite.x, kite.y)) continue;
        const dim = offHero(player, kite.x, kite.y, 10, 40, 0.4);
        const flap = Math.cos(clock * 13 + kite.id * 2);
        for (let i = 2; i > 0; i--) hvBird(ctx, 'falcon', kite.x - Math.cos(kite.a) * i * 13, kite.y - Math.sin(kite.a) * i * 13, kite.r * 1.02, kite.a, flap, tint, look, dim * 0.2);
        hvBird(ctx, 'falcon', kite.x, kite.y, kite.r * 1.05, kite.a, flap, tint, look, dim);
      }
    }
    if (tools.scatter && bare(state, 'scatter')) for (const it of tools.scatter.list) if (near(it.x, it.y, 30)) shot(it.x, it.y, it.vx, it.vy, it.r * 1.5, colorOf(state, 'scatter'), lookOf(state, 'scatter'), clamp(it.left / 46, 0, 1));
    if (tools.twin && bare(state, 'twin')) for (const it of tools.twin.shots) if (near(it.x, it.y, 30)) shot(it.x, it.y, it.vx, it.vy, it.r * 1.55, colorOf(state, 'twin'), lookOf(state, 'twin'), clamp(it.left / 40, 0, 1));
    if (tools.snipe && has(state, 'snipe')) drawSnipe(state, tools.snipe, player);
    if (tools.pong && has(state, 'pong')) drawPong(state, tools.pong, player);
    if (tools.needle && bare(state, 'needle')) for (const item of tools.needle.list) if (near(item.x, item.y)) {
      avTrail(ctx, item.x, item.y, item.a, 90, 5, clock, colorOf(state, 'needle'), 0.9);
      arPut(ctx, 'needle', item.x, item.y, 27, item.a, colorOf(state, 'needle'), lookOf(state, 'needle'));
    }
    // 오로라: 실 위에 선 장막과 그 위를 달리는 빛
    if (veilK > 0.03 && state.thread && fusedEl(state, 'silk')) {
      const color = colorOf(state, 'silk');
      const { points, sea } = state.thread;
      chAurora(ctx, points, 116 * (0.4 + 0.6 * veilK) * (sea ? 0.62 : 1), clock, color, (sea ? 0.6 : 0.95) * veilK);
      if (sea) { // 바다: 뱃머리에서 배들을 꿰며 뻗은 빛의 띠가 주인공이다
        chRibbon(ctx, sea.points, 24 * veilK, clock, color, 0.95 * veilK);
        chAurora(ctx, sea.points, 104 * (0.4 + 0.6 * veilK), clock, color, 0.6 * veilK);
      }
      const { flare } = tools.silk || {};
      if (flare && near(flare.x, flare.y, 90)) chFlare(ctx, flare.x, flare.y, 56, 136, color);
    }
    if (state.formFx) for (const shell of state.formFx.shells) drawShell(state, shell);
    for (const p of puffs) if (near(p.x, p.y)) buPuff(ctx, p.x, p.y, clamp(p.t, 0.001, 0.999), p.color);
    for (const it of tools.casts) if (HX_KINDS.has(it.kind)) drawCast(it, state, hx, hy);
  }
  function drawSnipe(state, fx, player) {
    const color = colorOf(state, 'snipe');
    const look = lookOf(state, 'snipe');
    if (!fusedEl(state, 'snipe')) {
      for (const aim of fx.aims) {
        if (state.t < aim.t0) continue;
        const since = aim.hit ? state.t - aim.at : 0;
        const k = clamp((state.t - aim.t0) / Math.max(0.05, aim.at - aim.t0), 0, 1);
        if (!aim.hit) {
          const tx = aim.x + Math.cos(aim.a) * aim.d;
          const ty = aim.y + Math.sin(aim.a) * aim.d;
          avCutLine(ctx, aim.x + Math.cos(aim.a) * (30 + aim.d) / 2, aim.y + Math.sin(aim.a) * (30 + aim.d) / 2, aim.a, Math.max(20, aim.d - 30), 0.3 + 0.5 * k, color);
          chReticle(ctx, tx, ty, 23, k, color, Math.min(1, k * 3));
        }
        hvRifle(ctx, aim.x, aim.y - 4, aim.a, 31, aim.hit ? Math.exp(-since * 11) : 0, color, look, clamp((state.t - aim.t0) / 0.08, 0, 1) * (aim.hit ? 1 - clamp((since - 0.16) / 0.14, 0, 1) : 1));
      }
      return;
    }
    for (const spear of fx.spears || []) {
      const k = clamp((state.t - spear.t0) / Math.max(0.1, spear.readyAt - spear.t0), 0, 1);
      if (k <= 0) continue;
      ctx.globalAlpha = (state.t >= spear.readyAt ? 1 : 0.55) * k * offHero(player, spear.x, spear.y, 10, 24, 0.5);
      arPut(ctx, 'spear', spear.x, spear.y + Math.sin(clock * 3 + spear.a * 5) * 2.4, 27 * (0.4 + 0.6 * easeOutCubic(k)), spear.a, color, look);
      ctx.globalAlpha = 1;
    }
  }
  function drawPong(state, fx, player) {
    const color = colorOf(state, 'pong');
    const look = lookOf(state, 'pong');
    if (!fusedEl(state, 'pong')) {
      const P = vxPalette(color);
      for (const ball of fx.list) {
        if (!near(ball.x, ball.y, 120)) continue;
        const up = Math.sin(clamp(ball.run / ball.leg, 0, 1) * Math.PI) * Math.min(30, ball.leg * 0.18);
        const v = Math.hypot(ball.vx, ball.vy) || 1;
        const back = Math.min(ball.run, 150);
        // 방금 맞은 적에서 구슬까지 번개가 이어진다
        if (back > 16) afChain(ctx, [{ x: ball.x - (ball.vx / v) * back, y: ball.y - (ball.vy / v) * back }, { x: ball.x, y: ball.y - up }], clamp(0.1 + back / 400, 0.1, 0.5), Math.floor(clock * 20) + ball.id, P[2], 0.9);
        ctx.globalAlpha = offHero(player, ball.x, ball.y, 6, 24, 0.5);
        arPut(ctx, 'chainorb', ball.x, ball.y - up, ball.r * 1.9, clock * 15 + ball.id, color, look);
        ctx.globalAlpha = 1;
      }
      return;
    }
    if (!fx.ball || !fx.table) return;
    const { ball, table } = fx;
    hvConstellation(ctx, table.posts, clock, 23, color, look, 0.96, table.posts.map(post => post.hitAt), state.t);
    const a = Math.atan2(ball.vy, ball.vx);
    const dim = offHero(player, ball.x, ball.y, 14, 46, 0.42);
    avTrail(ctx, ball.x, ball.y, a, 190, ball.r * 0.86, clock, color, dim);
    ctx.globalAlpha = dim;
    arPut(ctx, 'star', ball.x, ball.y, ball.r * 1.3, clock * 13, color, look);
    ctx.globalAlpha = 1;
  }
  // 공성포 포탄: 높이 솟았다 내리꽂힌다
  function drawShell(state, shell) {
    const k = clamp((state.t - shell.at) / Math.max(0.05, shell.hitAt - shell.at), 0, 1);
    const color = colorOf(state, 'turret');
    const lift = 96;
    const x = lerp(shell.x0, shell.x, k);
    const y = lerp(shell.y0 - 20, shell.y - 6, k) - Math.sin(k * Math.PI) * lift;
    if (!near(x, y, 60)) return;
    const a = Math.atan2((shell.y - shell.y0) / HX_SIEGE - Math.cos(k * Math.PI) * lift * Math.PI / HX_SIEGE, (shell.x - shell.x0) / HX_SIEGE);
    avTrail(ctx, x, y, a, 84, 13, clock, color, 1);
    arPut(ctx, 'bullet', x, y, 21, a, color, lookOf(state, 'turret'));
  }
  function drawCast(it, state, hx, hy) {
    const color = colorOf(state, it.weapon);
    const look = lookOf(state, it.weapon);
    const { player, t } = state;
    switch (it.kind) {
      case 'field':
      case 'lotus': { // 날아가 깔리기 전: 빙글빙글 도는 꽃
        if (t >= it.at) break;
        const k = windup(state, it);
        const x = lerp(it.x0, it.x, k);
        const y = lerp(it.y0, it.y, k) - Math.sin(k * Math.PI) * 54;
        avTrail(ctx, x, y, Math.atan2(it.y - it.y0, it.x - it.x0), 46, 9, clock, color, 0.8);
        arPut(ctx, 'lotus', x, y, lerp(10, 24, k), clock * 16, color, look);
        break;
      }
      case 'petals': {
        const evo = evoSpec(state, 'blaze');
        if (near(it.x, it.y, it.to + 60)) hvPetals(ctx, it.x, it.y, it.a, lerp(it.from, it.to, it.k), it.r, evo.petals, clock, color, 1 - clamp((it.k - 0.7) / 0.3, 0, 1));
        break;
      }
      case 'rain':
        if (!near(it.x, it.y, 300)) break;
        for (const drop of it.drops) {
          const since = t - drop.at;
          const out = it.burst ? 1 - clamp((t - it.burstAt) / 0.08, 0, 1) : 1;
          if (out > 0) hvPin(ctx, drop.x, drop.y, 33, drop.tilt, clamp(since / 0.2, 0, 1), color, look, out);
        }
        break;
      case 'spear':
        if (near(it.x, it.y, 200)) {
          const k = clamp(it.left / 60, 0, 1);
          avTrail(ctx, it.x, it.y, it.a, 210, 17, clock, color, k);
          ctx.globalAlpha = k;
          arPut(ctx, 'spear', it.x, it.y, 46, it.a, color, look);
          ctx.globalAlpha = 1;
        }
        break;
      case 'guardian': {
        const evo = evoSpec(state, 'twin');
        const lead = 0.13; // 때리기 이만큼 앞서 휘두르기 시작한다
        const n = clamp(Math.floor((t - it.at + lead) / evo.gap), 0, evo.swings - 1);
        const k = clamp((t - (it.at + n * evo.gap - lead)) / 0.25, 0, 1);
        const fade = clamp((t - it.t0) / 0.16, 0, 1) * clamp((it.end - t) / 0.2, 0, 1);
        hvGuardian(ctx, it.x, it.y, it.a, evo.half, it.r, k * k * (3 - 2 * k), n % 2 ? -it.side : it.side, clock, color, look, fade);
        break;
      }
      case 'lasso': {
        const k = windup(state, it);
        const r = t < it.at ? it.r * (0.3 + 0.7 * k) : it.now;
        const x = lerp(it.x0, it.x, k);
        const y = lerp(it.y0, it.y, k) - Math.sin(k * Math.PI) * 40;
        if (near(x, y, 160)) hvSnare(ctx, x, y, r, hx, hy, color, look);
        break;
      }
      case 'cradle': {
        const evo = evoSpec(state, 'lasso');
        const shown = clamp((t - it.at) / evo.weave, 0, 1) * it.n;
        const tight = clamp((t - it.tightAt) / Math.max(0.05, it.until - it.tightAt), 0, 1);
        const grow = easeOutCubic(clamp((t - it.t0) / 0.18, 0, 1));
        if (near(it.x, it.y, 240)) hvNet(ctx, it.x, it.y, it.now * (0.4 + 0.6 * grow), it.a + tight * 0.9, it.n, shown, tight, clock, color, look, grow);
        break;
      }
      case 'phoenix': {
        const out = clamp(it.k / 0.12, 0, 1) * clamp((1 - it.k) / 0.12, 0, 1);
        const a = Math.atan2(it.vy, it.vx);
        if (!near(it.x, it.y, 300)) break;
        const dim = out * offHero(player, it.x, it.y, 30, 70, 0.6);
        avTrail(ctx, it.x - Math.cos(a) * 40, it.y - Math.sin(a) * 40, a, 260, 46, clock, color, dim * 0.7);
        hvBird(ctx, 'phoenix', it.x, it.y, it.r * 0.66, a, Math.cos(clock * 11), color, look, dim);
        break;
      }
      case 'feather': { // 깃이 칼처럼 내리꽂힌다
        const k = windup(state, it);
        const h = 170 * (1 - easeInCubic(k));
        if (!near(it.x, it.y, 180)) break;
        avPlunge(ctx, it.x, it.y - h - 18, 16, 80, color, clamp(k * 3, 0, 1) * 0.8);
        ctx.globalAlpha = clamp(k * 4, 0, 1);
        arPut(ctx, 'petal', it.x, it.y - h - 16, 22, Math.PI / 2 + Math.sin(clock * 9 + it.id) * 0.16, color);
        ctx.globalAlpha = 1;
        break;
      }
      case 'cart': {
        if (!near(it.x, it.y, 110)) break;
        const k = clamp((t - it.t0) / 0.1, 0, 1);
        avTrail(ctx, it.x - Math.cos(it.a) * it.r * 0.6, it.y - Math.sin(it.a) * it.r * 0.6, it.a, it.r * 2.6, it.r * 0.5, clock, color, k * 0.75);
        ctx.globalAlpha = k;
        arPut(ctx, 'ram', it.x + Math.sin(clock * 50) * 0.7, it.y + Math.sin(clock * 37) * 1, it.r * 1.02, it.a, color, look);
        ctx.globalAlpha = 1;
        break;
      }
      case 'train': {
        const evo = evoSpec(state, 'cart');
        if (it.s > -10) hvTrain(ctx, s => trainAt(it, s, spot), it.s, it.long, evo.cars, evo.gap, it.r * 0.8, clock, color, look);
        break;
      }
      default:
        break;
    }
  }

  // ── 폭발 층 ──
  function drawFx(state) {
    if (!state.draft || !state.tools) return;
    const { tools, player } = state;
    const { scatter, snipe } = tools;
    if (scatter && bare(state, 'scatter') && scatter.shotAt !== undefined) { // 산탄: 총구에서 부채꼴로 번쩍
      const k = (state.t - scatter.shotAt) / 0.22;
      const x = player.x + Math.cos(scatter.a) * 14;
      const y = player.y - 12 + Math.sin(scatter.a) * 14;
      if (k > 0 && k < 1) {
        const tint = colorOf(state, 'scatter');
        avSlash(ctx, x, y, 74, scatter.a, k, tint, 1, 0.95);
        avSlash(ctx, x, y, 52, scatter.a, k, tint, -1, 0.8);
        hvRifle(ctx, player.x, player.y - 14, scatter.a, 26, 1 - k, tint, lookOf(state, 'scatter'), 1 - k * k);
      }
    }
    if (snipe && bare(state, 'snipe')) for (const aim of snipe.aims) if (aim.hit) { // 저격: 굵은 한 줄이 끝까지 꿰뚫는다
      const k = (state.t - aim.at) / 0.3;
      if (k <= 0 || k >= 1) continue;
      const cos = Math.cos(aim.a);
      const sin = Math.sin(aim.a);
      avCut(ctx, aim.x + cos * (aim.len / 2 + 30), aim.y + sin * (aim.len / 2 + 30), aim.a, aim.len * 1.04, TOOL_SPEC.snipe.w * 1.5, k, colorOf(state, 'snipe'));
    }
    for (const it of items) {
      if (it.t <= 0 || !near(it.x, it.y, it.r + 80)) continue;
      const k = clamp(it.t / it.dur, 0.001, 0.999);
      switch (it.kind) {
        case 'nova':
        case 'pop': avNova(ctx, it.x, it.y, it.r, k, it.color, it.seed); break;
        case 'roar': avRoar(ctx, it.x, it.y, it.r, k, it.color); break;
        case 'slash':
          avSlash(ctx, it.x, it.y, it.r, it.a, k, it.color, it.flip, 1);
          avSlash(ctx, it.x, it.y, it.r * 0.8, it.a, Math.max(0.001, k * 0.9), it.color, it.flip, 0.7);
          break;
        case 'flash': {
          const cos = Math.cos(it.a);
          const sin = Math.sin(it.a);
          avCut(ctx, it.x + cos * it.r * 0.5, it.y + sin * it.r * 0.5, it.a, it.r * 2.4, it.r * 0.4, 0.16 + k * 0.8, it.color);
          avCut(ctx, it.x, it.y, it.a + Math.PI / 2, it.r * 1.5, it.r * 0.24, 0.16 + k * 0.8, it.color);
          break;
        }
        case 'shards': hvShards(ctx, it.x, it.y, it.r, k, it.seed, it.color, it.n || 9); break;
        case 'pins': // 꽂힌 침이 한꺼번에 사방으로 튄다
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * TAU + it.seed;
            const d = it.r * (0.3 + 0.75 * easeOutCubic(k));
            ctx.globalAlpha = 1 - k * k;
            arPut(ctx, 'needle', it.x + Math.cos(a) * d, it.y + Math.sin(a) * d * 0.92, 27, a, it.color, it.look);
          }
          ctx.globalAlpha = 1;
          break;
        default: break;
      }
    }
  }
  return { reset, handle, update, drawUnder, collect, drawItem, addLights, drawWorld, drawFx };
}
