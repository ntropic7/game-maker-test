// v0.35 바다의 보스 셋을 그린다: 난파선을 등에 진 무쇠집게 · 화면을 감싸는 대왕문어 · 물 위로 굽이치는 이무기. 규칙은 core/voyageBoss.js, 몸 조각은 shoreBossArt.js.
//   예고(빨간 모양)는 moveFx.js와 renderer.drawTelegraphs가 그린다. 여기는 몸과, 들이받을 곳을 알리는 금빛과, 공격의 볼거리.
// 인터페이스(voyageFx.js): reset · owns(kind) · handle(event, state) · update(dt, state) · drawBoss(boss, t, player) · drawUnder(state) · collect(push, state) · drawItem(ref, state)
//   · addLights(lighting, state) · drawGlow(state)(어둠 위) · drawWorld(state)(공격) · drawInk(). 상태는 읽기만 한다.
import { VOYAGE_BOSS } from '../core/voyageTable.js';
import { TAU, clamp, easeInCubic, easeOutCubic, lerp } from '../core/math.js';
import { addFlash, addTrauma, isOnScreen, punchCamera } from './camera.js';
import { BA_R, baPose, baPoseFor, drawBossBody, drawBossGlow } from './bossArt.js';
import { SB_SEG, sbSnake, sbSnakeGlow, sbTentacle, sbWithSkin } from './shoreBossArt.js';
import { glowSprite } from './particles.js';
import { PEN_INK } from './pen.js';
import { vxHitState } from './vfxArt.js';
import { drawSeaWhirl } from './voyageSea.js';
import { yardFoe } from './voyageBake.js';
import { vqFlame, vqFoam } from './voyageBits.js';

const VK_DIP = Object.freeze({ kingCrab: 0.16, kingOcto: 0.13, imugi: 0.1 }); // 늘 이만큼은 물에 잠겨 있다
const VK_SEA = Object.freeze({ kingCrab: Object.freeze([126, 38]), kingOcto: Object.freeze([112, 36]), imugi: Object.freeze([128, 40]) }); // 몸이 물에 잠긴 자리(타원의 반폭 · 반높이, 1배)
const VK_SUNK = Object.freeze({ kingCrab: 228, kingOcto: 226, imugi: 292 }); // 다 잠길 때까지 내려가는 만큼(bossArt.baDip)
const VK_HEART = Object.freeze({ kingCrab: -84, kingOcto: -110, imugi: -110 }); // 빛이 새어 나오는 가운데(1배)
const vkHash = i => { const v = Math.sin(i * 91.7) * 43758.5; return v - Math.floor(v); };
const vkTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
const VK_INK_SPOTS = [-2.75, -2.1, -1.45, -0.85, -0.3, 0.42, 1.02, 2.14, 2.72];

