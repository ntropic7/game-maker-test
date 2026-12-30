// v0.27 스테이지 단계의 규칙(설계 docs/design/afterlight-v027-embers.md §5). 오너 테스트 #7: "같은 스테이지를 클리어하고 난뒤 또 하게되면
// 어떻게 달라지는 지점이 있어야할까" → 단계마다 판의 규칙이 하나씩 다르다(체력만 올리지 않는다).
//   1 고요한 밤: 규칙 없음 · 2 바람 부는 밤: 돌풍이 나와 벌레를 함께 민다 · 3 별똥별 밤: 별똥별이 떨어져 나도 적도 맞는다(빛 조각이 남는다)
//   4 꺼져 가는 밤: 등대 불빛이 저절로 준다(어두울수록 나방이 몰린다) · 5 붉은 달 밤: 보스가 처음부터 분노해 있다(director.armActBoss)
// 목록 · 배율은 config STAGE_STEPS(읽기는 difficulty.js), 여기는 매 틱 움직임만. 상태: state.stepRun = { wind | stars | dim }
// v0.32 단계마다 새 몹과 패널티가 하나씩 있다: 2 메뚜기 떼 · 돌풍에 밀린다 / 3 별벌레 · 별똥별에 맞는다 / 4 박쥐 떼 · 좁은 시야와 줄어드는 등대 체력 / 5 셋 모두 · 등대에서 회복 없음
// (나오는 때는 stepPacks.js, 움직임은 stepMobs.js). 떨어진 별은 조각으로 남는다: 내가 주우면 터져서 벌레를 다치게 하고, 벌레가 먹으면 별벌레가 된다.
// v0.34 갯마을에서는 같은 규칙이 배에 걸린다: 돌풍은 배를 밀고(sail.sailMove. 등지면 빠르고 맞받으면 느리다), 바다에 떨어진 별은 물결을 일으켜 배를 민다(splashShip)
// 사건: starSplash { x, y, r } · windWarn { dx, dy, dur } · windStart { dx, dy, dur } · windEnd · starFall { x, y, r, dur } · starHit { x, y, r, kills } · starPick { x, y, r, kills } · starEat { x, y, id }
import { STEP_WIND, STEP_STAR, STEP_DIM, ENEMIES, SAIL } from './config.js';
import { clamp, dist2 } from './math.js';
import { emit } from './run.js';
import { stepInfo } from './difficulty.js';
import { addHazard, mothUnit } from './enemies.js';
import { damageEnemy, damageBoss } from './damage.js';
import { addPickup } from './loot.js';
import { spawnStarbug, updatePacks } from './stepPacks.js';
import { nightNominal } from './director.js';
import { hatchEggs, updateBossFires } from './stepBoss.js';
import { atSea } from './sail.js';
import { tideHeight } from './tideField.js';

const stepNear = [];

export function updateStep(state, dt) {
  const step = stepInfo(state);
  if (!step.rule || (state.phase !== 'playing' && state.phase !== 'cards')) return;
  if (!state.stepRun) state.stepRun = { next: 0, wind: null, stars: [] };
  if (step.id === 'wind') updateWind(state, state.stepRun, dt);
  else if (step.id === 'star') {
    updateStars(state, state.stepRun);
    updatePieces(state, state.stepRun);
  } else if (step.id === 'dim') updateDim(state, dt);
  landBugStars(state, state.stepRun);
  updatePacks(state, state.stepRun);
  hatchEggs(state);
  updateBossFires(state);
}

// ── 돌풍: 예고(잎이 날린다) → 부는 동안 나방은 크게, 큰 벌레와 나는 조금 밀린다. 보스는 버틴다
function updateWind(state, run, dt) {
  const spec = STEP_WIND;
  const wind = run.wind;
  if (!wind) {
    if (!run.next) run.next = spec.first;
    if (state.t < run.next) return;
    // 여덟 방향 가운데 하나(지난번과 다른 쪽)
    let dir = state.rng.int(0, 7);
    if (dir === run.lastDir) dir = (dir + 3) % 8;
    run.lastDir = dir;
    const a = (dir / 8) * Math.PI * 2;
    run.wind = { dx: Math.cos(a), dy: Math.sin(a), from: state.t + spec.warn, until: state.t + spec.warn + spec.dur, k: 0, on: false };
    emit(state, 'windWarn', { dx: run.wind.dx, dy: run.wind.dy, dur: spec.warn });
    return;
  }
  if (state.t < wind.from) return;
  if (!wind.on) {
    wind.on = true;
    emit(state, 'windStart', { dx: wind.dx, dy: wind.dy, dur: spec.dur });
  }
  if (state.t >= wind.until) {
    run.wind = null;
    run.next = state.t + state.rng.range(spec.gap[0], spec.gap[1]);
    emit(state, 'windEnd', {});
    return;
  }
  // 0.5초에 걸쳐 세지고 0.6초에 걸쳐 잦아든다
  wind.k = clamp((state.t - wind.from) / 0.5, 0, 1) * clamp((wind.until - state.t) / 0.6, 0, 1);
  const wx = wind.dx * wind.k * dt;
  const wy = wind.dy * wind.k * dt;
  const { player, world } = state;
  if (!atSea(state)) {
    player.x = clamp(player.x + wx * spec.player, 20, world.width - 20);
    player.y = clamp(player.y + wy * spec.player, 30, world.height - 16);
  }
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.midboss || enemy.practice || enemy.flare) continue;
    const push = enemy.kind === 'moth' && !enemy.elite ? spec.moth : spec.heavy;
    enemy.x += wx * push;
    enemy.y += wy * push;
  }
}

