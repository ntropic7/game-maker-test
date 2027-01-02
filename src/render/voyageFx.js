// v0.38 갯마을의 그림(설계 docs/design/afterlight-v038-turtle.md). 규칙은 core/voyage*.js, 여기는 보여 주기만 한다.
//   여기에 있는 것: 내 배(물자국 · 그늘 · 깃발 · 주인공의 자리) · 물보라 · 연기 · 폭발 · 바위와 뒤집힌 배 · 갈림길 팻말 · 떼가 몰려오는 쪽 · 안개와 비 · 적의 탄 · 바다마다의 어둠
//   따로 둔 것: 거북과 등대 불빛 turtleFx.js · 적 seaMobFx.js · 사람 seaFolkFx.js · 보스 voyageBossFx.js · 장비 voyageGearFx.js · 쓰러지는 장면 voyageLost.js
// 좌표는 거북과 함께 간다. 물에 붙은 것(거품 · 조각 · 물자국)은 태어난 때의 seaX · seaY를 적어 두고 그 뒤로 흘러온 만큼 옮긴다.
// 인터페이스(renderer.js scene.fx): reset · handle · update · drawUnder · collect · drawItem · drawFolk · drawEnemy · drawFish · drawSail · drawLamp · wade · addLights ·
//   drawOverDark(어둠 위) · drawFx(폭발 · 날씨) · drawShots(탄) · drawTele(빨간 예고) · pump(미리 굽기) · dark · drawGhost · behindHead
import { SEA_HOME, VOYAGE_LEGS } from '../core/voyageTable.js';
import { stepInfo } from '../core/difficulty.js';
import { TAU, clamp, lerp } from '../core/math.js';
import { addFlash, addTrauma, isOnScreen } from './camera.js';
import { glowSprite } from './particles.js';
import { VX_FOE, vxBlast, vxPuffFrames } from './vfxArt.js';
import { PEN_INK } from './pen.js';
import { vmPoint } from './voyageMesh.js';
import { VS_DECK } from './voyageShipArt.js';
import { smHull } from './seaMobArt.js';
import { SEA_DRIFT, drawSeaRock, drawSeaRockFoot, drawSeaWhirl, seaLeg, seaTone } from './voyageSea.js';
import { yardBoat, yardForget, yardFrame, yardPump, yardWarm, yardWarmBoat } from './voyageBake.js';
import { createTurtleFx } from './turtleFx.js';
import { createSeaMobFx } from './seaMobFx.js';
import { createSeaFolk } from './seaFolkFx.js';
import { createNightSeaFx } from './nightSeaFx.js';
import { createVoyageBossFx } from './voyageBossFx.js';
import { createVoyageGearFx } from './voyageGearFx.js';
import { createVoyageLost } from './voyageLost.js';
import { VQ_FLOTSAM, VQ_FOG, VQ_RAIN, VQ_RIPPLE, VQ_SCRAPS, VQ_SPLASH, vqFlame, vqFloat, vqFog, vqHotBall, vqInk, vqLace, vqRain, vqRipple, vqScrap, vqSign, vqSpit, vqSplash, vqSurge } from './voyageBits.js';

// 바다마다의 어둠: 등대 불빛이 보이려면 어두워야 하고, 몰려오는 떼가 보이려면 너무 어두우면 안 된다
const VO_DARK = Object.freeze({ shoal: 0.42, reef: 0.38, graves: 0.46, fog: 0.36, glow: 0.52, whirl: 0.46, storm: 0.5, abyss: 0.56, dawn: 0 });
const VO_LOW = Object.freeze({ kelp: 1, foam: 1, shoal: 1, coral: 1, glow: 1 }); // 물에 잠긴 것(인물 아래)
const VO_HULL = Object.freeze({ x: -72, y: -48, w: 144, h: 92 });
export const VO_SEA_NAMES = Object.freeze(Object.fromEntries(Object.entries(VOYAGE_LEGS).map(([id, leg]) => [id, leg.name])));

