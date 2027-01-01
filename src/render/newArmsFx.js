// v0.39 새 무기를 판 위에 그린다(움직임 core/newTools.js · core/rigTools.js, 생김새 newArmsArt.js, 놓는 법 newArmsPut.js, 큰 한 방 armoryVfx.js).
// 피오: 연발탄 → 탄막 · 고리탄 → 일식 · 유탄 → 융단폭격 / 다올: 가위 → 단죄
// 도담의 설치물: 투석기 · 풍차 · 쇠뇌 → 천궁 · 벼락탑 → 뇌옥 · 목책 → 철옹성 · 화염통 → 용광로 · 탐조등 → 백야
// 인터페이스는 charFx.js와 같다(evoFx.js가 부른다). 상태는 읽기만 한다.
import { TAU, clamp, easeInCubic, easeOutCubic, lerp } from '../core/math.js';
import { KIT_AWAKE, KIT_ELEMENTS, TOOL_SPEC, evoSpec, fusedEl, fusePlus } from '../core/kit.js';
import { forgeLook, forgeStar } from '../core/items.js';
import { RIG_FLY, rigStake } from '../core/rigTools.js';
import { isOnScreen, punchCamera } from './camera.js';
import { afChain } from './afflictArt.js';
import { arPut, arSprite } from './armoryArt.js';
import { avBeam, avCharge, avCut, avCutLine, avMagic, avNova, avPlunge, avRoar, avTrail, avWarm } from './armoryVfx.js';
import { caFireball } from './castArt.js';
import { hvDraw, hvFalling, hvShards } from './heroVfx.js';
import { nvCone, nvJet, nvSun } from './newArmsArt.js';
import { nvBar, nvBeacon, nvCatapult, nvCrossbow, nvDrum, nvFurnace, nvJudge, nvMill, nvMuzzle, nvPop, nvPost, nvRampart, nvRope, nvShears, nvSkybow, nvStake } from './newArmsPut.js';
import { taColor, taTint } from './toolArt.js';
import { VX_FORGED, vxAwake, vxPalette, vxPlain } from './vfxArt.js';
import { vqFoam } from './voyageBits.js';

const NX_MAX = 44;
const NX_NOVA = 4; // 한꺼번에 온전히 그리는 큰 폭발
const NX_KINDS = new Set(['nSnip', 'nBolt', 'nLob', 'nBit', 'nSun', 'nCarpet', 'nShear', 'nRock', 'nBow', 'nJail', 'nWall', 'nPot', 'nBlob', 'nBeams', 'nVortex']);
const NX_RIGS = Object.freeze(['anvil', 'top', 'ballista', 'pylon', 'spikes', 'flamer', 'lamp']);
const NX_SIZE = Object.freeze({ anvil: 31, top: 33, ballista: 32, pylon: 27, spikes: 21, flamer: 29, lamp: 29 }); // 1단계의 크기
const NX_SHADE = Object.freeze({ anvil: 36, top: 27, ballista: 29, pylon: 18, spikes: 0, flamer: 27, lamp: 22 });
const NX_ELEMENTS = Object.freeze(KIT_ELEMENTS.map(el => el.id));
// 미리 구울 그림: [진화 전, 진화 뒤]
const NX_ART = Object.freeze({
  gatling: [['gatgun', 'bullet'], ['pellet']], ringshot: [['ringbead'], []], grenade: [['lob'], ['bigbomb']], scissors: [['shear'], ['judge']],
  anvil: [['catabase', 'cataarm', 'boulder'], []], top: [['millbase', 'millsail'], ['millsail']], ballista: [['bowbase', 'crossbow', 'bolt'], ['skybow', 'arrow']],
  pylon: [['coilpost'], ['coilpost']], spikes: [['stake'], ['rampart']], flamer: [['drum', 'nozzle'], ['furnace']], lamp: [['beacon'], []],
});
const NX_HEAD = 50; // 일식이 떠 있는 높이
const nxTurn = it => (it.id % 13) * 0.29; // 기둥과 성벽이 둘러선 방향(하나마다 조금씩 다르다)