function starsSparse(state) {
  const { midboss } = state.director;
  return Boolean((midboss && !midboss.dead) || (state.boss && state.boss.state !== 'dead'));
}
// ── 별똥별: 빨간 원(예고) → 떨어진다. 원 안의 적은 크게 다치고 빛 조각이 남는다. 나를 노리는 것 하나 + 둘레에 몇 개
function updateStars(state, run) {
  const spec = STEP_STAR;
  if (!run.next) run.next = spec.first;
  if (state.t >= run.next && state.phase === 'playing') {
    run.next = state.t + state.rng.range(spec.gap[0], spec.gap[1]);
    const { player, world } = state;
    // v0.33 보스와 싸우는 동안에는 하나씩만 떨어진다(피할 자리가 좁다)
    const count = starsSparse(state) ? 1 : spec.count[Math.min(spec.count.length, state.act || 1) - 1];
    for (let i = 0; i < count; i++) {
      const a = state.rng.range(0, Math.PI * 2);
      const d = i === 0 ? state.rng.range(0, 26) : state.rng.range(spec.near, spec.far);
      const lead = i === 0 ? 0.55 : 0;
      const x = clamp(player.x + player.vx * lead + Math.cos(a) * d, 40, world.width - 40);
      const y = clamp(player.y + player.vy * lead + Math.sin(a) * d, 60, world.height - 40);
      const dur = spec.warn + i * 0.18;
      addHazard(state, 'skyStar', x, y, spec.r, dur);
      run.stars.push({ x, y, at: state.t + dur });
      emit(state, 'starFall', { x, y, r: spec.r, dur });
    }
  }
}
// 별벌레가 부른 별(starCalls: stepMobs.updateStarbug)을 떨어뜨리고, 다 떨어진 별을 터뜨린다
function landBugStars(state, run) {
  for (const { x, y } of state.starCalls || []) {
    const spec = ENEMIES.starbug;
    addHazard(state, 'skyStar', x, y, spec.starR, spec.starWarn);
    run.stars.push({ x, y, at: state.t + spec.starWarn, small: true });
    emit(state, 'starFall', { x, y, r: spec.starR, dur: spec.starWarn });
  }
  if (state.starCalls) state.starCalls.length = 0;
  for (let i = run.stars.length - 1; i >= 0; i--) {
    const star = run.stars[i];
    if (state.t < star.at) continue;
    run.stars.splice(i, 1);
    starLand(state, star.x, star.y, star.small);
    if (star.small) continue;
    const pieces = run.pieces ||= [];
    if (pieces.length >= STEP_STAR.piece.max) pieces.shift();
    pieces.push({ x: star.x, y: star.y, at: state.t, until: state.t + STEP_STAR.piece.life });
  }
}
// 떨어진 별 조각: 내가 주우면 둘레의 벌레가 다친다. 그대로 두면 가까운 벌레가 달려와 먹고 별벌레가 된다
function updatePieces(state, run) {
  const spec = STEP_STAR.piece;
  const { player } = state;
  const pieces = run.pieces || [];
  for (let i = pieces.length - 1; i >= 0; i--) {
    const piece = pieces[i];
    if (state.t >= piece.until) { pieces.splice(i, 1); continue; }
    if (state.phase === 'playing' && dist2(player.x, player.y, piece.x, piece.y) < spec.reach ** 2) {
      pieces.splice(i, 1);
      pickPiece(state, piece);
      continue;
    }
    if (state.t < piece.at + spec.arm || !roomForStarbug(state)) continue;
    let eater = null;
    let best = spec.pull ** 2;
    for (const enemy of state.grid.query(piece.x, piece.y, spec.pull, stepNear)) {
      if (enemy.dead || enemy.elite || enemy.practice || enemy.flare || enemy.kind !== 'moth') continue;
      const d2 = dist2(enemy.x, enemy.y, piece.x, piece.y);
      if (d2 < best) { best = d2; eater = enemy; }
    }
    if (!eater) continue;
    if (best < spec.eatR ** 2) {
      pieces.splice(i, 1);
      eater.dead = true;
      eater.dissolved = true;
      const bug = spawnStarbug(state, piece.x, piece.y);
      emit(state, 'starEat', { x: piece.x, y: piece.y, id: bug ? bug.id : null });
      continue;
    }
    // 가장 가까운 나방 하나가 별로 곧장 달려간다(물결 돌진과 같은 길: enemies.updateMoth streamUntil)
    const d = Math.sqrt(best) || 1;
    eater.streamUntil = state.t + 0.05;
    eater.streamVx = ((piece.x - eater.x) / d) * eater.speed * 1.7;
    eater.streamVy = ((piece.y - eater.y) / d) * eater.speed * 1.7;
  }
}
function roomForStarbug(state) {
  let cap = 0;
  const t = nightNominal(state);
  for (const [at, n] of STEP_STAR.bugs) if (t >= at) cap = n;
  let alive = 0;
  for (const enemy of state.enemies) if (enemy.kind === 'starbug' && !enemy.dead) alive++;
  return alive < cap;
}
function pickPiece(state, piece) {
  const spec = STEP_STAR.piece;
  const kills = starBlast(state, piece.x, piece.y, spec.burst, spec.power);
  for (let i = 0; i < spec.motes; i++) {
    const a = (i / spec.motes) * Math.PI * 2;
    addPickup(state, 'mote', piece.x + Math.cos(a) * 24, piece.y + Math.sin(a) * 18, STEP_STAR.light);
  }
  state.stats.starPicks = (state.stats.starPicks || 0) + 1;
  emit(state, 'starPick', { x: piece.x, y: piece.y, r: spec.burst, kills });
}
// 별이 터지는 자리 둘레의 적을 다치게 한다(power = 지금 나방 체력의 몇 배). 쓰러뜨린 수를 돌려준다
function starBlast(state, x, y, r, power) {
  const unit = mothUnit(state);
  let kills = 0;
  for (const enemy of state.grid.query(x, y, r + 60, stepNear)) {
    if (enemy.dead || enemy.practice || dist2(enemy.x, enemy.y, x, y) > (r + enemy.radius * 0.6) ** 2) continue;
    const d = Math.sqrt(dist2(enemy.x, enemy.y, x, y)) || 1;
    if (damageEnemy(state, enemy, enemy.midboss ? enemy.maxHp * STEP_STAR.boss : unit * power, 'skyStar', (enemy.x - x) / d, (enemy.y - y) / d, 30)) kills++;
  }
  return kills;
}
function starLand(state, x, y, small = false) {
  const spec = STEP_STAR;
  const r = small ? ENEMIES.starbug.starR : spec.r;
  const kills = starBlast(state, x, y, r, small ? 1.5 : spec.hit);
  const boss = state.boss;
  if (boss && boss.state !== 'dead' && boss.state !== 'enter' && !boss.airborne && dist2(boss.x, boss.y, x, y) < (r + boss.radius) ** 2) damageBoss(state, boss.maxHp * spec.boss, 'skyStar');
  if (!small) for (let i = 0; i < spec.motes; i++) {
    const a = (i / spec.motes) * Math.PI * 2 + x;
    addPickup(state, 'mote', clamp(x + Math.cos(a) * 20, 16, state.world.width - 16), clamp(y + Math.sin(a) * 14, 24, state.world.height - 16), spec.light);
  }
  emit(state, 'starHit', { x, y, r, kills });
  splashShip(state, x, y, small ? 0.6 : 1);
}
// v0.34 별이 바다에 떨어지면 물결이 둥글게 번져 배를 민다. 등 뒤에 떨어지면 그 물결을 타고 더 빨리 간다
function splashShip(state, x, y, k) {
  const { sail, tide, player } = state;
  if (!atSea(state) || tideHeight(x, y) >= tide.level) return;
  const { r, push, surf } = SAIL.splash;
  const d = Math.sqrt(dist2(player.x, player.y, x, y)) || 1;
  const near = clamp(1.25 - d / r, 0, 1) * k;
  emit(state, 'starSplash', { x, y, r: r * k });
  if (!near) return;
  player.vx += ((player.x - x) / d) * push * near;
  player.vy += ((player.y - y) / d) * push * near;
  sail.surf = Math.max(sail.surf, surf * near);
}

// ── 꺼져 가는 등대: 저절로 준다. 바닥(floor) 아래로는 저절로 꺼지지 않는다(갉는 벌레만 끌 수 있다)
function updateDim(state, dt) {
  const lighthouse = state.lighthouse;
  if (state.phase !== 'playing') return;
  const floor = lighthouse.maxHp * STEP_DIM.floor;
  if (lighthouse.hp <= floor) return;
  lighthouse.hp = Math.max(floor, lighthouse.hp - STEP_DIM.drain * dt);
  if (!lighthouse.lowWarned && lighthouse.hp <= lighthouse.maxHp * STEP_DIM.warnAt) {
    lighthouse.lowWarned = true;
    emit(state, 'lighthouseLow', { x: lighthouse.x, y: lighthouse.y, hp: Math.ceil(lighthouse.hp), maxHp: lighthouse.maxHp });
  }
}

// 지금 부는 바람 { dx, dy, k, warn(예고 중) } | null (그림 · 소리가 읽는다)
export function windNow(state) {
  const wind = state.stepRun && state.stepRun.wind;
  if (!wind) return null;
  return { dx: wind.dx, dy: wind.dy, k: wind.on ? wind.k : 0, warn: !wind.on };
}
