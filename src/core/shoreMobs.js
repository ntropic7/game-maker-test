// v0.33 갯마을 몹의 제 움직임(수치 config SHORE_MOBS). 맡은 일은 과수원과 같아서(enemy.kind) 여기에는 다른 것만 있다.
//   게(moth)       모두 한 박자로 옆걸음한다: 떼가 나를 가운데 두고 돌다가 함께 멈추고 거꾸로 돈다   crabBeat
//   날치(moth, 물 위)  떼 하나가 한 몸으로 헤엄쳐 와 한꺼번에 뛰어올라 덮치고, 지나쳤다가 돌아온다      updateSchools · updateFish
//   짱뚱어(biter)   톡톡 튄다                            skipPace · skipAir(그림이 읽는 뜬 높이)
//   조개(burr)      닫히면 단단하고, 벌린 입으로 진주를 쏜다. 물이 들면 바닥에 잠긴다  updateClam · clamArmor(damage.js가 읽는다)
//   해파리(wisp)    밀물에만 산다. 잠겼다 떠올라 전기 고리. 해파리 밭(mine)은 떠 있기만 한다   updateJelly
// enemies.js · director.js · damage.js가 부르므로 이 파일은 그 셋을 import하지 않는다(쏘기 · 쓰러뜨리기는 부르는 쪽이 넘긴다)
// 상태(그림 계약): clam.state 'walk'(닫힘) | 'charge'(벌리는 중) | 'open'(벌린 채) | 'dig'(파고든 동안, airborne) | 'rise' · clam.timer · clam.aimA(겨눈 각)
//                 jelly.phase 'float' | 'blinkAim'(잠김) | 'fuse'(전기를 모음) | 'dry'(물이 빠져 마름) | 'rise'(밭이 솟는 중) | 'sink'(밭이 사라지는 중) · jelly.t
//                 fish.swim 'swim' | 'aim'(지느러미를 세웠다) | 'leap'(뛰는 중) | 'flop'(물이 빠져 파닥인다) · fish.air(뜬 높이 0~1) · fish.heading(가는 쪽)
//   state.schools = [{ id, x, y, a, phase 'cruise' | 'aim' | 'leap' | 'past', t, tx, ty, left(살아 있는 마릿수), side }]
import { ENEMIES, PLAYER, SHORE_MOBS, SPINES, THREAD, TIDE } from './config.js';
import { TAU, clamp, dist2 } from './math.js';
import { emit, newId } from './run.js';
import { tideHeight, towardLand, wetAt } from './tideField.js';

const smDir = { x: 0, y: 0 };
const smFrac = v => v - Math.floor(v);

// ── 게 ── walk초 동안 한쪽으로 척척 걷고 rest초 함께 멈춰 집게를 든 뒤 반대쪽으로 간다. 박자는 온 떼가 같다
const crabNow = { lean: 0, pace: 0, rest: false };
export function crabBeat(t) {
  const { lean, walk, rest, pace } = SHORE_MOBS.crab;
  const lap = walk + rest;
  const n = Math.floor(t / lap);
  const k = t - n * lap;
  crabNow.rest = k >= walk;
  crabNow.lean = n % 2 ? -lean : lean;
  // 떼고 멎는 순간만 부드럽게(0.1초)
  crabNow.pace = crabNow.rest ? 0 : pace * clamp(Math.min(k, walk - k) / 0.1, 0.25, 1);
  return crabNow;
}

