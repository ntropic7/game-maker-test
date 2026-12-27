// v0.33 갯마을 보스 셋을 판에 그린다: 자세(왕집게 · 왕문어 · 이무기), 따로 움직이는 몸(땅에서 솟은 다리 · 던진 집게 · 땅을 가로지르는 긴 몸), 공격의 볼거리.
// 그림은 shoreBossArt.js, 규칙은 core/shoreBoss.js · core/imugi.js · core/shoreSpecial.js. 예고(빨간 모양)는 moveFx.js가 함께 그린다.
// 인터페이스(renderer.js): reset · owns(kind) · handle(event, state) → 이 모듈만 쓰는 사건이면 true · update(dt, state) · drawEnemy(e, t) · drawBoss(boss, t)
//   · drawUnder(state)(인물 아래) · collect(push, state) · drawItem(ref, state)(깊이 정렬) · addLights · drawGlow(state)(어둠 위) · drawWorld(state) · drawInk(state). 상태는 읽기만 한다.
import { BOSS_SPECIAL, IMUGI, SHORE_BOSS } from '../core/config.js';
import { TAU, clamp, easeInCubic, easeOutCubic, lerp } from '../core/math.js';
import { addFlash, addTrauma, isOnScreen } from './camera.js';
import { BA_R, baLeapPose, baPose, baPoseFor, baWalk, drawBossBody, drawBossGlow } from './bossArt.js';
import { SB_SEG, sbClawBody, sbClawLight, sbSnake, sbSnakeGlow, sbTentacle, sbWithSkin } from './shoreBossArt.js';
import { glowSprite } from './particles.js';
import { vxHitState } from './vfxArt.js';

const SF_MUD = Object.freeze(['#6d6a74', '#4c4a58', '#8b8894']);
const SF_ARM_TALL = 150; // 땅에서 솟은 다리의 키
const sfHash = i => { const v = Math.sin(i * 91.7) * 43758.5; return v - Math.floor(v); };
const sfTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k; // 가까운 쪽으로 돈다

