// v0.35 항해하는 밤의 그림(설계 docs/design/afterlight-v035-voyage.md §6). 규칙은 core/voyage*.js, 여기는 보여 주기만 한다.
//   배(물자국 · 그늘 · 노 · 깃발 · 갑판의 사람) · 금이 간 배의 금빛 · 두 동강 나 가라앉는 배 · 튀는 널조각 · 포탄과 물기둥 · 물에 뜬 사람 · 바위 · 소용돌이 · 안개와 비
// 물에 붙은 것(거품 · 잔해 · 물자국)은 창이 멈춘 동안에도 물과 함께 아래로 흐른다: 자리마다 태어난 때의 flow를 적어 두고 그 차이를 더한다.
// 인터페이스(renderer.js scene.fx): reset · handle · update · drawUnder · collect · drawItem · drawEnemy(적의 배) · drawSail(내 배) · drawFish · wade · addLights ·
//   drawOverDark(어둠 위) · drawFx(폭발) · drawShots(탄) · pump(미리 굽기) · camera(창의 자리)
import { VOYAGE, VOYAGE_FOES, VOYAGE_SHIPS } from '../core/voyageTable.js';
import { voyDeck } from '../core/voyageHull.js';
import { TAU, clamp, lerp, wrapAngle } from '../core/math.js';
import { addFlash, addTrauma, isOnScreen, punchCamera } from './camera.js';
import { glowSprite } from './particles.js';
import { vxBlast, vxHitState, vxPuffFrames } from './vfxArt.js';
import { PEN_INK } from './pen.js';
import { vmPoint } from './voyageMesh.js';
import { SEA_TONES, drawSeaRock, drawSeaRockFoot, drawSeaWake, drawSeaWhirl } from './voyageSea.js';
import { yardFoe, yardForget, yardMine, yardPump, yardWarmFoe, yardWarmMine } from './voyageBake.js';
import { createVoyageBossFx } from './voyageBossFx.js';
import { createVoyageGearFx } from './voyageGearFx.js';
import {
  VQ_FLOTSAM, VQ_FOG, VQ_RAIN, VQ_RIPPLE, VQ_SCRAPS, VQ_SPLASH, VQ_SURGE,
  vqFlame, vqFloat, vqFog, vqHotBall, vqLace, vqMuzzle, vqMyBall, vqRain, vqRipple, vqScrap, vqSign, vqSpit, vqSplash, vqSurge,
} from './voyageBits.js';

const VO_ART = Object.freeze({ raft: 'raft', sloop: 'sloop', powder: 'powder', galley: 'galley', flagship: 'flag' });
// 주인공이 서는 갑판의 자리 [f, z] · 돛대 끝 [f, z] · 사람이 앉는 자리 [s, f, z]
const VO_DECK = Object.freeze([
  Object.freeze({ hero: [-4, 5], mast: null, seats: Object.freeze([[-7, -24, 6], [7, -26, 6], [-6, 16, 6], [6, 18, 6]]) }),
  Object.freeze({ hero: [-14, 8], mast: [14, 84], seats: Object.freeze([[-12, -34, 9], [11, -30, 9], [-13, -8, 9], [14, -12, 9], [0, -46, 11]]) }),
  Object.freeze({ hero: [-34, 46], mast: [34, 116], seats: Object.freeze([[-26, -56, 26], [25, -58, 26], [-27, -10, 26], [27, -12, 26], [-12, -2, 26], [13, 2, 26], [0, -60, 26], [-22, 12, 26]]) }),
  Object.freeze({ hero: [-36, 54], mast: [27, 120], seats: Object.freeze([[-13, -76, 20], [13, -76, 20], [0, -80, 20]]) }),
]);
const VO_OARS = Object.freeze([
  Object.freeze([[-2, 18, 28]]), null,
  Object.freeze([[-44, 30, 26], [-22, 32, 27], [0, 33, 27], [22, 33, 26], [42, 30, 24]]),
  Object.freeze([[-54, 37, 26], [-32, 40, 28], [-10, 40, 28], [12, 40, 28], [34, 38, 27], [54, 33, 24]]),
]);
const VO_FOE_MAST = Object.freeze({ sloop: [10, 78, 24], galley: [26, 112, 30], flagship: [8, 140, 40] });
const VO_CREW = Object.freeze({ sloop: Object.freeze([[-6, -26, 9], [7, 28, 10]]), galley: Object.freeze([[-20, -44, 17], [18, 40, 18], [-14, 52, 19]]), flagship: Object.freeze([[-30, 34, 23], [28, 26, 23], [-14, 62, 25], [16, -84, 52]]) });
const VO_DARK = Object.freeze({ fleet: 0.24, reef: 0.26, graves: 0.36, fog: 0.22, glow: 0.42, whirl: 0.3, storm: 0.42, armada: 0.34, dawn: 0 });
const VO_BACK = 6; // 물에 붙은 그늘이 배에서 아래로 처지는 만큼