// ── 날치 떼 ──
// 떼의 가운데가 먼저 움직이고(틱마다 한 번) 마리마다 제자리를 따라간다. 뭍에는 오르지 못한다
export function updateSchools(state, dt) {
  const { schools, player, tide } = state;
  if (!schools || !schools.length || !tide) return;
  const S = SHORE_MOBS.fish;
  const sea = Boolean(state.sail && state.sail.on);
  const flee = tide.phase === 'ebb' || tide.phase === 'low';
  const thread = state.thread;
  for (const school of schools) {
    school.t += dt;
    const pace = school.speed * TIDE.swim * dt;
    if (school.phase === 'aim') {
      if (school.t >= S.warn) {
        school.phase = 'leap';
        school.t = 0;
        emit(state, 'fishLeap', { x: school.x, y: school.y, a: school.a, n: school.left, dur: S.leap });
      }
      school.x += Math.cos(school.a) * pace * 0.5;
      school.y += Math.sin(school.a) * pace * 0.5;
      continue;
    }
    if (school.phase === 'leap') {
      const go = (S.leapLen / S.leap) * dt;
      school.x += Math.cos(school.a) * go;
      school.y += Math.sin(school.a) * go;
      if (school.t >= S.leap) { school.phase = 'past'; school.t = 0; }
      continue;
    }
    // 겨눌 곳: 내 앞길. 다올이 실로 빛을 모으면 그 빛으로 온다. 물이 빠지면 나에게서 멀리 달아난다
    let tx = player.x + player.vx * S.lead;
    let ty = player.y + player.vy * S.lead;
    if (thread && thread.lureOn && dist2(school.x, school.y, thread.lureX, thread.lureY) < THREAD.lureRange ** 2) { tx = thread.lureX; ty = thread.lureY; }
    let want = Math.atan2(ty - school.y, tx - school.x) + school.side * clamp((Math.hypot(tx - school.x, ty - school.y) - S.aim) / 400, 0, 0.5);
    if (flee) want = Math.atan2(school.y - player.y, school.x - player.x);
    if (school.phase === 'past' && school.t >= S.past) { school.phase = 'cruise'; school.t = 0; }
    if (school.phase !== 'past') school.a += clamp(smTurn(want - school.a), -S.turn * dt, S.turn * dt);
    // 앞이 뭍이면 물가를 따라 돈다
    if (tideHeight(school.x + Math.cos(school.a) * 70, school.y + Math.sin(school.a) * 70) > tide.level - 0.12) {
      towardLand(school.x, school.y, smDir);
      const cross = Math.cos(school.a) * smDir.y - Math.sin(school.a) * smDir.x;
      school.a += (cross > 0 ? -1 : 1) * S.turn * 1.8 * dt;
    }
    const swim = pace * S.cruise * (school.phase === 'past' ? 1.35 : flee ? 1.8 : 1);
    school.x += Math.cos(school.a) * swim;
    school.y += Math.sin(school.a) * swim;
    // 뛰어오르기: 내가 배에 있고, 가까우며, 거의 나를 보고 있을 때. 뛰어내릴 자리가 뭍이면 뛰지 않는다
    if (!sea || flee || school.phase !== 'cruise' || school.t < 0.5 || state.phase !== 'playing') continue;
    const ahead = S.warn + S.leap * 0.62;
    const ax = player.x + player.vx * ahead;
    const ay = player.y + player.vy * ahead;
    const d = Math.hypot(ax - school.x, ay - school.y);
    if (d > S.aim || Math.abs(smTurn(Math.atan2(ay - school.y, ax - school.x) - school.a)) > 0.75) continue;
    const a = Math.atan2(ay - school.y, ax - school.x);
    if (tideHeight(school.x + Math.cos(a) * S.leapLen, school.y + Math.sin(a) * S.leapLen) > tide.level - 0.08) continue;
    school.a = a;
    school.phase = 'aim';
    school.t = 0;
    emit(state, 'fishAim', { x: school.x, y: school.y, a, n: school.left, dur: S.warn });
  }
  for (const school of schools) school.left = 0;
}
const smTurn = a => Math.atan2(Math.sin(a), Math.cos(a));

