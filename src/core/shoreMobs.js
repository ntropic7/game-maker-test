// v0.33 갯마을 몹의 제 움직임(수치 config SHORE_MOBS). 맡은 일은 과수원과 같아서(enemy.kind) 여기에는 다른 것만 있다.
//   게(moth)       옆으로 갈지자를 그리며 온다            crabLean · crabPace
//   짱뚱어(biter)   톡톡 튄다                            skipPace · skipAir(그림이 읽는 뜬 높이)
//   조개(burr)      닫히면 단단하고, 벌린 입으로 진주를 쏜다  updateClam · clamArmor(damage.js가 읽는다)
//   해파리(wisp)    밀물에만 산다. 잠겼다 떠올라 전기 고리   updateJelly · spawnJelly
// enemies.js · director.js · damage.js가 부르므로 이 파일은 그 셋을 import하지 않는다(쏘기 · 쓰러뜨리기는 부르는 쪽이 넘긴다)
// 상태(그림 계약): clam.state 'walk'(닫힘) | 'charge'(벌리는 중) | 'open'(벌린 채) | 'dig'(파고든 동안, airborne) | 'rise' · clam.timer · clam.aimA(겨눈 각)
//                 jelly.phase 'float' | 'blinkAim'(잠김) | 'fuse'(전기를 모음) | 'dry'(물이 빠져 마름) · jelly.t
import { ENEMIES, PLAYER, SHORE_MOBS, SPINES } from './config.js';
import { TAU, clamp, dist2 } from './math.js';
import { emit, newId } from './run.js';
import { tideHeight, towardLand, wetAt } from './tideField.js';

const smDir = { x: 0, y: 0 };
const smFrac = v => v - Math.floor(v);

// ── 게 ── 옆걸음: period초 동안 한쪽으로 비껴 오다 반대쪽으로 바꾼다. 꺾이는 순간이 짧아 "척척" 방향을 튼다
export function crabLean(t, phase) {
  const { lean, period } = SHORE_MOBS.crab;
  return clamp(Math.sin((t * Math.PI) / period + phase) * 5, -1, 1) * lean;
}
export const crabPace = SHORE_MOBS.crab.pace;

// ── 짱뚱어 ── 뜬 동안 빠르고, 내려앉으면 잠깐 멈춘다
const skipBeat = (t, phase) => smFrac(t / SHORE_MOBS.skipper.hop + phase);
export function skipPace(t, phase) {
  const { air, fast, slow } = SHORE_MOBS.skipper;
  return skipBeat(t, phase) < air ? fast : slow;
}
export function skipAir(t, phase) {
  const k = skipBeat(t, phase) / SHORE_MOBS.skipper.air;
  return k < 1 ? 4 * k * (1 - k) : 0;
}

// ── 조개 ──
export const clamOpen = clam => clam.state === 'charge' || clam.state === 'open';
export const clamArmor = clam => (clamOpen(clam) || clam.stun > 0 || clam.frozenUntil > 0 ? 1 : SHORE_MOBS.clam.armor);