export function createVoyageFx({ ctx, camera, particles, sprites, stage }) {
  let clock = 0;
  let seaX = 0;
  let seaY = 0;
  let toneNow = 'shoal'; // 물빛(구간.단계)
  let legNow = 'shoal'; // 그 가운데 구간
  let kick = 0; // 내 배가 덜컹인 세기
  let fitAt = -9; // 쌍돛을 단 때
  let bolt = 0; // 번개가 비친 정도
  let boltNext = 6;
  let fogK = 0;
  let rainK = 0;
  let trailAt = null;
  let sunrise = false;
  let drift = 0; // 새벽에 판이 멈춘 동안 물이 흐른 만큼(voyageWorld.js와 같은 셈)
  let darkNow = VO_DARK.shoal;
  let sailsNow = false;
  let warmedStep = ''; // 이 단계에만 나오는 적을 구워 두었나
  const trail = []; // 내 배가 지나온 물길
  const scraps = []; // 튀는 널조각
  const splashes = [];
  const ripples = []; // 널조각이 떨어진 자리
  const puffs = []; // 연기
  const blasts = [];
  const rings = [];
  const fronts = []; // 떼가 몰려오는 쪽

  // 물에 붙은 자리: 태어난 뒤로 바다가 흘러온 만큼 옮긴다
  const born = item => { item.sx = seaX; item.sy = seaY; return item; };
  const atX = item => item.x + seaX - item.sx;
  const atY = item => item.y + seaY - item.sy;
  const boxed = (canvas, x, y, w, h) => ctx.drawImage(canvas, x - w / 2, y - h / 2, w, h);

  // ── 튀는 것 ──
  function splash(x, y, size = 1, delay = 0) {
    if (splashes.length > 60) splashes.shift();
    splashes.push(born({ x, y, t: -delay, s: size, d: 0.46 + size * 0.1 }));
  }
  function scatter(x, y, n, power, { dx = 0, dy = 0, cloth = true } = {}) {
    for (let i = 0; i < n; i++) {
      if (scraps.length > 90) scraps.shift();
      const a = Math.random() * TAU;
      const v = (50 + Math.random() * 190) * power;
      const kind = cloth && i % 6 === 5 ? 4 : i % 9 === 4 ? 5 : Math.floor(Math.random() * 4);
      scraps.push({ x: x + Math.cos(a) * 12, y: y + Math.sin(a) * 9, z: 8 + Math.random() * 16, vx: Math.cos(a) * v + dx * 110 * power, vy: Math.sin(a) * v * 0.72 + dy * 90 * power, vz: 110 + Math.random() * 190 * power,
        r: Math.random() * TAU, w: (Math.random() - 0.5) * 16, s: (0.62 + Math.random() * 0.6) * Math.min(1.35, 0.7 + power * 0.4), kind, t: 0, wet: 0, sx: 0, sy: 0 });
    }
  }
  function smoke(x, y, n, size, { dx = 0, dy = 0, color = '#cfc6cf', life = 0.9, spread = 14, lift = 16 } = {}) {
    for (let i = 0; i < n; i++) {
      if (puffs.length > 90) puffs.shift();
      const k = 0.4 + Math.random() * 0.9;
      puffs.push({ x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread * 0.7, vx: dx * 90 * k + (Math.random() - 0.5) * 26, vy: dy * 80 * k - lift * Math.random(), s: size * (0.6 + Math.random() * 0.6), t: -Math.random() * 0.05,
        d: life * (0.7 + Math.random() * 0.5), color });
    }
  }
  const ring = (x, y, r0, r1, d, color, w = 6, delay = 0) => { rings.push(born({ x, y, r0, r1, t: -delay, d, color, w })); };
  // 폭발 하나. color = 'fire' | 'gold' | 'light' | 'foe'
  const blast = (x, y, r, color, d = 0.5, delay = 0) => { if (blasts.length > 40) blasts.shift(); blasts.push({ x, y, r, t: -delay, d, color, turn: Math.random() * 6 }); };
  function boom(x, y, r) {
    blast(x, y - 10, r, 'fire', 0.72);
    ring(x, y, r * 0.3, r * 1.25, 0.5, '#ffd9a0', 10);
    scatter(x, y, 8, 1.1, { cloth: false });
    smoke(x, y - 12, 9, r * 0.24, { color: '#8a7f8c', life: 1.5, spread: r * 0.9, lift: 40 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + r; splash(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.52, 1.1, 0.03 + i * 0.02); }
    addTrauma(camera, clamp(r / 420, 0.12, 0.4));
  }
  // 등장하는 보스 둘레로 솟는 물(bossStage.js): n = 튀는 양, power = 세기
  function geyser(x, y, n, power) {
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + Math.random() * 0.5; const far = 50 + 110 * Math.random() * power; splash(x + Math.cos(a) * far, y + Math.sin(a) * far * 0.45, (0.8 + 0.7 * Math.random()) * Math.min(1.5, 0.6 + power * 0.6), Math.random() * 0.12); }
    if (n >= 10) ring(x, y, 40, 160 + 150 * power, 0.7, '#f2fdfd', 5 + 6 * power);
  }
  // 물에 잠긴 발치
  function wadeRing(x, y, r, alpha = 0.9) {
    const C = seaTone(toneNow);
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

  const water = { splash, scatter, smoke, ring, blast, boom, wadeRing };
  const turtle = createTurtleFx({ ctx, camera, particles, sprites, water });
  const mobs = createSeaMobFx({ ctx, camera, particles, sprites, water });
  const folk = createSeaFolk({ ctx, sprites, water });
  const night = createNightSeaFx({ ctx, camera, water });
  const bosses = createVoyageBossFx({ ctx, camera, particles, stage, water });
  const gear = createVoyageGearFx({ ctx, camera, particles, water, mouth: turtle.mouth });
  const lost = createVoyageLost({ ctx, water });

  function reset() {
    for (const list of [trail, scraps, splashes, ripples, puffs, blasts, rings, fronts]) list.length = 0;
    clock = seaX = seaY = kick = fogK = rainK = bolt = drift = 0;
    fitAt = -9;
    boltNext = 6;
    trailAt = null;
    sunrise = sailsNow = false;
    toneNow = legNow = 'shoal';
    darkNow = VO_DARK.shoal;
    turtle.reset();
    mobs.reset();
    night.reset();
    warmedStep = '';
    bosses.reset();
    gear.reset();
    lost.reset();
  }
  // 밤 소개 화면이 떠 있는 동안 굽는 것(voyageWorld.js가 부른다)
  function warm() {
    turtle.warm();
    folk.warm();
    mobs.warm();
    bosses.warm();
    yardWarm('sea|hull', VO_HULL, smHull, 1.4);
  }

  // 사건 → 연출. true면 다른 연출로 넘기지 않는다
  function handle(event, state) {
    if (turtle.handle(event)) {
      if (event.type === 'voyPart' && event.id === 'sails') fitAt = clock;
      return true;
    }
    if (gear.handle(event) || night.handle(event) || mobs.handle(event, state)) return true;
    const near = event.x === undefined || isOnScreen(camera, event.x, event.y, 160);
    switch (event.type) {
      case 'bankStart':
        turtle.cheer();
        return false;
      case 'playerHit':
        kick = 1.6;
        splash(event.x, event.y + 8, 0.9);
        return false;
      case 'voyFront':
        fronts.push({ a: event.a, t: 0, d: event.dur + 1.2 });
        return true;
      case 'voyWhirl': // 한가운데로 빨려 들었다
        if (!near) return true;
        for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; splash(event.x + Math.cos(a) * 26, event.y + Math.sin(a) * 16, 0.9, i * 0.03); }
        ring(event.x, event.y, 40, 10, 0.4, '#eefafa', 6);
        return true;
      case 'voyCrumble':
        for (let i = 0; i < 12; i++) particles.spawn({ kind: 'shard', x: event.x, y: event.y - 8, vx: (Math.random() - 0.5) * 320, vy: -60 - Math.random() * 240, gravity: 460, drag: 0.6, size: 3 + Math.random() * 3.4, spin: 9, life: 0.7, color: i % 2 ? '#8d8798' : '#5f5a6c', additive: false });
        splash(event.x, event.y, 1.2);
        addTrauma(camera, 0.1);
        return true;
      case 'voyTurn':
        addFlash(camera, 0.08, '#fff1cf');
        return true;
      case 'voyLeg': case 'voyFork': case 'voyClink':
        return true;
      case 'fallen':
        if (event.cause === 'lighthouse') return false; // 등대가 꺼진 판: 배는 멀쩡하다
        lost.begin(state);
        addFlash(camera, 0.3, '#ffe9d0');
        return false; // 화면이 어두워지는 일은 renderer가 이어서 한다
      case 'hazardImpact':
        if (event.kind !== 'mortar') return false;
        blast(event.x, event.y - 6, event.r * 0.92, 'foe', 0.5);
        for (let i = 0; i < 4; i++) splash(event.x + (Math.random() - 0.5) * event.r, event.y + (Math.random() - 0.5) * event.r * 0.7, 1.1, i * 0.03);
        addTrauma(camera, 0.24);
        return true;
      default:
        return false;
    }
  }

  function update(dt, state) {
    const { voyage, player } = state;
    if (!voyage) return;
    clock += dt;
    if (sunrise) drift += dt * SEA_DRIFT;
    seaX = voyage.seaX;
    seaY = voyage.seaY + drift;
    const leg = voyage.route && voyage.route.leg;
    const { id: stepId } = stepInfo(state);
    if (warmedStep !== stepId) { warmedStep = stepId; mobs.warmNight(stepId); }
    kick = Math.max(0, kick - dt * 4.2);
    const step = (list, fn) => { for (let i = list.length - 1; i >= 0; i--) { const item = list[i]; item.t += dt; if (item.t >= item.d) list.splice(i, 1); else if (fn) fn(item); } };
    step(splashes);
    step(ripples);
    step(puffs, p => { p.x += (p.vx + voyage.flowX * 0.35) * dt; p.y += (p.vy + voyage.flowY * 0.35) * dt; const q = Math.exp(-2.6 * dt); p.vx *= q; p.vy *= q; });
    step(blasts);
    step(rings);
    step(fronts);
    for (let i = scraps.length - 1; i >= 0; i--) {
      const s = scraps[i];
      s.t += dt;
      if (s.wet) { if (clock - s.wet > 0.8) scraps.splice(i, 1); continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vz -= 520 * dt;
      s.r += s.w * dt;
      if (s.z <= 0) { s.z = 0; s.wet = clock; born(s); if (i % 3 === 0 && ripples.length < 24) ripples.push(born({ x: s.x, y: s.y, t: 0, d: 0.42 })); }
    }
    // 내 물길
    if (state.phase === 'playing' || sunrise) {
      const [bx, by] = vmPoint(voyage.turn, 0, VS_DECK.tail[0] * 0.75, 0);
      const x = player.x + bx;
      const y = player.y + by;
      if (!trailAt || Math.hypot(x - atX(trailAt), y - atY(trailAt)) > 9) {
        const v = clamp(Math.hypot((player.vx || 0) - voyage.flowX, (player.vy || 0) - voyage.flowY) / 210, 0.25, 1.5);
        trailAt = born({ x, y, t: clock, v, turn: voyage.turn });
        trail.push(trailAt);
        if (trail.length > 42) trail.shift();
      }
    }
    // 바다마다의 하늘
    fogK += ((leg === 'fog' ? 1 : 0) - fogK) * Math.min(1, dt * 0.9);
    const rough = leg === 'storm' || (voyage.boss && voyage.boss.kind === 'imugi' && !voyage.boss.dead);
    rainK += ((rough ? 1 : stepId === 'wind' && !sunrise ? 0.86 : 0) - rainK) * Math.min(1, dt * 0.9);
    bolt = Math.max(0, bolt - dt * 3.4);
    if (rainK > 0.5) {
      boltNext -= dt;
      if (boltNext <= 0) { boltNext = 5 + Math.random() * 7; bolt = 1; addFlash(camera, 0.16, '#dfeaff'); }
    }
    const sails = Boolean(voyage.parts.sails);
    if (sails !== sailsNow) {
      sailsNow = sails;
      yardWarmBoat(sails, true);
      yardForget('boat|', [`boat|${sails ? 1 : 0}|`, 'boat|0|']); // 홑돛은 다음 판에 다시 쓴다
    }
    turtle.update(dt, state);
    mobs.update(dt, state);
    night.update(dt, state, stepId, toneNow, sunrise);
    bosses.update(dt, state);
    gear.update(dt, state);
    lost.update(dt);
  }

  // ── 물 위에 깔리는 것 ──
  function drawTrail() {
    const n = trail.length;
    if (n < 3) return;
    const { half } = VS_DECK;
    // 가운데 거품길
    for (let i = 0; i < n - 1; i++) {
      const p = trail[i];
      const age = clock - p.t;
      const k = clamp(1 - age / 2.4, 0, 1) * Math.min(1, p.v);
      if (k <= 0.03) continue;
      const w = half * (0.95 + age * 0.5);
      ctx.globalAlpha = k * 0.55;
      ctx.drawImage(vqLace(i), atX(p) - w, atY(p) - w * 0.72, w * 2, w * 1.44);
    }
    // 양옆으로 벌어지는 거품 줄: 배에 가까울수록 희고, 벌어지며 흩어진다
    for (let i = 0; i < n - 1; i++) {
      const p = trail[i];
      const age = clock - p.t;
      const k = clamp(1 - age / 1.9, 0, 1) * Math.min(1, p.v);
      if (k <= 0.04) continue;
      const out = half * 0.74 + age * 40 * (0.6 + p.v * 0.4);
      const w = (7 + half * 0.12 + age * 5) * (0.8 + ((i * 7) % 5) * 0.09);
      ctx.globalAlpha = k * 0.9;
      for (const side of [-1, 1]) {
        const x = atX(p) + Math.cos(p.turn) * out * side;
        const y = atY(p) + Math.sin(p.turn) * out * side * 0.8;
        ctx.drawImage(vqLace(i + (side > 0 ? 2 : 0)), x - w, y - w * 0.8, w * 2, w * 1.6);
      }
    }
    if (legNow === 'glow') {
      ctx.globalCompositeOperation = 'screen';
      const light = glowSprite('#3fe6ff');
      for (let i = 0; i < n; i += 3) {
        const p = trail[i];
        const w = half * 1.7;
        ctx.globalAlpha = clamp(1 - (clock - p.t) / 2.8, 0, 1) * 0.5;
        ctx.drawImage(light, atX(p) - w, atY(p) - w * 0.7, w * 2, w * 1.4);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }
  function drawBoatShadow(state) {
    const { player, voyage } = state;
    ctx.save();
    ctx.translate(player.x + 6, player.y + 9);
    ctx.scale(1, 0.8);
    ctx.rotate(voyage.turn);
    ctx.globalAlpha = 0.36;
    ctx.fillStyle = '#04101f';
    ctx.beginPath();
    ctx.ellipse(0, 0, VS_DECK.half * 1.15, VS_DECK.long * 1.04, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  // 거북이 헤치고 가는 자리: 떠내려오던 것이 양옆으로 비켜 간다
  const soft = k => { const q = clamp(k, 0, 1); return q * q * (3 - 2 * q); };
  function parted(x, y) {
    const dx = x - SEA_HOME.x;
    const gap = 134 - Math.abs(dx);
    if (gap <= 0) return x;
    return x + (dx < 0 ? -1 : 1) * gap * soft((y - SEA_HOME.y + 330) / 170) * (1 - soft((y - SEA_HOME.y - 170) / 240));
  }
  // 바다에 흩어진 것: 물에 붙은 칸마다 하나씩, 칸 번호로 정해진 자리에 놓는다(저장하지 않는다)
  const VO_CELL = 196;
  const VO_ROW = 150;
  function eachFloat(fn) {
    const list = VQ_FLOTSAM[sunrise ? 'dawn' : legNow] || VQ_FLOTSAM.shoal;
    const left = camera.x - camera.viewW / 2 - 90 - seaX;
    const top = camera.y - camera.viewH / 2 - 90 - seaY;
    for (let row = Math.floor(top / VO_ROW), last = Math.ceil((top + camera.viewH + 180) / VO_ROW); row <= last; row++) {
      for (let col = Math.floor(left / VO_CELL), end = Math.ceil((left + camera.viewW + 180) / VO_CELL); col <= end; col++) {
        const seed = Math.abs(Math.sin(row * 12.9898 + col * 78.233) * 43758.5453) % 1;
        if (seed > 0.5) continue;
        const y = (row + ((seed * 57.3) % 0.8)) * VO_ROW + seaY;
        fn(list[Math.floor(seed * 997) % list.length], parted((col + 0.1 + ((seed * 31.7) % 0.8)) * VO_CELL + seaX, y), y, seed);
      }
    }
  }
  function drawScrap(s) {
    const x = s.wet ? atX(s) : s.x;
    const y = (s.wet ? atY(s) : s.y) - s.z;
    if (!isOnScreen(camera, x, y, 20)) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.r);
    ctx.globalAlpha = s.wet ? clamp((0.8 - (clock - s.wet)) * 1.5, 0, 1) * 0.8 : 1;
    const k = s.s * (1 + s.z * 0.0035);
    if (!s.wet) ctx.scale(k, k * (0.55 + 0.45 * Math.abs(Math.cos(s.r * 1.4))));
    else ctx.scale(k * 0.92, k * 0.8);
    ctx.drawImage(vqScrap(s.kind % VQ_SCRAPS), -22, -11, 44, 22);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  // 떼가 몰려오는 쪽: 화면 끝의 물 밑으로 검은 그림자 떼가 꼬리를 물고 온다. fn(x, y, a, k)로 화면 끝의 한 점을 준다
  function eachFront(fn) {
    for (const f of fronts) {
      const c = Math.cos(f.a);
      const s = Math.sin(f.a);
      const w = camera.viewW / 2 - 30;
      const up = camera.viewH / 2 - 118;
      const down = camera.viewH / 2 - 56;
      // 등대에서 그쪽으로 그은 줄이 화면 끝과 만나는 자리
      const kx = c > 0 ? (camera.x + w - SEA_HOME.x) / c : c < 0 ? (camera.x - w - SEA_HOME.x) / c : Infinity;
      const ky = s > 0 ? (camera.y + down - SEA_HOME.y) / s : s < 0 ? (camera.y - up - SEA_HOME.y) / s : Infinity;
      const d = Math.max(60, Math.min(kx, ky));
      fn(SEA_HOME.x + c * d, SEA_HOME.y + s * d, f.a, Math.min(1, f.t / 0.25) * clamp((f.d - f.t) / 0.5, 0, 1), f);
    }
  }
  function drawFrontShade() {
    eachFront((x, y, a, k, f) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + Math.PI);
      ctx.fillStyle = '#03101f';
      for (let i = 0; i < 11; i++) {
        const q = (f.t * 0.75 + i * 0.37) % 1;
        const u = -70 + q * 96;
        const v = ((i * 41) % 11 - 5) * 15;
        ctx.globalAlpha = 0.5 * k * Math.sin(q * Math.PI);
        ctx.beginPath();
        ctx.ellipse(u, v + Math.sin(clock * 9 + i) * 2, 13, 5, 0, 0, TAU);
        ctx.moveTo(u - 10, v);
        ctx.lineTo(u - 20, v - 6);
        ctx.lineTo(u - 20, v + 6);
        ctx.closePath();
        ctx.fill();
      }
      for (let i = 0; i < 6; i++) {
        const w = 17 + (i % 3) * 5;
        ctx.globalAlpha = 0.7 * k * (0.6 + 0.4 * Math.sin(clock * 8 + i * 2));
        ctx.drawImage(vqLace(i + Math.floor(clock * 7)), 4 - w + (i % 2) * 14, (i - 2.5) * 30 - w * 0.7, w * 2, w * 1.4);
      }
      ctx.restore();
    });
    ctx.globalAlpha = 1;
  }

  // level = 등대 불빛의 세기(renderer가 bestiary · stepFx의 몫을 곱해 준다)
  function drawUnder(state, dawned, level = 1) {
    const { voyage } = state;
    if (!voyage) return;
    sunrise = Boolean(dawned);
    if (!sunrise) night.drawSky();
    eachFloat((kind, x, y, seed) => {
      if (!VO_LOW[kind]) return;
      ctx.globalAlpha = kind === 'glow' ? 0.7 + 0.3 * Math.sin(clock * 1.6 + seed * 40) : 0.85;
      const s = 0.8 + seed * 0.7;
      ctx.save();
      ctx.translate(x, y + Math.sin(clock * 1.2 + seed * 50) * 1.6);
      ctx.scale((seed * 100) % 2 < 1 ? s : -s, s);
      ctx.drawImage(vqFloat(kind), -75, -65, 150, 130);
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    for (const rock of voyage.rocks) {
      if (rock.gone || !isOnScreen(camera, rock.x, rock.y, rock.r * 2)) continue;
      if (rock.kind === 'whirl') drawSeaWhirl(ctx, rock.x, rock.y, rock.r * 1.12, clock);
      else if (rock.kind === 'rock') drawSeaRockFoot(ctx, rock.x, rock.y, rock.r, rock.seed, toneNow, clock);
    }
    drawFrontShade();
    bosses.drawUnder(state); // 거북 밑에서 도는 다리 · 거북을 감는 긴 몸
    gear.drawUnder(state);
    turtle.drawUnder(state, sunrise ? 0 : level);
    gear.drawThorns();
    night.drawFakes(state);
    folk.drawRopes(state);
    if (!lost.on) {
      drawTrail();
      drawBoatShadow(state);
    }
    mobs.drawUnder(state);
    for (const s of scraps) if (s.wet) drawScrap(s);
    for (const r of ripples) if (isOnScreen(camera, atX(r), atY(r), 30)) ctx.drawImage(vqRipple(Math.floor((r.t / r.d) * VQ_RIPPLE)), atX(r) - 28, atY(r) - 18, 56, 36);
    for (const r of rings) {
      if (r.t < 0) continue;
      const k = r.t / r.d;
      const at = lerp(r.r0, r.r1, 1 - (1 - k) ** 3);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = (1 - k) * 0.95;
      ctx.lineWidth = r.w * (1 - k * 0.8);
      ctx.beginPath();
      ctx.ellipse(atX(r), atY(r), at, at * 0.84, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // 새벽: 볕 위에 거북을 한 번 더(등대 · 사람들 · 내 배는 renderer의 DAWN_CROWD가 이어서 그린다)
  function drawDawn(state) {
    turtle.drawDawn(state);
    gear.drawThorns();
    if (!lost.on) drawBoatShadow(state);
  }

  // ── 앞뒤로 서는 것(깊이 정렬) ──
  function collect(push, state) {
    const { voyage } = state;
    if (!voyage) return;
    turtle.headItem(push);
    if (!sunrise) night.collect(push, state);
    for (const rock of voyage.rocks) {
      if (rock.kind === 'whirl' || rock.gone || !isOnScreen(camera, rock.x, rock.y, rock.r * 2 + 20)) continue;
      push(rock.kind === 'wreck' ? rock.y - 8 : rock.y + rock.r * 0.3, rock);
    }
    eachFloat((kind, x, y, seed) => { if (!VO_LOW[kind]) push(y, { float: kind, x, y, seed }); });
    const fork = voyage.route && voyage.route.fork;
    if (fork && !sunrise) for (const side of [0, 1]) push(fork.y + 118, { sign: fork.of[side], side, x: fork.x + (side ? 1 : -1) * 138, y: fork.y + 118, on: fork.side === side });
  }
  function drawItem(item, state) {
    const { ref } = item;
    if (ref.turtle) { turtle.drawHead(state); return; }
    if (ref.breaker) { night.drawWave(ref.breaker, toneNow); return; }
    if (ref.float) {
      const s = 0.72 + ref.seed * 0.4;
      ctx.save();
      ctx.translate(ref.x, ref.y + Math.sin(clock * 1.3 + ref.seed * 60) * 2);
      ctx.rotate(Math.sin(clock * 0.9 + ref.seed * 30) * 0.05);
      ctx.scale(s, s);
      ctx.globalAlpha = 0.92;
      ctx.drawImage(vqFloat(ref.float), -75, -65, 150, 130);
      ctx.restore();
      ctx.globalAlpha = 1;
      return;
    }
    if (ref.sign) {
      ctx.save();
      ctx.translate(ref.x, ref.y - 30 + Math.sin(clock * 1.7 + ref.side * 2) * 2.4);
      ctx.rotate(Math.sin(clock * 1.2 + ref.side) * 0.025);
      const s = (ref.on ? 1.06 + Math.sin(clock * 5) * 0.02 : 0.94) * 0.98;
      ctx.scale(s, s);
      ctx.globalAlpha = ref.on ? 1 : 0.82;
      ctx.drawImage(vqSign(ref.sign, VO_SEA_NAMES[ref.sign] || '', ref.side), -112, -43, 224, 86);
      ctx.restore();
      ctx.globalAlpha = 1;
      return;
    }
    if (ref.kind === 'wreck') { // 사람들이 둘레에 매달린 뒤집힌 배
      const { canvas, box } = yardFrame('sea|hull', VO_HULL, smHull, 1.4);
      ctx.save();
      ctx.translate(ref.x, ref.y + Math.sin(clock * 1.2 + ref.id) * 2);
      ctx.rotate(ref.turn * 0.5 + Math.sin(clock * 0.8 + ref.id) * 0.03);
      ctx.drawImage(canvas, box.x, box.y, box.w, box.h);
      ctx.restore();
      return;
    }
    drawSeaRock(ctx, ref.x, ref.y, ref.r, ref.seed, toneNow);
    if (ref.isle) drawSignalFire(ref);
  }
  // 섬에 갇힌 사람들이 피운 모닥불: 연기가 높이 올라 멀리서도 보인다
  function drawSignalFire(isle) {
    const x = isle.x + isle.r * 0.1;
    const y = isle.y + isle.r * 0.44;
    for (let i = 0; i < 10; i++) {
      const q = (clock * 0.13 + i / 10) % 1;
      const s = 9 + q * 34;
      ctx.globalAlpha = Math.min(1, q * 8) * (1 - q * 0.75) * 0.9;
      ctx.drawImage(vxPuffFrames('#b9b3c4')[Math.min(5, Math.floor(q * 6))], x - s + Math.sin(q * 7 + i) * (4 + q * 12) + q * 30, y - 26 - q * 210 - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
    for (const [grow, color] of [[2.4, PEN_INK], [0, '#c9ae82'], [-4, '#e2cda2']]) { // 모래톱
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y + 5, 31 + grow, 11 + grow * 0.8, 0, 0, TAU);
      ctx.fill();
    }
    ctx.lineCap = 'round';
    for (const [color, w] of [[PEN_INK, 8], ['#9c6238', 4.6]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x - 13, y + 4); ctx.lineTo(x + 11, y - 5);
      ctx.moveTo(x + 13, y + 4); ctx.lineTo(x - 11, y - 5);
      ctx.stroke();
    }
    const h = 1 + Math.sin(clock * 9 + isle.x) * 0.06;
    ctx.drawImage(vqFlame(Math.floor(clock * 11)), x - 21, y - 2 - 52 * h, 42, 60 * h);
  }
  // 바다의 사람(떠 있는 사람 · 줄에 매달린 사람)
  const drawFolk = (who, state, towed) => { if (towed) folk.drawTowed(who, state, clock); else folk.drawFloat(who, state, clock); };
  // 물에 뜬 상자와 물건의 물결
  function wade(item) {
    const { ref } = item;
    if ((item.type === 4 || item.type === 5) && ref.seal) wadeRing(ref.x, ref.y + 2, 17, 0.9);
    else if (item.type === 16 && ref && ref.kind && ref.kind !== 'mote' && Number.isFinite(ref.x)) wadeRing(ref.x, ref.y + 2, 15, 0.8);
  }

  // ── 내 배 ──
  const pennant = (x, y, dir, len, wide, color, trim, beat) => {
    for (const [grow, fill] of [[1.8, PEN_INK], [0, color]]) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x - grow * dir, y - wide * 0.5 - grow);
      for (let i = 1; i <= 5; i++) ctx.lineTo(x + dir * (len * (i / 5) + (i === 5 ? grow : 0)), y - wide * 0.5 * (1 - (i / 5) * 0.75) - grow + Math.sin(beat - i * 1.2) * 1.1 * i);
      for (let i = 5; i >= 0; i--) ctx.lineTo(x + dir * (len * (i / 5)) - (i ? 0 : grow * dir), y + wide * 0.5 * (1 - (i / 5) * 0.75) + grow + Math.sin(beat - i * 1.2) * 1.1 * i);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i <= 5; i++) { const px = x + dir * (len * (i / 5)); const py = y + Math.sin(beat - i * 1.2) * 1.1 * i; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.stroke();
  };
  // hero(x, y) = 배 위에 주인공을 그린다. alpha < 1 = 등대 뒤에서 비쳐 보이는 모습
  function drawSail(state, hero, alpha = 1) {
    const { voyage, player } = state;
    if (lost.on) { lost.draw(hero, clock); return; }
    const { turn } = voyage;
    const heave = rainK > 0.5 ? 1.9 : 1;
    const shake = kick > 0.02 ? Math.sin(clock * 46) * 2.4 * kick : 0;
    const x = player.x + shake;
    const y = player.y + Math.sin(clock * 2.1) * 1.5 * heave;
    const roll = Math.sin(clock * 1.45) * 0.022 * heave + voyage.lean * 0.06 + shake * 0.014;
    const fit = clock - fitAt;
    const pop = fit < 0.7 ? 1 + Math.sin(Math.min(1, fit / 0.7) * Math.PI * 2.5) * Math.exp(-fit * 5) * 0.24 : 1;
    const frame = yardBoat(turn, sailsNow);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(frame.rest + roll);
    ctx.scale(pop, pop);
    ctx.globalAlpha = alpha;
    ctx.drawImage(frame.canvas, frame.box.x, frame.box.y, frame.box.w, frame.box.h);
    const blink = player.inv > 0 && player.hurt > 0 && Math.floor(clock * 16) % 2 === 0;
    if (blink || fit < 0.3) { // 맞은 순간 · 돛을 단 순간 온 배가 하얗게 비친다
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = blink ? 0.45 : (1 - fit / 0.3) * 0.9;
      ctx.drawImage(frame.canvas, frame.box.x, frame.box.y, frame.box.w, frame.box.h);
    }
    ctx.restore();
    ctx.globalAlpha = alpha;
    const [mx, my] = vmPoint(turn + roll, 0, VS_DECK.mast[0], VS_DECK.mast[1]);
    pennant(x + mx, y + my, (player.vx || 0) > 40 ? -1 : 1, 22, 9, '#e8483a', '#ffe08a', clock * 9);
    ctx.globalAlpha = 1;
    const [hx, hy] = vmPoint(turn + roll, 0, VS_DECK.hero[0], VS_DECK.hero[1]);
    hero(x + hx, y + hy);
  }

  // ── 어둠 위 ──
  function drawOverDark(state, k, level = 1) {
    const { voyage } = state;
    if (!voyage) return;
    if (!sunrise) turtle.drawBeam(state, level);
    if (state.phase === 'playing') mobs.drawOver(state);
    if (!sunrise) folk.drawOver(state, clock, glowSprite);
    gear.drawOver();
    for (const s of scraps) if (!s.wet) drawScrap(s);
    for (const s of splashes) {
      if (s.t < 0) continue;
      const x = atX(s);
      const y = atY(s);
      if (!isOnScreen(camera, x, y, 70)) continue;
      ctx.globalAlpha = 0.95;
      ctx.drawImage(vqSplash(Math.floor((s.t / s.d) * VQ_SPLASH), legNow === 'glow' ? '#5fd8ec' : '#8cc6da'), x - 48 * s.s, y - 86 * s.s, 96 * s.s, 120 * s.s);
    }
    ctx.globalAlpha = 1;
  }
  // 무늬 한 장을 창 가득 깐다
  function tiled(tile, size, ox, oy) {
    const x0 = Math.floor((camera.x - camera.viewW / 2 - ox) / size) * size + ox;
    const y0 = Math.floor((camera.y - camera.viewH / 2 - oy) / size) * size + oy;
    for (let y = y0; y < camera.y + camera.viewH / 2; y += size) for (let x = x0; x < camera.x + camera.viewW / 2; x += size) ctx.drawImage(tile, x, y, size, size);
  }
  function drawFx() {
    for (const p of puffs) {
      if (p.t < 0 || !isOnScreen(camera, p.x, p.y, 40)) continue;
      const k = p.t / p.d;
      const r = p.s * (0.75 + 1.0 * Math.sqrt(k));
      ctx.globalAlpha = 0.82 * (1 - k * k);
      ctx.drawImage(vxPuffFrames(p.color)[Math.min(5, Math.floor(k * 6))], p.x - r, p.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    for (const b of blasts) if (b.t >= 0 && isOnScreen(camera, b.x, b.y, b.r + 60)) vxBlast(ctx, b.x, b.y, b.r, b.t / b.d, b.color, 0.34, b.turn);
    // 날씨는 싸움 위에 옅게
    if (fogK > 0.02) for (const [speed, a] of [[14, 1], [-9, 0.7]]) {
      ctx.globalAlpha = 0.4 * fogK * a;
      const size = VQ_FOG * (speed > 0 ? 1.1 : 1.5);
      tiled(vqFog(), size, seaX + clock * speed, seaY + clock * 10);
    }
    if (rainK > 0.02) {
      ctx.globalAlpha = 0.6 * rainK;
      tiled(vqRain(), VQ_RAIN, camera.x - ((clock * 228) % VQ_RAIN), camera.y + ((clock * 760) % VQ_RAIN));
    }
    ctx.globalAlpha = 1;
  }
  function drawShots(state) {
    if (state.voyage) gear.drawShots(state);
  }
  // 적의 탄: 우리 이펙트를 다 그린 뒤에(renderer.drawFoeShots). 맞는 자리(x, y)에 그대로 그리고, 모두 빨간 테를 두른다
  function drawFoeShots(state) {
    if (!state.voyage) return;
    // 떨어지는 술통(붉은 원을 겨눈 것): 높이 솟았다가 원 안으로
    for (const h of state.hazards) {
      if (h.kind !== 'mortar' || h.resolved || h.fromX === undefined) continue;
      const k = clamp(h.t / h.dur, 0, 1);
      const x = lerp(h.fromX, h.x, k);
      const y = lerp(h.fromY, h.y, k) - Math.sin(k * Math.PI) * 190;
      const r = 1 + Math.sin(k * Math.PI) * 0.7;
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#12060e';
      ctx.beginPath(); ctx.ellipse(x, lerp(h.fromY + 30, h.y, k), 9 * r, 5 * r, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(clock * 9 + h.x);
      ctx.scale(r * 0.9, r * 0.9);
      ctx.drawImage(vqFloat('barrel'), -75, -65, 150, 130);
      ctx.restore();
    }
    for (const shot of state.enemyShots) {
      if (!shot.sea || !isOnScreen(camera, shot.x, shot.y, 60)) continue;
      if (shot.kind === 'surge') ctx.drawImage(vqSurge(Math.floor(clock * 7 + shot.id)), shot.x - 46, shot.y - 44, 92, 84);
      else if (shot.kind === 'water') { const q = 1 + Math.sin(clock * 12 + shot.id) * 0.06; boxed(vqSpit(), shot.x, shot.y, 54 * q, 54 * q); } else if (shot.kind === 'ink' || shot.kind === 'inkball') {
        // 등대로 가는 먹물은 불빛 속에서 말라 간다
        const q = (1 + 0.07 * Math.sin(clock * 16 + shot.id)) * (1 - 0.4 * clamp((shot.heat || 0) / 0.24, 0, 1));
        ctx.save();
        ctx.translate(shot.x, shot.y);
        ctx.rotate(Math.atan2(shot.vy, shot.vx));
        ctx.scale(q, q);
        ctx.drawImage(vqInk(true), -39, -24, 78, 48); // v0.40 등대로 가는 먹물도 내 몸에 맞으면 다친다: 둘 다 빨간 테
        ctx.restore();
      } else { const s = shot.r / 6; boxed(vqHotBall(), shot.x, shot.y, 38 * s, 38 * s); }
    }
    ctx.globalAlpha = 1;
  }
  // 떼가 몰려오는 쪽을 가리키는 꺾쇠(등대 쪽으로 밀려온다)와 적의 빨간 예고
  function drawTele(state, blinkOn, quiet = false) {
    night.drawTele(state, blinkOn);
    mobs.drawTele(state, blinkOn);
    if (!quiet) eachFront((x, y, a, k, f) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + Math.PI);
      for (let i = 0; i < 3; i++) {
        const q = (f.t * 1.5 - i * 0.24 + 3) % 1;
        const u = -8 + i * 17 + q * 7;
        ctx.globalAlpha = k * (0.35 + 0.65 * Math.max(0, Math.sin(q * Math.PI)));
        for (const [grow, fill] of [[3.2, PEN_INK], [0, VX_FOE.line]]) { // v0.40 과수원의 "떼가 온다" 꺾쇠와 같은 빨강
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.moveTo(u - 9 - grow, -20 - grow);
          ctx.lineTo(u + 1, -20 - grow);
          ctx.lineTo(u + 14 + grow * 1.4, 0);
          ctx.lineTo(u + 1, 20 + grow);
          ctx.lineTo(u - 9 - grow, 20 + grow);
          ctx.lineTo(u + 4 - grow, 0);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    });
    ctx.globalAlpha = 1;
  }

  function addLights(lighting, state, level = 1) {
    const { voyage, player } = state;
    if (!voyage) return;
    if (!sunrise) turtle.addLights(lighting, state, level);
    if (stepInfo(state).id !== 'dim') lighting.add(player.x, player.y - 10, 176, 1, '#ffd9a0', 0.16); // 깜깜한 밤의 등불은 renderer가 stepFx.sight만큼만 비춘다
    mobs.addLights(lighting, state);
    if (!sunrise) night.addLights(lighting, state);
    folk.addLights(lighting, state);
    gear.addLights(lighting, state);
    for (const b of blasts) if (b.t >= 0) lighting.add(b.x, b.y, b.r * 2, 1 - b.t / b.d, b.color === 'foe' ? '#ff6a4a' : '#ffc060', 0.3 * (1 - b.t / b.d));
    for (const shot of state.enemyShots) if (shot.sea) lighting.add(shot.x, shot.y, 42, 0.8);
    for (const rock of voyage.rocks) if (rock.isle && !rock.gone) lighting.add(rock.x, rock.y, 190, 0.9, '#ff9a4a', 0.2);
    eachFloat((kind, x, y) => { if (kind === 'glow') lighting.add(x, y, 90, 0.6, '#4fe8ff', 0.16); });
  }

  function dark(state) {
    const want = (VO_DARK[legNow] ?? 0.4) + (state && stepInfo(state).id === 'dim' && !sunrise ? 0.2 : 0);
    darkNow += (want - darkNow) * 0.03;
    return darkNow * (1 - bolt * 0.7);
  }
  // 예고 장판 안에 든 배: 장판 위에 뱃전의 테두리를 한 줄 비춘다
  function drawGhost(state) {
    const { player, voyage } = state;
    if (lost.on) return;
    if (!state.hazards.some(h => !h.resolved && Math.hypot(player.x - h.x, player.y - h.y) < h.r + 50)) return;
    const { half, long } = VS_DECK;
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.scale(1, 0.8);
    ctx.rotate(voyage.turn);
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -long);
    ctx.bezierCurveTo(half * 1.1, -long * 0.5, half, long * 0.5, half * 0.7, long);
    ctx.lineTo(-half * 0.7, long);
    ctx.bezierCurveTo(-half, long * 0.5, -half * 1.1, -long * 0.5, 0, -long);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  return {
    reset, warm, handle, update, dark, drawGhost, drawUnder, drawDawn, collect, drawItem, drawFolk, wade, drawSail, addLights, drawOverDark, drawFx, drawShots, drawFoeShots, drawTele,
    bosses, geyser,
    drawLamp: state => { if (!sunrise) turtle.drawLamp(state); },
    drawEnemy: foe => (foe.phase === 'fake' ? (folk.drawFake(foe, clock), true) : mobs.drawEnemy(foe)),
    drawTub: tub => folk.drawTub(tub.x, tub.y, 0.92, tub, clock, { pose: 'cheer', lamp: true, tilt: tub.tilt }), // 새벽에 등대 둘레로 모인 사람
    drawFish: mobs.drawFish,
    get tone() { return toneNow; },
    set tone(v) { if (v !== toneNow) { toneNow = v; legNow = seaLeg(v); night.drop(v); } },
    behindHead: turtle.behindHead,
    pump: yardPump,
  };
}