export function createNewArmsFx({ ctx, camera, particles, strikes }) {
  let clock = 0;
  let items = []; // 때린 뒤의 여운 { kind, t, dur, … }
  let pool = []; // 깊이 정렬에 넣는 조각(말뚝 · 기둥 · 성벽)을 돌려 쓴다
  let pooled = 0;
  const warmed = new Set();

  function reset() {
    items = [];
    pooled = 0;
  }
  const near = (x, y, r = 60) => isOnScreen(camera, x, y, r);
  function push(item) {
    if (items.length >= NX_MAX) items.shift();
    if (item.kind === 'nova' && items.reduce((n, it) => n + (it.kind === 'nova' && it.t < 0.3 ? 1 : 0), 0) >= NX_NOVA) return;
    if (item.t === undefined) item.t = 0;
    items.push(item);
  }
  const lookOf = (state, weapon) => forgeLook(forgeStar(state, weapon));
  const colorOf = (state, weapon) => taTint(state, weapon) || VX_FORGED[lookOf(state, weapon)];
  const has = (state, weapon) => state.cards.owned[weapon] > 0;
  const bare = (state, weapon) => has(state, weapon) && !fusedEl(state, weapon);
  const offHero = (player, x, y, inner, span, least = 0.3) => clamp((Math.hypot(x - player.x, y - player.y + 18) - inner) / span, least, 1);
  const chips = (x, y, n, color, speed = 280) => particles.burst(x, y, n, { kind: 'spark', speed, life: 0.36, size: 2.6, color, gravity: 260 });
  const smoke = (x, y, n, speed = 70) => particles.burst(x, y, n, { kind: 'smoke', color: 'rgba(150,140,140,0.4)', speed, life: 0.6, size: 7, endSize: 18, additive: false, gravity: -20 });
  const sizeOf = (state, id) => NX_SIZE[id] * (1 + 0.05 * ((state.cards.owned[id] || 1) - 1));
  const rigsOf = (state, id) => (state.tools[id] && state.tools[id].list) || null;

  // ── 사건 ──
  function handle(event, state) {
    if (!state || !state.draft) return false;
    const { type, kind } = event;
    switch (type) {
      case 'rigSet':
        if (near(event.x, event.y)) {
          particles.burst(event.x, event.y, 6, { kind: 'smoke', color: 'rgba(206,196,180,0.5)', speed: 90, life: 0.45, size: 6, endSize: 15, additive: false });
          if (event.id !== 'spikes') strikes.strike(event.x, event.y - 6, 24, colorOf(state, event.id), { power: 0.35, dust: 3, rays: false });
        }
        return true;
      case 'rigGone':
        if (near(event.x, event.y)) smoke(event.x, event.y - 10, 4, 60);
        return true;
      case 'rigShot': {
        if (!near(event.x, event.y)) return true;
        const color = colorOf(state, event.id);
        const u = sizeOf(state, event.id);
        if (event.id === 'ballista') {
          const mx = event.x + Math.cos(event.a) * u * 1.1;
          const my = event.y - u * 0.84 + Math.sin(event.a) * u * 1.1;
          push({ kind: 'flash', dur: 0.12, x: mx, y: my, r: 20, a: event.a, color });
        } else if (event.id === 'anvil') particles.burst(event.x, event.y - u * 1.6, 4, { kind: 'dot', color: '#e2c49a', speed: 120, life: 0.3, size: 2.4, gravity: 300, angle: event.a, spread: 1 });
        else if (event.id === 'pylon') push({ kind: 'spark', dur: 0.16, x: event.x, y: event.y - u * 2.5, r: 17, color });
        return true;
      }
      case 'castHit':
      case 'castStart':
        break;
      default:
        return false;
    }
    if (!NX_KINDS.has(kind)) return false;
    if (type === 'castStart') {
      if (kind === 'nVortex' && near(event.x, event.y)) chips(event.x, event.y - 14, 8, '#ffffff', 300);
      return true;
    }
    const { x, y, r } = event;
    if (!near(x, y, r + 80)) return true;
    const color = colorOf(state, event.weapon);
    const power = event.power || 1;
    const seed = Math.floor(Math.abs(x) + Math.abs(y)) % 90;
    switch (kind) {
      case 'nSnip': // 두 날이 만난 줄이 하얗게 갈라진다
        push({ kind: 'cut', dur: 0.24, x, y, a: event.a, len: r * 2.2, w: 11, r, color });
        if (event.hits) strikes.strike(x, y, r * 0.5, color, { power, ground: false, dust: 2, a: event.a, rays: false });
        break;
      case 'nBolt':
        strikes.strike(x, y, r * 1.2, color, { power: power * 1.5, ground: false, dust: 2, a: event.a });
        break;
      case 'nLob':
        push({ kind: 'nova', dur: 0.4, x, y: y - 5, r: r * 1.02, color, seed: seed * 0.1 });
        strikes.strike(x, y, r * 0.86, color, { power, dust: 6 });
        break;
      case 'nBit':
        push({ kind: 'pop', dur: 0.26, x, y: y - 3, r: r * 0.95, color, seed: seed * 0.1 });
        strikes.strike(x, y, r * 0.6, color, { power, ground: false, dust: 1, rays: false });
        break;
      case 'nSun':
        if (event.last) {
          push({ kind: 'nova', dur: 0.62, x, y: y - 8, r: r * 1.02, color, seed: 1 });
          push({ kind: 'roar', dur: 0.5, x, y, r: r * 1.15, color });
          push({ kind: 'shards', dur: 0.7, x, y: y - 10, r: r * 1.05, color, seed, n: 14 });
          strikes.strike(x, y, r * 0.9, color, { power, dust: 14 });
          chips(x, y - NX_HEAD, 18, '#fffdf2', 520);
          punchCamera(camera, 0, 1, 4);
        } else push({ kind: 'shrink', dur: 0.3, x, y, r: r * 1.1, color });
        break;
      case 'nCarpet':
        if (event.n % 2 === 0) push({ kind: 'nova', dur: 0.44, x, y: y - 6, r: r * 1.1, color, seed: event.n });
        else push({ kind: 'pop', dur: 0.36, x, y: y - 6, r, color, seed: event.n });
        strikes.strike(x, y, r * 0.95, color, { power, dust: 8, rays: event.n % 2 === 0 });
        punchCamera(camera, Math.cos(event.a), Math.sin(event.a), 1.4);
        break;
      case 'nShear':
        push({ kind: 'cut', dur: 0.46, x, y, a: event.a, len: r * 2.3, w: 30, r, color });
        for (const s of [-0.62, 0, 0.62]) push({ kind: 'nova', t: -0.03 * Math.abs(s), dur: 0.42, x: x + Math.cos(event.a) * r * s, y: y + Math.sin(event.a) * r * s, r: 84 * (s ? 0.86 : 1.2), color, seed: s + 2 });
        strikes.strike(x, y, 120, color, { power, dust: 9, a: event.a });
        for (let i = -2; i <= 2; i++) chips(x + Math.cos(event.a) * i * 100, y + Math.sin(event.a) * i * 100, 4, '#ffffff', 360);
        punchCamera(camera, Math.cos(event.a), Math.sin(event.a), 4);
        break;
      case 'nRock':
        push({ kind: 'roar', dur: 0.34, x, y, r: r * 1.18, color });
        push({ kind: 'shards', dur: 0.54, x, y, r: r * 1.3, color, seed });
        strikes.strike(x, y, r, color, { power: power * 1.1, dust: 10 });
        punchCamera(camera, 0, 1, 2);
        break;
      case 'nBow':
        strikes.strike(x, y, 90, color, { power, ground: false, dust: 0, a: event.a });
        punchCamera(camera, -Math.cos(event.a), -Math.sin(event.a), 4);
        break;
      case 'nJail':
        if (event.last) {
          push({ kind: 'nova', dur: 0.52, x, y: y - 6, r: r * 1.1, color, seed: 2 });
          push({ kind: 'shards', dur: 0.6, x, y, r: r * 1.3, color, seed, n: 12 });
          strikes.strike(x, y, r, color, { power, dust: 10 });
          chips(x, y - 20, 14, '#ffffff', 460);
          punchCamera(camera, 0, 1, 3);
        } else strikes.strike(x, y, r * 0.8, color, { power, dust: 10, rays: false });
        break;
      case 'nWall':
        if (event.last) {
          push({ kind: 'spears', dur: 0.34, x, y, r, color, look: lookOf(state, 'spikes') });
          push({ kind: 'roar', dur: 0.42, x, y, r: r * 1.04, color });
          strikes.strike(x, y, r * 0.84, color, { power: power * 0.9, dust: 12, rays: false });
          punchCamera(camera, 0, 1, 3);
        } else strikes.strike(x, y, r, color, { power, dust: 12, rays: false, ground: false });
        break;
      case 'nPot':
        if (event.last) {
          push({ kind: 'nova', dur: 0.5, x, y: y - 20, r: r * 1.15, color, seed: 3 });
          strikes.strike(x, y, r, color, { power, dust: 10 });
          chips(x, y - 50, 16, vxPalette(color)[3], 460);
        } else strikes.strike(x, y, r * 0.8, color, { power, dust: 10, rays: false });
        break;
      case 'nBlob':
        push({ kind: 'pop', dur: 0.34, x, y: y - 4, r: r * 1.02, color, seed: seed * 0.1 });
        strikes.strike(x, y, r * 0.8, color, { power, dust: 3, rays: false });
        break;
      case 'nBeams':
        push({ kind: 'nova', dur: 0.56, x, y, r: r * 0.94, color, seed: 0.5 });
        push({ kind: 'roar', dur: 0.5, x, y: y + 20, r: r * 1.05, color });
        strikes.strike(x, y, r * 0.7, color, { power, ground: false, dust: 6 });
        chips(x, y, 16, '#ffffff', 560);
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
    if (state && state.tools && state.draft) warm(state);
  }
  // 가진 무기의 그림을 미리 굽는다(한 프레임에 하나씩). 곧 진화할 짝은 그 속성의 빛으로도
  function warm(state) {
    const { owned } = state.cards;
    for (const id in NX_ART) {
      if (!owned[id]) continue;
      const mine = fusedEl(state, id);
      const look = lookOf(state, id);
      const list = mine ? [taColor(mine), ...(fusePlus(state, id) >= KIT_AWAKE.at - 1 ? [vxAwake(taColor(mine))] : [])]
        : [VX_FORGED[look], ...(owned[id] >= 4 ? NX_ELEMENTS.filter(el => (owned[el] || 0) >= 2).map(taColor) : [])];
      for (const color of list) {
        for (const art of NX_ART[id][vxPlain(color) ? 0 : 1]) {
          const key = `${art}|${color}|${look}`;
          if (warmed.has(key)) continue;
          warmed.add(key);
          arSprite(art, color, look);
          return;
        }
        const key = `${id}|${color}`;
        if (warmed.has(key)) continue;
        if (!avWarm(id, color)) warmed.add(key);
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
  // 떨어질 자리: 짙어지는 그림자에 빛 테가 좁아 든다
  function target(x, y, r, k, color) {
    const P = vxPalette(color);
    ctx.globalAlpha = 0.24 + 0.3 * k;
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
  const riseK = (state, it) => clamp((state.t - it.t0) / Math.max(0.05, it.on - it.t0), 0, 1);
  function drawUnder(state) {
    if (!state.draft || !state.tools || state.phase === 'fallen') return;
    const { tools, player } = state;
    for (const id of NX_RIGS) {
      const list = bare(state, id) && rigsOf(state, id);
      if (!list) continue;
      const color = colorOf(state, id);
      for (const rig of list) {
        if (!near(rig.x, rig.y, 110) || state.t < rig.up) continue;
        if (NX_SHADE[id]) shade(rig.x, rig.y - 1, NX_SHADE[id] * (sizeOf(state, id) / NX_SIZE[id]), 0.34);
        if (id === 'top') hvDraw(ctx, rig.x, rig.y, (rig.r || 76) * 1.12, clock * 1.5, color, 0.7 * clamp((state.t - rig.up) / 0.3, 0, 1) * clamp((rig.until - state.t) / 0.5, 0, 1));
      }
    }
    for (const it of tools.casts) {
      if (!NX_KINDS.has(it.kind)) continue;
      const color = colorOf(state, it.weapon);
      switch (it.kind) {
        case 'nRock':
          if (!it.hit && near(it.x, it.y, it.r)) target(it.x, it.y, it.r, clamp(1 - (it.at - state.t) / TOOL_SPEC.anvil.flight, 0, 1), color);
          break;
        case 'nLob':
          if (near(it.x, it.y, it.r) && state.t >= it.t0) target(it.x, it.y, it.r, clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1), color);
          break;
        case 'nBlob':
          if (near(it.x, it.y, it.r)) target(it.x, it.y, it.r * 0.9, clamp(1 - (it.at - state.t) / 0.4, 0, 1), color);
          break;
        case 'nSun': {
          if (!near(it.x, it.y, it.r)) break;
          const k = clamp((state.t - it.t0) / 0.3, 0, 1);
          if (!it.end) { shade(it.x, it.y, it.r * 0.9 * k, 0.5); avMagic(ctx, it.x, it.y, it.r * k, clock, color, 0.75 * k, clamp(1 - (state.t - it.ringAt) / 0.25, 0, 1)); }
          break;
        }
        case 'nCarpet': { // 폭탄이 떨어질 줄
          if (state.t >= it.at + it.n * it.gap || !near(it.x, it.y, it.len / 2)) break;
          const k = clamp((state.t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1);
          for (let i = it.done; i < it.n; i++) { const q = it.n > 1 ? i / (it.n - 1) - 0.5 : 0; target(it.x + Math.cos(it.a) * it.len * q, it.y + Math.sin(it.a) * it.len * q, it.r * 0.62, k, color); }
          break;
        }
        case 'nJail': {
          if (!near(it.x, it.y, it.r + 20) || it.end || state.t < it.t0) break;
          const k = riseK(state, it);
          avMagic(ctx, it.x, it.y, it.r * (0.5 + 0.5 * k), clock, color, 0.9 * k, clamp(1 - (state.t - (it.tickAt ?? -9)) / 0.16, 0, 1));
          break;
        }
        case 'nWall':
          if (!it.end && near(it.x, it.y, it.r)) avMagic(ctx, player.x, player.y, it.r * 0.96, clock, color, 0.45 * riseK(state, it), 0);
          break;
        case 'nPot':
          if (near(it.x, it.y, 120) && !it.end) shade(it.x, it.y, 84 * riseK(state, it), 0.5);
          break;
        default:
          break;
      }
    }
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
    for (const it of items) if (it.kind === 'nova' || it.kind === 'pop') lit(it.x, it.y, it.r * 1.6, 0.95 * (1 - Math.max(0, it.t) / it.dur), it.color, 0.24 * (1 - Math.max(0, it.t) / it.dur));
    for (const id of NX_RIGS) {
      const list = bare(state, id) && rigsOf(state, id);
      if (!list) continue;
      const color = colorOf(state, id);
      const up = sizeOf(state, id) * (id === 'lamp' || id === 'pylon' ? 2.5 : 1);
      for (const rig of list) {
        if (state.t < rig.up) continue;
        lit(rig.x, rig.y - up, id === 'lamp' ? 90 : id === 'flamer' ? 70 + 40 * (rig.hot || 0) : 62, 0.85, color, 0.14);
        if (id === 'lamp') for (const k of [0.4, 0.8]) lit(rig.x + Math.cos(rig.a) * (rig.len || 236) * k, rig.y - 30 + Math.sin(rig.a) * (rig.len || 236) * k, 76, 0.9, color, 0.1);
        if (id === 'flamer' && rig.hot > 0.3) lit(rig.x + Math.cos(rig.a) * 90, rig.y - 14 + Math.sin(rig.a) * 90, 100, 0.9 * rig.hot, color, 0.24);
      }
    }
    for (const list of [tools.gatling && bare(state, 'gatling') && tools.gatling.list, tools.ringshot && bare(state, 'ringshot') && tools.ringshot.list, tools.gatlingEvo && fusedEl(state, 'gatling') && tools.gatlingEvo.list]) {
      if (list) for (let i = 0; i < list.length; i += 5) lit(list[i].x, list[i].y, 52, 0.6, colorOf(state, list === (tools.ringshot && tools.ringshot.list) ? 'ringshot' : 'gatling'), 0.08);
    }
    for (const it of tools.casts) {
      const color = colorOf(state, it.weapon);
      switch (it.kind) {
        case 'nRock': if (!it.hit) lit(it.x, it.y, it.r * 1.3, 0.5, color, 0.06); break;
        case 'nSun': lit(it.x, it.y, it.r * 1.5, 0.95, color, 0.2); break;
        case 'nShear': lit(it.x + Math.cos(it.a) * it.len * 0.3, it.y + Math.sin(it.a) * it.len * 0.3, 170, 0.9, color, 0.14); lit(it.x + Math.cos(it.a) * it.len * 0.75, it.y + Math.sin(it.a) * it.len * 0.75, 170, 0.9, color, 0.14); break;
        case 'nBow': lit(player.x, player.y - 16, 170, 0.95, color, 0.16); break;
        case 'nJail': lit(it.x, it.y - 20, it.r * 1.5, 0.95, color, 0.14); break;
        case 'nWall': lit(player.x, player.y, it.r * 1.5, 0.85, color, 0.12); break;
        case 'nPot': lit(it.x, it.y - 50, 220, 0.95, color, 0.26); break;
        case 'nBlob': lit(it.x, it.y, 60, 0.7, color, 0.14); break;
        case 'nBeams': for (let i = 0; i < it.beams; i += 1) lit(it.x + Math.cos(it.a + (i / it.beams) * TAU) * it.len * 0.55, it.y + Math.sin(it.a + (i / it.beams) * TAU) * it.len * 0.55, 130, 0.9, color, 0.12); break;
        default: break;
      }
    }
  }

  // ── 몹과 앞뒤를 가리는 것 ── 조각은 돌려 쓰는 그릇에 담는다
  function piece() {
    if (pooled >= pool.length) pool.push({});
    return pool[pooled++];
  }
  function collect(add, state) {
    pooled = 0;
    const { tools, player } = state;
    if (!state.draft || !tools || state.phase === 'fallen') return;
    NX_RIGS.forEach((id, n) => {
      const list = bare(state, id) && rigsOf(state, id);
      if (!list) return;
      for (const rig of list) {
        if (!near(rig.x, rig.y - 20, 130)) continue;
        if (id !== 'spikes' || state.t < rig.up) { add(rig.y - 0.5, rig, n); continue; }
        for (let i = 0; i < rig.n; i++) {
          const at = rigStake(rig, i, rig.n, TOOL_SPEC.spikes.step, rig.r);
          const part = piece();
          Object.assign(part, { x: at.x, y: at.y, a: at.a, rig, jab: rig.hitN === i ? clamp(1 - (state.t - rig.shotAt) / 0.16, 0, 1) : 0, n: i });
          const next = i + 1 < rig.n ? rigStake(rig, i + 1, rig.n, TOOL_SPEC.spikes.step, rig.r) : null;
          part.nx = next ? next.x : null; // 옆 말뚝(새끼줄로 잇는다)
          part.ny = next ? next.y : 0;
          add(part.y, part, 7);
        }
      }
    });
    for (const it of tools.casts) {
      if (it.kind === 'nJail' && near(it.x, it.y, it.r + 60) && state.t >= it.t0 - 0.02 && !it.end) {
        for (let i = 0; i < it.poles; i++) {
          const a = nxTurn(it) + (i / it.poles) * TAU;
          const part = piece();
          Object.assign(part, { x: it.x + Math.cos(a) * it.r, y: it.y + Math.sin(a) * it.r * 0.84, a, it, n: i });
          add(part.y, part, 8);
        }
      } else if (it.kind === 'nWall') {
        const n = Math.max(7, Math.round(it.r / 15));
        for (let i = 0; i < n; i++) {
          const a = nxTurn(it) + (i / n) * TAU;
          const part = piece();
          Object.assign(part, { x: player.x + Math.cos(a) * it.r, y: player.y + Math.sin(a) * it.r * 0.84, a, it, n: i });
          add(part.y, part, 9);
        }
      } else if (it.kind === 'nPot' && near(it.x, it.y, 160)) add(it.y, it, 10);
    }
  }
  // v0.36 바다에 세운 것은 발치를 거품이 두른다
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
  // 사라지기 전 1.4초 동안 깜박인다
  const blink = (state, rig) => { const left = rig.until - state.t; return left < 1.4 && Math.floor(clock * (left < 0.6 ? 16 : 8)) % 2 ? 0.45 : 1; };
  const jailFade = (state, it) => (it.end ? clamp((it.end - state.t) / 0.5, 0, 1) : 1);
  function drawItem(item, state) {
    const it = item.ref;
    const id = NX_RIGS[item.a];
    if (id) { drawRig(state, id, it); ctx.globalAlpha = 1; return; }
    switch (item.a) {
      case 7: { // 말뚝 하나
        const { rig } = it;
        const pop = nvPop(clamp((state.t - rig.up - it.n * 0.025) / 0.2, 0, 1));
        ctx.globalAlpha = blink(state, rig);
        const u = sizeOf(state, 'spikes');
        if (it.nx !== null && pop > 0.9) for (const up of [0.34, 0.78]) nvRope(ctx, it.x, it.y - u * up, it.nx, it.ny - u * up, 2);
        nvStake(ctx, it.x, it.y, u, it.a, colorOf(state, 'spikes'), lookOf(state, 'spikes'), pop, it.jab);
        seaFoot(state, it.x, it.y, 11, it.n);
        break;
      }
      case 8: { // 뇌옥의 기둥: 하나씩 내리꽂힌다
        const { it: jail } = it;
        const from = jail.t0 + it.n * 0.022;
        const fall = 1 - clamp((state.t - from) / Math.max(0.05, jail.on - from), 0, 1);
        nvBar(ctx, it.x, it.y, 30, fall, colorOf(state, 'pylon'), lookOf(state, 'pylon'), clamp((state.t - from) / 0.08, 0, 1) * jailFade(state, jail));
        break;
      }
      case 9: { // 철옹성의 성벽 한 칸
        const wall = it.it;
        const up = nvPop(clamp((state.t - (wall.on - 0.24) - it.n * 0.008) / 0.22, 0, 1));
        const out = wall.end ? clamp((wall.end - state.t) / 0.34, 0, 1) : 1;
        const thrust = wall.end ? clamp(1 - (0.4 - (wall.end - state.t)) / 0.2, 0, 1) : 0;
        ctx.globalAlpha = out * (Math.sin(it.a) > 0.2 ? 0.94 : 1);
        nvRampart(ctx, it.x, it.y, 27 * (wall.r > 150 ? 1.12 : 1), it.a, colorOf(state, 'spikes'), lookOf(state, 'spikes'), up * (0.3 + 0.7 * out), thrust);
        break;
      }
      case 10: { // 용광로
        const up = nvPop(clamp((state.t - it.t0) / Math.max(0.05, it.on - it.t0), 0, 1));
        const out = it.end ? clamp((it.end - state.t) / 0.4, 0, 1) : 1;
        ctx.globalAlpha = out;
        nvFurnace(ctx, it.x, it.y + 14, 46, clock, colorOf(state, 'flamer'), lookOf(state, 'flamer'), up * (0.5 + 0.5 * out));
        break;
      }
      default:
        break;
    }
    ctx.globalAlpha = 1;
  }
  function drawRig(state, id, rig) {
    const color = colorOf(state, id);
    const look = lookOf(state, id);
    const u = sizeOf(state, id);
    if (state.t < rig.up) { // 접힌 꾸러미가 빙글 돌며 날아간다
      const k = clamp((state.t - rig.t0) / RIG_FLY, 0, 1);
      const x = lerp(rig.x0, rig.x, k);
      const y = lerp(rig.y0, rig.y - 8, k) - Math.sin(k * Math.PI) * 46;
      arPut(ctx, id === 'lamp' ? 'beacon' : id === 'pylon' ? 'coilpost' : id === 'top' ? 'millsail' : id === 'spikes' ? 'stake' : id === 'anvil' ? 'catabase' : id === 'ballista' ? 'crossbow' : 'drum', x, y, u * 0.5, k * 9 * (rig.x < rig.x0 ? -1 : 1), color, look);
      return;
    }
    const pop = nvPop(clamp((state.t - rig.up) / 0.26, 0, 1));
    ctx.globalAlpha = blink(state, rig);
    const since = state.t - rig.shotAt;
    switch (id) {
      case 'anvil': nvCatapult(ctx, rig.x, rig.y, u, rig.a, clamp(1 - since / 0.5, 0, 1), clamp(since / 0.8, 0, 1), color, look, pop); break;
      case 'top': nvMill(ctx, rig.x, rig.y, u, clock * 9 + rig.id, color, look, pop, 0.62 + (rig.r || 76) / 420); break;
      case 'ballista': nvCrossbow(ctx, rig.x, rig.y, u, rig.a, clamp(1 - since / 0.14, 0, 1), clamp((since - 0.12) / 0.4, 0, 1), color, look, pop); break;
      case 'pylon': nvPost(ctx, rig.x, rig.y, u * (1 + 0.06 * clamp(1 - since / 0.12, 0, 1)), color, look, pop); break;
      case 'flamer': nvDrum(ctx, rig.x, rig.y, u, rig.a, rig.hot || 0, clock + rig.id, color, look, pop); break;
      case 'lamp': nvBeacon(ctx, rig.x, rig.y, u, color, look, pop); break;
      default: break;
    }
    seaFoot(state, rig.x, rig.y, NX_SHADE[id] * 1.05, rig.id);
  }

  // ── 조명 위 ──
  function shots(list, id, u, color, look, tail) {
    const soft = 1 - 0.34 * clamp((list.length - 20) / 50, 0, 1); // 내 탄이 화면을 채우면 옅어진다: 적과 적 탄이 그 사이로 보인다
    for (const it of list) {
      if (!near(it.x, it.y, 40)) continue;
      const a = Math.atan2(it.vy, it.vx);
      const k = clamp(it.left / 40, 0, 1) * soft;
      if (tail) avTrail(ctx, it.x, it.y, a, u * tail, u * 0.44, clock + it.id * 0.1, color, k * 0.85);
      ctx.globalAlpha = k;
      arPut(ctx, id, it.x, it.y, u, id === 'ringbead' ? clock * 5 + it.id : a, color, look);
      ctx.globalAlpha = 1;
    }
  }
  function drawWorld(state) {
    if (!state.draft || !state.tools || state.phase === 'fallen') return;
    const { tools, player, t } = state;
    const { gatling, gatlingEvo, ringshot, scissors, ballista, pylon, flamer, lamp } = tools;
    if (gatling && bare(state, 'gatling')) {
      const color = colorOf(state, 'gatling');
      const look = lookOf(state, 'gatling');
      shots(gatling.list, 'bullet', 11, color, look, 2.6);
      const since = t - gatling.shotAt;
      if (since < 0.34) { // 쏘는 동안 손에 든 총이 보인다
        const kick = clamp(1 - since / 0.05, 0, 1);
        const a = gatling.to;
        ctx.globalAlpha = 1 - clamp((since - 0.16) / 0.18, 0, 1);
        arPut(ctx, 'gatgun', player.x + Math.cos(a) * (19 - kick * 4), player.y - 15 + Math.sin(a) * (19 - kick * 4), 26, a, color, look, 1, Math.cos(a) < 0 ? -1 : 1);
        if (since < 0.05) avCut(ctx, player.x + Math.cos(a) * 54, player.y - 15 + Math.sin(a) * 54, a, 40, 7, 0.16 + since * 10, color); // 총구의 불
        ctx.globalAlpha = 1;
      }
    }
    if (ringshot && bare(state, 'ringshot')) shots(ringshot.list, 'ringbead', 13, colorOf(state, 'ringshot'), lookOf(state, 'ringshot'), 0);
    if (gatlingEvo && fusedEl(state, 'gatling')) {
      const color = colorOf(state, 'gatling');
      shots(gatlingEvo.list, 'pellet', evoSpec(state, 'gatling').r * 2, color, 0, 0);
      if (t < gatlingEvo.until) avCharge(ctx, player.x, player.y - 14, 34, 0.5 + 0.3 * Math.sin(clock * 30), clock, color);
    }
    // 가위: 벌어졌다가 물린다
    if (scissors && bare(state, 'scissors')) {
      const color = colorOf(state, 'scissors');
      const look = lookOf(state, 'scissors');
      for (const snip of scissors.snips) {
        if (t < snip.t0) continue;
        const k = clamp((t - snip.t0) / Math.max(0.05, snip.at - snip.t0), 0, 1);
        const after = clamp((t - snip.at) / 0.2, 0, 1);
        const open = snip.hit ? 0.03 : k < 0.7 ? 0.62 * easeOutCubic(k / 0.7) : 0.62 * (1 - easeInCubic((k - 0.7) / 0.3));
        const u = snip.len * 0.37; // 손잡이는 내 손에, 날끝은 닿는 데까지
        ctx.globalAlpha = Math.min(1, k * 5) * (1 - after);
        nvShears(ctx, player.x + Math.cos(snip.a) * snip.len * 0.42, player.y - 12 + Math.sin(snip.a) * snip.len * 0.42, u, snip.a, open, color, look);
        ctx.globalAlpha = 1;
      }
    }
    if (ballista && bare(state, 'ballista')) for (const bolt of ballista.bolts) if (near(bolt.x, bolt.y, 60)) {
      const color = colorOf(state, 'ballista');
      avTrail(ctx, bolt.x, bolt.y, bolt.a, 150, 9, clock, color, clamp(bolt.left / 60, 0, 1) * 0.9);
      arPut(ctx, 'bolt', bolt.x, bolt.y, 22, bolt.a, color, lookOf(state, 'ballista'));
    }
    if (pylon && bare(state, 'pylon')) drawPylons(state, pylon);
    if (flamer && bare(state, 'flamer')) for (const rig of flamer.list) if (rig.hot > 0.05 && t >= rig.up && near(rig.x, rig.y, 200)) {
      const u = sizeOf(state, 'flamer');
      const from = nvMuzzle(rig.x, rig.y, u, rig.a);
      const tx = rig.x + Math.cos(rig.a) * rig.range;
      const ty = rig.y - 14 + Math.sin(rig.a) * rig.range;
      nvJet(ctx, from.x, from.y, Math.atan2(ty - from.y, tx - from.x), Math.hypot(tx - from.x, ty - from.y) * 1.04, rig.half, clock + rig.id, colorOf(state, 'flamer'), rig.hot);
    }
    if (lamp && bare(state, 'lamp')) for (const rig of lamp.list) if (t >= rig.up && near(rig.x, rig.y, 300)) {
      const color = colorOf(state, 'lamp');
      const u = sizeOf(state, 'lamp');
      const y0 = rig.y - u * 2.62;
      const len = rig.len || 236;
      const tx = rig.x + Math.cos(rig.a) * len;
      const ty = rig.y - 30 + Math.sin(rig.a) * len;
      const a = Math.atan2(ty - y0, tx - rig.x);
      const on = clamp((t - rig.up) / 0.3, 0, 1) * clamp((rig.until - t) / 0.3, 0, 1);
      nvCone(ctx, rig.x, y0, a, Math.hypot(tx - rig.x, ty - y0) * 1.04, 34, color, 0.95 * on);
      nvCone(ctx, rig.x, y0, a, Math.hypot(tx - rig.x, ty - y0), 15, color, on);
    }
    for (const it of tools.casts) if (NX_KINDS.has(it.kind)) drawCast(it, state);
  }
  function drawPylons(state, fx) {
    const color = colorOf(state, 'pylon');
    const P = vxPalette(color);
    const up = sizeOf(state, 'pylon') * 2.5;
    for (const [a, b] of fx.wires) {
      if (!near((a.x + b.x) / 2, (a.y + b.y) / 2, 190)) continue;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - up + 12 };
      ctx.globalAlpha = 0.62 + 0.3 * Math.sin(clock * 23 + a.id);
      afChain(ctx, [{ x: a.x, y: a.y - up }, mid, { x: b.x, y: b.y - up }], 0.3, Math.floor(clock * 16) + a.id, P[2], 0.62);
      ctx.globalAlpha = 1;
    }
    for (const arc of fx.arcs) {
      const k = clamp((state.t - arc.t) / 0.2, 0.02, 0.98);
      if (near((arc.x0 + arc.x1) / 2, (arc.y0 + arc.y1) / 2, 130)) afChain(ctx, [{ x: arc.x0, y: arc.y0 }, { x: arc.x1, y: arc.y1 }], k, arc.id, P[2], 0.7 + 0.5 * arc.k);
    }
  }
  function drawCast(it, state) {
    const color = colorOf(state, it.weapon);
    const look = lookOf(state, it.weapon);
    const { player, t } = state;
    switch (it.kind) {
      case 'nLob': {
        if (t < it.t0) break;
        const k = clamp((t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1);
        const x = lerp(it.x0, it.x, k);
        const y = lerp(it.y0, it.y, k) - Math.sin(k * Math.PI) * 88;
        if (!near(x, y, 60)) break;
        const a = Math.atan2((it.y - it.y0) - Math.cos(k * Math.PI) * 88 * Math.PI, it.x - it.x0);
        avTrail(ctx, x, y, a, 54, 9, clock, color, 0.9);
        arPut(ctx, 'lob', x, y, 15, a, color, look);
        break;
      }
      case 'nBit': {
        const k = clamp((t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1);
        const y = lerp(it.y0, it.y, k) - Math.sin(k * Math.PI) * 34;
        arPut(ctx, 'lob', lerp(it.x0, it.x, k), y, 8, k * 9 + it.id, color, look);
        break;
      }
      case 'nRock': {
        if (it.hit) break;
        const k = clamp(1 - (it.at - t) / TOOL_SPEC.anvil.flight, 0, 1);
        const high = 130;
        const x = lerp(it.x0, it.x, k);
        const y = lerp(it.y0, it.y - 8, k) - Math.sin(k * Math.PI) * high;
        if (near(x, y, 60)) hvFalling(ctx, 'boulder', x, y + 14, it.r * 0.34, 0, k * 7, 0, color, look, 1);
        break;
      }
      case 'nSun': {
        if (!near(it.x, it.y, 200)) break;
        const open = clamp((t - it.t0) / 0.34, 0, 1);
        const out = it.end ? clamp((it.end - t - 0.32) / 0.18, 0, 1) : 1;
        const beat = clamp(1 - (t - it.ringAt) / 0.22, 0, 1);
        const swell = 1 + 0.06 * it.ring;
        if (out > 0) nvSun(ctx, it.x, it.y - NX_HEAD, 44 * easeOutCubic(open) * swell * (it.end ? 1 + (1 - out) * 0.9 : 1), clock, color, open * out * offHero(player, it.x, it.y - NX_HEAD, 20, 40, 0.6), beat);
        break;
      }
      case 'nCarpet': {
        for (let i = it.done; i < it.n; i++) {
          const left = it.at + i * it.gap - t;
          if (left > 0.34 || left < 0) continue;
          const q = it.n > 1 ? i / (it.n - 1) - 0.5 : 0;
          const x = it.x + Math.cos(it.a) * it.len * q;
          const y = it.y + Math.sin(it.a) * it.len * q;
          const h = 430 * (left / 0.34);
          if (!near(x, y, 140)) continue;
          avPlunge(ctx, x, y - h - 34, 26, 130, color, 0.85);
          arPut(ctx, 'bigbomb', x, y - h - 26, 27, Math.PI / 2, color, look);
        }
        break;
      }
      case 'nShear': { // 하늘에서 내려온 큰 가위가 닫힌다
        const show = clamp((t - it.t0) / 0.14, 0, 1);
        const k = clamp((t - it.from) / Math.max(0.05, it.shut - it.from), 0, 1);
        const out = it.hit ? clamp(1 - (t - it.shut - 0.14) / 0.28, 0, 1) : 1;
        if (t < it.t0 || !near(it.x + Math.cos(it.a) * it.len * 0.5, it.y + Math.sin(it.a) * it.len * 0.5, it.len * 0.6)) break;
        if (!it.hit) avCutLine(ctx, it.x + Math.cos(it.a) * it.len * 0.5, it.y + Math.sin(it.a) * it.len * 0.5, it.a, it.len, 0.3 + 0.5 * k, color);
        nvJudge(ctx, it.x, it.y - (1 - show) * 60, it.len, it.a, it.wide * (1 - k * k) + (it.hit ? 0.012 : 0), color, look, show * out * 0.94, 0.6);
        break;
      }
      case 'nBow': {
        const pull = it.hit ? -0.34 * Math.exp(-(t - it.at) * 14) * Math.cos((t - it.at) * 60) : easeOutCubic(clamp((t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1));
        const out = it.hit ? 1 - clamp((t - it.at - 0.2) / 0.3, 0, 1) : clamp((t - it.t0) / 0.12, 0, 1);
        const cos = Math.cos(it.a);
        const sin = Math.sin(it.a);
        if (!it.hit) for (let i = 0; i < it.arrows; i++) { const a = it.a + (i - (it.arrows - 1) / 2) * it.fan; avCutLine(ctx, player.x + Math.cos(a) * 250, player.y - 16 + Math.sin(a) * 250, a, 420, 0.25 + 0.5 * clamp(pull, 0, 1), color); }
        else for (let i = 0; i < it.arrows; i++) { // 놓은 화살은 빛줄기가 되어 끝까지 간다
          const a = it.a + (i - (it.arrows - 1) / 2) * it.fan;
          const k = clamp((t - it.at) / 0.36, 0.001, 0.999);
          avCut(ctx, it.x + Math.cos(a) * it.len * 0.5, it.y + Math.sin(a) * it.len * 0.5, a, it.len * 1.05, it.half * 0.8, k, color);
          const head = Math.min(1, (t - it.at) / 0.14) * it.len;
          if (head < it.len) arPut(ctx, 'arrow', it.x + Math.cos(a) * head, it.y + Math.sin(a) * head, 58, a, color, look);
        }
        nvSkybow(ctx, player.x + cos * 20, player.y - 18 + sin * 20, 47, it.a, pull, color, look, out * 0.96, it.arrows, it.fan);
        break;
      }
      case 'nJail': {
        if (it.end || t < it.on || !near(it.x, it.y, it.r + 60)) break;
        const P = vxPalette(color);
        const beat = clamp(1 - (t - (it.tickAt ?? -9)) / 0.16, 0, 1);
        const top = i => { const a = nxTurn(it) + (i / it.poles) * TAU; return { x: it.x + Math.cos(a) * it.r, y: it.y + Math.sin(a) * it.r * 0.84 - 74 }; };
        for (let i = 0; i < it.poles; i++) afChain(ctx, [top(i), top((i + 1) % it.poles)], 0.28, Math.floor(clock * 15) + i * 3, P[2], 0.75);
        if (beat > 0) for (let i = 0; i < it.poles; i++) afChain(ctx, [top(i), { x: it.x, y: it.y - 20 }, top((i + 2) % it.poles)], 1 - beat * 0.8, Math.floor(it.tickAt * 60) + i, P[2], 1.1);
        break;
      }
      case 'nPot': {
        if (t < it.on || it.end || !near(it.x, it.y, it.len + 40)) break;
        const on = clamp((t - it.on) / 0.16, 0, 1);
        for (let i = 0; i < it.jets; i++) {
          const a = it.a + (i / it.jets) * TAU;
          const tx = it.x + Math.cos(a) * it.len;
          const ty = it.y - 22 + Math.sin(a) * it.len;
          const sx = it.x + Math.cos(a) * 40;
          const sy = it.y - 74 + Math.sin(a) * 14;
          nvJet(ctx, sx, sy, Math.atan2(ty - sy, tx - sx), Math.hypot(tx - sx, ty - sy) * 1.06, it.half / it.len, clock * 1.2 + i * 0.3, color, on);
        }
        break;
      }
      case 'nBlob': {
        const k = clamp((t - it.t0) / Math.max(0.05, it.at - it.t0), 0, 1);
        const x = lerp(it.x0, it.x, k);
        const y = lerp(it.y0, it.y, k) - Math.sin(k * Math.PI) * 90;
        if (near(x, y)) caFireball(ctx, x, y, 13, Math.atan2((it.y - it.y0) - Math.cos(k * Math.PI) * 280, it.x - it.x0), clock, color);
        break;
      }
      case 'nBeams': {
        const warm0 = clamp((t - it.t0) / Math.max(0.05, it.on - it.t0), 0, 1);
        if (t < it.on) { avCharge(ctx, player.x, player.y - 24, 70, warm0, clock, color); break; }
        const k = it.end ? clamp((it.end - t) / 0.45, 0, 1) ** 2 : clamp((t - it.on) / 0.1, 0, 1);
        if (it.end) break;
        for (let i = 0; i < it.beams; i++) {
          const a = it.a + (i / it.beams) * TAU;
          nvCone(ctx, player.x, player.y - 24, a, it.len * 1.08, it.half * 2.5, color, 0.5 * k);
          avBeam(ctx, player.x + Math.cos(a) * 16, player.y - 24 + Math.sin(a) * 16, a, it.len, it.half * 0.62, clock + i, color, k);
        }
        break;
      }
      default:
        break;
    }
  }

  // ── 폭발 층 ──
  function drawFx(state) {
    if (!state.draft || !state.tools) return;
    for (const it of items) {
      if (it.t <= 0 || !near(it.x, it.y, it.r + 80)) continue;
      const k = clamp(it.t / it.dur, 0.001, 0.999);
      switch (it.kind) {
        case 'nova':
        case 'pop': avNova(ctx, it.x, it.y, it.r, k, it.color, it.seed); break;
        case 'roar': avRoar(ctx, it.x, it.y, it.r, k, it.color); break;
        case 'shrink': // 일식의 고리: 바깥에서 안으로 조인다
          avRoar(ctx, it.x, it.y, it.r, 1 - k * 0.86, it.color);
          break;
        case 'cut': avCut(ctx, it.x, it.y, it.a, it.len, it.w, k, it.color); break;
        case 'shards': hvShards(ctx, it.x, it.y, it.r, k, it.seed, it.color, it.n || 9); break;
        case 'flash': {
          avCut(ctx, it.x + Math.cos(it.a) * it.r * 0.5, it.y + Math.sin(it.a) * it.r * 0.5, it.a, it.r * 2.4, it.r * 0.4, 0.16 + k * 0.8, it.color);
          avCut(ctx, it.x, it.y, it.a + Math.PI / 2, it.r * 1.5, it.r * 0.24, 0.16 + k * 0.8, it.color);
          break;
        }
        case 'spark': avNova(ctx, it.x, it.y, it.r, k, it.color, 0.5); break;
        case 'spears': { // 성벽에서 창이 사방으로 내지른다
          const n = 18;
          const far = it.r * (0.42 + 0.6 * easeOutCubic(Math.min(1, k * 2.4)));
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU + 0.1;
            ctx.globalAlpha = 1 - k * k;
            arPut(ctx, 'spear', it.x + Math.cos(a) * far * 0.86, it.y + Math.sin(a) * far * 0.74, 40, a, it.color, it.look);
          }
          ctx.globalAlpha = 1;
          break;
        }
        default: break;
      }
    }
  }
  return { reset, handle, update, drawUnder, collect, drawItem, addLights, drawWorld, drawFx };
}