export function updateClam(state, clam, dt, taunt) {
  const spec = SHORE_MOBS.clam;
  const { player } = state;
  clam.cooldown -= dt;
  if (clam.state !== 'walk') {
    clam.timer -= dt;
    if (clam.timer > 0) return;
    if (clam.state === 'charge') {
      const shots = clam.elite ? spec.eliteShots : spec.shots;
      for (let i = 0; i < shots; i++) pearl(state, clam, clam.aimA + (i - (shots - 1) / 2) * spec.spread, spec);
      emit(state, 'clamFire', { id: clam.id, x: clam.x, y: clam.y, count: shots, angle: clam.aimA, elite: Boolean(clam.elite) });
      clam.state = 'open';
      clam.timer = spec.open;
    } else if (clam.state === 'open') {
      clam.state = 'walk';
      clam.cooldown = spec.rest;
    } else if (clam.state === 'dig') {
      const spot = clamSpot(state);
      clam.x = spot.x;
      clam.y = spot.y;
      clam.airborne = false;
      clam.state = 'rise';
      clam.timer = spec.rise;
      emit(state, 'clamRise', { id: clam.id, x: clam.x, y: clam.y, dur: spec.rise });
    } else {
      clam.state = 'walk';
      clam.cooldown = Math.max(clam.cooldown, 0.5);
    }
    return;
  }
  const dx = player.x - clam.x;
  const dy = player.y - clam.y;
  const d2 = dx * dx + dy * dy;
  clam.facing = dx > 0 ? 1 : -1;
  if (taunt || state.phase !== 'playing') return;
  if (d2 > spec.digAt * spec.digAt) {
    clam.state = 'dig';
    clam.timer = spec.dig;
    clam.airborne = true;
    emit(state, 'clamDig', { id: clam.id, x: clam.x, y: clam.y });
  } else if (clam.cooldown <= 0 && d2 <= ENEMIES.burr.fireRange * ENEMIES.burr.fireRange) {
    clam.state = 'charge';
    clam.timer = ENEMIES.burr.telegraph;
    clam.aimA = Math.atan2(dy, dx);
    emit(state, 'burrCharge', { id: clam.id, x: clam.x, y: clam.y, count: clam.elite ? spec.eliteShots : spec.shots, dur: ENEMIES.burr.telegraph, elite: Boolean(clam.elite), look: 'clam', angle: clam.aimA });
  }
}

// 솟을 자리: 가던 쪽 앞. 서 있으면 아무 쪽이나. 내 발밑이나 맵 끝에는 솟지 않는다
function clamSpot(state) {
  const { player, world, rng } = state;
  const { near } = SHORE_MOBS.clam;
  const ahead = player.moving ? Math.atan2(player.vy, player.vx) : rng.range(0, TAU);
  for (let i = 0; i < 8; i++) {
    const a = ahead + rng.range(-0.8, 0.8) + (i >> 1) * (i % 2 ? 0.7 : -0.7);
    const r = rng.range(near[0], near[1]);
    const x = player.x + Math.cos(a) * r;
    const y = player.y + Math.sin(a) * r;
    if (x > 40 && x < world.width - 40 && y > 60 && y < world.height - 40) return { x, y };
  }
  return { x: clamp(player.x + near[0], 40, world.width - 40), y: clamp(player.y - near[0], 60, world.height - 40) };
}

function pearl(state, clam, angle, spec) {
  const shots = state.enemyShots;
  shots.push({ id: newId(state), x: clam.x, y: clam.y - 6, vx: Math.cos(angle) * spec.shotSpeed, vy: Math.sin(angle) * spec.shotSpeed, life: spec.shotLife, r: SPINES.r + 1, kind: 'spine', look: 'pearl', from: 'clam' });
  if (shots.length > SPINES.cap) shots.splice(0, shots.length - SPINES.cap);
}

// ── 해파리 ──
// 나올 자리: 내 둘레의 물 위. 물이 곧 빠지거나 자리를 못 찾으면 null
export function jellySpot(state) {
  const { tide, player, world, rng } = state;
  const spec = SHORE_MOBS.jelly;
  if (!tide || tide.phase !== 'high' || tide.dur - tide.t < spec.lastCall) return null;
  for (let i = 0; i < 10; i++) {
    const a = rng.range(0, TAU);
    const r = rng.range(spec.from[0], spec.from[1]);
    const x = player.x + Math.cos(a) * r;
    const y = player.y + Math.sin(a) * r;
    if (x > 20 && x < world.width - 20 && y > 40 && y < world.height - 20 && tideHeight(x, y) < 0.8) return { x, y };
  }
  return null;
}

