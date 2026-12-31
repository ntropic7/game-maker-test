// v0.38 바다의 보스 셋을 그린다: 난파선을 등에 진 무쇠집게 · 등대를 감는 대왕문어 · 등불을 물러 내리꽂히는 이무기. 규칙은 core/voyageBoss.js, 몸 조각은 shoreBossArt.js.
//   나를 치는 공격의 예고(빨간 모양)는 moveFx.js와 renderer.drawTelegraphs가 그린다. 여기는 몸과, 등대를 치는 몸에 감도는 금빛(세게 때리면 끊긴다)과, 공격의 볼거리.
// 인터페이스(voyageFx.js): reset · owns(kind) · handle(event, state) · update(dt, state) · drawBoss(boss, t, player) · drawUnder(state) · collect(push, state) · drawItem(ref, state)
//   · addLights(lighting, state) · drawGlow(state)(어둠 위) · drawWorld(state)(공격) · drawInk(). 상태는 읽기만 한다.
import { VOYAGE, VOYAGE_BOSS } from '../core/voyageTable.js';
import { TAU, clamp, easeInCubic, easeOutCubic, lerp } from '../core/math.js';
import { addFlash, addTrauma, isOnScreen, punchCamera } from './camera.js';
import { BA_R, baPose, baPoseFor, drawBossBody, drawBossGlow } from './bossArt.js';
import { SB_SEG, sbSnake, sbSnakeGlow, sbTentacle, sbWithSkin } from './shoreBossArt.js';
import { smWreck } from './seaMobArt.js';
import { glowSprite } from './particles.js';
import { PEN_INK } from './pen.js';
import { vxHitState } from './vfxArt.js';
import { drawSeaWhirl } from './voyageSea.js';
import { yardFrame, yardWarm } from './voyageBake.js';
import { vqFlame, vqFoam } from './voyageBits.js';
import { TX_LAMP } from './turtleFx.js';

const VK_DIP = Object.freeze({ kingCrab: 0.16, kingOcto: 0.13, imugi: 0.1 }); // 늘 이만큼은 물에 잠겨 있다
const VK_SEA = Object.freeze({ kingCrab: Object.freeze([126, 38]), kingOcto: Object.freeze([112, 36]), imugi: Object.freeze([128, 40]) }); // 몸이 물에 잠긴 자리(타원의 반폭 · 반높이, 1배)
const VK_SUNK = Object.freeze({ kingCrab: 228, kingOcto: 226, imugi: 292 }); // 다 잠길 때까지 내려가는 만큼(bossArt.baDip)
const VK_HEART = Object.freeze({ kingCrab: -84, kingOcto: -110, imugi: -110 }); // 빛이 새어 나오는 가운데(1배)
const VK_WRECK = Object.freeze({ x: -140, y: -262, w: 280, h: 304 });
const VK_HUG = Object.freeze([34, 70, 52, 86, 22]); // 다리마다 등대를 감는 높이
const VK_REACH = 104; // 물려고 뻗은 머리에서 주둥이까지(1배)
const vkHash = i => { const v = Math.sin(i * 91.7) * 43758.5; return v - Math.floor(v); };
const vkTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
const VK_INK_SPOTS = [-2.75, -2.1, -1.45, -0.85, -0.3, 0.42, 1.02, 2.14, 2.72];