// 날치 한 마리: 떼의 제자리로 헤엄친다. gone(fish): 멀리 달아나 사라진다 · dryUp(fish): 말라 쓰러진다(바다가 잡은 것도 내 몫이다)
export function updateFish(state, fish, dt, slow, dryUp) {
  const S = SHORE_MOBS.fish;
  const { school } = fish;
  const { tide, player } = state;
  if (fish.swim === 'flop') {
    fish.flopT += dt;
    fish.air = Math.abs(Math.sin(fish.flopT * 9 + fish.phase)) * 0.35;
    if (wetAt(state, fish.x, fish.y)) fish.swim = 'swim';
    else if (fish.flopT >= S.flop * (0.8 + 0.4 * smFrac(fish.phase))) dryUp(state, fish);
    return;
  }
  if (!tide || !school) return;
  const dry = tideHeight(fish.x, fish.y) > tide.level - 0.02;
  if (dry && tide.phase !== 'wave' && tide.phase !== 'warn' && fish.swim !== 'leap') {
    if (tide.phase === 'high') { // 밀물에 뭍 가까이 밀렸다: 물로 미끄러진다
      towardLand(fish.x, fish.y, smDir);
      fish.x -= smDir.x * 90 * dt;
      fish.y -= smDir.y * 90 * dt;
    } else {
      fish.swim = 'flop';
      fish.flopT = 0;
      fish.stagger = 0;
      emit(state, 'fishFlop', { x: fish.x, y: fish.y, id: fish.id });
      return;
    }
  }
  school.left += 1;
  // 물이 빠지는데 내 눈앞을 벗어났으면 바다로 나갔다. 물이 찬 동안 너무 멀어진 떼는 새 떼로 다시 온다(director.mothCarry)
  const away = dist2(fish.x, fish.y, player.x, player.y);
  const leaving = tide.phase === 'ebb' || tide.phase === 'low';
  if (away > (leaving ? 640 : 980) ** 2 && !fish.elite) {
    fish.dead = true;
    fish.dissolved = true;
    if (!leaving) state.director.mothCarry += 1;
    return;
  }
  const c = Math.cos(school.a);
  const s = Math.sin(school.a);
  const [along, wide] = fish.slot;
  const tx = school.x + c * along - s * wide;
  const ty = school.y + s * along + c * wide;
  const dx = tx - fish.x;
  const dy = ty - fish.y;
  // 제자리에서 밀렸거나 느려졌으면(먹물 · 얼음) 뒤처졌다가 따라온다
  const k = 1 - Math.exp(-(school.phase === 'leap' ? 11 : 5) * slow * dt);
  fish.x += dx * k;
  fish.y += dy * k;
  fish.heading = school.a;
  fish.facing = c >= 0 ? 1 : -1;
  if (school.phase === 'leap') {
    const at = clamp((school.t - fish.lag) / (S.leap - 0.12), 0, 1);
    fish.swim = 'leap';
    fish.air = 4 * at * (1 - at);
  } else {
    fish.swim = school.phase === 'aim' ? 'aim' : 'swim';
    fish.air = 0;
  }
}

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
  // v0.34 물이 들면 바닥에 잠겨 쉰다. 물이 빠지면 내 앞쪽에서 솟는다
  if (wetAt(state, clam.x, clam.y)) {
    if (clam.state !== 'dig') emit(state, 'clamDig', { id: clam.id, x: clam.x, y: clam.y });
    clam.state = 'dig';
    clam.airborne = true;
    clam.timer = Math.max(clam.timer, 0.4);
    return;
  }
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
  if (jelly.mine && jelly.phase !== 'dry' && jelly.phase !== 'fuse' && wet) {
    floatMine(jelly, dt);
    return;
  }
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

// 해파리 밭의 하나: 물속에서 빛나며 솟고(rise), 떠다니다(float), 때가 되면 가라앉는다(sink). 쫓아오지 않는다
function floatMine(jelly, dt) {
  const { rise, life, drift } = SHORE_MOBS.jelly.bloom;
  if (jelly.phase === 'rise') {
    if (jelly.t < rise) return;
    jelly.phase = 'float';
    jelly.airborne = false;
    jelly.t = 0;
    return;
  }
  if (jelly.phase === 'sink') {
    if (jelly.t < 0.7) return;
    jelly.dead = true;
    jelly.dissolved = true;
    return;
  }
  jelly.x += Math.cos(jelly.wobble + jelly.t * 0.3) * drift * dt;
  jelly.y += Math.sin(jelly.wobble + jelly.t * 0.3) * drift * dt;
  if (jelly.t >= life) { jelly.phase = 'sink'; jelly.airborne = true; jelly.t = 0; }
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