// boom(state, jelly, r): 고리가 터질 때 부르는 쪽이 피해를 준다(beasts.jellyZap). dryUp(state, jelly): 말라 쓰러짐
export function updateJelly(state, jelly, dt, taunt, slow, boom, dryUp) {
  const spec = SHORE_MOBS.jelly;
  const base = ENEMIES.wisp;
  const { player } = state;
  jelly.t += dt;
  const wet = wetAt(state, jelly.x, jelly.y);
  if (jelly.phase === 'dry') {
    if (wet) { jelly.phase = 'float'; jelly.t = 0; } else if (jelly.t >= spec.dry) dryUp(state, jelly);
    return;
  }
  if (jelly.phase === 'blinkAim') {
    if (jelly.t < base.blinkAim) return;
    jelly.x = jelly.tx;
    jelly.y = jelly.ty;
    jelly.airborne = false;
    jelly.phase = 'fuse';
    jelly.t = 0;
    emit(state, 'wispBlink', { x: jelly.x, y: jelly.y, id: jelly.id, r: jelly.ringR, look: 'jelly' });
    return;
  }
  if (jelly.phase === 'fuse') {
    if (jelly.t < base.fuse) return;
    boom(state, jelly, jelly.ringR);
    jelly.phase = 'float';
    jelly.t = 0;
    jelly.cooldown = spec.rest;
    return;
  }
  if (!wet) {
    jelly.phase = 'dry';
    jelly.t = 0;
    return;
  }
  jelly.cooldown -= dt;
  const target = taunt || player;
  const dx = target.x - jelly.x;
  const dy = target.y - jelly.y;
  const d = Math.hypot(dx, dy) || 1;
  jelly.facing = dx > 0 ? 1 : -1;
  if (jelly.cooldown <= 0 && d <= base.triggerRange && state.phase === 'playing') {
    if (divePoint(state, jelly, target, taunt ? 0 : base.lead)) {
      jelly.phase = 'blinkAim';
      jelly.t = 0;
      jelly.airborne = true; // 물속에 있는 동안은 맞지 않는다
      emit(state, 'jellyDive', { x: jelly.x, y: jelly.y, tx: jelly.tx, ty: jelly.ty, id: jelly.id });
      return;
    }
    jelly.cooldown = 0.6;
  }
  // 물가에 닿으면 뭍으로 오르지 못하고 물가를 따라 미끄러진다
  const wobble = Math.sin(state.t * 2.1 + jelly.id) * 0.5;
  let mx = dx / d - (dy / d) * wobble;
  let my = dy / d + (dx / d) * wobble;
  const { level } = state.tide;
  if (tideHeight(jelly.x + mx * 14, jelly.y + my * 14) > level - 0.03) {
    towardLand(jelly.x, jelly.y, smDir);
    const into = mx * smDir.x + my * smDir.y;
    if (into > 0) {
      mx -= smDir.x * (into + 0.25);
      my -= smDir.y * (into + 0.25);
    }
  }
  const len = Math.hypot(mx, my) || 1;
  const pulse = 0.55 + 0.9 * Math.max(0, Math.sin(state.t * 3.4 + jelly.id)); // 갓을 오므릴 때마다 쭉 나아간다
  jelly.x += (mx / len) * jelly.speed * pulse * slow * dt;
  jelly.y += (my / len) * jelly.speed * pulse * slow * dt;
}

// 떠오를 자리: 내가 갈 자리에서 해파리 쪽으로 물러나며 처음 만나는 물. 내게서 너무 멀면 잠기지 않는다
function divePoint(state, jelly, target, lead) {
  const { player, world, tide } = state;
  const gx = clamp(target.x + player.vx * lead, 20, world.width - 20);
  const gy = clamp(target.y + player.vy * lead, 40, world.height - 20);
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const x = gx + ((jelly.x - gx) * i) / n;
    const y = gy + ((jelly.y - gy) * i) / n;
    if (tideHeight(x, y) > tide.level - 0.06) continue;
    if (dist2(x, y, target.x, target.y) > (SHORE_MOBS.jelly.reach + PLAYER.radius) ** 2) return false;
    jelly.tx = x;
    jelly.ty = y;
    return true;
  }
  return false;
}