export function createVoyageBossFx({ ctx, camera, particles, stage, water }) {
  let clock = 0;
  let last = 0;
  let vis = new WeakMap(); // 보스 → { claw, up }
  let pops = []; // 발밑에서 솟은 다리 { x, y, t, seed }
  let cuts = []; // 잘려 나간 다리 { x, y, a, len, w, t, seed, skin }
  let bolts = [];
  let swing = null;
  let ink = 0;
  let inkMax = 1;
  let ramAt = -9; // 보스를 들이받은 때
  let fall = null; // 부서져 가라앉는 보스 { kind, x, y, t, look, side }
  const near = (x, y, r) => isOnScreen(camera, x, y, r);
  const owns = kind => Boolean(VOYAGE_BOSS[kind]);
  const visOf = b => {
    let v = vis.get(b);
    if (!v) { v = { claw: { x: 108, y: -84, a: -0.08, open: 0.2, back: false, s: 1.16 }, up: 9, sink: 1 }; vis.set(b, v); }
    return v;
  };
  const bossOf = state => { const b = state.voyage && state.voyage.boss; return b && !b.dead ? b : null; };

  function reset() {
    vis = new WeakMap();
    pops = [];
    cuts = [];
    bolts = [];
    swing = null;
    ink = 0;
    ramAt = -9;
    fall = null;
  }

  // ───────────────────────── 사건 ─────────────────────────
  const ringOfSplash = (x, y, many, rx, ry, size, gap = 0.012) => { const n = Math.ceil(many * 0.55); gap *= 2.4; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; water.splash(x + Math.cos(a) * rx, y + Math.sin(a) * ry, size * (0.8 + 0.4 * vkHash(i + x)), i * gap); } };
  function handle(event, state) {
    const { x, y } = event;
    const boss = state.voyage && state.voyage.boss;
    switch (event.type) {
      case 'midbossWarning': case 'bossWarning':
        addTrauma(camera, 0.3);
        for (let i = 0; i < 14; i++) water.splash(camera.x + (Math.random() - 0.5) * camera.viewW, camera.y - camera.viewH * (0.05 + Math.random() * 0.4), 0.8, i * 0.12);
        return false;
      case 'midbossSpawn':
        addTrauma(camera, 0.7);
        ringOfSplash(x, y, 18, 170, 60, 1.7);
        water.ring(x, y, 40, 300, 0.9, '#f2fdfd', 12);
        return true;
      case 'midbossPhase2':
        addTrauma(camera, 0.7);
        addFlash(camera, 0.3, '#ff7a3a');
        particles.burst(x, y - 90, 44, { kind: 'spark', color: '#ff8a4a', speed: 430, life: 0.7, size: 3 });
        water.ring(x, y, 40, 360, 0.7, '#ff8a5a', 14);
        ringOfSplash(x, y, 14, 170, 60, 1.5);
        return true;
      case 'crabClaw':
        return true;
      case 'crabDash':
        addTrauma(camera, 0.5);
        ringOfSplash(x, y, 9, 90, 40, 1.5);
        return true;
      case 'inkScreen':
        ink = inkMax = event.dur;
        addTrauma(camera, 0.4);
        particles.burst(x, y - 90, 30, { kind: 'smoke', color: 'rgba(16,10,30,0.7)', speed: 380, life: 0.9, size: 26, endSize: 70, additive: false });
        return true;
      case 'imugiSink':
        ringOfSplash(x, y, 14, 130, 50, 1.6, 0.02);
        addTrauma(camera, 0.3);
        return true;
      case 'imugiPass':
        addTrauma(camera, 0.55);
        return true;
      case 'imugiSurface':
        if (boss) visOf(boss).up = 0;
        addTrauma(camera, 0.55);
        ringOfSplash(x, y, 16, 120, 56, 1.7, 0.006);
        water.ring(x, y, 30, 230, 0.6, '#f2fdfd', 11);
        return true;
      case 'imugiSpitAim':
        return true;
      case 'imugiSpit':
        ringOfSplash(x + Math.cos(event.a) * 40, y - 30, 5, 30, 20, 0.9);
        addTrauma(camera, 0.16);
        return true;
      case 'voyBossPart':
        water.ring(x, y, 20, 120, 0.5, '#ffd75e', 10);
        ringOfSplash(x, y, 7, 52, 34, 1.2);
        return true;
      case 'voyBossRam':
        ramAt = clock;
        water.blast(x, y - 14, 92, 'gold', 0.6);
        water.ring(x, y, 40, 260, 0.55, '#fff3c0', 18);
        water.scatter(x, y, 22, 1.3, { cloth: false });
        ringOfSplash(x, y, 12, 84, 56, 1.6);
        particles.burst(x, y - 20, 34, { kind: 'spark', color: '#ffe08a', speed: 520, life: 0.55, size: 3.4 });
        addFlash(camera, 0.3, '#fff0c0');
        addTrauma(camera, 0.7);
        punchCamera(camera, x - state.player.x, y - state.player.y, 7);
        return true;
      case 'voyBossBreak':
        addFlash(camera, 0.6, '#ffe08a');
        addTrauma(camera, 0.9);
        water.ring(x, y, 60, 520, 0.8, '#ffd75e', 26);
        water.blast(x, y + VK_HEART[event.kind], 130, 'gold', 0.7);
        particles.burst(x, y + VK_HEART[event.kind], 60, { kind: 'spark', color: '#ffe08a', speed: 640, life: 0.9, size: 3.8 });
        ringOfSplash(x, y, 18, 180, 70, 1.8);
        return true;
      case 'voyBossSmash':
        smash(event);
        return true;
      case 'moveGo':
        return moveGo(event, state);
      case 'hazardImpact':
        return impact(event);
      default:
        return false;
    }
  }
  // 마지막 한 방: 몸 곳곳이 터지고, 물기둥이 둘레로 솟고, 고리가 화면을 쓸고 나간다
  const VK_FALL = 2.3; // 부서진 몸이 잠기는 시간
  function smash({ x, y, px, py, kind, look, last: final }) {
    const h = VK_HEART[kind] * VOYAGE_BOSS[kind].size;
    fall = { kind, x, y, t: 0, look: look || 0, side: px < x ? 1 : -1 };
    addFlash(camera, 0.95, '#fff6d8');
    addTrauma(camera, 1);
    punchCamera(camera, x - px, y - py, 12);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4;
      const far = i ? 60 + (i % 4) * 32 : 0;
      water.blast(x + Math.cos(a) * far, y + h + Math.sin(a) * far * 0.8, i ? 62 + (i % 3) * 18 : 170, i % 3 === 1 ? 'light' : i % 2 ? 'gold' : 'fire', 0.7, i * 0.075);
    }
    for (let i = 0; i < 4; i++) water.ring(x, y, 40, 420 + i * 150, 0.85 + i * 0.12, i % 2 ? '#ffffff' : '#ffd75e', 26 - i * 4, i * 0.1);
    ringOfSplash(x, y, 26, 190, 90, 2.1, 0.02);
    ringOfSplash(x, y, 16, 90, 40, 2.4, 0.03);
    water.scatter(x, y + h * 0.4, 48, 2, { dx: 0, dy: 0 });
    particles.burst(x, y + h, 90, { kind: 'spark', color: '#ffe08a', speed: 760, life: 1.1, size: 4 });
    particles.burst(x, y + h, 40, { kind: 'glow', color: '#ffd27a', speed: 330, life: final ? 2.4 : 1.6, size: 7, drag: 1.8, gravity: -20 });
  }
  function moveGo(event, state) {
    const { moves } = state;
    if (!moves) return false;
    if (event.kind === 'clawSweep') {
      const cone = moves.cones.find(item => item.id === event.id);
      const boss = bossOf(state);
      if (cone) swing = { x: cone.x, y: cone.y, a: cone.a, half: cone.half, side: boss && boss.sp && boss.sp.swing ? boss.sp.swing.side : 1, r1: cone.r1, t: 0 };
      addTrauma(camera, 0.45);
      if (cone) for (let i = -3; i <= 3; i++) water.splash(cone.x + Math.cos(cone.a + (i / 3) * cone.half) * cone.r1 * 0.86, cone.y + Math.sin(cone.a + (i / 3) * cone.half) * cone.r1 * 0.86, 1.2, 0.03 + (i + 3) * 0.018);
      return true;
    }
    if (event.kind === 'armSlap') {
      const lane = moves.lanes.find(item => item.id === event.id);
      if (!lane) return true;
      addTrauma(camera, 0.4);
      for (let i = 1; i <= 8; i++) for (const side of [-1, 1]) water.splash(lane.x + lane.dx * lane.len * (i / 8.4) - lane.dy * lane.half * side * 1.2, lane.y + lane.dy * lane.len * (i / 8.4) + lane.dx * lane.half * side, 1.15, i * 0.008);
      return true;
    }
    return event.kind === 'beam' || event.kind === 'crabDash' || event.kind === 'imugiPass' || event.kind === 'armWhirl';
  }
  function impact(event) {
    const { kind, x, y } = event;
    if (kind === 'clawSlam') {
      addTrauma(camera, 0.75);
      ringOfSplash(x, y, 14, event.r * 0.8, event.r * 0.56, 1.8, 0.004);
      water.ring(x, y, 30, event.r * 1.6, 0.45, '#fff0d8', 15);
      particles.burst(x, y - 10, 20, { kind: 'spark', color: '#ffb060', speed: 440, life: 0.35, size: 3 });
      return true;
    }
    if (kind === 'armRise') {
      if (!near(x, y, 60)) return true;
      ringOfSplash(x, y, 6, 30, 20, 1.2, 0.004);
      addTrauma(camera, 0.18);
      pops.push({ x, y, t: 0, seed: x * 0.37 });
      return true;
    }
    if (kind === 'ambush') {
      addTrauma(camera, 0.7);
      ringOfSplash(x, y, 20, event.r * 0.8, event.r * 0.6, 2, 0.004);
      water.ring(x, y, 40, event.r * 1.7, 0.5, '#f2fdfd', 16);
      return true;
    }
    if (kind === 'bolt') {
      bolts.push({ x, y, t: 0, seed: Math.floor(Math.random() * 999) });
      addTrauma(camera, 0.3);
      addFlash(camera, 0.1, '#ffd8d0');
      ringOfSplash(x, y, 5, 26, 18, 1);
      particles.burst(x, y - 4, 12, { kind: 'spark', color: '#ffb09a', speed: 330, life: 0.35, size: 2.6 });
      return true;
    }
    if (kind === 'crush') {
      addTrauma(camera, 0.7);
      ringOfSplash(x, y, 16, event.r * 0.7, event.r * 0.5, 1.9, 0.004);
      return true;
    }
    return false;
  }

  function update(dt, state) {
    clock += dt;
    last = dt;
    const age = (list, life) => { for (let i = list.length - 1; i >= 0; i--) if ((list[i].t += dt) > life) list.splice(i, 1); };
    age(pops, 0.62);
    age(cuts, 1.1);
    age(bolts, 0.42);
    if (swing && (swing.t += dt) > 0.36) swing = null;
    ink = Math.max(0, ink - dt);
    if (fall) {
      // 가라앉는 동안 몸 여기저기서 터지고 물이 솟는다
      const was = fall.t;
      fall.t += dt;
      const s = VOYAGE_BOSS[fall.kind].size;
      for (let i = 1; i <= 9; i++) if (was < i * 0.19 && fall.t >= i * 0.19) {
        const a = i * 2.4;
        const down = clamp(fall.t / VK_FALL, 0, 1);
        water.blast(fall.x + Math.cos(a) * 74 * s * 0.8, fall.y + VK_HEART[fall.kind] * s * (1 - down) + Math.sin(a) * 40, 46 + (i % 3) * 20, i % 2 ? 'fire' : 'gold', 0.55);
        for (let j = 0; j < 4; j++) water.splash(fall.x + (Math.random() - 0.5) * 230, fall.y + (Math.random() - 0.3) * 50, 1.5, j * 0.05);
        addTrauma(camera, 0.16);
      }
      if (fall.t >= VK_FALL) { water.ring(fall.x, fall.y, 20, 260, 1, '#f2fdfd', 12); fall = null; }
    }
    const boss = bossOf(state);
    if (!boss || !(dt > 0)) return;
    const v = visOf(boss);
    v.up += dt;
    if (boss.arms) for (const arm of boss.arms) if (arm.cut && !arm.gone) {
      arm.gone = true;
      cuts.push({ x: arm.x, y: arm.y, a: arm.a, len: arm.len, w: arm.half, t: 0, seed: arm.seed, skin: boss.look || 0 });
    }
    const spray = (n, x, y, size, wide = 40) => { if (Math.random() < dt * n) water.splash(x + (Math.random() - 0.5) * wide, y + (Math.random() - 0.5) * wide * 0.5, size); };
    if (boss.state === 'dash') { spray(60, boss.x - Math.cos(boss.aim) * 60, boss.y + 10, 1.4, 150); spray(40, boss.x + Math.cos(boss.aim) * 90, boss.y + 16, 1.7, 60); }
    if (boss.state === 'dashAim' || boss.state === 'under' || boss.state === 'passAim') spray(18, boss.x, boss.y, 0.8, 120);
    if (boss.state === 'pass' && boss.lane) {
      const at = Math.min(boss.lane.pos, boss.lane.len);
      const q = Math.random() * Math.min(at, boss.lane.tail);
      const side = Math.random() < 0.5 ? -1 : 1;
      if (Math.random() < dt * 60) water.splash(boss.lane.x + boss.lane.dx * (at - q) - boss.lane.dy * boss.lane.half * side, boss.lane.y + boss.lane.dy * (at - q) + boss.lane.dx * boss.lane.half * side, 1);
    }
    if (boss.state === 'enter' && Math.random() < dt * 22) { // 솟는 몸의 가장자리에서 물이 튄다(얼굴과 배를 가리지 않게 양옆으로)
      const a = (Math.random() - 0.5) * 1.5 + (Math.random() < 0.5 ? 0 : Math.PI);
      const wide = 175 * VOYAGE_BOSS[boss.kind].size;
      water.splash(boss.x + Math.cos(a) * wide, boss.y + 10 + Math.sin(a) * wide * 0.34, 1.3 + Math.random() * 0.7);
    }
    if (boss.state === 'broken' && Math.random() < dt * 26) {
      const s = VOYAGE_BOSS[boss.kind].size;
      const a = Math.random() * TAU;
      particles.spawn({ kind: 'spark', x: boss.x, y: boss.y + VK_HEART[boss.kind] * s, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340, size: 3.4, life: 0.6, color: '#ffe08a' });
    }
    if (boss.phase2 && boss.kind === 'kingCrab' && Math.random() < dt * 9 && v.sink < 0.4) particles.spawn({ kind: 'smoke', x: boss.x + (Math.random() - 0.5) * 120, y: boss.y - 250, vx: 10, vy: -50, size: 12, endSize: 34, life: 1.2, color: 'rgba(40,34,44,0.5)', additive: false });
  }

  // ───────────────────────── 자세 ─────────────────────────
  function basePose(e, look) {
    const p = baPoseFor(e);
    p.x = e.x;
    p.y = e.y;
    p.s = VOYAGE_BOSS[e.kind].size;
    p.time = clock;
    p.skin = look || 0;
    p.phase2 = Boolean(e.phase2 || e.cracked);
    p.mode = 'walk';
    p.k = p.open = p.lean = p.crouch = p.alt = p.loom = p.roll = p.aim = p.hop = 0;
    p.sink = VK_DIP[e.kind];
    p.sx = p.sy = p.eyes = 1;
    p.shadow = 0; // 물 위라 땅 그림자 대신 잠긴 자리를 따로 그린다
    p.bare = false;
    p.claw = null;
    p.sea = VK_SEA[e.kind];
    p.only = null;
    p.dry = false;
    p.heat = 0.9 + 0.14 * Math.sin(clock * 4.4);
    p.walk = clock * 0.42; // 물속에서 다리를 젓는다
    p.go = 0.55;
    p.ux = 0;
    p.uy = 1;
    p.sway = Math.sin(clock * 1.3) * 4;
    return p;
  }
  function takeCue(p, cue, dip) {
    p.alt = 0;
    p.sink = Math.max(dip, cue.sink || 0);
    p.open = cue.open;
    p.mode = cue.mode;
    p.k = cue.k;
    p.eyes = cue.alt > 5000 ? 0 : cue.eyes; // 아직 부르지 않은 보스는 물속에 있다
    p.heat = cue.heat;
    p.sx = cue.sx;
    p.sy = cue.sy;
    p.go = 0;
    if (cue.alt > 5000) p.sink = 1;
  }
  // 들이받힌 순간 · 부서진 동안: 온몸이 떨리고 금빛으로 비친다
  function hurtPose(e, p) {
    const hk = e.flash > 0 ? Math.min(1, e.flash * 10) : 0;
    p.sx *= 1 + hk * 0.02;
    p.sy *= 1 - hk * 0.02;
    p.white = Math.min(0.12, vxHitState(e, clock).white * 0.15);
    const jolt = clamp(1 - (clock - ramAt) / 0.5, 0, 1);
    if (jolt > 0) {
      p.x += Math.sin(clock * 74) * 9 * jolt;
      p.y -= 16 * jolt;
      p.white = Math.max(p.white, 0.5 * jolt * jolt);
    }
    if (e.state === 'reel') {
      const k = clamp(e.timer / (e.timerMax || 1), 0, 1);
      p.lean = -0.16 * Math.sin(k * Math.PI);
      p.sink = VK_DIP[e.kind] + 0.08 * k;
      p.eyes = 0.45;
      p.open = 1;
    }
    if (e.state === 'broken') {
      const k = clamp(1 - e.timer / (e.timerMax || 1), 0, 1);
      p.x += Math.sin(clock * 58) * (2.4 + 4 * k);
      p.sink = VK_DIP[e.kind] + 0.1 + 0.08 * k + 0.02 * Math.sin(clock * 3);
      p.lean = Math.sin(clock * 2.1) * 0.06;
      p.open = 1;
      p.eyes = 0.5 + 0.4 * Math.sin(clock * 17);
      p.heat = 1.7 + 0.5 * Math.sin(clock * 12);
      p.white = Math.max(p.white, 0.13 + 0.13 * Math.sin(clock * 14));
    }
  }
  function moveClaw(v, x, y, a, open, back, rate) {
    const k = rate ? 1 - Math.exp(-rate * last) : 1;
    const c = v.claw;
    c.x = lerp(c.x, x, k);
    c.y = lerp(c.y, y, k);
    c.a = vkTo(c.a, a, k);
    c.open = lerp(c.open, open, k);
    c.back = back;
    return c;
  }
  const clawTo = { x: 0, y: 0, a: 0 };
  function clawReach(tx, ty, back = 58) {
    const a = Math.atan2(ty + 64, tx - 60);
    clawTo.x = tx - Math.cos(a) * back;
    clawTo.y = ty - Math.sin(a) * back;
    clawTo.a = a + Math.PI / 2;
    return clawTo;
  }

  // ── 물에 잠긴 자리 ── 몸을 그리기 전에 뒤쪽 거품, 그린 다음에 앞쪽 거품을 두른다
  function pool(x, y, rx, ry) {
    ctx.fillStyle = 'rgba(4,13,26,0.55)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx * 1.06, ry * 1.1, 0, 0, TAU);
    ctx.fill();
    surf(x, y, rx, ry, 1, -1);
  }
  // 물금을 따라 이는 거품. half = 1 앞쪽 · -1 뒤쪽
  function surf(x, y, rx, ry, power, half) {
    const n = 15;
    ctx.globalAlpha = 0.96;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * (i + 0.5)) / n;
      const r = rx * (0.115 + 0.035 * Math.sin(clock * 3.2 + i * 1.9)) * power * (half > 0 ? 1 : 0.72);
      ctx.drawImage(vqFoam(i), x + Math.cos(a) * rx * 1.01 - r, y + Math.sin(a) * ry * half - r * 0.7, r * 2, r * 1.5);
    }
    if (half > 0) {
      ctx.strokeStyle = '#f2fdfd';
      for (const q of [0, 0.5]) {
        const k = (clock * 0.5 + q) % 1;
        ctx.globalAlpha = 0.55 * (1 - k);
        ctx.lineWidth = 3.2 * (1 - k * 0.6);
        ctx.beginPath();
        ctx.ellipse(x, y, rx * (1.08 + 0.34 * k), ry * (1.12 + 0.5 * k), 0, -0.25, Math.PI + 0.25);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // ── 무쇠집게 ── 난파선을 등에 졌다: 돛대와 찢긴 돛이 등 위로 솟는다
  function wreckOnBack(burning, p) {
    const frame = yardFoe('galley', 'pirate', false, 1.86);
    const { s } = p;
    const deep = (p.sink * VK_SUNK.kingCrab + p.crouch - 104) * s;
    ctx.save();
    if (p.sink > VK_DIP.kingCrab + 0.02) { ctx.beginPath(); ctx.rect(p.x - 460, p.y - 900, 920, 906); ctx.clip(); }
    ctx.translate(p.x + p.sway * s - 12, p.y + deep);
    ctx.rotate(-0.26 + p.lean + Math.sin(clock * 1.3) * 0.02);
    ctx.scale(1.52, 1.52);
    ctx.rotate(frame.rest);
    ctx.drawImage(frame.canvas, frame.box.x, frame.box.y, frame.box.w, frame.box.h);
    if (burning) for (const [fx, fy, fs] of [[-34, -22, 0.9], [26, -34, 1.1], [54, -8, 0.8]]) ctx.drawImage(vqFlame(Math.floor(clock * 11 + fx) % 6), fx - 22 * fs, fy - 50 * fs, 44 * fs, 60 * fs);
    ctx.restore();
  }
  function paintCrab(e, t) {
    const v = visOf(e);
    const p = basePose(e, e.look);
    const cue = stage ? stage.cue(e) : null;
    const { s } = p;
    const st = e.state;
    const wave = Math.sin(clock * 2.1);
    v.claw.s = 1.16;
    if (cue) {
      takeCue(p, cue, VK_DIP.kingCrab);
      const snap = cue.open > 0.2 ? Math.abs(Math.sin(clock * 16)) : 0.2;
      moveClaw(v, 104, -110 - 34 * cue.open, -0.14 + 0.1 * wave, 0.12 + 0.5 * snap * cue.open, false, 0);
    } else if (st === 'enter') {
      const k = easeOutCubic(clamp(1.15 - (e.timer || 0) / (e.timerMax || 1.2), 0, 1));
      if (!(stage && stage.hasLanded(e))) p.sink = lerp(1, VK_DIP.kingCrab, k);
      moveClaw(v, 100, -130 - 30 * wave, -0.1, 0.5, false, 8);
    } else if (st === 'clawUp') {
      // 치켜들었다가 마지막 0.13초에 내리꽂는다
      const tx = (e.armX - e.x) / s;
      const ty = (e.armY - e.y) / s - p.sink * VK_SUNK.kingCrab;
      const k = clamp(1 - e.timer / (e.timerMax || 1), 0, 1);
      const drop = clamp(1 - e.timer / 0.13, 0, 1);
      p.heat = 1 + 0.7 * k;
      p.open = 0.3;
      p.lean = (tx < 0 ? 1 : -1) * 0.06 * k * (1 - drop) + (tx < 0 ? -1 : 1) * 0.08 * drop;
      p.sy = 1 + 0.05 * k * (1 - drop) - 0.07 * drop;
      if (drop > 0) {
        clawReach(tx, ty);
        const d = easeInCubic(drop);
        moveClaw(v, lerp(v.claw.x, clawTo.x, d), lerp(v.claw.y, clawTo.y, d), vkTo(v.claw.a, clawTo.a, d), 0.1, false, 0);
      } else moveClaw(v, 74 + Math.sin(clock * 46) * 3 * k, -168 - 20 * k, -0.2 - 0.34 * k, 0.5 + 0.12 * Math.sin(clock * 20), false, 13);
    } else if (st === 'stuck') {
      // 물 밑 바위에 박힌 집게를 뽑으려고 용을 쓴다
      clawReach((e.armX - e.x) / s, (e.armY - e.y) / s - p.sink * VK_SUNK.kingCrab);
      const pull = Math.sin(clock * 34) * 3.4 * clamp(1.4 - e.timer, 0.2, 1);
      moveClaw(v, clawTo.x + pull, clawTo.y - Math.abs(pull) * 0.6, clawTo.a + pull * 0.012, 0.06, false, 0);
      p.crouch = 7;
      p.mode = 'brace';
      p.k = 1;
      p.eyes = 0.75;
      p.lean = clawTo.x < 0 ? -0.05 : 0.05;
    } else if (st === 'sink' || st === 'rise') {
      const k = clamp(1 - e.timer / (e.timerMax || 1), 0, 1);
      p.sink = st === 'sink' ? lerp(VK_DIP.kingCrab, 1, easeInCubic(k)) : lerp(1, VK_DIP.kingCrab, easeOutCubic(k));
      moveClaw(v, 60, -150, -0.12, 0.5 + 0.2 * Math.sin(clock * 22), false, 10);
    } else if (st === 'dashAim') {
      p.sink = 0.86; // 돛대만 물 위로 다가온다
      p.eyes = 0;
    } else if (st === 'dash') {
      const dx = Math.cos(e.aim);
      p.lean = dx * 0.13;
      p.heat = 1.5;
      p.go = 1;
      p.walk = clock * 2.4;
      p.open = 1;
      moveClaw(v, 96 + 40 * Math.max(0, dx), -76, 0.2 + dx * 0.7, 0.5 + 0.1 * Math.sin(clock * 24), false, 14);
    } else if (st === 'sweep' && e.sp && e.sp.swing) {
      const { a, half, side, at, go } = e.sp.swing;
      const k = clamp((t - at) / Math.max(0.01, go - at), 0, 1);
      const cut = clamp((t - go + 0.05) / 0.17, 0, 1);
      const from = a - side * (half + 0.24);
      const to = a + side * (half + 0.12);
      const phi = cut > 0 ? lerp(from, to, easeOutCubic(cut)) : from;
      const reach = cut > 0 ? 172 : 104;
      moveClaw(v, Math.cos(phi) * reach, -46 + Math.sin(phi) * reach * 0.8, phi + Math.PI / 2, cut > 0 ? 0.2 : 0.5, false, cut > 0 ? 0 : 11);
      p.lean = (cut > 0 ? Math.cos(to) : Math.cos(from)) * 0.09;
      p.heat = 1 + 0.6 * k;
      p.crouch = 5;
      p.x += cut > 0 ? 0 : Math.sin(clock * 50) * 2 * k;
    } else if (st === 'foam') {
      // 등에 진 배를 흔들어 술통을 쏟는다
      const beat = Math.sin(clock * 11);
      p.open = 1;
      p.crouch = 5 + 4 * beat;
      p.sx = 1 + 0.03 * beat;
      p.lean = Math.sin(clock * 8) * 0.07;
      p.heat = 1.1;
      moveClaw(v, 116, -104 - beat * 8, 0.12 + beat * 0.06, 0.3, false, 10);
    } else {
      const wide = st === 'reel' || st === 'broken';
      moveClaw(v, wide ? 128 : 108 + wave * 5, wide ? -40 : -84 - wave * 6, wide ? 0.9 : -0.08 + wave * 0.07, 0.16 + 0.14 * Math.max(0, Math.sin(clock * 4.2)) + p.open * 0.3, false, 9);
    }
    if (e.stun > 0 && st === 'walk') { p.x += Math.sin(clock * 60) * 2.6; p.crouch += 8; p.eyes = 0.45; }
    if (e.frozenUntil > t) { p.go = 0; p.sway = 0; }
    p.claw = v.claw;
    hurtPose(e, p);
    v.sink = p.sink;
    const tight = s * (p.sink > 0.8 ? 0.62 : 1);
    pool(p.x, p.y, VK_SEA.kingCrab[0] * tight, VK_SEA.kingCrab[1] * tight);
    wreckOnBack(e.phase2 || e.cracked, p);
    // 몸은 물에 잠기고, 뻗은 집게는 물 위로 나온다
    const reach = p.sink < 0.5;
    p.only = reach ? 'body' : null;
    drawBossBody(ctx, 'kingCrab', p);
    surf(p.x, p.y, VK_SEA.kingCrab[0] * tight, VK_SEA.kingCrab[1] * tight, 1 + clamp(p.sink - 0.1, 0, 0.5), 1);
    if (reach) { p.only = 'claw'; p.dry = true; drawBossBody(ctx, 'kingCrab', p); }
  }

  // ── 대왕문어 ── 다리 여럿이 화면 가장자리에서 솟아 싸움터를 감싼다
  const pts = new Array(30).fill(0);
  function limb(n, w0, w1, skin, suck, inkW = 2.6, tone = null) {
    pts.length = n * 2;
    sbWithSkin(skin, () => sbTentacle(ctx, pts, w0, w1, { suck, ink: inkW, ...(tone || null) }));
  }
  // 물에서 솟은 다리. up = 솟은 정도, fall = a 쪽으로 쓰러진 정도, back = 뒤로 젖힌 정도
  function standing(x, y, w, tall, len, a, up, fall, seed, skin, back = 0) {
    if (up <= 0.02) return;
    const n = 14;
    const lie = Math.sin((fall * Math.PI) / 2);
    const rise = Math.cos((fall * Math.PI) / 2);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const sway = Math.sin(clock * 2.6 + seed * 2 + u * 3.4) * 16 * u * rise;
      const curl = Math.max(0, u - 0.6) * 120 * rise;
      pts[i * 2] = x + Math.cos(a) * (len * u * lie - tall * back * u * u * up * rise) + sway + curl * (Math.cos(a) >= 0 ? 1 : -1) * 0.8;
      pts[i * 2 + 1] = y + Math.sin(a) * len * u * lie - tall * u * up * rise + curl * curl * 0.006;
    }
    limb(n, w, 2.6, skin, Math.cos(a) < 0 ? 1 : -1);
    const f = w * 1.7;
    for (let i = 0; i < 4; i++) ctx.drawImage(vqFoam(i + Math.floor(seed)), x + (i - 1.5) * f * 0.62 - f * 0.6, y - f * 0.3 + Math.sin(clock * 4 + i) * 2, f * 1.2, f * 0.9);
  }
  // 물 위에 누운 다리(들이받을 수 있으면 금빛)
  function lying(arm, k, skin) {
    const n = 15;
    const cx = Math.cos(arm.a);
    const cy = Math.sin(arm.a);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const r = arm.len * u * k;
      const wag = Math.sin(u * 5.2 - clock * 5 + arm.seed) * 7 * u;
      pts[i * 2] = arm.x + cx * r - cy * wag;
      pts[i * 2 + 1] = arm.y + cy * r + cx * wag - Math.sin(u * Math.PI) * 26 * (1 - k);
    }
    limb(n, arm.half * 1.02, arm.half * 0.34, skin, 1, 3);
  }
  function paintOcto(e, t) {
    const v = visOf(e);
    const p = basePose(e, e.look);
    const cue = stage ? stage.cue(e) : null;
    const st = e.state;
    if (cue) takeCue(p, cue, VK_DIP.kingOcto);
    else if (st === 'enter') {
      const k = easeOutCubic(clamp(1.15 - (e.timer || 0) / (e.timerMax || 1.2), 0, 1));
      if (!(stage && stage.hasLanded(e))) p.sink = lerp(1, VK_DIP.kingOcto, k);
      p.mode = 'raise';
      p.k = 1 - k * 0.7;
    } else if (st === 'slap' || st === 'hold') {
      const k = st === 'slap' ? clamp(1 - e.timer / (e.timerMax || 1), 0, 1) : 1;
      p.mode = 'raise';
      p.k = st === 'slap' ? easeOutCubic(k) : clamp(e.timer / 0.5, 0, 1) * 0.4;
      p.open = 1;
      p.heat = 1 + 0.6 * k;
      p.sy = 1 + 0.06 * k * (st === 'slap' ? 1 : 0);
    } else if (st === 'rise') {
      p.mode = 'plunge';
      p.k = clamp((e.timerMax - e.timer) / 0.35, 0, 1) * clamp(e.timer / 0.3, 0, 1);
      p.crouch = 8 * p.k;
      p.heat = 1.4;
      p.open = 1;
    } else if (st === 'ink' && e.sp) {
      const kick = clamp(1 - e.sp.t / 0.35, 0, 1);
      p.sx = 1 - 0.1 * kick;
      p.sy = 1 + 0.18 * kick;
      p.open = 1;
      p.heat = 1.3;
    } else if (st === 'sink' || st === 'sink2') p.sink = lerp(VK_DIP.kingOcto, 1, easeInCubic(clamp(1 - e.timer / (e.timerMax || 1), 0, 1)));
    else if (st === 'under') p.sink = 1;
    else if (st === 'rise2') p.sink = lerp(1, VK_DIP.kingOcto, easeOutCubic(clamp(1 - e.timer / (e.timerMax || 1), 0, 1)));
    else if (st === 'whirl' && e.sp) {
      const on = clamp(1 - (e.timer - (e.timerMax - 0.35)) / 0.35, 0, 1);
      p.sink = lerp(1, VK_DIP.kingOcto, easeOutCubic(on));
      p.mode = 'whirl';
      p.k = on;
      p.roll = e.sp.dir * clock * 4;
      p.open = 1;
      p.sx = 1 + 0.03 * Math.sin(clock * 14);
      p.heat = 1.4 + 0.2 * Math.sin(clock * 12);
    } else if (st === 'broken') { p.mode = 'raise'; p.k = 0.35; }
    if (e.stun > 0 && st === 'walk') { p.x += Math.sin(clock * 60) * 2.4; p.crouch = 12; p.eyes = 0.4; }
    hurtPose(e, p);
    v.sink = p.sink;
    if (p.sink > 0.985) return;
    const tight = p.s * (p.sink > 0.8 ? 0.6 : 1);
    pool(p.x, p.y, VK_SEA.kingOcto[0] * tight, VK_SEA.kingOcto[1] * tight);
    drawBossBody(ctx, 'kingOcto', p);
    surf(p.x, p.y, VK_SEA.kingOcto[0] * tight, VK_SEA.kingOcto[1] * tight, 1 + clamp(p.sink - 0.1, 0, 0.5), 1);
  }

  // ── 이무기 ──
  const away = boss => boss.state === 'passAim' || boss.state === 'pass' || boss.state === 'wrap' || (boss.state === 'sink' && boss.timer <= 0.02);
  function paintImugi(e, t, player) {
    const v = visOf(e);
    const p = basePose(e, e.look);
    const cue = stage ? stage.cue(e) : null;
    const st = e.state;
    p.go = 0.3;
    p.aim = player ? clamp((player.x - e.x) / 260, -1, 1) : 0;
    if (cue) { takeCue(p, cue, VK_DIP.imugi); p.aim = 0; } else if (st === 'enter') {
      const k = easeOutCubic(clamp(1.1 - e.timer / (e.timerMax || 1), 0, 1));
      p.sink = stage && stage.hasLanded(e) ? VK_DIP.imugi : lerp(1, VK_DIP.imugi, k);
      p.mode = 'rear';
      p.k = 1;
    } else if (st === 'sink') p.sink = lerp(VK_DIP.imugi, 1, easeInCubic(clamp(1 - e.timer / (e.timerMax || 1), 0, 1)));
    else if (away(e)) p.sink = 1;
    else if (st === 'spit') {
      const k = clamp(1 - e.timer / (e.timerMax || 1), 0, 1);
      const shot = e.left < e.spits ? clamp(1 - k * 3.4, 0, 1) : 0;
      p.mode = shot > 0 ? 'strike' : 'rear';
      p.k = shot > 0 ? shot : easeOutCubic(k);
      p.open = shot > 0 || k > 0.5 ? 1 : 0;
      p.heat = 1 + 0.6 * k;
    } else if (st === 'stun') {
      p.mode = 'low';
      p.k = clamp((e.timerMax - e.timer) / 0.3, 0, 1) * clamp(e.timer / 0.35, 0, 1);
      if (v.up < 0.36) p.sink = lerp(1, VK_DIP.imugi, easeOutCubic(v.up / 0.36));
      p.eyes = 0.3;
      p.heat = 1.2 + 0.3 * Math.sin(clock * 10);
    } else if (st === 'thunder' || st === 'spoutCall' || st === 'beams') {
      p.mode = 'rear';
      p.k = easeOutCubic(clamp((e.sp ? e.sp.t : 1) / 0.5, 0, 1));
      p.open = st === 'beams' ? 0 : 1;
      p.heat = 1.6 + 0.4 * Math.sin(clock * 16);
      p.x += Math.sin(clock * 44) * 1.6;
    } else if (st === 'broken') { p.mode = 'low'; p.k = 0.45 + 0.1 * Math.sin(clock * 2); }
    hurtPose(e, p);
    v.sink = p.sink;
    if (p.sink > 0.985) return;
    const tight = p.s * (p.sink > 0.8 ? 0.6 : 1);
    pool(p.x, p.y, VK_SEA.imugi[0] * tight, VK_SEA.imugi[1] * tight);
    drawBossBody(ctx, 'imugi', p);
    surf(p.x, p.y, VK_SEA.imugi[0] * tight, VK_SEA.imugi[1] * tight, 1 + clamp(p.sink - 0.1, 0, 0.5), 1);
  }
  // 물 위로 굽이치는 등: 활 모양으로 솟았다 잠기는 몸 한 토막
  function hump(x, y, r, dir, skin, white, slide) {
    const m = 9;
    const spot = (i, o) => {
      const u = (i + 0.5 + slide) / m;
      o.hide = u > 1.02 || i >= m;
      const a = Math.PI * (1 - clamp(u, 0, 1));
      o.x = Math.cos(a) * r * dir;
      o.y = -Math.sin(a) * r * 0.92;
      o.a = Math.atan2(-Math.cos(a) * -0.92, Math.sin(a) * dir) + (dir < 0 ? 0 : 0);
      o.a = Math.atan2(Math.cos(a) * 0.92, Math.sin(a) * dir);
      o.s = 0.96;
    };
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(-r * 2, -r * 2.4, r * 4, r * 2.4 + 4);
    ctx.clip();
    sbWithSkin(skin, () => sbSnake(ctx, m + 1, spot, null, white));
    ctx.restore();
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      const q = 24 + 4 * Math.sin(clock * 4 + i + side);
      ctx.drawImage(vqFoam(i + (side > 0 ? 1 : 0)), x + side * r + (i - 1) * 22 - q, y - q * 0.7 + 3, q * 2, q * 1.4);
    }
  }

  // 부서진 보스: 하얗게 번쩍이고, 기울며 물에 잠긴다
  function paintFall(f) {
    const k = clamp(f.t / VK_FALL, 0, 1);
    const s = VOYAGE_BOSS[f.kind].size;
    const p = baPose({ x: f.x + Math.sin(clock * 60) * 5 * (1 - k), y: f.y, s, time: clock, skin: f.look, phase2: true, mode: f.kind === 'imugi' ? 'low' : f.kind === 'kingOcto' ? 'raise' : 'still', k: f.kind === 'kingOcto' ? 0.8 : 0.5, open: 1, eyes: 0, heat: 1.6 * (1 - k),
      sea: VK_SEA[f.kind], sink: lerp(0.14, 1, easeInCubic(k) * 0.55 + k * 0.45), lean: f.side * 0.42 * easeOutCubic(clamp(k * 1.5, 0, 1)), white: Math.max(0, 0.95 - f.t * 3.2), shadow: 0, walk: clock, go: 0 });
    if (f.kind === 'kingCrab') p.claw = { x: 132, y: -52 + 40 * k, a: 1.1, open: 0.7, back: false, s: 1.16 };
    if (p.sink > 0.985) return;
    const [rx, ry] = VK_SEA[f.kind];
    const tight = s * (1 - 0.4 * k);
    pool(p.x, p.y, rx * tight, ry * tight);
    if (f.kind === 'kingCrab') wreckOnBack(true, p);
    drawBossBody(ctx, f.kind, p);
    surf(p.x, p.y, rx * tight, ry * tight, 1.6, 1);
  }

  // ── 긴 몸(가로지르기 · 에워싸기) ──
  const snakeHead = { x: 0, y: 0, a: 0, s: 1, time: 0 };
  function passSnake(boss) {
    const { lane } = boss;
    if (!lane || boss.state !== 'pass') return null;
    const n = Math.ceil(lane.tail / SB_SEG) + 2;
    const wave = i => Math.sin(i * 0.5 - clock * 10) * 7;
    snakeHead.x = Math.min(lane.pos, lane.len + 60) - 14;
    snakeHead.y = wave(0) * 0.6;
    snakeHead.a = Math.cos(-clock * 10) * 0.07;
    snakeHead.s = clamp((lane.len + 60 - lane.pos) / 70, 0.3, 1);
    snakeHead.time = clock * 2;
    return {
      n,
      spot(i, o) {
        const at = lane.pos - 14 - (i + 0.5) * SB_SEG;
        o.x = at;
        o.y = wave(i + 1);
        o.a = -Math.cos(i * 0.5 + 0.5 - clock * 10) * 0.13;
        o.s = (i > n - 9 ? 1 - (i - n + 9) * 0.075 : 1) * clamp(Math.min(at + 40, lane.len + 50 - at) / 60, 0, 1);
        o.hide = o.s < 0.1;
      },
      head: lane.pos > lane.len + 50 ? null : snakeHead,
    };
  }
  function wrapSnake(boss, t) {
    const ring = boss.sp && boss.sp.ring;
    if (!ring || boss.state !== 'wrap') return null;
    const dir = Math.sign(ring.turn || 1);
    const from = ring.gaps[0] - dir * ring.gap;
    const room = TAU - ring.gap * 2;
    const wide = clamp(ring.r / 200, 0.74, 1.25);
    const step = (SB_SEG * wide) / ring.r;
    const n = Math.max(6, Math.floor((room - 0.3) / step));
    const shown = ring.on ? 1 : easeOutCubic(clamp((t - ring.at) / 0.8, 0, 1));
    snakeHead.x = Math.cos(from - dir * 0.02) * ring.r;
    snakeHead.y = Math.sin(from - dir * 0.02) * ring.r;
    snakeHead.a = from + (dir * Math.PI) / 2;
    snakeHead.s = wide;
    snakeHead.time = clock * 2;
    return {
      n,
      shown,
      spot(i, o) {
        const a = from - dir * (i + 0.6) * step;
        const r = ring.r + Math.sin(i * 0.6 + clock * 6) * 3;
        o.x = Math.cos(a) * r;
        o.y = Math.sin(a) * r;
        o.a = a + (dir * Math.PI) / 2;
        o.s = wide * (i > n - 8 ? 1 - (i - n + 8) * 0.09 : 1);
        o.hide = false;
      },
      head: snakeHead,
    };
  }
  const longBody = (boss, t) => (boss && boss.kind === 'imugi' ? passSnake(boss) || wrapSnake(boss, t) : null);
  function onLane(boss, draw) {
    ctx.save();
    if (boss.state === 'pass') {
      ctx.translate(boss.lane.x, boss.lane.y);
      ctx.rotate(boss.lane.a);
      ctx.scale(boss.lane.half / 46, boss.lane.half / 46);
    } else ctx.translate(boss.sp.ring.x, boss.sp.ring.y);
    draw();
    ctx.restore();
  }

  // ───────────────────────── 인물 아래 ─────────────────────────
  function drawUnder(state) {
    const boss = bossOf(state);
    if (!boss) return;
    const skin = boss.look || 0;
    if (boss.state === 'whirl' || boss.state === 'under') {
      const k = boss.state === 'under' ? clamp(1 - boss.timer / (boss.timerMax || 1), 0, 1) * 0.7 : clamp(boss.timer / 0.5, 0, 1);
      drawSeaWhirl(ctx, boss.x, boss.y, boss.state === 'under' ? 190 : 330, clock * 1.6, 0.85 * k);
    }
    if (state.moves) for (const lane of state.moves.lanes) if (lane.kind === 'armWhirl') {
      const grow = lane.on ? 1 : 0.18 + 0.3 * clamp((state.t - lane.at) / (lane.go - lane.at), 0, 1);
      const out = grow * clamp((lane.end - state.t) / 0.35, 0, 1);
      const dir = Math.sign(lane.spin);
      for (let i = 0; i < 13; i++) {
        const u = i / 12;
        const r = 18 + (lane.len - 18) * out * u;
        const lag = -dir * 0.03 * Math.sin(u * 6 - clock * 7) * u - dir * 0.05 * u * u;
        pts[i * 2] = lane.x + Math.cos(lane.a + lag) * r;
        pts[i * 2 + 1] = lane.y - 4 + Math.sin(lane.a + lag) * r;
      }
      limb(13, lane.half * 1.05, lane.half * 0.46, skin, dir, 2.6);
    }
    const body = longBody(boss, state.t);
    if (!body) return;
    const all = body.shown === undefined ? body.n : Math.ceil(body.n * body.shown);
    const white = boss.flash > 0 ? Math.min(0.14, boss.flash * 1.6) : 0;
    ctx.globalAlpha = 0.4;
    ctx.globalAlpha = 1;
    onLane(boss, () => sbWithSkin(skin, () => sbSnake(ctx, body.n, (i, o) => { body.spot(i, o); if (i > all) o.hide = true; }, all > 1 ? body.head : null, white)));
  }

  // ───────────────────────── 깊이 정렬 ─────────────────────────
  // 화면 가장자리의 다리: 싸움터를 감싸 보이게 하는 배경(닿지 않는 자리에만 둔다)
  const VK_WALL = Object.freeze([[-272, -40, 250, 17], [274, 10, 230, 16], [-280, 170, 200, 14], [282, 230, 190, 14]]);
  function collect(push, state) {
    if (fall) push(fall.y, { fall });
    for (const pop of pops) push(pop.y, { pop });
    for (const cut of cuts) push(cut.y, { cut });
    const boss = bossOf(state);
    if (!boss) return;
    if (boss.kind === 'kingOcto') {
      const v = visOf(boss);
      const up = clamp((1 - v.sink) * 1.4, 0, 1);
      if (up > 0.05 && boss.state !== 'enter') VK_WALL.forEach(([dx, dy, tall, w], i) => push(state.voyage.cam.y + dy, { wall: true, x: state.voyage.cam.x + dx, y: state.voyage.cam.y + dy, tall, w, up, seed: i * 2.3, skin: boss.look || 0 }));
      for (const arm of boss.arms) push(arm.y + Math.sin(arm.a) * arm.len * 0.5 + (state.t < arm.go ? 30 : -6), { arm });
    }
    if (boss.kind === 'imugi' && !away(boss) && !stage.cue(boss)) {
      const v = visOf(boss);
      if (v.sink < 0.5) for (const [dx, dy, r, dir] of [[-178, -26, 62, 1], [182, -34, 66, 1], [-272, 6, 46, 1], [276, 2, 50, 1]]) push(boss.y + dy, { hump: true, x: boss.x + dx, y: boss.y + dy, r: r * (1 - v.sink), dir, skin: boss.look || 0, white: boss.flash > 0 ? 0.1 : 0 });
    }
  }
  function drawItem(ref, state) {
    if (ref.fall) return paintFall(ref.fall);
    if (ref.wall) return standing(ref.x, ref.y, ref.w, ref.tall, 0, ref.x < camera.x ? 0 : Math.PI, ref.up, 0, ref.seed, ref.skin, 0.1);
    if (ref.hump) return hump(ref.x, ref.y, ref.r, ref.dir, ref.skin, ref.white, (clock * 1.5) % 1);
    if (ref.pop) {
      const { pop } = ref;
      const up = pop.t < 0.09 ? pop.t / 0.09 : 1 - easeInCubic(clamp((pop.t - 0.3) / 0.3, 0, 1));
      return standing(pop.x, pop.y, 16, 150, 0, pop.seed % 2 > 1 ? Math.PI : 0, up, 0, pop.seed, bossOf(state) ? bossOf(state).look || 0 : 0);
    }
    if (ref.cut) {
      // 잘려 나간 다리: 튀어 올랐다가 물에 잠긴다
      const { cut } = ref;
      const k = cut.t / 1.1;
      ctx.save();
      ctx.translate(cut.x + Math.cos(cut.a) * cut.len * 0.62, cut.y + Math.sin(cut.a) * cut.len * 0.62 - Math.sin(Math.min(1, k * 1.8) * Math.PI) * 60);
      ctx.rotate(cut.a + k * 2.4 * (cut.seed % 2 ? 1 : -1));
      ctx.globalAlpha = clamp((1 - k) * 2.4, 0, 1);
      for (let i = 0; i < 10; i++) { const u = i / 9; pts[i * 2] = (u - 0.4) * cut.len * 0.62; pts[i * 2 + 1] = Math.sin(u * 6 + clock * 12) * 12 * u; }
      limb(10, cut.w * 0.8, cut.w * 0.3, cut.skin, 1, 3);
      ctx.restore();
      ctx.globalAlpha = 1;
      return undefined;
    }
    const { arm } = ref;
    const boss = bossOf(state);
    const skin = boss ? boss.look || 0 : 0;
    const { t } = state;
    if (t < arm.go) {
      // 화면 옆에서 솟아 뒤로 젖혔다가, 마지막 0.08초에 내려친다
      const up = easeOutCubic(clamp((t - arm.at) / 0.4, 0, 1));
      const fall = clamp((t - arm.go + 0.09) / 0.09, 0, 1);
      const tense = clamp((t - arm.at) / (arm.go - arm.at), 0, 1);
      standing(arm.x + Math.cos(arm.a) * 26, arm.y, arm.half * 0.98, 300, arm.len, arm.a, up, easeInCubic(fall), arm.seed, skin, 0.16 * tense);
      return undefined;
    }
    const k = clamp((arm.end - t) / 0.28, 0, 1);
    if (arm.cut) lying({ ...arm, len: arm.len * 0.4 }, clamp(1 - (t - arm.cut) / 0.5, 0, 1), skin);
    else if (k > 0.02) lying(arm, easeOutCubic(k), skin);
    return undefined;
  }

  // ───────────────────────── 빛 ─────────────────────────
  function addLights(lighting, state) {
    const boss = bossOf(state);
    for (const bolt of bolts) lighting.add(bolt.x, bolt.y - 40, 240 * (1 - bolt.t / 0.42), 1, '#ffd0c0', 0.3);
    if (!boss) return;
    const s = VOYAGE_BOSS[boss.kind].size;
    const v = visOf(boss);
    if (!(stage && stage.cue(boss)) && v.sink < 0.8) {
      const gold = boss.state === 'broken';
      lighting.add(boss.x, boss.y - 100 * s, (gold ? 330 : 250) + 20 * Math.sin(clock * 3), 0.9, gold ? '#ffc542' : boss.phase2 ? '#ff7a3a' : '#ffa060', gold ? 0.3 : 0.12);
    }
    for (const part of boss.part || []) if (!part.dead) lighting.add(part.x, part.y - 8, 130, 0.95, '#ffc542', 0.3);
    if (boss.ramOpen > state.t) lighting.add(boss.x, boss.y - 30, 200, 0.95, '#ffc542', 0.3);
    if (boss.arms) for (const arm of boss.arms) lighting.add(arm.x + Math.cos(arm.a) * arm.len * 0.4, arm.y + Math.sin(arm.a) * arm.len * 0.4, 190, 0.6);
    const body = longBody(boss, state.t);
    if (!body) return;
    const o = { x: 0, y: 0, a: 0, s: 1, hide: false };
    for (let i = 1; i < body.n; i += 3) {
      body.spot(i, o);
      if (o.hide) continue;
      let { x, y } = o;
      if (boss.state === 'pass') { x = boss.lane.x + boss.lane.dx * o.x; y = boss.lane.y + boss.lane.dy * o.x; } else { x += boss.sp.ring.x; y += boss.sp.ring.y; }
      if (near(x, y, 90)) lighting.add(x, y, 110, 0.6);
    }
  }
  // 들이받을 곳: 금빛 후광과, 위에서 까딱이는 화살촉
  function goldMark(x, y, r, tall) {
    const beat = 0.5 + 0.5 * Math.sin(clock * 9);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.62 + 0.3 * beat;
    const q = r * (1.7 + 0.25 * beat);
    ctx.drawImage(glowSprite('#ffb52e', 128), x - q, y - q * 0.9, q * 2, q * 1.8);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    chevron(x, y - tall - 10 - 9 * beat, 1.25);
  }
  function chevron(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    for (const [grow, color] of [[4, PEN_INK], [0, '#ffd24a']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-15 - grow, -12 - grow);
      ctx.lineTo(0, -3 - grow * 0.6);
      ctx.lineTo(15 + grow, -12 - grow);
      ctx.lineTo(15 + grow, -1 + grow * 0.4);
      ctx.lineTo(0, 13 + grow * 1.4);
      ctx.lineTo(-15 - grow, -1 + grow * 0.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.moveTo(-12, -8);
    ctx.lineTo(0, 0);
    ctx.lineTo(12, -8);
    ctx.lineTo(0, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  function drawGlow(state) {
    const boss = bossOf(state);
    if (!boss) return;
    const v = visOf(boss);
    const s = VOYAGE_BOSS[boss.kind].size;
    if (v.sink < 0.95 && !away(boss)) {
      const p = baPoseFor(boss);
      if (p.only) { // 무쇠집게: 잠긴 몸과 물 위의 집게를 나눠 비춘다
        p.only = 'body';
        p.dry = false;
        drawBossGlow(ctx, boss.kind, p);
        p.only = 'claw';
        p.dry = true;
      }
      drawBossGlow(ctx, boss.kind, p);
    }
    const body = longBody(boss, state.t);
    if (body && body.head) onLane(boss, () => {
      ctx.globalCompositeOperation = 'screen';
      sbSnakeGlow(ctx, body.head, (x, y, r, color, a) => {
        ctx.globalAlpha = a;
        ctx.drawImage(glowSprite(color, 128), x - r, y - r, r * 2, r * 2);
        ctx.globalAlpha = 1;
      });
    });
    ctx.globalCompositeOperation = 'source-over';
    for (const part of boss.part || []) {
      if (part.dead) continue;
      if (part.kind === 'arm' && part.arm) {
        // 누운 다리를 따라 금빛이 흐른다
        const { arm } = part;
        ctx.globalCompositeOperation = 'screen';
        for (let i = 1; i <= 6; i++) {
          const u = i / 6.6;
          const q = 44 + 12 * Math.sin(clock * 9 - i);
          ctx.globalAlpha = 0.5 + 0.25 * Math.sin(clock * 9 - i * 1.1);
          ctx.drawImage(glowSprite('#ffb52e', 128), arm.x + Math.cos(arm.a) * arm.len * u - q, arm.y + Math.sin(arm.a) * arm.len * u - q, q * 2, q * 2);
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        const at = clamp((state.player.x - arm.x) / (Math.cos(arm.a) || 1), arm.len * 0.2, arm.len * 0.86);
        chevron(arm.x + Math.cos(arm.a) * at, arm.y + Math.sin(arm.a) * at - 40 - 8 * Math.sin(clock * 9), 1.2);
      } else goldMark(part.x, part.y - 14, 62, 92);
    }
    if (boss.ramOpen > state.t) goldMark(boss.x + 20, boss.y - 60 * s, 90, 130);
    if (boss.state === 'broken') {
      // 부서진 몸에서 빛줄기가 샌다
      const cx = baPoseFor(boss).x;
      const cy = boss.y + VK_HEART[boss.kind] * s;
      ctx.globalCompositeOperation = 'screen';
      const len = 260 * s;
      const grad = ctx.createRadialGradient(cx, cy, 6, cx, cy, len);
      grad.addColorStop(0, 'rgba(255,240,180,0.95)');
      grad.addColorStop(1, 'rgba(255,150,30,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = clock * 0.5 + (i / 9) * TAU + Math.sin(i * 7.3) * 0.3;
        const w = 0.05 + 0.035 * Math.sin(clock * 6 + i * 2);
        const r = len * (0.6 + 0.4 * Math.sin(clock * 3 + i * 3.1));
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a - w) * r, cy + Math.sin(a - w) * r);
        ctx.lineTo(cx + Math.cos(a + w) * r, cy + Math.sin(a + w) * r);
        ctx.closePath();
      }
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      goldMark(cx, cy + 20, 130, 60);
    }
  }

  // ───────────────────────── 공격 ─────────────────────────
  function drawWorld(state) {
    if (swing) drawSwing();
    if (state.moves) for (const lane of state.moves.lanes) if (lane.kind === 'beam' && lane.on) drawBeamLane(state, lane);
    for (const bolt of bolts) drawBolt(bolt);
  }
  function drawSwing() {
    const k = clamp(swing.t / 0.17, 0, 1);
    const fade = 1 - clamp((swing.t - 0.1) / 0.24, 0, 1);
    const from = swing.a - swing.side * swing.half;
    const to = swing.a + swing.side * swing.half;
    const lead = lerp(from, to, easeOutCubic(k));
    const back = lerp(from, lead, clamp(swing.t / 0.34, 0, 1) * 0.7);
    ctx.save();
    ctx.translate(swing.x, swing.y);
    for (const [r, w, color, a] of [[0.72, 120, '#ff4a40', 0.34], [0.8, 58, '#ff9a80', 0.55], [0.86, 20, '#fff2ea', 0.95]]) {
      ctx.globalAlpha = a * fade;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(0.1, w * fade);
      ctx.beginPath();
      ctx.arc(0, 0, swing.r1 * r, back, lead, swing.side < 0);
      ctx.stroke();
    }
    ctx.restore();
  }
  // 여의주 빛줄기: 켜져 있는 동안 물을 긋고 지나간다
  function drawBeamLane(state, lane) {
    const past = state.t - lane.go;
    const w = lane.half * 2 * Math.min(1, past / 0.08) * clamp((lane.end - state.t) / 0.2, 0, 1) * (1 + 0.08 * Math.sin(clock * 40));
    if (w <= 0) return;
    ctx.save();
    ctx.translate(lane.x, lane.y);
    ctx.rotate(lane.a);
    const from = lane.r0 || 0;
    for (const [share, color] of [[1.8, 'rgba(255,60,40,0.32)'], [1, 'rgba(255,110,60,0.85)'], [0.52, '#ffe6b0'], [0.22, '#ffffff']]) {
      ctx.fillStyle = color;
      ctx.fillRect(from, (-w * share) / 2, lane.len - from, w * share);
    }
    ctx.restore();
    if (Math.random() < 0.6) { const r = 80 + Math.random() * 520; const side = Math.random() < 0.5 ? -1 : 1; water.splash(lane.x + lane.dx * r - lane.dy * lane.half * side, lane.y + lane.dy * r + lane.dx * lane.half * side, 0.7); }
  }
  function drawBolt(bolt) {
    const k = bolt.t / 0.42;
    const flick = k > 0.3 && k < 0.42 ? 0.3 : 1;
    const at = i => bolt.x + (vkHash(bolt.seed + i) - 0.5) * 92 * (1 - i / 9) + 46 * (1 - i / 9);
    const y = i => bolt.y - 640 + (640 * i) / 9;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const [w, color, a] of [[34, '#ff3a30', 0.4], [16, '#ff9a80', 0.95], [7.5, '#ffffff', 1]]) {
      ctx.globalAlpha = a * (1 - k * k) * flick;
      ctx.strokeStyle = color;
      ctx.lineWidth = w * (1 - 0.55 * k);
      ctx.beginPath();
      ctx.moveTo(at(0), y(0));
      for (let i = 1; i < 9; i++) ctx.lineTo(at(i), y(i));
      ctx.lineTo(bolt.x, bolt.y);
      ctx.stroke();
      if (w > 30) continue;
      ctx.lineWidth = w * 0.42 * (1 - 0.55 * k);
      ctx.beginPath();
      for (const [i, side] of [[3, 1], [5, -1], [7, 1]]) {
        ctx.moveTo(at(i), y(i));
        ctx.lineTo(at(i) + side * (34 + 20 * vkHash(bolt.seed + i * 3)), y(i) + 46);
        ctx.lineTo(at(i) + side * (48 + 40 * vkHash(bolt.seed + i * 5)), y(i) + 104);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 1 - k;
    const r = 96 * (0.7 + 0.5 * k);
    ctx.drawImage(glowSprite('#ffb09a', 128), bolt.x - r, bolt.y - r * 0.7, r * 2, r * 1.4);
    ctx.restore();
  }
  // 먹물: 화면에 튄 얼룩이 흘러내린다. 가운데는 비워 두고, 빨간 예고는 이 위에 그려진다
  function drawInk() {
    if (ink <= 0) return;
    const past = inkMax - ink;
    const splat = easeOutCubic(clamp(past / 0.18, 0, 1));
    const w = camera.viewW;
    const h = camera.viewH;
    const spots = VK_INK_SPOTS.map((a, i) => [camera.x + Math.cos(a) * w * (0.4 + 0.12 * vkHash(i + 20)), camera.y + Math.sin(a) * h * (0.31 + 0.12 * vkHash(i + 40)) + past * 4, w * (0.15 + 0.08 * vkHash(i + 60)) * splat]);
    ctx.save();
    ctx.globalAlpha = 0.95 * clamp(ink / 1.1, 0, 1);
    ctx.fillStyle = '#120c20';
    ctx.beginPath();
    spots.forEach(([x, y, r], i) => {
      for (let j = 0; j <= 42; j++) {
        const q = (j / 42) * TAU;
        const rr = r * (1 + 0.11 * Math.sin(2 * q + i) + 0.08 * Math.sin(3 * q + i * 2.3) + 0.05 * Math.sin(5 * q + i * 3.7));
        if (j) ctx.lineTo(x + Math.cos(q) * rr, y + Math.sin(q) * rr);
        else ctx.moveTo(x + Math.cos(q) * rr, y + Math.sin(q) * rr);
      }
      for (let j = 0; j < 3; j++) {
        const dx = x + r * (j - 1) * 0.5 + r * 0.12 * vkHash(i * 5 + j);
        const wide = r * (0.055 + 0.045 * vkHash(i * 3 + j));
        const to = y + r * (0.95 + 0.4 * vkHash(i * 7 + j) + past * (0.05 + 0.07 * vkHash(i + j * 9)));
        ctx.moveTo(dx + wide, y);
        ctx.lineTo(dx + wide, to);
        ctx.arc(dx, to, wide * 1.35, 0, Math.PI);
        ctx.lineTo(dx - wide, y);
      }
      for (let j = 0; j < 4; j++) {
        const q = vkHash(i * 7 + j) * TAU;
        const far = r * (1.32 + 0.3 * vkHash(i + j));
        const drop = r * (0.06 + 0.08 * vkHash(i + j * 3));
        ctx.moveTo(x + Math.cos(q) * far + drop, y + Math.sin(q) * far);
        ctx.arc(x + Math.cos(q) * far, y + Math.sin(q) * far, drop, 0, TAU);
      }
    });
    ctx.fill();
    ctx.strokeStyle = 'rgba(168,140,220,0.3)';
    ctx.lineCap = 'round';
    for (const [x, y, r] of spots) {
      ctx.lineWidth = r * 0.075;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.7, Math.PI * 1.08, Math.PI * 1.46);
      ctx.stroke();
    }
    ctx.restore();
  }

  return {
    reset, owns, handle, update, drawUnder, collect, drawItem, addLights, drawGlow, drawWorld, drawInk, chevron,
    drawBoss(e, t, player) { if (e.kind === 'kingCrab') paintCrab(e, t); else if (e.kind === 'kingOcto') paintOcto(e, t); else paintImugi(e, t, player); },
    size: kind => (VOYAGE_BOSS[kind] ? VOYAGE_BOSS[kind].size : 1) * BA_R[kind],
  };
}