export function createVoyageBossFx({ ctx, camera, particles, stage, water }) {
  let clock = 0;
  let last = 0;
  let vis = new WeakMap(); // 보스 → { claw, up }
  let pops = []; // 발밑에서 솟은 다리 { x, y, t, seed }
  let cuts = []; // 끊겨 날아가는 다리 { x, y, a, len, w, t, seed, skin }
  let slips = []; // 감았던 것을 풀고 물로 돌아가는 다리 { arm, i, t }
  let holds = []; // 지금 등대를 감는 다리(사라진 순간을 알려고 들고 있는다)
  let bolts = [];
  let swing = null;
  let ink = 0;
  let inkMax = 1;
  let cutAt = -9; // 보스의 공격을 끊은 때
  let fall = null; // 부서져 가라앉는 보스 { kind, x, y, t, look, side }
  const { home } = VOYAGE;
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
    slips = [];
    holds = [];
    bolts = [];
    swing = null;
    ink = 0;
    cutAt = -9;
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
      case 'voyBossPart': // 금빛 자리가 생겼다: 이곳을 때리면 끊긴다
        water.ring(x, y, 16, 96, 0.5, '#ffd75e', 9);
        if (event.kind === 'arm') ringOfSplash(x, y, 6, 30, 20, 1.1);
        return true;
      case 'voyGripAim': case 'voyWrapAim':
        addTrauma(camera, 0.24);
        return true;
      case 'voyLungeAim':
        ringOfSplash(x, y, 14, 110, 46, 1.6, 0.008);
        water.ring(x, y, 30, 190, 0.6, '#f2fdfd', 11);
        addTrauma(camera, 0.32);
        return true;
      case 'voyLunge':
        ringOfSplash(x, y, 10, 90, 40, 1.5, 0.004);
        addTrauma(camera, 0.36);
        return true;
      case 'voyBossCut': // 끊었다: 온몸이 젖혀지고, 등대를 감던 다리는 날아간다
        cutAt = clock;
        for (const { arm } of holds) sever(arm, boss ? boss.look || 0 : 0);
        holds = [];
        water.blast(home.x, home.y - 60, 118, 'gold', 0.6);
        water.ring(home.x, home.y - 20, 40, 300, 0.6, '#ffd75e', 18);
        particles.burst(home.x, home.y - 70, 34, { kind: 'spark', color: '#ffe08a', speed: 540, life: 0.6, size: 3.4 });
        ringOfSplash(x, y, 10, 110, 46, 1.6);
        addFlash(camera, 0.24, '#fff0c0');
        addTrauma(camera, 0.7);
        return true;
      case 'voyBossBite': // 등대가 맞았다: 붉게 번쩍이고 부스러기가 튄다
        addTrauma(camera, event.kind === 'imugi' ? 0.8 : 0.26);
        if (event.kind === 'imugi') {
          addFlash(camera, 0.3, '#ff6a4a');
          water.ring(home.x, home.y - 100, 20, 210, 0.5, '#ff8a5a', 16);
        }
        particles.burst(home.x, home.y - (event.kind === 'imugi' ? TX_LAMP : 40), event.kind === 'imugi' ? 34 : 9, { kind: 'spark', color: '#ff9a6a', speed: event.kind === 'imugi' ? 460 : 260, life: 0.5, size: 3 });
        if (event.kind !== 'imugi') particles.burst(home.x, home.y - 30, 5, { kind: 'dust', color: '#d8c8b4', speed: 150, life: 0.6, size: 4 });
        return true;
      case 'voyBossDown':
        smash(event, state.player);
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
  function smash({ x, y, kind, look, last: final }, { x: px, y: py }) {
    const h = VK_HEART[kind] * VOYAGE_BOSS[kind].size;
    fall = { kind, x, y, t: 0, look: look || 0, side: px < x ? 1 : -1 };
    holds = [];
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
    age(slips, 0.42);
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
    // 감았던 다리가 사라졌다: 하나만 끊겼으면 날아가고, 때가 다했으면 스르르 풀린다
    holds = holds.filter(({ arm, i }) => {
      if (boss && boss.arms.includes(arm) && !arm.cut) return true;
      if (arm.cut) sever(arm, boss ? boss.look || 0 : 0);
      else slips.push({ arm, i, t: 0 });
      return false;
    });
    if (!boss || !(dt > 0)) return;
    const v = visOf(boss);
    v.up += dt;
    boss.arms.forEach((arm, i) => { if (arm.hug && !arm.cut && !holds.some(item => item.arm === arm)) holds.push({ arm, i }); });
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
    // 등대를 조이는 동안: 등딱지에서 불꽃과 물이 튄다
    if (boss.state === 'grip' && Math.random() < dt * 22) particles.spawn({ kind: 'spark', x: boss.armX + (Math.random() - 0.5) * 40, y: boss.armY - 8, vx: (Math.random() - 0.5) * 300, vy: -120 - Math.random() * 160, size: 3, life: 0.4, color: '#ffc070', gravity: 420 });
    if (boss.state === 'hug') spray(16, home.x, home.y + 20, 0.7, 170);
    if (boss.state === 'lunge') spray(40, boss.x, boss.y, 1, 70);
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
    p.phase2 = Boolean(e.phase2);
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
  // 공격이 끊긴 순간: 온몸이 떨리며 젖혀진다
  function hurtPose(e, p) {
    const hk = e.flash > 0 ? Math.min(1, e.flash * 10) : 0;
    p.sx *= 1 + hk * 0.02;
    p.sy *= 1 - hk * 0.02;
    p.white = Math.min(0.12, vxHitState(e, clock).white * 0.15);
    const jolt = clamp(1 - (clock - cutAt) / 0.5, 0, 1);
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
    const frame = yardFrame('sea|wreck', VK_WRECK, smWreck, 1.4);
    const { s } = p;
    const deep = (p.sink * VK_SUNK.kingCrab + p.crouch - 92) * s;
    ctx.save();
    if (p.sink > VK_DIP.kingCrab + 0.02) { ctx.beginPath(); ctx.rect(p.x - 460, p.y - 900, 920, 906); ctx.clip(); }
    ctx.translate(p.x + p.sway * s + 4, p.y + deep);
    ctx.rotate(p.lean + 0.05 + Math.sin(clock * 1.3) * 0.02);
    ctx.scale(s * 0.68, s * 0.68);
    ctx.drawImage(frame.canvas, VK_WRECK.x, VK_WRECK.y, VK_WRECK.w, VK_WRECK.h);
    if (burning) for (const [fx, fy, fs] of [[-86, -84, 1.5], [18, -196, 1.3], [66, -44, 1.6]]) ctx.drawImage(vqFlame(Math.floor(clock * 11 + fx) % 6), fx - 22 * fs, fy - 50 * fs, 44 * fs, 60 * fs);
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
    } else if (st === 'gripAim' || st === 'grip') {
      // 등딱지를 움켜쥔다: 벌린 집게가 등대 옆으로 내려와, 마지막 0.14초에 딱 다물린다
      const tx = (e.armX - e.x) / s;
      const ty = (e.armY - e.y) / s - p.sink * VK_SUNK.kingCrab;
      const held = st === 'grip';
      const k = held ? 1 : clamp(1 - e.timer / (e.timerMax || 1), 0, 1);
      const snap = held ? 1 : clamp(1 - e.timer / 0.14, 0, 1);
      clawReach(tx, ty, 72);
      const high = (1 - snap) * (46 - 26 * k);
      const tug = held ? Math.sin(clock * 21) * 2.6 : Math.sin(clock * 40) * 1.6 * k;
      moveClaw(v, clawTo.x + tug, clawTo.y - high, clawTo.a, held ? 0.05 + 0.04 * Math.max(0, Math.sin(clock * 12.6)) : lerp(0.72, 0.1, snap), false, snap > 0 ? 0 : 9);
      p.heat = 1.2 + 0.5 * k;
      p.open = held ? 1 : 0.4;
      p.crouch = held ? 6 + 3 * Math.sin(clock * 12.6) : 4 * k;
      p.lean = e.gripSide * 0.05;
      if (held) p.x += Math.sin(clock * 42) * 1.4;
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
      const wide = st === 'reel';
      moveClaw(v, wide ? 128 : 108 + wave * 5, wide ? -40 : -84 - wave * 6, wide ? 0.9 : -0.08 + wave * 0.07, 0.16 + 0.14 * Math.max(0, Math.sin(clock * 4.2)) + p.open * 0.3, false, 9);
    }
    if (e.stun > 0 && st === 'walk') { p.x += Math.sin(clock * 60) * 2.6; p.crouch += 8; p.eyes = 0.45; }
    if (e.frozenUntil > t) { p.go = 0; p.sway = 0; }
    p.claw = v.claw;
    hurtPose(e, p);
    v.sink = p.sink;
    const tight = s * (p.sink > 0.8 ? 0.62 : 1);
    pool(p.x, p.y, VK_SEA.kingCrab[0] * tight, VK_SEA.kingCrab[1] * tight);
    wreckOnBack(e.phase2, p);
    // 몸은 물에 잠기고, 뻗은 집게는 물 위로 나온다
    const reach = p.sink < 0.5;
    p.only = reach ? 'body' : null;
    drawBossBody(ctx, 'kingCrab', p);
    surf(p.x, p.y, VK_SEA.kingCrab[0] * tight, VK_SEA.kingCrab[1] * tight, 1 + clamp(p.sink - 0.1, 0, 0.5), 1);
    if (!reach) return;
    p.only = 'claw';
    p.dry = true;
    const hurt = e.part[0] && e.part[0].flash > 0 ? 0.5 : 0; // 움켜쥔 집게가 맞으면 하얗게 번쩍인다
    const was = p.white;
    p.white = Math.max(was, hurt);
    drawBossBody(ctx, 'kingCrab', p);
    p.white = was;
  }

  // ── 대왕문어 ── 다리 여럿이 화면 가장자리에서 솟아 싸움터를 감싼다
  const pts = new Array(30).fill(0);
  const snakeHead = { x: 0, y: 0, a: 0, s: 1, time: 0 };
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
  // 등대를 감는 다리: 등딱지 옆 물에서 솟아, 등대로 넘어와 탑을 한 바퀴 감는다. grow = 자란 만큼(0~1.02)
  //   part 0 = 탑에 닿는 데까지 · 1 = 탑 앞을 감는 데부터(등대 뒤에서 오는 다리는 둘로 나눠 깊이를 맞춘다)
  const HUG_N = 26;
  const HUG_TOUCH = 15; // 탑 옆구리에 닿는 점
  const hug = { xs: new Array(HUG_N).fill(0), ys: new Array(HUG_N).fill(0) };
  function hugPath(arm, i) {
    const side = Math.cos(arm.a) >= 0 ? 1 : -1;
    const h = VK_HUG[i % VK_HUG.length];
    const squeeze = 1.6 * Math.sin(clock * 7.9 + i * 1.7);
    const rt = lerp(24, 15, clamp(h / 99, 0, 1)) + 8 - squeeze;
    const tx = home.x + side * rt;
    const ty = home.y - h;
    const wave = Math.sin(clock * 2.4 + arm.seed * 2.1) * 7;
    const mx = lerp(arm.x, tx, 0.42) + Math.cos(arm.a) * 26;
    const my = Math.min(arm.y, ty) - 58 + wave;
    for (let j = 0; j < HUG_N; j++) {
      if (j <= HUG_TOUCH) {
        const u = j / HUG_TOUCH;
        const v = 1 - u;
        hug.xs[j] = v * v * arm.x + 2 * v * u * mx + u * u * tx;
        hug.ys[j] = v * v * arm.y + 2 * v * u * my + u * u * ty;
      } else { // 탑 앞을 지나 반대쪽으로 나가 끝이 말린다
        const u = (j - HUG_TOUCH) / (HUG_N - 1 - HUG_TOUCH);
        const phi = u * 1.34 * Math.PI;
        const out = u > 0.74 ? (u - 0.74) * 54 : 0;
        hug.xs[j] = home.x + side * (rt + out) * Math.cos(phi);
        hug.ys[j] = ty + 13 * Math.sin(Math.min(phi, Math.PI)) - Math.max(0, phi - Math.PI) * 22 - out * 0.5 + u * 5;
      }
    }
  }
  function hugArm(arm, i, grow, skin, white, part) {
    hugPath(arm, i);
    const w0 = 15;
    const w1 = 3.4;
    const last = Math.min(HUG_N - 1, grow * (HUG_N - 1));
    const from = part === 1 ? HUG_TOUCH - 1 : 0;
    const to = part === 0 ? Math.min(last, HUG_TOUCH + 0.6) : last;
    if (to - from < 1.2) return;
    const n = Math.max(4, Math.ceil(to - from) + 1);
    const wide = j => lerp(w0, w1, (j / Math.max(1, last)) ** 0.9) * clamp(0.5 + grow, 0, 1);
    for (let j = 0; j < n; j++) {
      const at = from + ((to - from) * j) / (n - 1);
      const a = Math.min(HUG_N - 2, Math.floor(at));
      const f = at - a;
      pts[j * 2] = lerp(hug.xs[a], hug.xs[a + 1], f);
      pts[j * 2 + 1] = lerp(hug.ys[a], hug.ys[a + 1], f);
    }
    limb(n, wide(from), wide(to), skin, Math.cos(arm.a) < 0 ? 1 : -1, 2.6, white ? { body: '#ffe6c8', lite: '#ffffff' } : null);
    if (part === 1) return;
    const f = 25;
    for (let j = 0; j < 4; j++) ctx.drawImage(vqFoam(j + i), arm.x + (j - 1.5) * f * 0.62 - f * 0.6, arm.y - f * 0.3 + Math.sin(clock * 4 + j) * 2, f * 1.2, f * 0.9);
  }
  // 다리가 자란 만큼: 예고 동안 등대로 뻗어 오고, 마지막 0.16초에 휘감는다
  const hugGrow = (arm, t) => {
    const k = clamp((t - arm.at) / (arm.go - arm.at), 0, 1);
    return lerp(0.12, 0.6, easeOutCubic(k)) + 0.4 * easeInCubic(clamp((t - arm.go + 0.16) / 0.16, 0, 1));
  };
  const hugBehind = arm => arm.y < home.y;
  // 끊긴 다리가 튕겨 나간다
  function sever(arm, skin) {
    cuts.push({ x: arm.x, y: arm.y - 30, a: arm.a, len: 150, w: 15, t: 0, seed: arm.seed, skin });
    ringOfSplash(arm.x, arm.y, 7, 34, 22, 1.3, 0.004);
    particles.burst(arm.x, arm.y - 30, 14, { kind: 'spark', color: '#ffe08a', speed: 380, life: 0.45, size: 3 });
  }
  // 물 위에 누운 다리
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
    } else if (st === 'hugAim' || st === 'hug') {
      const k = st === 'hug' ? 1 : clamp(1 - e.timer / (e.timerMax || 1), 0, 1);
      p.mode = 'raise';
      p.k = 0.3 + 0.35 * easeOutCubic(k) + (st === 'hug' ? 0.06 * Math.sin(clock * 7.9) : 0);
      p.open = 1;
      p.heat = 1.2 + 0.4 * k;
      p.sy = 1 + 0.02 * Math.sin(clock * 7.9);
      p.crouch = 10 * k;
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
    } else if (st === 'sink') p.sink = lerp(VK_DIP.kingOcto, 1, easeInCubic(clamp(1 - e.timer / (e.timerMax || 1), 0, 1)));
    else if (st === 'under' || st === 'whirl') p.sink = 1; // 거북 밑에 있다: 다리만 보인다
    else if (st === 'rise2') p.sink = lerp(1, VK_DIP.kingOcto, easeOutCubic(clamp(1 - e.timer / (e.timerMax || 1), 0, 1)));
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
  const away = boss => boss.state === 'passAim' || boss.state === 'pass' || boss.state === 'coil' || (boss.state === 'sink' && boss.timer <= 0.02);
  // 등불을 물러 뻗은 만큼(0 = 치켜든 고개, 1 = 등실). 몸은 솟은 자리에 있고 목만 뻗는다
  const lungeOf = e => {
    if (e.state === 'lunge') return clamp(1 - e.timer / (e.timerMax || 0.42), 0, 1) ** 2;
    if (e.state === 'lungeBack') return 1 - easeOutCubic(clamp((1 - e.timer / (e.timerMax || 0.7)) / 0.66, 0, 1));
    return 0;
  };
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
    else if (st === 'lungeAim' || st === 'lunge' || st === 'lungeBack') {
      // 물 위로 고개만 높이 치켜들고 등대를 노려본다. 달려드는 동안은 똬리만 남고 목은 paintLunge가 그린다
      const k = st === 'lungeAim' ? clamp(1 - e.timer / (e.timerMax || 1), 0, 1) : 1;
      const reach = lungeOf(e);
      if (st !== 'lungeAim') { p.x = e.fromX; p.y = e.fromY; }
      p.sink = lerp(1, 0.32, easeOutCubic(clamp(k * 3.4, 0, 1)));
      p.mode = 'rear';
      p.k = easeOutCubic(k);
      p.aim = home.x > p.x ? 1 : -1;
      p.open = k > 0.4 ? 1 : 0;
      p.heat = 1.3 + 0.6 * k;
      p.lean = -p.aim * 0.16 * k;
      if (st === 'lungeAim') p.x += Math.sin(clock * 46) * 2.2 * k;
      p.only = reach > 0.02 ? 'coil' : null;
    } else if (st === 'spit') {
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
    }
    hurtPose(e, p);
    v.sink = p.sink;
    if (p.sink > 0.985) return;
    const tight = p.s * (p.sink > 0.8 ? 0.6 : 1);
    pool(p.x, p.y, VK_SEA.imugi[0] * tight, VK_SEA.imugi[1] * tight);
    drawBossBody(ctx, 'imugi', p);
    surf(p.x, p.y, VK_SEA.imugi[0] * tight, VK_SEA.imugi[1] * tight, 1 + clamp(p.sink - 0.1, 0, 0.5), 1);
  }
  // 등불로 뻗은 목과 머리: 솟은 자리에서 활처럼 휘어 등실을 문다
  const LUNGE_N = 24;
  const neck = { xs: new Array(LUNGE_N).fill(0), ys: new Array(LUNGE_N).fill(0), at: new Array(LUNGE_N).fill(0) };
  function lungePath(e, reach) {
    const s = VOYAGE_BOSS.imugi.size * 0.72;
    const x0 = e.fromX;
    const y0 = e.fromY - 26;
    const side = home.x > x0 ? 1 : -1;
    // 주둥이가 닿을 곳에서 머리 길이만큼 물러난 자리
    const ex = home.x - side * VK_REACH * s * 0.9;
    const ey = home.y - TX_LAMP - VK_REACH * s * 0.34;
    const hx = lerp(x0 + side * 16, ex, reach);
    const hy = lerp(y0 - 190, ey, reach);
    const cx = lerp(x0, hx, 0.34);
    const cy = Math.min(y0, hy) - 96 * (1 - 0.3 * reach);
    let long = 0;
    for (let i = 0; i < LUNGE_N; i++) {
      const u = i / (LUNGE_N - 1);
      const v = 1 - u;
      neck.xs[i] = v * v * x0 + 2 * v * u * cx + u * u * hx;
      neck.ys[i] = v * v * y0 + 2 * v * u * cy + u * u * hy;
      long += i ? Math.hypot(neck.xs[i] - neck.xs[i - 1], neck.ys[i] - neck.ys[i - 1]) : 0;
      neck.at[i] = long;
    }
    return { s, long, a: Math.atan2(hy - cy, hx - cx) };
  }
  // 목 위의 한 점(밑동에서 d만큼)
  function neckAt(d, o) {
    let i = 1;
    while (i < LUNGE_N - 1 && neck.at[i] < d) i += 1;
    const gap = neck.at[i] - neck.at[i - 1] || 1;
    const f = clamp((d - neck.at[i - 1]) / gap, 0, 1);
    o.x = lerp(neck.xs[i - 1], neck.xs[i], f);
    o.y = lerp(neck.ys[i - 1], neck.ys[i], f);
    o.a = Math.atan2(neck.ys[i] - neck.ys[i - 1], neck.xs[i] - neck.xs[i - 1]);
  }
  function paintLunge(e) {
    const reach = lungeOf(e);
    if (reach <= 0.02) return;
    const { s, long, a } = lungePath(e, reach);
    const n = Math.max(2, Math.floor(long / (SB_SEG * s)));
    snakeHead.x = neck.xs[LUNGE_N - 1];
    snakeHead.y = neck.ys[LUNGE_N - 1];
    snakeHead.a = a + Math.sin(clock * 40) * 0.03;
    snakeHead.s = s * 1.12;
    snakeHead.time = clock * 2;
    const white = e.flash > 0 ? Math.min(0.14, e.flash * 1.6) : 0;
    sbWithSkin(e.look || 0, () => sbSnake(ctx, n + 1, (i, o) => { neckAt(Math.max(0, long - (i + 0.5) * SB_SEG * s), o); o.s = s; o.hide = i >= n; }, snakeHead, white));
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
    if (!ring || boss.state !== 'coil') return null;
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
    if (boss.state === 'whirl' || boss.state === 'under') { // 거북 밑에서 물이 휘돈다
      const k = boss.state === 'under' ? clamp(1 - boss.timer / (boss.timerMax || 1), 0, 1) * 0.7 : clamp(boss.timer / 0.5, 0, 1);
      drawSeaWhirl(ctx, boss.x, boss.y, boss.state === 'under' ? 210 : 320, clock * 1.6, 0.85 * k);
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
    onLane(boss, () => sbWithSkin(skin, () => sbSnake(ctx, body.n, (i, o) => { body.spot(i, o); if (i > all) o.hide = true; }, all > 1 ? body.head : null, white)));
  }

  // ───────────────────────── 깊이 정렬 ─────────────────────────
  // 화면 가장자리의 다리: 싸움터를 감싸 보이게 하는 배경(닿지 않는 자리에만 둔다)
  const VK_WALL = Object.freeze([[-272, -40, 250, 17], [274, 10, 230, 16], [-280, 170, 200, 14], [282, 230, 190, 14]]);
  function pushHug(push, arm, ref) {
    if (!hugBehind(arm)) return push(Math.max(arm.y, home.y + 4), { ...ref, part: 2 });
    push(home.y, { ...ref, part: 0 });
    return push(home.y + 4, { ...ref, part: 1 });
  }
  function collect(push, state) {
    if (fall) push(fall.y, { fall });
    for (const pop of pops) push(pop.y, { pop });
    for (const cut of cuts) push(Math.max(cut.y, home.y + 4), { cut });
    for (const slip of slips) pushHug(push, slip.arm, { slip });
    const boss = bossOf(state);
    if (!boss) return;
    if (boss.kind === 'kingOcto') {
      const v = visOf(boss);
      const up = clamp((1 - v.sink) * 1.4, 0, 1);
      if (up > 0.05 && boss.state !== 'enter') VK_WALL.forEach(([dx, dy, tall, w], i) => push(state.voyage.cam.y + dy, { wall: true, x: state.voyage.cam.x + dx, y: state.voyage.cam.y + dy, tall, w, up, seed: i * 2.3, skin: boss.look || 0 }));
      boss.arms.forEach((arm, i) => {
        if (!arm.hug) push(arm.y + Math.sin(arm.a) * arm.len * 0.5 + (state.t < arm.go ? 30 : -6), { arm });
        else if (!arm.cut) pushHug(push, arm, { arm, i });
      });
    }
    if (boss.kind === 'imugi' && lungeOf(boss) > 0.02) push(home.y + 6, { lunge: boss });
    if (boss.kind === 'imugi' && !away(boss) && !stage.cue(boss)) {
      const v = visOf(boss);
      if (v.sink < 0.5) for (const [dx, dy, r, dir] of [[-178, -26, 62, 1], [182, -34, 66, 1], [-272, 6, 46, 1], [276, 2, 50, 1]]) push(boss.y + dy, { hump: true, x: boss.x + dx, y: boss.y + dy, r: r * (1 - v.sink), dir, skin: boss.look || 0, white: boss.flash > 0 ? 0.1 : 0 });
    }
  }
  function drawItem(ref, state) {
    if (ref.fall) return paintFall(ref.fall);
    if (ref.lunge) return paintLunge(ref.lunge);
    if (ref.slip) return hugArm(ref.slip.arm, ref.slip.i, 1.02 - easeInCubic(clamp(ref.slip.t / 0.42, 0, 1)), bossOf(state) ? bossOf(state).look || 0 : 0, false, ref.part);
    if (ref.arm && ref.arm.hug) return hugArm(ref.arm, ref.i, hugGrow(ref.arm, state.t), bossOf(state) ? bossOf(state).look || 0 : 0, ref.arm.part.flash > 0, ref.part);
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
    if (k > 0.02) lying(arm, easeOutCubic(k), skin);
    return undefined;
  }

  // ───────────────────────── 빛 ─────────────────────────
  function addLights(lighting, state) {
    const boss = bossOf(state);
    for (const bolt of bolts) lighting.add(bolt.x, bolt.y - 40, 240 * (1 - bolt.t / 0.42), 1, '#ffd0c0', 0.3);
    if (!boss) return;
    const s = VOYAGE_BOSS[boss.kind].size;
    const v = visOf(boss);
    if (!(stage && stage.cue(boss)) && v.sink < 0.8) lighting.add(boss.x, boss.y - 100 * s, 250 + 20 * Math.sin(clock * 3), 0.9, boss.phase2 ? '#ff7a3a' : '#ffa060', 0.12);
    for (const part of boss.part) if (!part.dead) lighting.add(part.x, part.y - 20, 130, 0.95, '#ffc542', 0.26);
    if (boss.state === 'lungeAim') lighting.add(boss.x, headY(boss), 190, 0.95, '#ffc542', 0.26);
    const reach = boss.kind === 'imugi' ? lungeOf(boss) : 0;
    if (reach > 0.02) lighting.add(lerp(boss.fromX, home.x, reach), lerp(boss.fromY - 190, home.y - TX_LAMP, reach), 200, 0.9, '#ff9a5a', 0.24);
    for (const arm of boss.arms) if (!arm.hug) lighting.add(arm.x + Math.cos(arm.a) * arm.len * 0.4, arm.y + Math.sin(arm.a) * arm.len * 0.4, 190, 0.6);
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
  // 치켜든 고개의 자리(물려고 겨누는 동안)
  const headY = e => e.y - (222 - 0.32 * VK_SUNK.imugi) * VOYAGE_BOSS.imugi.size;
  // 때리면 끊기는 곳: 금빛 후광과 위에서 까딱이는 화살촉, 둘레의 고리는 남은 몫
  function goldRing(x, y, r, left) {
    ctx.lineCap = 'round';
    for (const [w, color, a, k] of [[11, PEN_INK, 0.6, 1], [6, '#5b3a14', 0.9, 1], [6, '#ffd24a', 1, left], [2.2, '#fff6cf', 1, left]]) {
      if (k <= 0.01) continue;
      ctx.globalAlpha = a;
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(0.9999, k));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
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
      if (p.only === 'body' || p.only === 'claw') { // 무쇠집게: 잠긴 몸과 물 위의 집게를 나눠 비춘다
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
    boss.part.forEach(part => {
      if (part.dead) return;
      const left = clamp(part.hp / part.maxHp, 0, 1);
      if (part.kind === 'arm') { // 다리가 솟은 자리
        goldMark(part.x, part.y - 26, 40, 40);
        goldRing(part.x, part.y - 26, 27, left);
      } else {
        goldMark(part.x, part.y - 34, 62, 74);
        goldRing(part.x, part.y - 34, 46, left);
      }
    });
    if (boss.state === 'lungeAim') {
      const y = headY(boss);
      goldMark(boss.x, y, 84, 84);
      goldRing(boss.x, y, 62, clamp(1 - (boss.weakHp - boss.hp) / boss.weakMax, 0, 1));
    }
    if (boss.kind === 'imugi' && lungeOf(boss) > 0.02) { // 뻗은 머리의 눈빛
      ctx.globalCompositeOperation = 'screen';
      const x = snakeHead.x + Math.cos(snakeHead.a) * 70 * snakeHead.s;
      const y = snakeHead.y + Math.sin(snakeHead.a) * 70 * snakeHead.s;
      ctx.globalAlpha = 0.8;
      ctx.drawImage(glowSprite('#ff9a4a', 128), x - 70, y - 70, 140, 140);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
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
    const spots = VK_INK_SPOTS.map((a, i) => [camera.x + Math.cos(a) * w * (0.4 + 0.12 * vkHash(i + 20)), camera.y + Math.sin(a) * h * (0.31 + 0.12 * vkHash(i + 40)) + past * 4, w * (0.118 + 0.07 * vkHash(i + 60)) * splat]);
    ctx.save();
    ctx.globalAlpha = 0.9 * clamp(ink / 1.1, 0, 1);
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
    reset, owns, handle, update, drawUnder, collect, drawItem, addLights, drawGlow, drawWorld, drawInk,
    warm: () => yardWarm('sea|wreck', VK_WRECK, smWreck, 1.4),
    drawBoss(e, t, player) { if (e.kind === 'kingCrab') paintCrab(e, t); else if (e.kind === 'kingOcto') paintOcto(e, t); else paintImugi(e, t, player); },
    size: kind => (VOYAGE_BOSS[kind] ? VOYAGE_BOSS[kind].size : 1) * BA_R[kind],
  };
}