export function createVoyageFx({ ctx, camera, particles, sprites, stage }) {
  let clock = 0;
  let flow = 0;
  let toneNow = 'fleet';
  let kick = 0; // 내 배가 덜컹인 세기
  let kickX = 0;
  let kickY = 0;
  let growAt = -9;
  let lungeAt = -9;
  let bolt = 0; // 번개가 비친 정도
  let boltNext = 6;
  let fogK = 0;
  let rainK = 0;
  let wetK = 0;
  let trailAt = null;
  let warmLeg = '';
  let warmStage = -1;
  let partsNow = '';
  let shownStage = 0;
  let sunrise = false;
  let darkNow = VO_DARK.fleet;
  const trail = []; // 내 배가 지나온 물길 { x, y, f, t, v, turn }
  const wrecks = []; // 두 동강 난 배
  const scraps = []; // 튀는 널조각
  const splashes = [];
  const ripples = []; // 널조각이 떨어진 자리
  const puffs = []; // 포연
  const muzzles = [];
  const blasts = [];
  const rings = [];
  const words = []; // 이어 부순 수
  const crew = []; // 갑판에 탄 사람의 생김새
  const moves = new WeakMap(); // 적의 배 → { x, y, v, smoke }

  const adrift = item => item.y + flow - item.f;
  const boxed = (canvas, x, y, w, h) => ctx.drawImage(canvas, x - w / 2, y - h / 2, w, h);

  function reset() {
    for (const list of [trail, wrecks, scraps, splashes, ripples, puffs, muzzles, blasts, rings, words, crew]) list.length = 0;
    clock = flow = kick = fogK = rainK = wetK = bolt = 0;
    growAt = lungeAt = -9;
    boltNext = 6;
    trailAt = null;
    warmLeg = '';
    warmStage = -1;
    partsNow = '';
    shownStage = 0;
    sunrise = false;
    toneNow = 'fleet';
    bosses.reset();
    gear.reset();
  }

  // ── 튀는 것 ──
  function splash(x, y, size = 1, delay = 0) {
    if (splashes.length > 44) splashes.shift();
    splashes.push({ x, y, f: flow, t: -delay, s: size, d: 0.46 + size * 0.1 });
  }
  function scatter(x, y, n, power, { ghost = false, dx = 0, dy = 0, cloth = true } = {}) {
    n = Math.ceil(n * 0.72); // 널조각이 바다를 덮으면 적과 포탄이 안 보인다
    for (let i = 0; i < n; i++) {
      if (scraps.length > 90) scraps.shift();
      const a = Math.random() * TAU;
      const v = (50 + Math.random() * 190) * power;
      const kind = cloth && i % 6 === 5 ? 4 : i % 9 === 4 ? 5 : Math.floor(Math.random() * 4);
      scraps.push({ x: x + Math.cos(a) * 12, y: y + Math.sin(a) * 9, z: 8 + Math.random() * 16, vx: Math.cos(a) * v + dx * 110 * power, vy: Math.sin(a) * v * 0.72 + dy * 90 * power, vz: 110 + Math.random() * 190 * power,
        r: Math.random() * TAU, w: (Math.random() - 0.5) * 16, s: (0.62 + Math.random() * 0.6) * Math.min(1.35, 0.7 + power * 0.4), kind, ghost, t: 0, wet: 0, f: 0 });
    }
  }
  function smoke(x, y, n, size, { dx = 0, dy = 0, color = '#cfc6cf', life = 0.9, spread = 14, lift = 16 } = {}) {
    for (let i = 0; i < n; i++) {
      if (puffs.length > 90) puffs.shift();
      const k = 0.4 + Math.random() * 0.9;
      puffs.push({ x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread * 0.7, vx: dx * 90 * k + (Math.random() - 0.5) * 26, vy: dy * 80 * k - lift * Math.random(), s: size * (0.6 + Math.random() * 0.6), t: -Math.random() * 0.05, d: life * (0.7 + Math.random() * 0.6), color, r: Math.random() * TAU });
    }
  }
  const ring = (x, y, r0, r1, d, color, w = 6, delay = 0) => { rings.push({ x, y, f: flow, r0, r1, t: -delay, d, color, w }); };
  // 폭발 하나. color = 'fire' | 'gold' | 'light' | 'foe'
  const blast = (x, y, r, color, d = 0.5, delay = 0) => { blasts.push({ x, y, r, t: -delay, d, color, turn: Math.random() * 6 }); };
  // 등장하는 보스 둘레로 솟는 물(bossStage.js): n = 튀는 양, power = 세기
  function geyser(x, y, n, power) {
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + Math.random() * 0.5; const far = 50 + 110 * Math.random() * power; splash(x + Math.cos(a) * far, y + Math.sin(a) * far * 0.45, (0.8 + 0.7 * Math.random()) * Math.min(1.5, 0.6 + power * 0.6), Math.random() * 0.12); }
    if (n >= 10) ring(x, y, 40, 160 + 150 * power, 0.7, '#f2fdfd', 5 + 6 * power);
  }
  // 보스 셋의 그림은 따로 둔다(voyageBossFx.js). 물보라와 폭발은 여기 것을 함께 쓴다
  const water = { splash, scatter, smoke, ring, blast, boom };
  const bosses = createVoyageBossFx({ ctx, camera, particles, stage, water });
  const gear = createVoyageGearFx({ ctx, camera, particles, water }); // 배에 단 장비

  // 사건 → 연출. true면 다른 연출로 넘기지 않는다
  function handle(event, state) {
    const near = event.x === undefined || isOnScreen(camera, event.x, event.y, 160);
    if (gear.handle(event, state)) {
      if (event.type === 'voyCannon') kick = 1.5;
      if (event.type === 'voyPart') growAt = clock - 0.12; // 장비를 다는 순간 배가 한 번 들썩인다
      return true;
    }
    switch (event.type) {
      case 'voyGuns':
        for (const p of event.ports) {
          muzzles.push({ x: p.x, y: p.y - 7, a: Math.atan2(p.dy, p.dx), t: 0, foe: false, s: 0.86, f: flow });
          smoke(p.x + p.dx * 16, p.y - 7 + p.dy * 12, 2, 12, { dx: p.dx, dy: p.dy, life: 0.75 });
        }
        kick = Math.min(1.5, kick + (event.all ? 0.8 : 0.4));
        if (event.all) addTrauma(camera, 0.12);
        return true;
      case 'voyShell':
        if (!near) return true;
        scatter(event.x, event.y, event.big ? 6 : 2, event.big ? 0.8 : 0.5, { cloth: false });
        blasts.push({ x: event.x, y: event.y - 8, r: event.big ? 48 : 22, t: 0, d: event.big ? 0.42 : 0.3, color: 'fire', turn: Math.random() * 6 });
        return true;
      case 'voySplash':
        if (near) splash(event.x, event.y, clamp(event.r / 12, 0.55, 1.3));
        return true;
      case 'voyCrack': {
        if (!near) return true;
        ring(event.x, event.y, 14, 74, 0.42, '#ffd75e', 6);
        particles.burst(event.x, event.y - 16, 14, { kind: 'spark', color: '#ffe08a', speed: 250, life: 0.42, size: 2.8 });
        scatter(event.x, event.y - 10, 5, 0.6);
        return true;
      }
      case 'voyLunge':
        lungeAt = clock;
        punchCamera(camera, event.tx - event.x, event.ty - event.y, 2.4);
        return true;
      case 'voySmash':
        smash(event);
        return true;
      case 'voyBump':
        kick = 1.3;
        if (event.rock) scatter(event.x, event.y, 5, 0.6, { cloth: false });
        else scatter(event.x, event.y, 7, 0.7);
        splash(event.x, event.y, 1);
        addTrauma(camera, event.safe ? 0.14 : 0.36);
        return true;
      case 'voyCrush':
        if (near) { splash(event.x, event.y, 0.55); particles.burst(event.x, event.y - 4, 3, { kind: 'spark', color: '#fff2c4', speed: 170, life: 0.26, size: 2.2 }); }
        return true;
      case 'voyBoom':
        boom(event.x, event.y, event.r);
        return true;
      case 'voyRock':
        for (let i = 0; i < 12; i++) particles.spawn({ kind: 'shard', x: event.x, y: event.y - 8, vx: (Math.random() - 0.5) * 320, vy: -60 - Math.random() * 240, gravity: 460, drag: 0.6, size: 3 + Math.random() * 3.4, spin: 9, life: 0.7, color: i % 2 ? '#8d8799' : '#5c566c', additive: false });
        splash(event.x, event.y, 1.3);
        addTrauma(camera, 0.12);
        return true;
      case 'voySunk':
        if (near) { sink(event, 0.3); splash(event.x, event.y, 1); }
        return true;
      case 'voyAim': case 'voyDash': case 'voyGhost': case 'voyFork': case 'voyTurn':
        if (event.type === 'voyDash') splash(event.x, event.y, 0.9);
        if (event.type === 'voyTurn') addFlash(camera, 0.1, '#fff1cf');
        return true;
      case 'voyFire':
        muzzles.push({ x: event.x, y: event.y - 6, a: event.a, t: 0, foe: true, s: event.big ? 1.25 : 0.8, f: flow });
        smoke(event.x + Math.cos(event.a) * 14, event.y - 6 + Math.sin(event.a) * 12, event.big ? 5 : 2, event.big ? 17 : 12, { dx: Math.cos(event.a), dy: Math.sin(event.a), color: '#a89aa4', life: 0.8 });
        return true;
      case 'voyBoard': {
        crew.push({ v: event.variant, kid: event.kid, at: clock });
        const { seats } = VO_DECK[state.voyage.stage];
        while (crew.length > seats.length) crew.shift();
        particles.spawn({ kind: 'ring', x: event.x, y: event.y - 10, size: 8, endSize: 34, life: 0.3, color: '#ffe6a0', width: 3 });
        return true;
      }
      case 'voyGrow':
        growAt = clock;
        ring(event.x, event.y, 40, 260, 0.75, '#ffe08a', 14);
        ring(event.x, event.y, 20, 170, 0.6, '#ffffff', 8, 0.12);
        for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; splash(event.x + Math.cos(a) * 92, event.y + Math.sin(a) * 68, 1.15, i * 0.02); }
        particles.burst(event.x, event.y - 20, 40, { kind: 'spark', color: '#ffe08a', speed: 420, life: 0.7, size: 3.2 });
        addFlash(camera, 0.4, '#fff2cc');
        addTrauma(camera, 0.5);
        return true;
      case 'voyLeg':
        return true;
      case 'voyDive':
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; splash(event.x + Math.cos(a) * 78, event.y + 14 + Math.sin(a) * 46, 1.5, i * 0.03); }
        ring(event.x, event.y + 14, 40, 170, 0.8, '#eefafa', 9);
        addTrauma(camera, event.up ? 0.5 : 0.3);
        return true;
      case 'voySurge':
        addTrauma(camera, 0.22);
        return true;
      case 'enemyKilled':
        if (!VO_ART[event.kind] && event.kind !== 'shark') return false;
        if (event.cause !== 'ram' && event.kind === 'raft') { scatter(event.x, event.y, 8, 0.7, { cloth: false }); splash(event.x, event.y, 0.9); }
        return true;
      case 'hazardImpact':
        if (event.kind !== 'mortar') return false;
        blasts.push({ x: event.x, y: event.y - 6, r: event.r * 0.92, t: 0, d: 0.5, color: 'foe', turn: Math.random() * 6 });
        for (let i = 0; i < 4; i++) splash(event.x + (Math.random() - 0.5) * event.r, event.y + (Math.random() - 0.5) * event.r * 0.7, 1.1, i * 0.03);
        addTrauma(camera, 0.24);
        return true;
      default:
        return false;
    }
  }

  // 충파의 한 방: 하얀 물보라와 금빛 고리, 두 동강 난 배, 사방으로 튀는 널
  function smash(e) {
    const ghost = e.skin === 'ghost';
    if (e.soft) {
      scatter(e.x, e.y, 9, 0.75, { dx: e.dx, dy: e.dy, cloth: false });
      splash(e.x, e.y, 1.1);
      kick = Math.max(kick, 0.5);
      addTrauma(camera, 0.1);
      return;
    }
    const big = e.big ? 1.45 : 1;
    sink({ ...e, x: e.sx, y: e.sy }, 1);
    scatter(e.x, e.y, Math.round(13 * big), 1.05 * big, { ghost, dx: e.dx, dy: e.dy });
    blasts.push({ x: e.x, y: e.y - 14, r: 58 * big, t: 0, d: 0.5, color: 'gold', turn: Math.random() * 6 });
    ring(e.x, e.y, 26, e.r * 1.08, 0.46, '#fff3c0', 13 * big);
    for (let i = 0; i < 5; i++) {
      const a = Math.atan2(e.dy, e.dx) + (i / 4 - 0.5) * 3.4;
      splash(e.x + Math.cos(a) * 44 * big, e.y + Math.sin(a) * 33 * big, (0.95 + Math.random() * 0.4) * big, i * 0.022);
    }
    particles.burst(e.x, e.y - 14, 16, { kind: 'spark', color: '#fff1c0', speed: 430, life: 0.36, size: 3.4 });
    kick = 1.6;
    kickX = -e.dx;
    kickY = -e.dy;
    punchCamera(camera, e.dx, e.dy, 4.4 * big);
    addTrauma(camera, 0.3 * big);
    if (e.chain >= 2) words.push({ x: e.x, y: e.y - 60, text: `${e.chain}연속`, t: 0, n: e.chain });
  }
  function sink(e, power) {
    const kind = VO_ART[e.kind];
    if (!kind || kind === 'raft') return;
    if (wrecks.length > 14) wrecks.shift();
    wrecks.push({ kind, skin: e.skin === 'ghost' ? 'ghost' : 'pirate', turn: e.turn || 0, x: e.x, y: e.y, f: flow, t: 0, d: 2.5, s: e.size || 1, power, vx: (e.dx || 0) * 46 * power, vy: (e.dy || 0) * 38 * power, spin: Math.random() < 0.5 ? 1 : -1 });
  }
  function boom(x, y, r) {
    blasts.push({ x, y: y - 10, r, t: 0, d: 0.72, color: 'fire', turn: Math.random() * 6 });
    ring(x, y, r * 0.3, r * 1.25, 0.5, '#ffd9a0', 10);
    scatter(x, y, 12, 1.2, { cloth: false });
    smoke(x, y - 12, 9, r * 0.24, { color: '#8a7f8c', life: 1.5, spread: r * 0.9, lift: 40 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + r; splash(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.52, 1.1, 0.03 + i * 0.02); }
    addTrauma(camera, clamp(r / 420, 0.12, 0.4));
  }

  function update(dt, state) {
    const { voyage } = state;
    if (!voyage) return;
    clock += dt;
    flow = voyage.flow;
    const { route } = voyage;
    const leg = route && route.leg;
    kick = Math.max(0, kick - dt * 4.2);
    const step = (list, fn) => { for (let i = list.length - 1; i >= 0; i--) { const item = list[i]; item.t += dt; if (item.t >= item.d) list.splice(i, 1); else if (fn) fn(item); } };
    step(wrecks, w => { w.x += w.vx * dt; w.y += w.vy * dt; w.vx *= Math.exp(-2 * dt); w.vy *= Math.exp(-2 * dt); });
    step(splashes);
    step(ripples);
    step(puffs, p => { p.x += p.vx * dt; p.y += (p.vy + voyage.vy * 0.35) * dt; const q = Math.exp(-2.6 * dt); p.vx *= q; p.vy *= q; });
    step(blasts);
    step(rings);
    for (let i = muzzles.length - 1; i >= 0; i--) if ((muzzles[i].t += dt) > 0.13) muzzles.splice(i, 1);
    for (let i = words.length - 1; i >= 0; i--) if ((words[i].t += dt) > 0.95) words.splice(i, 1);
    for (let i = scraps.length - 1; i >= 0; i--) {
      const s = scraps[i];
      s.t += dt;
      if (s.wet) { if (clock - s.wet > 0.8) scraps.splice(i, 1); continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vz -= 520 * dt;
      s.r += s.w * dt;
      if (s.z <= 0) { s.z = 0; s.wet = clock; s.f = flow; if (i % 3 === 0 && ripples.length < 24) ripples.push({ x: s.x, y: s.y, f: flow, t: 0, d: 0.42 }); }
    }
    // 내 물길
    if (state.phase === 'playing' || state.phase === 'dawn') {
      const ship = VOYAGE_SHIPS[voyage.stage];
      const at = { x: 0, y: 0 };
      voyDeck(at, state.player.x, state.player.y, voyage.turn, 0, -ship.back * 0.8);
      const wy = at.y - flow;
      if (!trailAt || Math.hypot(at.x - trailAt.x, wy - trailAt.y) > 9) {
        const v = trailAt ? clamp(Math.hypot(state.player.vx, state.player.vy + voyage.vy - VOYAGE.scroll * voyage.stream * (1 - voyage.pace)) / 130, 0.2, 1.7) : 0.5;
        trail.push({ x: at.x, y: at.y, f: flow, t: clock, v, turn: voyage.turn });
        trailAt = { x: at.x, y: wy };
        if (trail.length > 46) trail.shift();
      }
    }
    // 적의 배: 물살의 세기 · 다친 만큼 연기
    if (dt > 0) for (const foe of state.enemies) {
      if (!VO_ART[foe.kind] || foe.dead) continue;
      let m = moves.get(foe);
      if (!m) { m = { x: foe.x, y: foe.y, v: 0.6, smoke: 0, hot: 0 }; moves.set(foe, m); }
      const gone = Math.hypot(foe.x - m.x, foe.y - m.y - (foe.moored ? 0 : VOYAGE.scroll * voyage.stream * (1 - voyage.pace) * dt)) / dt;
      m.v += (clamp(gone / 120, 0, 1.4) - m.v) * Math.min(1, dt * 4);
      m.x = foe.x;
      m.y = foe.y;
      if (foe.cracked) {
        if (Math.random() < dt * 9) particles.spawn({ kind: 'glow', x: foe.x + (Math.random() - 0.5) * foe.radius * 2, y: foe.y - 10 - Math.random() * foe.radius, vy: -34, size: 4 + Math.random() * 5, life: 0.7, color: '#ffd75e' });
        continue;
      }
      if (!foe.hull || !isOnScreen(camera, foe.x, foe.y, 60)) continue;
      const left = (foe.hp - foe.hull) / (foe.maxHp - foe.hull);
      if (left < 0.68 && Math.random() < dt * (left < 0.34 ? 9 : 4)) smoke(foe.x + (Math.random() - 0.5) * foe.radius, foe.y - 16, 1, 9 + foe.radius * 0.2, { color: left < 0.34 ? '#6d6270' : '#a79ca6', life: 1.1, lift: 46 });
    }
    // 바다마다의 하늘
    const want = leg === 'fog' ? 1 : 0;
    fogK += (want - fogK) * Math.min(1, dt * 0.9);
    rainK += ((leg === 'storm' || (voyage.boss && voyage.boss.kind === 'imugi' && !voyage.boss.dead) ? 1 : 0) - rainK) * Math.min(1, dt * 0.9);
    bolt = Math.max(0, bolt - dt * 3.4);
    if (rainK > 0.5) {
      boltNext -= dt;
      if (boltNext <= 0) { boltNext = 5 + Math.random() * 7; bolt = 1; addFlash(camera, 0.16, '#dfeaff'); }
    }
    warm(state);
    bosses.update(dt, state);
    gear.update(dt, state);
  }

  // 곧 나올 그림을 미리 굽는다: 바다마다 나오는 배가 다르다
  function warm(state) {
    const { voyage } = state;
    const parts = Object.keys(voyage.parts).sort().join(',');
    if (voyage.stage !== warmStage || parts !== partsNow) {
      if (parts !== partsNow) { yardWarmMine(voyage.stage, parts, true); partsNow = parts; }
      warmStage = voyage.stage;
    }
    if (voyage.stage < 3 && voyage.saved >= (VOYAGE_SHIPS[voyage.stage].need + VOYAGE_SHIPS[voyage.stage + 1].need) / 2 && warmLeg !== `ship${voyage.stage}` ) yardWarmMine(voyage.stage + 1, parts);
    const { route } = voyage;
    const next = route && (route.leg || route.phase);
    if (!next || next === warmLeg) return;
    warmLeg = next;
    if (next === 'fleet') { yardWarmFoe('sloop', 'pirate', true); yardWarmFoe('powder'); yardWarmFoe('galley'); yardWarmFoe('galley', 'pirate', true); }
    if (next === 'fog') { yardWarmFoe('sloop', 'ghost'); yardWarmFoe('sloop', 'ghost', true); yardWarmFoe('galley', 'ghost'); yardWarmFoe('galley', 'ghost', true); }
    if (next === 'whirl' || next === 'armada') { yardWarmFoe('flag', 'pirate', false, [Math.PI, 0.8]); yardWarmFoe('flag', 'pirate', true, [Math.PI, 1.1]); }
    if (next === 'glow' || next === 'whirl') yardForget('sloop|ghost');
    if (next === 'whirl') yardForget('galley|ghost');
  }

  // ── 물 위에 깔리는 것 ──
  function drawTrail(state) {
    const n = trail.length;
    if (n < 3) return;
    const ship = VOYAGE_SHIPS[shownStage];
    const glow = toneNow === 'glow';
    // 가운데 거품길
    for (let i = 0; i < n - 1; i++) {
      const p = trail[i];
      const age = clock - p.t;
      const k = clamp(1 - age / 3.1, 0, 1) * Math.min(1, p.v);
      if (k <= 0.03) continue;
      const w = ship.half * (0.95 + age * 0.42);
      ctx.globalAlpha = k * 0.6;
      ctx.drawImage(vqLace(i), p.x - w, adrift(p) - w * 0.72, w * 2, w * 1.44);
    }
    // 양옆으로 벌어지는 거품 줄: 배에 가까울수록 희고, 벌어지며 흩어진다
    for (let i = 0; i < n - 1; i++) {
      const p = trail[i];
      const age = clock - p.t;
      const k = clamp(1 - age / 2.3, 0, 1) * Math.min(1, p.v);
      if (k <= 0.04) continue;
      const out = ship.half * 0.74 + age * 42 * (0.6 + p.v * 0.4);
      const w = (7 + ship.half * 0.12 + age * 5) * (0.8 + ((i * 7) % 5) * 0.09);
      ctx.globalAlpha = k * 0.9;
      for (const side of [-1, 1]) {
        const x = p.x + Math.cos(p.turn) * out * side;
        const y = adrift(p) + Math.sin(p.turn) * out * side * 0.8;
        ctx.drawImage(vqLace(i + (side > 0 ? 2 : 0)), x - w, y - w * 0.8, w * 2, w * 1.6);
      }
    }
    if (glow) {
      ctx.globalCompositeOperation = 'screen';
      const light = glowSprite('#3fe6ff');
      for (let i = 0; i < n; i += 3) {
        const p = trail[i];
        const k = clamp(1 - (clock - p.t) / 3.4, 0, 1);
        const w = ship.half * 1.6;
        ctx.globalAlpha = k * 0.5;
        ctx.drawImage(light, p.x - w, adrift(p) - w * 0.7, w * 2, w * 1.4);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }
  function shadow(x, y, turn, half, long, alpha) {
    ctx.save();
    ctx.translate(x + 7, y + VO_BACK + 4);
    ctx.scale(1, 0.8);
    ctx.rotate(turn);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#04101f';
    ctx.beginPath();
    ctx.ellipse(0, 0, half * 1.12, long, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  // 바다에 흩어진 것: 물에 붙은 칸마다 하나씩, 칸 번호로 정해진 자리에 놓는다(저장하지 않는다)
  const floatCell = 148;
  function eachFloat(fn) {
    const list = VQ_FLOTSAM[sunrise ? 'dawn' : toneNow] || VQ_FLOTSAM.fleet;
    const top = camera.y - camera.viewH / 2 - 90 - flow;
    const from = Math.floor(top / floatCell);
    const to = Math.ceil((top + camera.viewH + 180) / floatCell);
    for (let row = from; row <= to; row++) {
      for (let col = 0; col < 3; col++) {
        const seed = Math.abs(Math.sin(row * 12.9898 + col * 78.233) * 43758.5453) % 1;
        if (seed > 0.56) continue;
        const kind = list[Math.floor(seed * 997) % list.length];
        const x = (col + 0.15 + ((seed * 31.7) % 0.7)) * (VOYAGE.width / 3);
        const y = (row + ((seed * 57.3) % 0.8)) * floatCell + flow;
        if (Math.abs(x - camera.x) > camera.viewW / 2 + 90) continue;
        fn(kind, x, y, seed);
      }
    }
  }
  const VO_LOW = { kelp: 1, foam: 1, shoal: 1, coral: 1, glow: 1 };

  function drawUnder(state, dawned) {
    const { voyage } = state;
    if (!voyage) return;
    sunrise = Boolean(dawned);
    shownStage = voyage.stage;
    eachFloat((kind, x, y, seed) => {
      if (!VO_LOW[kind]) return;
      ctx.globalAlpha = kind === 'glow' ? 0.7 + 0.3 * Math.sin(clock * 1.6 + seed * 40) : 0.85;
      const s = 0.8 + seed * 0.7;
      const flip = seed * 100 % 2 < 1 ? 1 : -1;
      ctx.save();
      ctx.translate(x, y + Math.sin(clock * 1.2 + seed * 50) * 1.6);
      ctx.scale(s * flip, s);
      ctx.drawImage(vqFloat(kind), -75, -65, 150, 130);
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    for (const rock of voyage.rocks) {
      if (rock.gone || !isOnScreen(camera, rock.x, rock.y, rock.r * 2)) continue;
      if (rock.kind === 'whirl') drawSeaWhirl(ctx, rock.x, rock.y, rock.r * 1.12, clock);
      else drawSeaRockFoot(ctx, rock.x, rock.y, rock.r, rock.seed, toneNow, clock, rock.kind === 'fort');
    }
    drawTrail(state);
    // 부서져 가라앉는 배: 두 동강이 벌어지며 돌고 어두워진다
    for (const w of wrecks) drawWreck(w);
    // 배마다의 물자국과 그늘
    for (const foe of state.enemies) {
      const kind = VO_ART[foe.kind];
      if (!kind || foe.dead || !isOnScreen(camera, foe.x, foe.y, 180)) continue;
      const hull = VOYAGE_FOES[foe.kind].hull;
      const s = foe.size || 1;
      const m = moves.get(foe);
      const ghost = foe.ghost ? clamp(1 - (foe.showAt - state.t) / 1.3, 0, 1) * 0.6 : 1;
      if (kind !== 'raft') drawSeaWake(ctx, foe.x, foe.y, foe.turn, hull[2] * s, (hull[0] + hull[1]) * 0.5 * s, clamp((m ? m.v : 0.6) * 1.05, 0.16, 0.95) * ghost);
      shadow(foe.x, foe.y, foe.turn, hull[2] * s, (hull[0] + hull[1]) * 0.52 * s, 0.32 * ghost);
      if (foe.cracked) {
        const r = foe.radius * 2.7 * (1 + Math.sin(clock * 6 + foe.id) * 0.06);
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.85;
        ctx.drawImage(glowSprite('#ffb52e'), foe.x - r, foe.y - r * 0.82, r * 2, r * 1.64);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
    }
    if (!sunrise || voyage) {
      const ship = VOYAGE_SHIPS[voyage.stage];
      shadow(state.player.x, state.player.y, voyage.turn, ship.half, (ship.back + ship.bow) * 0.52, 0.34);
    }
    for (const s of scraps) if (s.wet) drawScrap(s);
    for (const r of ripples) if (isOnScreen(camera, r.x, adrift(r), 30)) ctx.drawImage(vqRipple(Math.floor((r.t / r.d) * VQ_RIPPLE)), r.x - 28, adrift(r) - 18, 56, 36);
    gear.drawUnder(state);
    for (const r of rings) {
      if (r.t < 0) continue;
      const k = r.t / r.d;
      const e = 1 - (1 - k) ** 3;
      const at = lerp(r.r0, r.r1, e);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = (1 - k) * 0.95;
      ctx.lineWidth = r.w * (1 - k * 0.8);
      ctx.beginPath();
      ctx.ellipse(r.x, adrift(r), at, at * 0.8, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function drawWreck(w) {
    const k = w.t / w.d;
    const frame = yardFoe(w.kind, w.skin, false, w.turn); // 금빛은 들이받으라는 뜻이라, 부서진 조각은 제 빛깔로 돌아간다
    const { canvas, box } = frame;
    const ease = 1 - (1 - k) ** 2;
    const y = adrift(w);
    if (!isOnScreen(camera, w.x, y, 170)) return;
    const c = Math.cos(w.turn);
    const s = Math.sin(w.turn);
    for (const half of [-1, 1]) {
      const apart = half * (6 + 34 * ease * (0.4 + w.power * 0.6)) * w.s;
      ctx.save();
      ctx.translate(w.x + s * apart, y - c * apart * 0.8 + 10 * ease);
      ctx.rotate(half * w.spin * ease * 0.5 * (0.5 + w.power * 0.5));
      ctx.scale(w.s * (1 - ease * 0.08), w.s * (1 - ease * 0.2));
      // 배 가운데를 가로지르는 들쭉날쭉한 금으로 나눈다
      ctx.beginPath();
      const far = 260;
      const nx = c;
      const ny = s * 0.8;
      const fx = s * half;
      const fy = -c * 0.8 * half;
      for (let i = 0; i <= 8; i++) {
        const u = (i / 8 - 0.5) * far;
        const jag = i > 0 && i < 8 ? (i % 2 ? 7 : -6) * half : 0;
        const px = nx * u + (s * jag);
        const py = ny * u - (c * 0.8 * jag);
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.lineTo(nx * far * 0.5 + fx * far, ny * far * 0.5 + fy * far);
      ctx.lineTo(-nx * far * 0.5 + fx * far, -ny * far * 0.5 + fy * far);
      ctx.closePath();
      ctx.clip();
      ctx.rotate(frame.rest);
      ctx.globalAlpha = clamp((1 - k) * 1.9, 0, 1) * (k > 0.35 ? 0.86 : 1);
      ctx.drawImage(canvas, box.x, box.y, box.w, box.h);
      ctx.restore();
    }
    // 잠기는 자리의 거품
    ctx.globalAlpha = Math.sin(Math.min(1, k * 1.4) * Math.PI) * 0.9;
    const f = 70 * w.s * (0.7 + ease * 0.5) * (w.kind === 'sloop' ? 0.8 : w.kind === 'galley' ? 1.2 : w.kind === 'flag' ? 1.7 : 0.7);
    ctx.drawImage(vqLace(Math.floor(clock * 5 + w.x)), w.x - f, y - f * 0.62, f * 2, f * 1.3);
    ctx.drawImage(vqLace(Math.floor(clock * 5 + w.x) + 2), w.x - f * 0.7, y - f * 0.5, f * 1.4, f);
    ctx.globalAlpha = 1;
  }
  function drawScrap(s) {
    const y = (s.wet ? s.y + flow - s.f : s.y) - s.z;
    if (!isOnScreen(camera, s.x, y, 20)) return;
    const a = s.wet ? clamp((0.8 - (clock - s.wet)) * 1.5, 0, 1) * 0.8 : 1;
    ctx.save();
    ctx.translate(s.x, y);
    ctx.rotate(s.r);
    ctx.globalAlpha = a;
    const k = s.s * (1 + s.z * 0.0035);
    if (!s.wet) ctx.scale(k, k * (0.55 + 0.45 * Math.abs(Math.cos(s.r * 1.4))));
    else ctx.scale(k * 0.92, k * 0.8);
    ctx.drawImage(vqScrap(s.kind % VQ_SCRAPS, s.ghost), -22, -11, 44, 22);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ── 앞뒤로 서는 것(깊이 정렬) ──
  function collect(push, state) {
    const { voyage } = state;
    if (!voyage) return;
    for (const rock of voyage.rocks) {
      if (rock.kind === 'whirl' || rock.gone || !isOnScreen(camera, rock.x, rock.y, rock.r * 2 + 20)) continue;
      push(rock.y + rock.r * 0.3, rock);
    }
    for (const p of voyage.people) if (isOnScreen(camera, p.x, p.y, 60)) push(p.state === 'float' ? p.y : p.y + 40, p);
    eachFloat((kind, x, y, seed) => { if (!VO_LOW[kind]) push(y, { float: kind, x, y, seed }); });
    if (voyage.route && voyage.route.fork) {
      const { fork } = voyage.route;
      for (const side of [0, 1]) push(fork.y + 118, { sign: fork.of[side], side, x: fork.x + (side ? 1 : -1) * 138, y: fork.y + 118, on: fork.side === side });
    }
  }
  function drawItem(item, state) {
    const { ref } = item;
    if (ref.float) {
      const bob = Math.sin(clock * 1.3 + ref.seed * 60) * 2;
      const s = 0.72 + ref.seed * 0.4;
      ctx.save();
      ctx.translate(ref.x, ref.y + bob);
      ctx.rotate(Math.sin(clock * 0.9 + ref.seed * 30) * 0.05);
      ctx.scale(s, s);
      ctx.globalAlpha = 0.92;
      ctx.drawImage(vqFloat(ref.float), -75, -65, 150, 130);
      if (ref.float === 'fire') ctx.drawImage(vqFlame(Math.floor(clock * 10 + ref.seed * 20)), -20, -46, 40, 56);
      ctx.restore();
      ctx.globalAlpha = 1;
      return;
    }
    if (ref.sign) {
      const bob = Math.sin(clock * 1.7 + ref.side * 2) * 2.4;
      ctx.save();
      ctx.translate(ref.x, ref.y - 30 + bob);
      ctx.rotate(Math.sin(clock * 1.2 + ref.side) * 0.025);
      const s = (ref.on ? 1.06 + Math.sin(clock * 5) * 0.02 : 0.94) * 0.98;
      ctx.scale(s, s);
      ctx.globalAlpha = ref.on ? 1 : 0.82;
      const name = VO_SEA_NAMES[ref.sign] || '';
      ctx.drawImage(vqSign(ref.sign, name, ref.side), -112, -43, 224, 86);
      ctx.restore();
      ctx.globalAlpha = 1;
      return;
    }
    if (ref.kind === 'rock' || ref.kind === 'fort') {
      drawSeaRock(ctx, ref.x, ref.y, ref.r, ref.seed, toneNow, ref.kind === 'fort');
      return;
    }
    drawPerson(ref, state);
  }
  // 물에 뜬 사람 · 배로 날아오는 사람
  function drawPerson(p, state) {
    const base = { time: clock * 1.3 + p.id * 0.37, moving: false, variant: p.variant, lit: true, air: true, flip: (p.id % 2) === 1, scale: p.kid ? 0.72 : 0.92 };
    if (p.state === 'float') {
      const bob = Math.sin(clock * 2 + p.id) * 1.8;
      const near = Math.abs(state.player.x - p.x) < 210 && Math.abs(state.player.y - p.y) < 210;
      // 매달린 널
      ctx.save();
      ctx.translate(p.x, p.y + 5 + bob);
      ctx.rotate(0.12 * Math.sin(clock + p.id));
      ctx.scale(1.18, 1.18);
      ctx.drawImage(vqScrap(p.id % 4), -22, -11, 44, 22);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(p.x - 30, p.y - 60 + bob, 60, 62);
      ctx.clip();
      sprites.draw(ctx, p.kid ? 'kid' : 'villager', p.x, p.y + 11 + bob, { ...base, pose: near || Math.sin(clock * 1.1 + p.id * 2) > -0.2 ? 'cheer' : 'crouch' });
      ctx.restore();
      wadeRing(p.x, p.y + 3 + bob, 17, 0.95);
      return;
    }
    sprites.shade(ctx, p.x, p.y, 9, 0.3);
    ctx.save();
    ctx.translate(p.x, p.y - p.z);
    ctx.rotate(p.state === 'toss' ? Math.sin(p.t * 16 + p.id) * 0.5 : Math.sin(p.t * 9) * 0.16);
    sprites.draw(ctx, p.kid ? 'kid' : 'villager', 0, 8, { ...base, pose: 'cheer' });
    ctx.restore();
  }
  // 물에 잠긴 발치
  function wadeRing(x, y, r, alpha = 0.9) {
    const C = SEA_TONES[toneNow] || SEA_TONES.fleet;
    const beat = 1 + Math.sin(clock * 3 + x) * 0.05;
    ctx.globalAlpha = 0.62 * alpha;
    ctx.fillStyle = C.lite;
    ctx.beginPath();
    ctx.ellipse(x, y, r * beat, r * 0.4 * beat, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.9 * alpha;
    ctx.strokeStyle = C.foam;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(x, y, r * beat, r * 0.4 * beat, 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  function wade(item) {
    const { ref } = item;
    if (item.type === 8 && (ref.look === 'octo') && !ref.dead) wadeRing(ref.x, ref.y - 1, ref.radius * 1.15);
    else if (item.type === 16 && ref && ref.kind && ref.kind !== 'mote' && Number.isFinite(ref.x)) wadeRing(ref.x, ref.y + 2, 15, 0.8);
  }

  // ── 배 ──
  const pennant = (x, y, dir, len, wide, color, trim, beat) => {
    ctx.fillStyle = PEN_INK;
    for (const [grow, fill] of [[1.8, PEN_INK], [0, color]]) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x - grow * dir, y - wide * 0.5 - grow);
      for (let i = 1; i <= 5; i++) ctx.lineTo(x + dir * (len * (i / 5) + (i === 5 ? grow : 0)), y - wide * 0.5 * (1 - (i / 5) * 0.75) - grow + Math.sin(beat - i * 1.2) * 1.1 * i);
      for (let i = 5; i >= 0; i--) ctx.lineTo(x + dir * (len * (i / 5)) - (i ? 0 : grow * dir), y + wide * 0.5 * (1 - (i / 5) * 0.75) + grow + Math.sin(beat - i * 1.2) * 1.1 * i);
      ctx.closePath();
      ctx.fill();
    }
    if (!trim) return;
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i <= 5; i++) { const px = x + dir * (len * (i / 5)); const py = y + Math.sin(beat - i * 1.2) * 1.1 * i; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.stroke();
  };
  function drawOars(stage, x, y, turn, push) {
    const list = VO_OARS[stage];
    if (!list) return;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) for (let i = 0; i < list.length; i++) {
      const [f, s, len] = list[i];
      const beat = clock * (2.6 + push * 1.6) + i * 0.32;
      const swing = Math.sin(beat);
      const lift = Math.cos(beat) > 0 ? 5 : -1;
      const a = vmPoint(turn, side * (s - 5), f, 10);
      const b = vmPoint(turn, side * (s + len), f + swing * 15 - 4, lift);
      for (const [w, color] of [[4.6, PEN_INK], [2.4, '#b57a45']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(x + a[0], y + a[1]);
        ctx.lineTo(x + b[0], y + b[1]);
        ctx.stroke();
      }
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      ctx.fillStyle = PEN_INK;
      ctx.beginPath(); ctx.ellipse(x + b[0], y + b[1], 7.4, 4.2, ang, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d9a062';
      ctx.beginPath(); ctx.ellipse(x + b[0], y + b[1], 5.6, 2.6, ang, 0, TAU); ctx.fill();
      if (lift < 0) {
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = '#f2fdfd';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(x + b[0], y + b[1] + 2, 9, 4, 0, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }
  const bowAt = { x: 0, y: 0, k: 1 };
  // 내 배. hero(x, y) = 갑판 위에 주인공을 그린다
  function drawSail(state, hero) {
    const { voyage, player } = state;
    const { stage, turn } = voyage;
    const deck = VO_DECK[stage];
    const grown = clock - growAt;
    // 커지는 순간: 눌렸다가 크게 부풀고 제자리로
    const pop = grown < 0.7 ? 1 + Math.sin(Math.min(1, grown / 0.7) * Math.PI * 2.5) * Math.exp(-grown * 5) * 0.24 : 1;
    const rush = voyage.lunge ? 1 : Math.max(0, 1 - (clock - lungeAt) / 0.35);
    const heave = toneNow === 'storm' ? 1.9 : 1;
    const bob = Math.sin(clock * 1.7) * 1.7 * heave;
    const shake = kick > 0.02 ? Math.sin(clock * 46) * 2.2 * kick : 0;
    const x = player.x + shake + kickX * kick * 4;
    const y = player.y + bob + kickY * kick * 3;
    const roll = Math.sin(clock * 1.25) * 0.014 * heave + voyage.lean * 0.05 + shake * 0.012;
    drawOars(stage, x, y, turn, rush + voyage.stick * 0.6);
    const blink = player.inv > 0 && player.hurt > 0 && Math.floor(clock * 16) % 2 === 0;
    const frame = yardMine(stage, partsNow, turn);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(frame.rest + roll);
    ctx.scale(pop * (1 - rush * 0.03), pop * (1 + rush * 0.045));
    ctx.drawImage(frame.canvas, frame.box.x, frame.box.y, frame.box.w, frame.box.h);
    if (blink || grown < 0.3) { // 맞은 순간 · 커지는 순간 온 배가 하얗게 비친다
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = blink ? 0.45 : (1 - grown / 0.3) * 0.9;
      ctx.drawImage(frame.canvas, frame.box.x, frame.box.y, frame.box.w, frame.box.h);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    const at = (s, f, z) => { const [px, py] = vmPoint(turn + roll, s, f, z); return [x + px * pop, y + py * pop]; };
    if (deck.mast) {
      const [mx, my] = at(0, deck.mast[0], deck.mast[1]);
      pennant(mx, my, player.vx > 40 ? -1 : 1, 22 + stage * 4, 9 + stage, '#e8483a', '#ffe08a', clock * 9);
    }
    // 갑판의 사람: 남쪽에 선 사람이 앞이다
    const seats = deck.seats.map((seat, i) => ({ seat, who: crew[i] })).filter(item => item.who);
    const spots = seats.map(({ seat, who }) => { const [px, py] = at(...seat); return { x: px, y: py, who }; });
    const [hx, hy] = at(0, deck.hero[0], deck.hero[1]);
    spots.push({ x: hx, y: hy + 0.5, hero: true });
    spots.sort((a, b) => a.y - b.y);
    for (const spot of spots) {
      if (spot.hero) { hero(spot.x, spot.y); bowAt.x = spot.x; bowAt.y = spot.y; continue; }
      const { who } = spot;
      const cheer = clock - lungeAt < 1 || clock - who.at < 1.2 || Math.sin(clock * 0.8 + who.at * 7) > 0.72;
      sprites.draw(ctx, who.kid ? 'kid' : 'villager', spot.x, spot.y, { time: clock * 1.2 + who.at, moving: false, variant: who.v, pose: cheer ? 'cheer' : 'idle', lit: true, air: true, flip: who.v % 2 === 1, scale: who.kid ? 0.5 : 0.66 });
    }
  }
  // 충파: 뱃머리 앞에 이는 물마루와 빛
  function drawRush(state) {
    const { voyage, player } = state;
    const rush = voyage.lunge ? 1 : Math.max(0, 1 - (clock - lungeAt) / 0.3);
    if (rush <= 0.02) return;
    const ship = VOYAGE_SHIPS[voyage.stage];
    const [bx, by] = vmPoint(voyage.turn, 0, ship.bow, 6);
    ctx.save();
    ctx.translate(player.x + bx, player.y + by);
    ctx.scale(1, 0.82);
    ctx.rotate(voyage.turn);
    ctx.globalAlpha = rush;
    for (const [w, r, color] of [[11, ship.half * 1.5, 'rgba(255,196,72,0.55)'], [5, ship.half * 1.3, '#fff6d8']]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(-r, r * 1.5);
      ctx.quadraticCurveTo(-r * 0.7, -r * 0.2, 0, -r * 0.42);
      ctx.quadraticCurveTo(r * 0.7, -r * 0.2, r, r * 1.5);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // 적의 배 한 척(renderer.drawEnemy). true면 그렸다
  function drawEnemy(foe, t) {
    const kind = VO_ART[foe.kind];
    if (!kind) {
      if (foe.kind === 'claw' || foe.kind === 'arm') return true; // 보스의 몸은 voyageBossFx.js가 그린다
      if (foe.kind === 'shark') { drawShark(foe, t); return true; }
      if (foe.kind === 'puffer') { drawPuffer(foe, t); return true; }
      if (foe.kind === 'battery') { drawBattery(foe, t); return true; }
      return false;
    }
    const hit = vxHitState(foe, clock);
    const s = foe.size || 1;
    const seed = foe.id || 0;
    const heave = toneNow === 'storm' ? 1.8 : 1;
    const bob = Math.sin(clock * 1.5 + seed) * 1.5 * heave;
    const heavy = foe.radius >= 40 ? 0.3 : 0.75;
    const x = foe.x + hit.kx * 9 * hit.push * heavy;
    const y = foe.y + hit.ky * 7 * hit.push * heavy + bob;
    const roll = Math.sin(clock * 1.2 + seed * 1.7) * 0.016 * heave + hit.bend * 0.05 * heavy * (seed % 2 ? 1 : -1);
    const skin = foe.skin === 'ghost' ? 'ghost' : 'pirate';
    const gold = foe.cracked || kind === 'raft' && !foe.wreck && !foe.cargo;
    const frame = yardFoe(kind, skin, Boolean(foe.cracked), foe.turn);
    let alpha = 1;
    if (foe.ghost) alpha = clamp(1 - (foe.showAt - t) / 1.3, 0, 1) * 0.5;
    else if (skin === 'ghost') alpha = 0.9 + Math.sin(clock * 3 + seed) * 0.06;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(frame.rest + roll);
    ctx.scale(s, s);
    ctx.globalAlpha = alpha;
    ctx.drawImage(frame.canvas, frame.box.x, frame.box.y, frame.box.w, frame.box.h);
    const white = Math.max(hit.white * 0.85, foe.cracked ? 0.16 + 0.16 * Math.sin(clock * 9 + seed) : 0);
    if (white > 0.02) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = white * alpha;
      ctx.drawImage(frame.canvas, frame.box.x, frame.box.y, frame.box.w, frame.box.h);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    const at = (a, f, z) => { const [px, py] = vmPoint(foe.turn + roll, a, f, z); return [x + px * s, y + py * s]; };
    if (kind === 'raft') {
      if (foe.cargo) drawCargo(foe, x, y, s);
      else if (!foe.wreck) sprites.draw(ctx, 'crab', x, y - 3, { time: clock * 0.7 + seed * 0.4, scale: 0.56, air: true, flip: seed % 2 === 1 });
      void gold;
      return true;
    }
    const mast = VO_FOE_MAST[foe.kind];
    if (mast && !foe.cracked) {
      const [mx, my] = at(0, mast[0], mast[1]);
      ctx.globalAlpha = alpha;
      pennant(mx, my, seed % 2 ? 1 : -1, mast[2], mast[2] * 0.42, skin === 'ghost' ? '#8fe0d0' : '#2a1c2c', skin === 'ghost' ? '#ffffff' : '#e8483a', clock * 8 + seed);
      ctx.globalAlpha = 1;
    }
    const hands = VO_CREW[foe.kind];
    if (hands && skin !== 'ghost') {
      const list = hands.map(h => at(...h)).sort((a, b) => a[1] - b[1]);
      list.forEach(([cx, cy], i) => sprites.draw(ctx, 'crab', cx, cy, { time: clock * (foe.cracked ? 2.2 : 0.8) + seed * 0.3 + i * 0.4, scale: 0.46, air: true, flip: (seed + i) % 2 === 1 }));
    }
    // 큰 배는 얼마나 더 때려야 금이 가는지 막대로 보인다
    if (!foe.cracked && !foe.ghost && foe.radius >= 40 && foe.hp < foe.maxHp && foe.kind !== 'flagship') {
      const left = clamp((foe.hp - foe.hull) / (foe.maxHp - foe.hull), 0, 1);
      const w = foe.radius * 1.5;
      ctx.fillStyle = 'rgba(16,8,20,0.8)';
      ctx.fillRect(x - w / 2 - 1.5, y + foe.radius + 13, w + 3, 7);
      ctx.fillStyle = '#ff5a4a';
      ctx.fillRect(x - w / 2, y + foe.radius + 14.5, w * left, 4);
    }
    return true;
  }
  function drawCargo(foe, x, y, s) {
    // 짐을 묶어 둔 뗏목: 상자가 실려 있다
    const u = foe.wreck ? 1.5 : 1.1;
    ctx.save();
    ctx.translate(x, y - 5 * s);
    ctx.scale(u, u);
    ctx.fillStyle = PEN_INK;
    ctx.fillRect(-11, -17, 22, 20);
    ctx.fillStyle = '#8d5836';
    ctx.fillRect(-9, -9, 18, 10);
    ctx.fillStyle = '#c08a50';
    ctx.fillRect(-9, -15, 18, 6);
    ctx.fillStyle = '#e8b65a';
    ctx.fillRect(-2, -15, 4, 16);
    ctx.restore();
    const beat = 0.5 + 0.5 * Math.sin(clock * 4 + foe.id);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.35 + beat * 0.3;
    ctx.drawImage(glowSprite('#ffd27a'), x - 30, y - 42, 60, 60);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  // 상어: 물 밑의 그림자와 등지느러미. 달려들 때는 몸이 드러난다
  function drawShark(foe, t) {
    const hit = vxHitState(foe, clock);
    const dash = foe.phase === 'dash';
    const aim = foe.phase === 'aim';
    const shake = aim ? Math.sin(clock * 60) * 1.5 : 0;
    ctx.save();
    ctx.translate(foe.x + shake, foe.y);
    ctx.scale(1, 0.8);
    ctx.rotate(foe.turn);
    const swim = Math.sin(clock * (dash ? 18 : 6) + foe.id) * (dash ? 5 : 3.4);
    ctx.globalAlpha = dash ? 0.98 : 0.86;
    const body = grow => {
      ctx.beginPath();
      ctx.moveTo(0, -36 - grow);
      ctx.bezierCurveTo(13 + grow, -26, 14 + grow, 2, 5 + swim * 0.4, 26);
      ctx.lineTo(13 + swim + grow, 44 + grow);
      ctx.lineTo(swim, 36);
      ctx.lineTo(-13 + swim - grow, 44 + grow);
      ctx.lineTo(-5 + swim * 0.4, 26);
      ctx.bezierCurveTo(-14 - grow, 2, -13 - grow, -26, 0, -36 - grow);
      ctx.closePath();
      ctx.moveTo(10, -8); ctx.lineTo(27 + grow, 8); ctx.lineTo(9, 5);
      ctx.moveTo(-10, -8); ctx.lineTo(-27 - grow, 8); ctx.lineTo(-9, 5);
    };
    body(3);
    ctx.fillStyle = PEN_INK;
    ctx.fill();
    body(0);
    ctx.fillStyle = hit.white > 0.3 ? '#ffffff' : dash || aim ? '#7f94ad' : '#4a627e';
    ctx.fill();
    ctx.fillStyle = 'rgba(214,230,240,0.55)';
    ctx.beginPath(); ctx.ellipse(-4, -10, 3.2, 17, 0.06, 0, TAU); ctx.fill();
    // 등지느러미
    ctx.fillStyle = PEN_INK;
    ctx.beginPath(); ctx.moveTo(-2.5, 12); ctx.quadraticCurveTo(-1, -14, 7, -17); ctx.quadraticCurveTo(5, 0, 4.5, 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#93a9c0';
    ctx.beginPath(); ctx.moveTo(-0.5, 9); ctx.quadraticCurveTo(0.5, -9, 5, -12); ctx.quadraticCurveTo(3.4, 0, 3, 9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = aim || dash ? '#ff3b3f' : '#ffe08a';
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * 6, -23, 2.2, 0, TAU); ctx.fill(); }
    ctx.restore();
    ctx.globalAlpha = 1;
    if (dash && Math.random() < 0.6) splash(foe.x - foe.ax * 20, foe.y - foe.ay * 16, 0.5);
    wadeRing(foe.x, foe.y + 6, dash ? 26 : 19, 0.55);
    if (aim) { // 달려올 길
      const k = clamp(foe.t / VOYAGE_FOES.shark.charge.aim, 0, 1);
      const len = 330;
      ctx.save();
      ctx.translate(foe.x, foe.y);
      ctx.rotate(Math.atan2(foe.ay, foe.ax));
      ctx.fillStyle = 'rgba(255,44,50,0.24)';
      ctx.fillRect(0, -17, len, 34);
      ctx.fillStyle = 'rgba(255,44,50,0.4)';
      ctx.fillRect(0, -17, len * k, 34);
      ctx.strokeStyle = '#ff5a52';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(0, -17, len, 34);
      ctx.restore();
    }
    void t;
  }
  // 복어 폭탄: 가시를 세우고 떠 있다
  function drawPuffer(foe) {
    const hit = vxHitState(foe, clock);
    const s = 1 + Math.sin(clock * 2.4 + foe.id) * 0.05 + hit.bend * 0.16;
    const y = foe.y - 5 + Math.sin(clock * 1.7 + foe.id) * 2;
    ctx.save();
    ctx.translate(foe.x, y);
    ctx.scale(s, s);
    ctx.fillStyle = PEN_INK;
    ctx.beginPath();
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU + 0.13; const r = i % 2 ? 15 : 23.5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.94); }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffb648';
    ctx.beginPath();
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU + 0.13; const r = i % 2 ? 13 : 20; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.94); }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = hit.white > 0.3 ? '#ffffff' : '#f0862e';
    ctx.beginPath(); ctx.arc(0, 0, 13.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffe6b4';
    ctx.beginPath(); ctx.ellipse(0, 5, 10, 7.4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * 6, -3.5, 4, 0, TAU); ctx.fill(); }
    ctx.fillStyle = PEN_INK;
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * 5.4, -3, 1.9, 0, TAU); ctx.fill(); }
    ctx.strokeStyle = PEN_INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(0, 5, 3, 2.4, 0, 0, TAU); ctx.stroke();
    ctx.restore();
    wadeRing(foe.x, foe.y + 7, 19, 0.85);
  }
  // 암초 위의 포대
  function drawBattery(foe, t) {
    const hit = vxHitState(foe, clock);
    const y = foe.y - 26;
    const look = foe.look2 || Math.PI;
    const flip = Math.sin(look) < 0 ? -1 : 1;
    ctx.save();
    ctx.translate(foe.x + hit.kx * 4 * hit.push, y);
    ctx.scale(flip, 1);
    const part = (path, fill, line = 3.4) => { ctx.beginPath(); path(); ctx.strokeStyle = PEN_INK; ctx.lineWidth = line; ctx.stroke(); ctx.fillStyle = hit.white > 0.3 ? '#ffffff' : fill; ctx.fill(); };
    part(() => ctx.ellipse(0, 6, 27, 11, 0, 0, TAU), '#5a3a34');
    part(() => { ctx.moveTo(-17, 5); ctx.lineTo(-11, -12); ctx.lineTo(10, -12); ctx.lineTo(16, 5); ctx.closePath(); }, '#8f2f33');
    ctx.save();
    ctx.translate(0, -12);
    ctx.rotate(-0.86);
    const recoil = foe.fireAt - t > 2.6 ? 6 : 0;
    part(() => { ctx.moveTo(-14 - recoil, -10); ctx.lineTo(26 - recoil, -8); ctx.lineTo(26 - recoil, 8); ctx.lineTo(-14 - recoil, 10); ctx.quadraticCurveTo(-22 - recoil, 0, -14 - recoil, -10); }, '#6f7482');
    part(() => ctx.rect(20 - recoil, -10.5, 8, 21), '#8f95a6', 2.6);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(-10 - recoil, -6.4, 28, 3);
    ctx.restore();
    ctx.restore();
    sprites.draw(ctx, 'crab', foe.x - 20 * flip, foe.y - 14, { time: clock + foe.id, scale: 0.5, air: true, flip: flip > 0 });
    if (foe.hp < foe.maxHp) {
      const w = 46;
      ctx.fillStyle = 'rgba(16,8,20,0.8)';
      ctx.fillRect(foe.x - w / 2 - 1.5, foe.y + 20, w + 3, 7);
      ctx.fillStyle = '#ff5a4a';
      ctx.fillRect(foe.x - w / 2, foe.y + 21.5, w * clamp(foe.hp / foe.maxHp, 0, 1), 4);
    }
  }
  // 작은 떼(날치). 가는 쪽으로 몸을 돌린다
  const fishLook = { turn: 0, variant: 0, white: false, alpha: 1, flip: false, scale: 1 };
  function drawFish(fish, t, fade = 1) {
    const hit = vxHitState(fish, clock);
    const x = fish.x + hit.kx * 11 * hit.push;
    const y = fish.y + hit.ky * 8 * hit.push;
    fishLook.turn = (clock * 2.2 + (fish.id || 0) * 0.37) % 1;
    fishLook.white = false;
    fishLook.alpha = fade * 0.96;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 + 0.12 * hit.bend, 0.8 - 0.12 * hit.bend);
    ctx.rotate((fish.turn || 0) - Math.PI / 2 + Math.sin(clock * 3 + (fish.id || 0) * 1.7) * 0.08);
    sprites.draw(ctx, 'fish', 0, 0, fishLook);
    if (hit.white > 0.01) {
      fishLook.white = true;
      fishLook.alpha = hit.white * fade;
      sprites.draw(ctx, 'fish', 0, 0, fishLook);
    }
    ctx.restore();
  }

  // ── 어둠 위 ──
  function drawOverDark(state) {
    const { voyage } = state;
    if (!voyage) return;
    // 겨누는 포문: 붉게 달아오른다
    const hot = glowSprite('#ff2f2a');
    ctx.globalCompositeOperation = 'screen';
    for (const foe of state.enemies) {
      if (!foe.aimAt || foe.dead || foe.cracked || !isOnScreen(camera, foe.x, foe.y, 80)) continue;
      const k = clamp(1 - (foe.aimAt - state.t) / Math.max(0.1, foe.aimAt - (foe.aimT || 0)), 0, 1);
      const side = Math.sin(wrapAngle(Math.atan2(state.player.x - foe.x, -(state.player.y - foe.y)) - foe.turn)) >= 0 ? 1 : -1;
      const ports = foe.kind === 'galley' ? [[33, -34], [36, -8], [33, 18]] : foe.kind === 'flagship' ? [[46, -34], [50, -6], [48, 22], [44, 48]] : [[20, -8]];
      for (const [s, f] of ports) {
        const [px, py] = vmPoint(foe.turn, s * side, f, 14);
        const r = 7 + 19 * k;
        ctx.globalAlpha = 0.5 + 0.5 * k;
        ctx.drawImage(hot, foe.x + px - r, foe.y + py - r, r * 2, r * 2);
        if (k > 0.6) { ctx.globalAlpha = (k - 0.6) * 2.5; const q = r * 0.42; ctx.drawImage(glowSprite('#ffe2c0'), foe.x + px - q, foe.y + py - q, q * 2, q * 2); }
      }
    }
    // 금이 간 배의 빛: 어둠 위에서도 어디를 들이받을지 보인다
    const gold = glowSprite('#ffc542');
    for (const foe of state.enemies) {
      if (!foe.cracked || foe.midboss || foe.dead || !isOnScreen(camera, foe.x, foe.y, 80)) continue;
      const beat = 0.5 + 0.5 * Math.sin(clock * 7 + foe.id);
      const r = foe.radius * (1.5 + beat * 0.3);
      ctx.globalAlpha = 0.34 + 0.22 * beat;
      ctx.drawImage(gold, foe.x - r, foe.y - 10 - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    drawRush(state);
    gear.drawOver(state);
    for (const s of scraps) if (!s.wet) drawScrap(s);
    for (const s of splashes) {
      if (s.t < 0) continue;
      const y = adrift(s);
      if (!isOnScreen(camera, s.x, y, 70)) continue;
      ctx.globalAlpha = 0.95;
      ctx.drawImage(vqSplash(Math.floor((s.t / s.d) * VQ_SPLASH), toneNow === 'glow' ? '#5fd8ec' : '#8cc6da'), s.x - 48 * s.s, y - 86 * s.s, 96 * s.s, 120 * s.s);
    }
    ctx.globalAlpha = 1;
  }
  function drawPuffs() {
    for (const p of puffs) {
      if (p.t < 0 || !isOnScreen(camera, p.x, p.y, 40)) continue;
      const k = p.t / p.d;
      const frames = vxPuffFrames(p.color);
      const r = p.s * (0.75 + 1.0 * Math.sqrt(k));
      ctx.globalAlpha = 0.82 * (1 - k * k);
      ctx.drawImage(frames[Math.min(5, Math.floor(k * 6))], p.x - r, p.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }
  function drawFx(state) {
    drawPuffs();
    for (const b of blasts) if (isOnScreen(camera, b.x, b.y, b.r + 60)) vxBlast(ctx, b.x, b.y, b.r, b.t / b.d, b.color, 0.34, b.turn);
    for (const m of muzzles) {
      const f = Math.min(2, Math.floor(m.t / 0.045));
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.scale(m.s, m.s * 0.92);
      ctx.rotate(m.a);
      ctx.drawImage(vqMuzzle(f, m.foe), -24, -30, 112, 60);
      ctx.restore();
    }
    // 날씨는 싸움 위에 옅게
    if (fogK > 0.02) {
      const tile = vqFog();
      ctx.globalAlpha = 0.5 * fogK;
      for (const [speed, a] of [[14, 1], [-9, 0.7]]) {
        ctx.globalAlpha = 0.42 * fogK * a;
        const size = VQ_FOG * (speed > 0 ? 1.1 : 1.5);
        const ox = ((clock * speed) % size + size) % size;
        const oy = (((flow + clock * 10) % size) + size) % size;
        const x0 = Math.floor((camera.x - camera.viewW / 2 - ox) / size) * size + ox;
        const y0 = Math.floor((camera.y - camera.viewH / 2 - oy) / size) * size + oy;
        for (let y = y0; y < camera.y + camera.viewH / 2; y += size) for (let x = x0; x < camera.x + camera.viewW / 2; x += size) ctx.drawImage(tile, x, y, size, size);
      }
      ctx.globalAlpha = 1;
    }
    if (rainK > 0.02) {
      const tile = vqRain();
      ctx.globalAlpha = 0.62 * rainK;
      const size = VQ_RAIN;
      const oy = (clock * 760) % size;
      const ox = size - ((clock * 228) % size);
      const x0 = camera.x - camera.viewW / 2 - size + ox;
      const y0 = camera.y - camera.viewH / 2 - size + oy;
      for (let y = y0; y < camera.y + camera.viewH / 2; y += size) for (let x = x0; x < camera.x + camera.viewW / 2; x += size) ctx.drawImage(tile, x, y, size, size);
      ctx.globalAlpha = 1;
    }
    void state;
  }
  function drawShots(state) {
    const { voyage } = state;
    if (!voyage) return;
    gear.drawShots(state);
    const ball = vqMyBall();
    for (const s of voyage.shells) {
      if (!isOnScreen(camera, s.x, s.y, 30)) continue;
      const k = s.big ? 2.1 : 1;
      const v = Math.hypot(s.vx, s.vy) || 1;
      ctx.save();
      ctx.translate(s.x, s.y - 8);
      ctx.rotate(Math.atan2(s.vy, s.vx));
      const tail = ctx.createLinearGradient(-44 * k, 0, 0, 0);
      tail.addColorStop(0, 'rgba(255,150,50,0)');
      tail.addColorStop(1, 'rgba(255,206,110,0.85)');
      ctx.fillStyle = tail;
      ctx.beginPath();
      ctx.moveTo(-44 * k * Math.min(1, v / 400), 0);
      ctx.quadraticCurveTo(-14 * k, -7 * k, 0, -6.4 * k);
      ctx.lineTo(0, 6.4 * k);
      ctx.quadraticCurveTo(-14 * k, 7 * k, -44 * k * Math.min(1, v / 400), 0);
      ctx.fill();
      ctx.drawImage(ball, -14 * k, -14 * k, 28 * k, 28 * k);
      ctx.restore();
    }
    // 떨어지는 포탄(붉은 원을 겨눈 것): 높이 솟았다가 원 안으로
    for (const h of state.hazards) {
      if (h.kind !== 'mortar' || h.resolved || h.fromX === undefined) continue;
      const k = clamp(h.t / h.dur, 0, 1);
      const x = lerp(h.fromX, h.x, k);
      const y = lerp(h.fromY, h.y, k) - Math.sin(k * Math.PI) * 190;
      const r = 1 + Math.sin(k * Math.PI) * 0.7;
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#12060e';
      ctx.beginPath(); ctx.ellipse(lerp(h.fromX, h.x, k), lerp(h.fromY + 30, h.y, k), 9 * r, 5 * r, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      if (h.barrel) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(clock * 9 + h.x);
        ctx.scale(r * 0.9, r * 0.9);
        ctx.drawImage(vqFloat('barrel'), -75, -65, 150, 130);
        ctx.restore();
      } else boxed(vqHotBall(), x, y, 44 * r, 44 * r);
    }
    for (const shot of state.enemyShots) {
      if (!shot.sea || !isOnScreen(camera, shot.x, shot.y, 60)) continue;
      if (shot.kind === 'surge') { ctx.drawImage(vqSurge(Math.floor(clock * 7 + shot.id)), shot.x - 46, shot.y - 44, 92, 84); continue; }
      if (shot.kind === 'water') { const q = 1 + Math.sin(clock * 12 + shot.id) * 0.06; boxed(vqSpit(), shot.x, shot.y - 4, 54 * q, 54 * q); continue; }
      const s = shot.r / 6;
      boxed(vqHotBall(), shot.x, shot.y - 4, 38 * s, 38 * s);
    }
    ctx.globalAlpha = 1;
  }
  // 이어 부순 수: 부순 자리 위로 크게 떠오른다
  function drawTop() {
    for (const w of words) {
      const k = w.t / 0.95;
      const s = (w.t < 0.1 ? 0.5 + (w.t / 0.1) * 0.75 : 1.25 - Math.min(0.25, (w.t - 0.1) * 1.6)) * Math.min(1.5, 0.86 + w.n * 0.07);
      ctx.save();
      ctx.translate(clamp(w.x, camera.x - camera.viewW / 2 + 60, camera.x + camera.viewW / 2 - 60), w.y - 26 * k);
      ctx.scale(s, s);
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      ctx.font = '900 27px Afterlight, "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#4a1a0a';
      ctx.strokeText(w.text, 0, 0);
      ctx.fillStyle = w.n >= 6 ? '#fff3b0' : '#ffd24a';
      ctx.fillText(w.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function addLights(lighting, state) {
    const { voyage, player } = state;
    if (!voyage) return;
    const ship = VOYAGE_SHIPS[voyage.stage];
    lighting.add(player.x, player.y - 10, 190 + ship.half * 3.2, 1, '#ffd9a0', 0.16);
    for (const foe of state.enemies) {
      if (!VO_ART[foe.kind] || foe.dead || !isOnScreen(camera, foe.x, foe.y, 120)) continue;
      if (foe.cracked) lighting.add(foe.x, foe.y - 8, foe.radius * 3.2, 0.95, '#ffc542', 0.34);
      else lighting.add(foe.x, foe.y - 12, foe.radius * 2.6, 0.62 * (foe.ghost ? 0.4 : 1), foe.skin === 'ghost' ? '#8ff0e0' : '#ff9a6a', 0.12);
    }
    for (const m of muzzles) lighting.add(m.x, m.y, 90, 0.9, m.foe ? '#ff6a4a' : '#ffd27a', 0.3);
    for (const b of blasts) if (b.t >= 0) lighting.add(b.x, b.y, b.r * 2, 1 - b.t / b.d, b.color === 'foe' ? '#ff6a4a' : '#ffc060', 0.3 * (1 - b.t / b.d));
    for (const p of voyage.people) if (p.state === 'float') lighting.add(p.x, p.y - 8, 62, 0.85, '#ffe6a8', 0.24);
    for (const shot of state.enemyShots) if (shot.sea) lighting.add(shot.x, shot.y, 40, 0.8);
    for (const s of voyage.shells) lighting.add(s.x, s.y, s.big ? 100 : 46, 0.7);
    gear.addLights(lighting, state);
    for (const foe of state.enemies) {
      if (foe.look === 'jelly') lighting.add(foe.x, foe.y - 16, 76, 0.9, '#d2a0ff', 0.26);
      else if (foe.look === 'fish') lighting.add(foe.x, foe.y, 34, 0.42);
    }
    eachFloat((kind, x, y) => { if (kind === 'fire') lighting.add(x, y - 14, 120, 0.9, '#ff9a4a', 0.28); else if (kind === 'glow') lighting.add(x, y, 90, 0.6, '#4fe8ff', 0.16); });
  }

  // 바다마다의 어둠. 물이 달빛을 되비쳐 뭍보다 밝고, 폭풍과 해파리 바다만 어둡다
  function dark() {
    const want = VO_DARK[toneNow] ?? 0.3;
    darkNow += (want - darkNow) * 0.03;
    return darkNow * (1 - bolt * 0.7);
  }
  // 예고 장판 안에 든 배: 장판 위에 뱃전의 테두리를 한 줄 비춘다
  function drawGhost(state) {
    const { player, voyage } = state;
    let hidden = false;
    for (const h of state.hazards) if (!h.resolved && Math.hypot(player.x - h.x, player.y - h.y) < h.r + 70) { hidden = true; break; }
    if (!hidden) return;
    const ship = VOYAGE_SHIPS[voyage.stage];
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.scale(1, 0.8);
    ctx.rotate(voyage.turn);
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -ship.bow);
    ctx.bezierCurveTo(ship.half * 1.1, -ship.bow * 0.5, ship.half, ship.back * 0.5, ship.half * 0.7, ship.back);
    ctx.lineTo(-ship.half * 0.7, ship.back);
    ctx.bezierCurveTo(-ship.half, ship.back * 0.5, -ship.half * 1.1, -ship.bow * 0.5, 0, -ship.bow);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  return {
    dark, drawGhost,
    reset, handle, update, drawUnder, collect, drawItem, wade, drawSail, drawEnemy, drawFish, addLights, drawOverDark, drawFx, drawShots, drawTop,
    bosses, geyser,
    get tone() { return toneNow; },
    set tone(v) { toneNow = v; },
    get flow() { return flow; },
    get clock() { return clock; },
    heroAt: () => bowAt,
    drawFloat: () => false,
    bob: () => 0,
    bow: () => null,
    drawFishGlow() {},
    fishLift: () => 0,
    warm() {},
    pump: yardPump,
    wetness: () => wetK,
    stormLight: () => bolt,
  };
}
export const VO_SEA_NAMES = Object.freeze({ reef: '암초 해협', graves: '난파선 무덤', fog: '안개 바다', glow: '해파리 바다', storm: '폭풍 바다', whirl: '소용돌이 바다', fleet: '해적 선단', armada: '해적 대함대' });