export function createShoreBossFx({ ctx, camera, particles, stage }) {
  let clock = 0;
  let last = 0; // 이번 프레임의 dt
  let vis = new WeakMap(); // 보스 → { claw, … }
  let slaps = []; // 내려친 다리 { x, y, a, len, w, t, sweep }
  let bolts = []; // 떨어진 번개 { x, y, t, seed }
  let rays = []; // 여의주 빛줄기 { x, y, a, len, half, t }
  let dips = []; // 땅에 남은 물무늬 { x, y, r, t }
  let cracks = []; // 내려친 자리의 갈라진 땅 { x, y, r, t, seed, hot }
  let swing = null; // 집게가 쓸고 간 자취 { x, y, a, half, side, r1, t }
  let ink = 0; // 먹물이 남은 시간
  let inkMax = 1;
  const near = (x, y, r) => isOnScreen(camera, x, y, r);
  const owns = kind => kind === 'kingCrab' || kind === 'kingOcto';
  const visOf = b => {
    let v = vis.get(b);
    if (!v) { v = { claw: { x: 108, y: -84, a: -0.08, open: 0.2, back: false }, up: 9, fan: 9 }; vis.set(b, v); }
    return v;
  };

  function mud(x, y, n, power, wide = 40) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + Math.random() * 0.4;
      particles.spawn({ kind: 'shard', x: x + Math.cos(a) * wide * 0.6, y: y + Math.sin(a) * wide * 0.24, vx: Math.cos(a) * 150 * power, vy: (-190 - Math.random() * 170) * power, gravity: 620, size: 2.4 + Math.random() * 3, life: 0.5 + Math.random() * 0.3, spin: 8, color: SF_MUD[i % 3], additive: false });
    }
    particles.burst(x, y - 4, Math.ceil(n * 0.5), { kind: 'smoke', color: 'rgba(96,96,112,0.4)', speed: 130 * power, life: 0.6, size: 11, endSize: 26, additive: false });
    dips.push({ x, y, r: wide * 1.5, t: 0 });
  }

  const crack = (x, y, r, hot) => cracks.push({ x, y, r, hot, t: 0, seed: Math.floor(Math.random() * 99) });

  function reset() {
    vis = new WeakMap();
    slaps = [];
    bolts = [];
    rays = [];
    dips = [];
    cracks = [];
    swing = null;
    ink = 0;
  }

  // ───────────────────────── 사건 ─────────────────────────
  function handle(event, state) {
    const { x, y } = event;
    switch (event.type) {
      case 'crabClaw':
        return true;
      case 'crabDash':
        addTrauma(camera, 0.25);
        mud(x, y, 10, 0.7, 60);
        return true;
      case 'octoRise':
        for (const spot of event.spots) dips.push({ x: spot.x, y: spot.y, r: 46, t: 0 });
        return true;
      case 'octoFan':
        return true;
      case 'octoHide':
        mud(x, y, 12, 0.7, 70);
        particles.burst(x, y - 30, 16, { kind: 'smoke', color: 'rgba(24,14,40,0.62)', speed: 170, life: 0.8, size: 20, endSize: 48, additive: false });
        return true;
      case 'octoBurst':
        addTrauma(camera, 0.6);
        mud(x, y, 22, 1.2, 70);
        return true;
      case 'inkScreen':
        ink = inkMax = event.dur;
        addTrauma(camera, 0.35);
        particles.burst(x, y - 90, 30, { kind: 'smoke', color: 'rgba(16,10,30,0.7)', speed: 340, life: 0.9, size: 22, endSize: 60, additive: false });
        return true;
      case 'imugiSink':
        mud(x, y, 20, 0.9, 90);
        addTrauma(camera, 0.3);
        return true;
      case 'imugiPass':
        addTrauma(camera, 0.55);
        return true;
      case 'imugiSurface':
        if (state.boss) visOf(state.boss).up = 0;
        addTrauma(camera, 0.4);
        mud(x, y, 22, 1.1, 90);
        return true;
      case 'imugiSpitAim':
        return true;
      case 'imugiSpit':
        particles.burst(x + Math.cos(event.a) * 46, y - 60, 14, { kind: 'shard', color: '#bfe8ff', speed: 260, life: 0.4, size: 2.6, gravity: 300, additive: false });
        addTrauma(camera, 0.14);
        return true;
      case 'moverPop':
        particles.burst(x, y - 10, 9, { kind: 'dot', color: '#ffe0e0', speed: 170, life: 0.35, size: 2.2 });
        return true;
      case 'moveWarn':
        if (event.kind === 'imugiPass' || event.kind === 'wrap') dips.push({ x, y, r: 60, t: 0 });
        return false;
      case 'moveGo':
        return moveGo(event, state);
      case 'hazardImpact':
        return impact(event, state);
      case 'bossLeap':
      case 'bossLeapUp':
      case 'bossSlam':
        if (!event.under) return false;
        mud(x, y, event.type === 'bossSlam' ? 28 : 14, event.type === 'bossSlam' ? 1.4 : 0.7, 80);
        if (event.type === 'bossSlam') {
          addTrauma(camera, 0.8);
          crack(x, y, 120, false);
        }
        return true;
      default:
        return event.type.startsWith('midboss') && midbossEvent(event, state);
    }
  }
  function moveGo(event, state) {
    const { moves } = state;
    if (!moves) return false;
    if (event.kind === 'clawSweep') {
      const cone = moves.cones.find(item => item.id === event.id);
      if (cone) {
        const mb = state.director.midboss;
        const side = mb && mb.sp && mb.sp.swing ? mb.sp.swing.side : 1;
        swing = { x: cone.x, y: cone.y, a: cone.a, half: cone.half, side, r1: cone.r1, t: 0 };
        addTrauma(camera, 0.34);
      }
      return true;
    }
    if (event.kind === 'armClock') {
      const cone = moves.cones.find(item => item.id === event.id);
      if (cone) slaps.push({ x: cone.x, y: cone.y - 24, a: cone.a, len: cone.r1, w: 19, t: 0, sweep: cone.half * 1.5 * (event.dir || 1), root: 40 });
      addTrauma(camera, 0.24);
      return true;
    }
    if (event.kind === 'armFan' || event.kind === 'armSlap' || event.kind === 'beam') {
      const lane = moves.lanes.find(item => item.id === event.id);
      if (!lane) return true;
      if (event.kind === 'beam') {
        rays.push({ x: lane.x, y: lane.y, a: lane.a, len: lane.len, half: lane.half, t: 0 });
        addTrauma(camera, 0.2);
      } else {
        const fan = event.kind === 'armFan';
        slaps.push({ x: lane.x, y: lane.y - (fan ? 20 : 0), a: lane.a, len: lane.len, w: lane.half * (fan ? 0.82 : 0.86), t: 0, sweep: 0, root: fan ? 40 : 0 });
        addTrauma(camera, fan ? 0.3 : 0.16);
        for (let i = 1; i <= 4; i++) {
          const at = (lane.len * i) / 4.4;
          if (near(lane.x + lane.dx * at, lane.y + lane.dy * at, 30)) particles.burst(lane.x + lane.dx * at, lane.y + lane.dy * at, 3, { kind: 'shard', color: SF_MUD[i % 3], speed: 130, life: 0.4, size: 2.4, gravity: 500, spin: 8, additive: false });
        }
      }
      return true;
    }
    if (event.kind === 'crabDash' || event.kind === 'imugiPass' || event.kind === 'armWhirl') return true;
    return false;
  }
  // 둥근 자리에 친 것: 집게 · 솟는 다리 · 번개 · 조이기
  function impact(event) {
    const { kind, x, y } = event;
    if (kind === 'clawSlam') {
      addTrauma(camera, 0.7);
      mud(x, y, 26, 1.25, 66);
      crack(x, y, event.r * 1.15, true);
      particles.spawn({ kind: 'ring', x, y, size: 30, endSize: event.r * 1.45, life: 0.4, color: '#ff8a4a', width: 13 });
      particles.burst(x, y - 10, 18, { kind: 'spark', color: '#ffb060', speed: 420, life: 0.35, size: 3 });
      return true;
    }
    if (kind === 'armRise' || kind === 'ambush') {
      if (!near(x, y, 60)) return true;
      mud(x, y, kind === 'ambush' ? 18 : 6, kind === 'ambush' ? 1.2 : 0.7, kind === 'ambush' ? 70 : 26);
      if (kind === 'ambush') crack(x, y, 110, false);
      if (kind === 'armRise') slaps.push({ x, y, a: 0, len: 0, w: 13, t: 0, sweep: 0, root: 0, tall: SF_ARM_TALL * 0.86, seed: x * 0.37 });
      return true;
    }
    if (kind === 'bolt') {
      bolts.push({ x, y, t: 0, seed: Math.floor(Math.random() * 999) });
      addTrauma(camera, 0.3);
      addFlash(camera, 0.1, '#ffd8d0');
      particles.burst(x, y - 4, 12, { kind: 'spark', color: '#ffb09a', speed: 330, life: 0.35, size: 2.6 });
      return true;
    }
    if (kind === 'crush') {
      addTrauma(camera, 0.7);
      mud(x, y, 24, 1.2, 70);
      crack(x, y, event.r * 1.1, false);
      return true;
    }
    if (kind === 'burrow') return true; // bossSlam이 함께 온다
    return false;
  }
  function midbossEvent(event, state) {
    const mb = state && state.director ? state.director.midboss : null;
    const kind = event.kind || (mb && mb.kind);
    if (!owns(kind)) return false;
    const { x = mb ? mb.x : camera.x, y = mb ? mb.y : camera.y } = event;
    const octo = kind === 'kingOcto';
    if (event.type === 'midbossWarning') {
      // 땅울림 + 갯벌 여기저기서 솟는 물방울
      addTrauma(camera, 0.24);
      for (let i = 0; i < 12; i++) particles.spawn({ kind: 'shard', x: camera.x + (Math.random() - 0.5) * camera.viewW, y: camera.y + (Math.random() - 0.3) * camera.viewH * 0.7, vx: (Math.random() - 0.5) * 40, vy: -120 - Math.random() * 90, gravity: 320, size: 2.6, life: 0.8, color: i % 2 ? '#9fd4e6' : SF_MUD[1], additive: false });
    } else if (event.type === 'midbossSpawn') {
      for (let i = 0; i < 2; i++) particles.spawn({ kind: 'ring', x, y, size: 34, endSize: 110, life: 0.5, color: octo ? '#d88ac8' : '#e8b070', width: 5, delay: i * 0.45 });
      mud(x, y, 14, 0.8, 70);
    } else if (event.type === 'midbossPhase2') {
      addTrauma(camera, 0.55);
      addFlash(camera, 0.28, '#ff7a3a');
      particles.burst(x, y - 60, 36, { kind: 'spark', color: '#ff8a4a', speed: 350, life: 0.6, size: 2.7 });
      particles.burst(x, y - 60, 12, { kind: 'shard', color: octo ? '#7a3560' : '#a8734e', speed: 260, life: 0.8, size: 3.2, gravity: 340, spin: 9, additive: false });
      particles.spawn({ kind: 'ring', x, y: y - 40, size: 30, endSize: 210, life: 0.7, color: '#ff5a3a', width: 14 });
    } else if (event.type === 'midbossLeave') mud(x, y, 14, 0.8, 70);
    return true;
  }

  // ───────────────────────── 시간 ─────────────────────────
  function age(list, dt, life) {
    for (let i = list.length - 1; i >= 0; i--) if ((list[i].t += dt) > life) list.splice(i, 1);
  }
  function update(dt, state) {
    clock += dt;
    last = dt;
    age(slaps, dt, 0.62);
    age(bolts, dt, 0.42);
    age(rays, dt, 0.46);
    age(dips, dt, 1.1);
    age(cracks, dt, 1.7);
    if (swing && (swing.t += dt) > 0.34) swing = null;
    ink = Math.max(0, ink - dt);
    if (!state || !(dt > 0)) return;
    const { boss, moves } = state;
    if (boss && boss.type === 'imugi') {
      const v = visOf(boss);
      v.up += dt;
      if (boss.state === 'pass' && boss.lane && Math.random() < dt * 60) {
        const at = Math.min(boss.lane.pos, boss.lane.len);
        const q = Math.random() * Math.min(at, boss.lane.tail);
        const side = Math.random() < 0.5 ? -1 : 1;
        particles.spawn({ kind: 'shard', x: boss.lane.x + boss.lane.dx * (at - q) - boss.lane.dy * 44 * side, y: boss.lane.y + boss.lane.dy * (at - q) + boss.lane.dx * 44 * side, vx: -boss.lane.dy * 120 * side, vy: boss.lane.dx * 120 * side - 90, gravity: 420, size: 2.6 + Math.random() * 2.6, life: 0.5, spin: 8, color: SF_MUD[Math.floor(Math.random() * 3)], additive: false });
      }
    }
    const mb = state.director && state.director.midboss;
    if (mb && !mb.dead && mb.kind === 'kingCrab' && (mb.state === 'dash' || mb.state === 'leapAir') && Math.random() < dt * 40) {
      particles.spawn({ kind: 'smoke', x: mb.x + (Math.random() - 0.5) * 120, y: mb.y + 4, vx: (Math.random() - 0.5) * 60, vy: -26, size: 10, endSize: 26, life: 0.5, color: 'rgba(96,96,112,0.42)', additive: false });
    }
    if (mb && !mb.dead && mb.state === 'foam' && Math.random() < dt * 30) particles.spawn({ kind: 'dot', x: mb.x + (Math.random() - 0.5) * 60, y: mb.y - 56, vx: (Math.random() - 0.5) * 120, vy: -40 - Math.random() * 90, gravity: 60, size: 3, life: 0.7, color: '#e8f6ff', additive: false });
    if (moves) for (const mover of moves.movers) {
      if (mover.kind === 'spout' && near(mover.x, mover.y, 40) && Math.random() < dt * 26) particles.spawn({ kind: 'shard', x: mover.x + (Math.random() - 0.5) * 50, y: mover.y - 20 - Math.random() * 90, vx: (Math.random() - 0.5) * 160, vy: -60 - Math.random() * 80, gravity: 340, size: 2.4, life: 0.5, color: '#cfeeff', additive: false });
    }
  }

  // ───────────────────────── 자세 ─────────────────────────
  function basePose(e, kind, stride, look) {
    const p = baPoseFor(e);
    p.x = e.x;
    p.y = e.y;
    p.s = (e.radius || BA_R[kind]) / BA_R[kind];
    p.time = clock;
    p.skin = look || 0;
    p.phase2 = Boolean(e.phase2);
    p.mode = 'walk';
    p.k = p.open = p.lean = p.crouch = p.alt = p.loom = p.sink = p.roll = p.aim = 0;
    p.sx = p.sy = p.eyes = p.shadow = 1;
    p.bare = false;
    p.claw = null;
    p.heat = 0.86 + 0.14 * Math.sin(clock * 4.4);
    baWalk(e, p, clock, stride);
    return p;
  }
  function takeCue(p, cue) {
    p.alt = cue.alt;
    p.sink = cue.sink || 0;
    p.open = cue.open;
    p.mode = cue.mode;
    p.k = cue.k;
    p.eyes = cue.eyes;
    p.heat = cue.heat;
    p.sx = cue.sx;
    p.sy = cue.sy;
    p.go = 0;
    p.hop = 0;
    p.sway = 0;
    if (cue.shadow !== undefined) p.shadow = cue.shadow * (1 - 0.7 * p.sink);
  }
  function hitFlash(e, p) {
    const hk = e.flash > 0 ? Math.min(1, e.flash * 10) : 0;
    p.sx *= 1 + hk * 0.03;
    p.sy *= 1 - hk * 0.025;
    p.white = Math.min(0.13, vxHitState(e, clock).white * 0.16);
  }
  // 집게를 (x, y, a)로 옮긴다. rate = 초당 따라붙는 빠르기(0이면 바로)
  function moveClaw(v, x, y, a, open, back, rate) {
    const k = rate ? 1 - Math.exp(-rate * last) : 1;
    const c = v.claw;
    c.x = lerp(c.x, x, k);
    c.y = lerp(c.y, y, k);
    c.a = sfTo(c.a, a, k);
    c.open = lerp(c.open, open, k);
    c.back = back;
    return c;
  }
  const clawTo = { x: 0, y: 0, a: 0 };
  // 어깨에서 (tx, ty)를 겨눠 손바닥이 그 자리에 닿는 손목 자리(1배 좌표)
  function clawReach(tx, ty, back = 58) {
    const a = Math.atan2(ty + 64, tx - 60);
    clawTo.x = tx - Math.cos(a) * back;
    clawTo.y = ty - Math.sin(a) * back;
    clawTo.a = a + Math.PI / 2;
    return clawTo;
  }

  function paintCrab(e, t) {
    const v = visOf(e);
    const spec = SHORE_BOSS.kingCrab;
    const p = basePose(e, 'kingCrab', e.state === 'dash' ? 150 : 62, e.look);
    const cue = stage ? stage.cue(e) : null;
    const frozen = e.frozenUntil > t;
    const { s } = p;
    const st = e.state;
    const wave = Math.sin(clock * 2.1);
    let done = false;
    const idle = (rate = 9) => moveClaw(v, 108 + wave * 5 + p.sway, -84 - wave * 6 - p.hop, -0.08 + wave * 0.07, 0.16 + 0.14 * Math.max(0, Math.sin(clock * 4.2)) + p.open * 0.36, false, rate);
    if (cue) {
      takeCue(p, cue);
      const snap = cue.open > 0.2 ? Math.abs(Math.sin(clock * 16)) : 0.2;
      moveClaw(v, 104, -110 - 34 * cue.open, -0.14 + 0.1 * wave, 0.12 + 0.5 * snap * cue.open, false, 0);
      done = true;
    } else if (st === 'enter') {
      const k = 1 - clamp((e.timer || 0) / (e.timerMax || 1.2), 0, 1);
      if (!(stage && stage.hasLanded(e))) p.sink = 1 - easeOutCubic(k);
      idle(0);
      done = true;
    } else if (st === 'clawUp') {
      // 치켜들었다가 마지막 0.13초에 내리꽂는다
      const tx = (e.armX - e.x) / s;
      const ty = (e.armY - e.y) / s;
      const left = e.timer;
      const k = clamp(1 - left / (e.timerMax || 1), 0, 1);
      const drop = clamp(1 - left / 0.13, 0, 1);
      p.heat = 1 + 0.7 * k;
      p.open = 0.3;
      p.lean = (tx < 0 ? 1 : -1) * 0.06 * k * (1 - drop) + (tx < 0 ? -1 : 1) * 0.07 * drop;
      p.sy = 1 + 0.05 * k * (1 - drop) - 0.07 * drop;
      if (drop > 0) {
        clawReach(tx, ty);
        const d = easeInCubic(drop);
        moveClaw(v, lerp(v.claw.x, clawTo.x, d), lerp(v.claw.y, clawTo.y, d), sfTo(v.claw.a, clawTo.a, d), 0.1, ty < -70, 0);
      } else moveClaw(v, 74 + Math.sin(clock * 46) * 3 * k, -178 - 24 * k, -0.2 - 0.34 * k, 0.5 + 0.12 * Math.sin(clock * 20), false, 13);
      done = true;
    } else if (st === 'stuck') {
      // 박힌 집게를 뽑으려고 용을 쓴다
      const tx = (e.armX - e.x) / s;
      const ty = (e.armY - e.y) / s;
      clawReach(tx, ty);
      const pull = Math.sin(clock * 34) * 3.4 * clamp(1.2 - e.timer, 0.2, 1);
      moveClaw(v, clawTo.x + pull, clawTo.y - Math.abs(pull) * 0.6, clawTo.a + pull * 0.012, 0.06, ty < -70, 0);
      p.crouch = 7;
      p.mode = 'brace';
      p.k = 1;
      p.eyes = 0.75;
      done = true;
    } else if (st === 'dashAim' || st === 'dash') {
      const k = st === 'dash' ? 1 : clamp(1 - e.timer / (e.timerMax || 1), 0, 1);
      const back = st === 'dash' && e.lane && clamp((t - e.lane.go) / e.lane.run, 0, 1) > 0.5 ? -1 : 1;
      const dx = Math.cos(e.aim) * back;
      p.mode = st === 'dash' ? 'walk' : 'brace';
      p.k = k;
      p.crouch = 9 * k;
      p.lean = dx * (st === 'dash' ? 0.13 : -0.09 * k);
      p.heat = 1 + 0.5 * k;
      p.x += st === 'dashAim' ? Math.sin(clock * 52) * 3 * k : 0;
      // 가는 쪽으로 집게를 앞세운다
      moveClaw(v, 96 + 30 * Math.max(0, dx), -76 + Math.sin(e.aim) * back * 26, 0.2 + dx * 0.7, 0.5 + 0.1 * Math.sin(clock * 24), Math.sin(e.aim) * back < -0.6, 14);
      done = true;
    } else if (st === 'sweep' && e.sp && e.sp.swing) {
      const { a, half, side, at, go } = e.sp.swing;
      const k = clamp((t - at) / Math.max(0.01, go - at), 0, 1);
      const cut = clamp((t - go + 0.05) / 0.17, 0, 1);
      const from = a - side * (half + 0.24);
      const to = a + side * (half + 0.12);
      const phi = cut > 0 ? lerp(from, to, easeOutCubic(cut)) : sfTo(v.claw.a - Math.PI / 2, from, 1);
      const reach = cut > 0 ? 142 : 96;
      const wx = Math.cos(phi) * reach;
      const wy = -46 + Math.sin(phi) * reach * 0.8;
      moveClaw(v, wx, wy, phi + Math.PI / 2, cut > 0 ? 0.2 : 0.45, Math.sin(phi) < -0.45, cut > 0 ? 0 : 11);
      p.lean = (cut > 0 ? Math.cos(to) : Math.cos(from)) * 0.09;
      p.heat = 1 + 0.6 * k;
      p.crouch = 5;
      p.x += cut > 0 ? 0 : Math.sin(clock * 50) * 2 * k;
      done = true;
    } else if (st === 'foam') {
      const beat = Math.sin(clock * 11);
      p.open = 1;
      p.crouch = 5 + 4 * beat;
      p.sx = 1 + 0.03 * beat;
      p.heat = 1.1;
      moveClaw(v, 116, -104 - beat * 8, 0.12 + beat * 0.06, 0.3, false, 10);
      done = true;
    } else if (st === 'hurl' && e.sp && e.sp.arc) {
      const { arc } = e.sp;
      if (arc.on) {
        p.bare = true;
        p.eyes = 1;
        p.lean = clamp((arc.x - e.x) / 300, -1, 1) * 0.1;
      } else {
        // 뒤로 크게 젖혔다가 놓는다
        const k = clamp((t - arc.at) / Math.max(0.01, arc.go - arc.at), 0, 1);
        const dir = Math.cos(arc.rot) < 0 ? -1 : 1;
        moveClaw(v, 74 - dir * 40 * k + Math.sin(clock * 50) * 3 * k, -150 - 14 * k, -dir * (0.4 + 0.8 * k), 0.4, false, 12);
        p.lean = -dir * 0.12 * k;
        p.heat = 1 + 0.8 * k;
      }
      done = true;
    } else if (e.state.startsWith('leap')) {
      // 모래 속으로(BOSS_SPECIAL.burrow) · 2단계의 내려찍기
      if (e.leap && e.leap.under) {
        const k = clamp(1 - e.timer / (e.timerMax || 1), 0, 1);
        if (st === 'leapCrouch') { p.sink = easeInCubic(k); p.x += Math.sin(clock * 60) * 3; } else if (st === 'leapAir') p.sink = 1; else p.sink = e.timer > 0.12 ? 1 : 0.5 * (e.timer / 0.12);
        p.shadow = 1 - 0.8 * p.sink;
        moveClaw(v, 40, -150, -0.12, 0.5 + 0.2 * Math.sin(clock * 22), false, 10);
      } else {
        baLeapPose(e, p, t);
        idle(9);
      }
      done = true;
    } else if (st === 'recover') {
      if (!baLeapPose(e, p, t)) p.crouch = 7;
    }
    if (!done) idle();
    let shake = 0;
    if ((e.stun > 0 || t < (e.shellStaggerUntil || 0)) && !frozen) {
      shake = Math.sin(clock * 60) * 2.6;
      p.crouch += 8;
      p.eyes = 0.45;
      moveClaw(v, 126, -44, 0.9, 0.3, false, 8);
    }
    if (frozen) { p.time = 0; p.go = 0; }
    p.x += shake;
    p.claw = v.claw;
    hitFlash(e, p);
    pit(e, 104, false);
    drawBossBody(ctx, 'kingCrab', p);
    pit(e, 104, true);
  }

  function paintOcto(e, t) {
    const v = visOf(e);
    const p = basePose(e, 'kingOcto', 78, e.look);
    const cue = stage ? stage.cue(e) : null;
    const frozen = e.frozenUntil > t;
    const st = e.state;
    v.fan += last;
    if (cue) takeCue(p, cue);
    else if (st === 'enter') {
      const k = 1 - clamp((e.timer || 0) / (e.timerMax || 1.2), 0, 1);
      if (!(stage && stage.hasLanded(e))) p.sink = 1 - easeOutCubic(k);
    } else if (st === 'rise') {
      // 다리를 땅에 꽂아 내 둘레로 뻗는다
      const past = (e.timerMax || 1) - e.timer;
      p.mode = 'plunge';
      p.k = easeOutCubic(clamp(past / 0.35, 0, 1)) * clamp(e.timer / 0.3, 0, 1);
      p.crouch = 8 * p.k;
      p.heat = 1 + 0.4 * p.k;
      p.open = p.k > 0.6 ? 1 : 0;
    } else if (st === 'fan') {
      const k = clamp(1 - e.timer / (e.timerMax || 1), 0, 1);
      const drop = clamp(1 - e.timer / 0.1, 0, 1);
      p.mode = 'raise';
      p.k = easeOutCubic(clamp(k * 1.6, 0, 1)) * (1 - drop);
      p.open = 1;
      p.sy = 1 + 0.09 * p.k - 0.1 * drop;
      p.sx = 1 - 0.04 * p.k + 0.08 * drop;
      p.heat = 1 + 0.6 * k;
      p.x += Math.sin(clock * 50) * 2.4 * k;
    } else if (st === 'clock' && e.sp) {
      const { warn, gap, cones } = BOSS_SPECIAL.clock;
      const beat = e.sp.t < warn ? 0 : ((e.sp.t - warn) / gap) % 1;
      const live = e.sp.t >= warn && e.sp.t < warn + cones * gap;
      p.mode = 'raise';
      p.k = live ? 0.55 + 0.45 * beat : easeOutCubic(clamp(e.sp.t / 0.5, 0, 1));
      p.open = 1;
      p.sy = 1 + (live ? 0.07 * beat - 0.05 : 0.06 * p.k);
      p.heat = 1.4;
      if (live) p.lean = Math.cos(e.sp.from + e.sp.dir * Math.floor((e.sp.t - warn) / gap) * (TAU / cones)) * 0.1;
    } else if (st === 'ambush' && e.sp) {
      const { fade, warn } = BOSS_SPECIAL.ambush;
      if (e.sp.mode === 'hide') p.sink = clamp((fade - e.sp.wait) / 0.34, 0, 1);
      else if (e.sp.mode === 'rise') p.sink = e.sp.wait > 0.1 ? 1 : 0.6 * (e.sp.wait / 0.1);
      else {
        const k = clamp(e.sp.wait / BOSS_SPECIAL.ambush.stay, 0, 1);
        p.sy = 1 + 0.2 * k * k;
        p.sx = 1 - 0.08 * k * k;
        p.open = 1;
        p.heat = 1.5;
      }
      if (e.sp.mode === 'rise') p.heat = 1 + (1 - e.sp.wait / warn);
      p.shadow = 1 - p.sink;
    } else if (st === 'ink' && e.sp) {
      const { charge } = BOSS_SPECIAL.inkstorm;
      const k = clamp(e.sp.t / charge, 0, 1);
      const kick = clamp(1 - (e.sp.t - charge) / 0.35, 0, 1) * (e.sp.t >= charge ? 1 : 0);
      p.mode = e.sp.t < charge ? 'walk' : 'plunge';
      p.k = clamp((e.sp.t - charge) / 0.3, 0, 1);
      p.sx = 1 + 0.16 * k * (e.sp.t < charge ? 1 : 0) - 0.1 * kick;
      p.sy = 1 + 0.12 * k * (e.sp.t < charge ? 1 : 0) + 0.16 * kick;
      p.open = 1;
      p.heat = 1.3;
    } else if (st === 'whirl' && e.sp) {
      const on = clamp(e.sp.t / 0.7, 0, 1);
      p.mode = 'whirl';
      p.k = on;
      p.roll = e.sp.dir * (e.sp.k ? clock * 4 : Math.sin(clock * 9) * 0.1);
      p.crouch = 8 * on;
      p.open = 1;
      p.sx = 1 + 0.03 * Math.sin(clock * 14);
      p.heat = 1.3 + 0.2 * Math.sin(clock * 12);
    } else if (st === 'recover') p.crouch = 8;
    if ((e.stun > 0 || t < (e.shellStaggerUntil || 0)) && !frozen && !p.sink) {
      // 갯벌에 얹혀 축 늘어졌다
      p.x += Math.sin(clock * 60) * 2.4;
      p.crouch = 16;
      p.sy *= 0.88;
      p.sx *= 1.07;
      p.eyes = 0.4;
      p.lean = Math.sin(clock * 3) * 0.05;
    }
    if (frozen) { p.time = 0; p.go = 0; }
    hitFlash(e, p);
    pit(e, 100, false);
    drawBossBody(ctx, 'kingOcto', p);
    pit(e, 100, true);
  }

  // 이무기의 몸이 땅 위에 서 있나(잠겨 있거나 길게 지나가는 동안은 따로 그린다)
  const imugiAway = boss => boss.state === 'passAim' || boss.state === 'pass' || boss.state === 'wrap';
  function paintImugi(boss, t) {
    const v = visOf(boss);
    const p = basePose(boss, 'imugi', 120, boss.look);
    const cue = stage ? stage.cue(boss) : null;
    const st = boss.state;
    p.go *= 0.6;
    const { player } = paintImugi;
    p.aim = player ? clamp((player.x - boss.x) / 260, -1, 1) : 0;
    p.white = boss.flash > 0 ? Math.min(0.14, boss.flash * 1.6) : 0;
    if (cue) { takeCue(p, cue); p.aim = 0; } else if (baLeapPose(boss, p, t)) {
      p.mode = 'rear';
      p.k = 1;
    } else if (st === 'enter') {
      p.sink = clamp(boss.timer / 1.2, 0, 1);
      if (stage && stage.hasLanded(boss)) p.sink = 0;
    } else if (st === 'sink') p.sink = easeInCubic(clamp(1 - boss.timer / IMUGI.sink, 0, 1));
    else if (imugiAway(boss)) p.sink = 1;
    else if (st === 'spit') {
      const k = clamp(1 - boss.timer / (boss.timerMax || 1), 0, 1);
      const shot = boss.spits < (boss.phase2 ? IMUGI.spitWaves2 : IMUGI.spitWaves) ? clamp(1 - k * 3.4, 0, 1) : 0;
      p.mode = shot > 0 ? 'strike' : 'rear';
      p.k = shot > 0 ? shot : easeOutCubic(k);
      p.open = shot > 0 || k > 0.55 ? 1 : 0;
      p.heat = 1 + 0.6 * k;
    } else if (st === 'stun') {
      p.mode = 'low';
      p.k = clamp(((boss.timerMax || IMUGI.stunTime) - boss.timer) / 0.3, 0, 1) * clamp(boss.timer / 0.35, 0, 1);
      if (v.up < 0.36) p.sink = 1 - easeOutCubic(v.up / 0.36);
      p.eyes = 0.3;
      p.heat = 1.1 + 0.3 * Math.sin(clock * 10);
    } else if (st === 'thunder' && boss.sp) {
      const k = easeOutCubic(clamp(boss.sp.t / 0.5, 0, 1));
      p.mode = 'rear';
      p.k = k;
      p.open = 1;
      p.heat = 1.4 + 0.5 * Math.sin(clock * 18);
      p.x += Math.sin(clock * 44) * 1.6;
    } else if (st === 'spoutCall' || st === 'beams') {
      p.mode = 'rear';
      p.k = easeOutCubic(clamp((boss.sp ? boss.sp.t : 1) / 0.5, 0, 1));
      p.open = st === 'spoutCall' ? 1 : 0;
      p.heat = 1.7 + 0.3 * Math.sin(clock * 14);
    } else if (st === 'recover') {
      p.mode = 'strike';
      p.k = 0.4 * clamp(boss.timer / IMUGI.recover, 0, 1);
      if (v.up < 0.36) p.sink = 1 - easeOutCubic(v.up / 0.36);
    }
    if (boss.stagger > 0) p.x += Math.sin(clock * 80) * 4;
    p.shadow *= 1 - 0.8 * p.sink;
    // 지나가거나 에워싸는 동안에는 구덩이가 머리를 따라다니면 안 된다
    const hole = st !== 'pass' && st !== 'wrap';
    if (hole) pit(boss, 116, false);
    drawBossBody(ctx, 'imugi', p);
    if (hole) pit(boss, 116, true);
  }

  // ───────────────────────── 긴 몸 ─────────────────────────
  // 띠를 지나가는 몸: 머리가 pos에 있고 뒤로 tail만큼 이어진다. 띠의 양 끝(물속)에서는 잠긴다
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
  // 에워싼 몸: 틈의 한끝이 머리, 고리를 따라 꼬리까지
  function wrapSnake(boss, t) {
    const ring = boss.sp && boss.sp.ring;
    if (!ring || boss.state !== 'wrap') return null;
    const dir = Math.sign(ring.turn || 1);
    const from = ring.gaps[0] - dir * ring.gap;
    const room = TAU - ring.gap * 2;
    const wide = clamp(ring.r / 170, 0.62, 1); // 좁아지면 몸도 조금 오그라든다
    const step = (SB_SEG * wide) / ring.r;
    const n = Math.max(6, Math.floor((room - 0.3) / step));
    // 예고 동안에는 머리가 원을 그리며 솟아 나온다
    const shown = ring.on ? 1 : easeOutCubic(clamp((t - ring.at) / 0.8, 0, 1));
    snakeHead.x = Math.cos(from - dir * 0.02) * ring.r;
    snakeHead.y = Math.sin(from - dir * 0.02) * ring.r;
    snakeHead.a = from + (dir * Math.PI) / 2;
    snakeHead.s = wide;
    snakeHead.time = clock * 2;
    return {
      n,
      shown,
      wide,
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
  const longBody = state => { const { boss } = state; return boss && boss.type === 'imugi' && boss.state !== 'dead' ? passSnake(boss) || wrapSnake(boss, state.t) : null; };
  function onLane(boss, draw) {
    ctx.save();
    if (boss.state === 'pass') {
      ctx.translate(boss.lane.x, boss.lane.y - 14);
      ctx.rotate(boss.lane.a);
      ctx.scale(IMUGI.half / 46, IMUGI.half / 46);
    } else {
      ctx.translate(boss.sp.ring.x, boss.sp.ring.y - 10);
    }
    draw();
    ctx.restore();
  }

  // ───────────────────────── 다리 ─────────────────────────
  const pts = new Array(24).fill(0);
  // 땅(x, y)에서 솟은 다리. up 0~1 솟은 정도, fall 0~1 각 a로 쓰러진 정도, bend = 뒤로 젖힌 정도
  function standingArm(x, y, w, tall, len, a, up, fall, seed, skin) {
    const n = 12;
    const lie = Math.sin((fall * Math.PI) / 2);
    const rise = Math.cos((fall * Math.PI) / 2);
    const lean = fall > 0 ? 0 : 0.26 * (len ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const sway = Math.sin(clock * 5 + seed + u * 3.4) * 9 * u * rise;
      const curl = Math.max(0, u - 0.66) * 58 * rise;
      pts[i * 2] = x + Math.cos(a) * (len * u * lie - tall * lean * u * up) + sway + curl * Math.sin(seed * 7);
      pts[i * 2 + 1] = y + Math.sin(a) * len * u * lie - tall * u * up * rise + curl * 0.5;
    }
    ctx.fillStyle = 'rgba(14,10,24,0.45)';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, w * 2.1, w * 0.8, 0, 0, TAU);
    ctx.fill();
    sbWithSkin(skin, () => sbTentacle(ctx, pts, w, 2.4, { suck: Math.cos(a) < 0 ? 1 : -1, ink: 2.2 }));
  }
  // 몸에서 뻗어 땅을 내려친 다리: 번개같이 뻗고(0.05초), 잠깐 누워 있다가 거둔다
  function lyingArm(slap, skin) {
    const out = slap.t < 0.05 ? slap.t / 0.05 : slap.t < 0.24 ? 1 : 1 - clamp((slap.t - 0.24) / 0.3, 0, 1);
    if (out <= 0) return;
    const n = 12;
    const a = slap.a + slap.sweep * (0.5 - clamp(slap.t / 0.2, 0, 1)) * (slap.sweep ? 1 : 0);
    const reach = slap.root + (slap.len - slap.root) * out;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const r = slap.root * 0.4 + (reach - slap.root * 0.4) * u;
      const wag = Math.sin(u * 5 - slap.t * 26) * 9 * u * (slap.t < 0.24 ? 1 - slap.t * 3 : 0.4);
      pts[i * 2] = slap.x + Math.cos(a) * r - Math.sin(a) * wag;
      pts[i * 2 + 1] = slap.y + Math.sin(a) * r + Math.cos(a) * wag - Math.sin(u * Math.PI) * (slap.t > 0.24 ? 40 * (1 - out) : 0);
    }
    sbWithSkin(skin, () => sbTentacle(ctx, pts, slap.w, slap.w * 0.34, { suck: 1, ink: 2.4 }));
  }
  const octoSkin = state => { const mb = state.director && state.director.midboss; return mb ? mb.look || 0 : 0; };

  // 내려친 자리: 움푹 팬 땅과 사방으로 갈라진 금. 불타는 집게가 친 데는 금 사이가 잠깐 달아오른다
  function drawCrack(c) {
    const k = c.t / 1.7;
    const grow = easeOutCubic(clamp(c.t / 0.09, 0, 1));
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(1, 0.62);
    ctx.globalAlpha = 1 - k * k;
    ctx.fillStyle = 'rgba(16,11,24,0.55)';
    ctx.beginPath();
    for (let i = 0; i <= 22; i++) {
      const a = (i / 22) * TAU;
      const r = c.r * 0.56 * grow * (0.88 + 0.24 * sfHash(c.seed + (i % 22)));
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.fill();
    ctx.lineJoin = 'round';
    const lines = [[7, '#130e1b', 1], [2.6, c.hot ? '#ffb45a' : '#8b8894', c.hot ? 1 - clamp(c.t / 0.8, 0, 1) : 0.35]];
    for (const [w, color, a] of lines) {
      if (a <= 0) continue;
      ctx.globalAlpha = (1 - k * k) * a;
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const q = (i / 9) * TAU + (sfHash(c.seed + i * 3) - 0.5) * 0.5;
        const far = c.r * (0.86 + 0.5 * sfHash(c.seed + i * 5)) * grow;
        const turn = (sfHash(c.seed + i * 7) - 0.5) * 0.5;
        ctx.moveTo(Math.cos(q) * c.r * 0.3, Math.sin(q) * c.r * 0.3);
        ctx.lineTo(Math.cos(q + turn) * far * 0.62, Math.sin(q + turn) * far * 0.62);
        ctx.lineTo(Math.cos(q - turn * 0.4) * far, Math.sin(q - turn * 0.4) * far);
        if (i % 2) {
          ctx.moveTo(Math.cos(q + turn) * far * 0.62, Math.sin(q + turn) * far * 0.62);
          ctx.lineTo(Math.cos(q + turn * 2.4) * far * 0.92, Math.sin(q + turn * 2.4) * far * 0.92);
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 인물 아래: 갈라진 땅 · 물무늬 · 누운 다리 · 도는 다리 · 긴 몸
  function drawUnder(state) {
    for (const c of cracks) drawCrack(c);
    ctx.save();
    ctx.lineCap = 'round';
    for (const dip of dips) {
      const k = dip.t / 1.1;
      ctx.globalAlpha = 0.5 * (1 - k);
      ctx.strokeStyle = '#a8c4d4';
      ctx.lineWidth = 2.4;
      for (const q of [0, 0.35]) {
        const r = dip.r * (0.35 + 0.9 * clamp(k - q * 0.4, 0, 1));
        ctx.beginPath();
        ctx.ellipse(dip.x, dip.y, r, r * 0.42, 0, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.restore();
    const { boss, moves } = state;
    // 잠긴 이무기가 움직이는 자리: 물이 끓는다
    if (boss && boss.type === 'imugi' && boss.state === 'passAim') churn(boss.x, boss.y, 70);
    if (moves) for (const lane of moves.lanes) if (lane.kind === 'armWhirl') whirlArm(state, lane);
    for (const slap of slaps) if (!slap.tall) lyingArm(slap, octoSkin(state));
    const body = longBody(state);
    if (!body) return;
    if (boss.state === 'pass') {
      // 솟는 데와 들어가는 데: 갯벌이 끓는다
      const { lane } = boss;
      if (lane.pos - lane.tail < 60) churn(lane.x, lane.y, 66);
      if (lane.pos > lane.len - 60) churn(lane.x + lane.dx * lane.len, lane.y + lane.dy * lane.len, 66);
    }
    // 에워쌀 때 솟아 나오는 동안은 앞쪽 마디부터 보인다
    const all = body.shown === undefined ? body.n : Math.ceil(body.n * body.shown);
    const white = boss.flash > 0 ? Math.min(0.14, boss.flash * 1.6) : 0;
    onLane(boss, () => sbWithSkin(boss.look || 0, () => sbSnake(ctx, body.n, (i, o) => { body.spot(i, o); if (i > all) o.hide = true; }, all > 1 ? body.head : null, white)));
  }
  // 몸이 땅에 잠긴 자리: 뒤에는 어두운 구덩이, 앞에는 밀려 올라온 진흙(잘린 듯 보이지 않게)
  function pit(e, half, front) {
    const p = baPoseFor(e);
    if (p.sink < 0.02 || p.alt > 0) return;
    const w = half * p.s * clamp(p.sink * 5, 0.3, 1) * (p.sink > 0.97 ? 0.72 : 1);
    ctx.save();
    ctx.translate(e.x, e.y + 5);
    ctx.globalAlpha = clamp(p.sink * 6, 0, 1);
    if (!front) {
      ctx.fillStyle = 'rgba(12,10,20,0.78)';
      ctx.beginPath();
      ctx.ellipse(0, 0, w, w * 0.3, 0, 0, TAU);
      ctx.fill();
    } else {
      const n = 11;
      for (const line of [true, false]) for (let i = 0; i < n; i++) {
        const a = (Math.PI * (i + 0.5)) / n;
        const r = w * (0.12 + 0.07 * sfHash(i + 3));
        const x = Math.cos(a) * w;
        const y = Math.sin(a) * w * 0.3 - r * 0.3 + Math.sin(clock * 10 + i * 1.9) * 2.2;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.25, r * 0.76, 0, 0, TAU);
        if (line) {
          ctx.strokeStyle = '#17121f';
          ctx.lineWidth = 5;
          ctx.stroke();
          continue;
        }
        ctx.fillStyle = SF_MUD[i % 2];
        ctx.fill();
        ctx.fillStyle = SF_MUD[2];
        ctx.beginPath();
        ctx.ellipse(x - r * 0.3, y - r * 0.32, r * 0.56, r * 0.2, -0.2, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  function churn(x, y, r) {
    ctx.save();
    for (let i = 0; i < 7; i++) {
      const a = clock * 3 + (i / 7) * TAU;
      const q = 0.55 + 0.45 * sfHash(i);
      ctx.fillStyle = SF_MUD[i % 3];
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * r * q, y + Math.sin(a) * r * 0.42 * q, 15 - 5 * q, 8 + 3 * Math.sin(clock * 12 + i), 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
  function whirlArm(state, lane) {
    const grow = lane.on ? 1 : 0.18 + 0.3 * clamp((state.t - lane.at) / (lane.go - lane.at), 0, 1);
    const out = grow * clamp((lane.end - state.t) / 0.35, 0, 1);
    const n = 12;
    const dir = Math.sign(lane.spin);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const r = 18 + (lane.len - 18) * out * u;
      const lag = -dir * 0.018 * Math.sin(u * 6 - clock * 7) * u;
      pts[i * 2] = lane.x + Math.cos(lane.a + lag) * r;
      pts[i * 2 + 1] = lane.y - 4 + Math.sin(lane.a + lag) * r;
    }
    sbWithSkin(octoSkin(state), () => sbTentacle(ctx, pts, lane.half * 0.9, lane.half * 0.42, { suck: dir, ink: 2.4 }));
  }

  // 깊이 정렬에 끼는 것: 솟아 있는 다리 · 물기둥
  function collect(push, state) {
    const mb = state.director && state.director.midboss;
    if (mb && !mb.dead && mb.kind === 'kingOcto') for (const arm of mb.arms) if (state.t >= arm.up - 0.06 && state.t < arm.end && near(arm.x, arm.y, 170)) push(arm.y, { arm });
    for (const slap of slaps) if (slap.tall && near(slap.x, slap.y, 170)) push(slap.y, { slap });
    if (state.moves) for (const mover of state.moves.movers) if (mover.kind === 'spout' && near(mover.x, mover.y, 170)) push(mover.y, { spout: mover });
  }
  function drawItem(ref, state) {
    if (ref.arm) {
      const { arm } = ref;
      const up = easeOutCubic(clamp((state.t - arm.up + 0.06) / 0.16, 0, 1)) * clamp((arm.end - state.t) / 0.25, 0, 1);
      const spec = SHORE_BOSS.kingOcto;
      const fall = arm.slap && state.t >= arm.slap - 0.09 ? clamp((state.t - arm.slap + 0.09) / 0.09, 0, 1) : 0;
      standingArm(arm.x, arm.y, 15, SF_ARM_TALL, arm.slap ? spec.slapLen : 0, arm.a, fall ? 1 : up, easeInCubic(fall), arm.x * 0.13, octoSkin(state));
    } else if (ref.slap) {
      const { slap } = ref;
      const up = slap.t < 0.09 ? slap.t / 0.09 : 1 - easeInCubic(clamp((slap.t - 0.3) / 0.3, 0, 1));
      standingArm(slap.x, slap.y, slap.w, slap.tall, 0, 0, up, 0, slap.seed, octoSkin(state));
    } else spout(ref.spout, state);
  }
  // 물기둥: 땅에서 하늘로 감아 오르는 물. 위로 갈수록 벌어진다
  function spout(mover, state) {
    const grow = mover.on ? 1 : 0.24 + 0.4 * clamp((state.t - mover.at) / (mover.go - mover.at), 0, 1);
    const fade = clamp((mover.end - state.t) / 0.5, 0, 1);
    const h = 176 * grow * (0.4 + 0.6 * fade);
    const n = 10;
    const wide = u => mover.r * (0.62 - 0.3 * Math.sin(u * Math.PI * 0.72) + 0.95 * u * u) * (0.6 + 0.4 * grow);
    const bend = u => Math.sin(clock * 7 + u * 4.4 + mover.id) * 10 * u;
    ctx.save();
    ctx.translate(mover.x, mover.y);
    ctx.globalAlpha = fade;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= n; i++) ctx.lineTo(bend(i / n) - wide(i / n), (-h * i) / n);
    ctx.ellipse(bend(1), -h, wide(1), wide(1) * 0.3, 0, Math.PI, TAU);
    for (let i = n; i >= 0; i--) ctx.lineTo(bend(i / n) + wide(i / n), (-h * i) / n);
    ctx.ellipse(0, 0, wide(0) * 1.25, wide(0) * 0.42, 0, 0, Math.PI);
    ctx.closePath();
    ctx.strokeStyle = '#0f2438';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#3a86b8';
    ctx.fill();
    // 감아 오르는 물살: 밝은 띠가 위로 흐른다
    for (const [w, color, off] of [[7, '#6cc0e2', 0], [3, '#e8fbff', 0.07]]) {
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const u = (i / 6 + clock * 0.75 + off) % 1;
        const v = Math.min(1, u + 0.13);
        ctx.moveTo(bend(u) - wide(u) * 0.86, -h * u);
        ctx.quadraticCurveTo(bend(u), -h * u + wide(u) * 0.5, bend(v) + wide(v) * 0.86, -h * v);
      }
      ctx.stroke();
    }
    // 입구와 발치의 거품
    ctx.fillStyle = '#1f4f74';
    ctx.beginPath();
    ctx.ellipse(bend(1), -h, wide(1) * 0.84, wide(1) * 0.2, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f2fdff';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + clock * 5;
      const r = 5 + 3 * sfHash(i);
      const x = Math.cos(a) * wide(0) * 1.3;
      const y = Math.sin(a) * wide(0) * 0.42;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, TAU);
    }
    ctx.fill();
    ctx.restore();
  }

  // ───────────────────────── 빛 ─────────────────────────
  function addLights(lighting, state) {
    const mb = state.director && state.director.midboss;
    if (mb && !mb.dead && owns(mb.kind) && !(stage && stage.cue(mb))) lighting.add(mb.x, mb.y - 80, mb.phase2 ? 210 : 180, 0.72, '#ff8a3a', 0.12);
    if (state.moves) {
      for (const mover of state.moves.movers) if (near(mover.x, mover.y, 90)) lighting.add(mover.x, mover.y - 20, mover.kind === 'spout' ? 110 : 60, 0.6, '#a8dcff', 0.1);
      for (const arc of state.moves.arcs) if (arc.kind === 'claw' && arc.on) lighting.add(arc.x, arc.y, 150, 0.85, '#ff9a4a', 0.2);
    }
    for (const bolt of bolts) lighting.add(bolt.x, bolt.y - 40, 240 * (1 - bolt.t / 0.42), 1, '#ffd0c0', 0.3);
    for (const shot of state.enemyShots) if (shot.kind === 'water') lighting.add(shot.x, shot.y, 44, 0.6);
    const { boss } = state;
    const body = longBody(state);
    if (!body) return;
    // 긴 몸이 어둠에 묻히지 않게 마디 몇 개에 빛을 단다
    const o = { x: 0, y: 0, a: 0, s: 1, hide: false };
    for (let i = 1; i < body.n; i += 3) {
      body.spot(i, o);
      if (o.hide) continue;
      let { x, y } = o;
      if (boss.state === 'pass') {
        x = boss.lane.x + boss.lane.dx * o.x;
        y = boss.lane.y + boss.lane.dy * o.x;
      } else {
        x += boss.sp.ring.x;
        y += boss.sp.ring.y;
      }
      if (near(x, y, 90)) lighting.add(x, y, 96, 0.55);
    }
  }
  // 어둠 위: 눈 · 불
  function drawGlow(state) {
    const mb = state.director && state.director.midboss;
    if (mb && !mb.dead && owns(mb.kind) && near(mb.x, mb.y, 260)) drawBossGlow(ctx, mb.kind, baPoseFor(mb));
    const { boss } = state;
    if (!boss || boss.type !== 'imugi' || boss.state === 'dead') return;
    const body = longBody(state);
    if (!body) {
      const p = baPoseFor(boss);
      if (p.sink < 0.98) drawBossGlow(ctx, 'imugi', p);
      return;
    }
    if (!body.head) return;
    onLane(boss, () => {
      ctx.globalCompositeOperation = 'screen';
      sbSnakeGlow(ctx, body.head, (x, y, r, color, a) => {
        ctx.globalAlpha = a;
        ctx.drawImage(glowSprite(color, 128), x - r, y - r, r * 2, r * 2);
        ctx.globalAlpha = 1;
      });
    });
  }

  // ───────────────────────── 어둠 위의 공격 ─────────────────────────
  function drawWorld(state) {
    const { moves } = state;
    if (swing) drawSwing();
    if (moves) {
      for (const mover of moves.movers) if (mover.kind === 'bubble') drawBubble(state, mover);
      for (const arc of moves.arcs) if (arc.kind === 'claw' && arc.on) drawThrown(state, arc);
      if (moves.lanes.some(lane => lane.kind === 'armWhirl')) drawPull(state);
    }
    for (const ray of rays) drawRay(ray);
    for (const bolt of bolts) drawBolt(bolt);
    drawWater(state);
  }
  // 집게가 쓸고 간 자취: 붉은 테를 두른 흰 초승달
  function drawSwing() {
    const k = clamp(swing.t / 0.17, 0, 1);
    const fade = 1 - clamp((swing.t - 0.1) / 0.24, 0, 1);
    const from = swing.a - swing.side * swing.half;
    const to = swing.a + swing.side * swing.half;
    const lead = lerp(from, to, easeOutCubic(k));
    const back = lerp(from, lead, clamp(swing.t / 0.34, 0, 1) * 0.7);
    ctx.save();
    ctx.translate(swing.x, swing.y);
    for (const [r, w, color, a] of [[0.72, 96, '#ff4a40', 0.34], [0.8, 46, '#ff9a80', 0.55], [0.86, 17, '#fff2ea', 0.95]]) {
      ctx.globalAlpha = a * fade;
      ctx.strokeStyle = color;
      ctx.lineWidth = w * fade;
      ctx.beginPath();
      ctx.arc(0, 0, swing.r1 * r, back, lead, swing.side < 0);
      ctx.stroke();
    }
    ctx.restore();
  }
  // 거품: 붉은 테를 두른 큰 물방울
  function drawBubble(state, mover) {
    if (!near(mover.x, mover.y, 40)) return;
    const k = mover.on ? 1 : clamp((state.t - mover.at) / (mover.go - mover.at), 0, 1);
    const wob = Math.sin(clock * 5 + mover.id) * 0.05;
    const r = mover.r * (0.25 + 0.75 * easeOutCubic(k));
    ctx.save();
    ctx.translate(mover.x, mover.y - 8);
    ctx.scale(1 + wob, 1 - wob);
    ctx.fillStyle = 'rgba(255,170,166,0.26)';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(38,2,14,0.72)';
    ctx.lineWidth = 5.4;
    ctx.stroke();
    ctx.strokeStyle = mover.on ? '#ff5a58' : '#ff9a90';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.7, Math.PI * 1.1, Math.PI * 1.5);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(r * 0.36, r * 0.36, r * 0.12, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  // 던진 집게: 빙글빙글 돌며 날아온다(그림자가 땅에 남는다)
  function drawThrown(state, arc) {
    const mb = state.director && state.director.midboss;
    const spin = clock * 17 * (arc.a1 > arc.a0 ? 1 : -1);
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#050410';
    ctx.beginPath();
    ctx.ellipse(arc.x, arc.y + 14, 44, 16, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    const s = (arc.half / 56) * 0.98;
    ctx.translate(arc.x, arc.y - 22);
    ctx.rotate(spin);
    ctx.translate(0, 74 * s);
    const claw = { x: 0, y: 0, a: 0, open: 0.34, s };
    sbWithSkin(mb ? mb.look || 0 : 0, () => sbClawBody(ctx, claw));
    ctx.globalCompositeOperation = 'screen';
    sbClawLight(ctx, claw, true, 1.2, (x, y, r, color, a) => {
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(glowSprite(color, 128), x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    });
    ctx.restore();
  }
  // 소용돌이: 가운데로 감겨 드는 물결(내가 끌려가는 까닭)
  function drawPull(state) {
    const mb = state.director && state.director.midboss;
    if (!mb || !mb.sp || !(mb.sp.k > 0)) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#cfeaf8';
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.4 * mb.sp.k;
    ctx.beginPath();
    for (let i = 0; i < 22; i++) {
      const q = 1 - ((clock * (0.5 + (i % 4) * 0.08) + i * 0.37) % 1);
      const r = 60 + 370 * q;
      const a = (i / 22) * TAU + mb.sp.dir * (clock * 0.9 + (1 - q) * 1.6);
      ctx.moveTo(mb.x + Math.cos(a) * r, mb.y - 14 + Math.sin(a) * r);
      ctx.arc(mb.x, mb.y - 14, r, a, a + mb.sp.dir * 0.3, mb.sp.dir < 0);
    }
    ctx.stroke();
    ctx.restore();
  }
  // 여의주 빛줄기: 등대 불빛이 땅을 긋는다
  function drawRay(ray) {
    const k = ray.t / 0.46;
    const w = ray.half * 2 * (ray.t < 0.06 ? 0.4 + (ray.t / 0.06) * 0.8 : 1.2 * (1 - k * k));
    if (w <= 0) return;
    ctx.save();
    ctx.translate(ray.x, ray.y);
    ctx.rotate(ray.a);
    ctx.globalAlpha = 1 - k * k;
    for (const [share, color] of [[1.7, 'rgba(255,60,40,0.3)'], [1, 'rgba(255,120,70,0.75)'], [0.5, '#fff0c8'], [0.2, '#ffffff']]) {
      ctx.fillStyle = color;
      ctx.fillRect(0, (-w * share) / 2, ray.len, w * share);
    }
    ctx.restore();
  }
  // 하늘에서 떨어진 번개: 굵은 줄기 하나와 갈라진 가지 셋, 땅에 번지는 빛
  function drawBolt(bolt) {
    const k = bolt.t / 0.42;
    const flick = k > 0.3 && k < 0.42 ? 0.3 : 1; // 한 번 깜빡인다
    const at = i => bolt.x + (sfHash(bolt.seed + i) - 0.5) * 92 * (1 - i / 9) + 46 * (1 - i / 9);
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
        ctx.lineTo(at(i) + side * (34 + 20 * sfHash(bolt.seed + i * 3)), y(i) + 46);
        ctx.lineTo(at(i) + side * (48 + 40 * sfHash(bolt.seed + i * 5)), y(i) + 104);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 1 - k;
    const r = 96 * (0.7 + 0.5 * k);
    ctx.drawImage(glowSprite('#ffb09a', 128), bolt.x - r, bolt.y - r * 0.7, r * 2, r * 1.4);
    ctx.restore();
  }
  // 물대포의 물덩이: 붉은 테를 두른 물방울(날아가는 쪽이 둥글다)
  function drawWater(state) {
    for (const shot of state.enemyShots) {
      if (shot.kind !== 'water' || !near(shot.x, shot.y, 30)) continue;
      const { r } = shot;
      ctx.save();
      ctx.globalAlpha = clamp(shot.life / 0.2, 0, 1);
      ctx.translate(shot.x, shot.y);
      ctx.rotate(Math.atan2(shot.vy, shot.vx));
      ctx.beginPath();
      ctx.moveTo(-r * 2.5, 0);
      ctx.quadraticCurveTo(-r * 0.6, -r * 1.15, r * 0.2, -r);
      ctx.arc(r * 0.2, 0, r, -Math.PI / 2, Math.PI / 2);
      ctx.quadraticCurveTo(-r * 0.6, r * 1.15, -r * 2.5, 0);
      ctx.closePath();
      ctx.fillStyle = '#2f7fae';
      ctx.strokeStyle = 'rgba(38,2,14,0.8)';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = '#ff4a48';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fill();
      ctx.fillStyle = '#d8f4ff';
      ctx.beginPath();
      ctx.arc(r * 0.35, -r * 0.3, r * 0.4, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }
  // 먹물: 화면에 튄 얼룩이 흘러내린다. 가운데(주인공)와 보스가 있는 아래 가운데는 비워 두고, 빨간 예고는 이 위에 그려진다
  const SF_INK = [-2.75, -2.1, -1.45, -0.85, -0.3, 0.42, 1.02, 2.14, 2.72];
  function drawInk() {
    if (ink <= 0) return;
    const past = inkMax - ink;
    const splat = easeOutCubic(clamp(past / 0.18, 0, 1));
    const w = camera.viewW;
    const h = camera.viewH;
    const spots = SF_INK.map((a, i) => [camera.x + Math.cos(a) * w * (0.4 + 0.12 * sfHash(i + 20)), camera.y + Math.sin(a) * h * (0.31 + 0.12 * sfHash(i + 40)) + past * 4, w * (0.15 + 0.08 * sfHash(i + 60)) * splat]);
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
      // 흘러내리는 줄기: 끝이 방울졌다
      for (let j = 0; j < 3; j++) {
        const dx = x + r * (j - 1) * 0.5 + r * 0.12 * sfHash(i * 5 + j);
        const wide = r * (0.055 + 0.045 * sfHash(i * 3 + j));
        const to = y + r * (0.95 + 0.4 * sfHash(i * 7 + j) + past * (0.05 + 0.07 * sfHash(i + j * 9)));
        // 얼룩과 같은 방향으로 돌려야 겹친 데가 뚫리지 않는다
        ctx.moveTo(dx + wide, y);
        ctx.lineTo(dx + wide, to);
        ctx.arc(dx, to, wide * 1.35, 0, Math.PI);
        ctx.lineTo(dx - wide, y);
      }
      // 튄 방울
      for (let j = 0; j < 4; j++) {
        const q = sfHash(i * 7 + j) * TAU;
        const far = r * (1.32 + 0.3 * sfHash(i + j));
        const drop = r * (0.06 + 0.08 * sfHash(i + j * 3));
        ctx.moveTo(x + Math.cos(q) * far + drop, y + Math.sin(q) * far);
        ctx.arc(x + Math.cos(q) * far, y + Math.sin(q) * far, drop, 0, TAU);
      }
    });
    ctx.fill();
    // 젖은 윤기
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
    drawEnemy(e, t) { if (e.kind === 'kingCrab') paintCrab(e, t); else paintOcto(e, t); },
    drawBoss(boss, t, player) { paintImugi.player = player; paintImugi(boss, t); },
    // 처음 쓰는 순간 멈칫하지 않게(판 앞머리에 한 번)
    warm() { baPose(); },
  };
}
