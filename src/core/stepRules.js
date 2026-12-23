// v0.27 스테이지 단계의 규칙(설계 docs/design/afterlight-v027-embers.md §5). 오너 테스트 #7: "같은 스테이지를 클리어하고 난뒤 또 하게되면
// 어떻게 달라지는 지점이 있어야할까" → 단계마다 판의 규칙이 하나씩 다르다(체력만 올리지 않는다).
//   1 고요한 밤: 규칙 없음 · 2 바람 부는 밤: 돌풍이 나와 벌레를 함께 민다 · 3 별똥별 밤: 별똥별이 떨어져 나도 적도 맞는다(빛 조각이 남는다)
//   4 꺼져 가는 밤: 등대 불빛이 저절로 준다(어두울수록 나방이 몰린다) · 5 붉은 달 밤: 보스가 처음부터 분노해 있다(director.armActBoss)
// 목록 · 배율은 config STAGE_STEPS(읽기는 difficulty.js), 여기는 매 틱 움직임만. 상태: state.stepRun = { wind | stars | dim }
// 사건: windWarn { dx, dy, dur } · windStart { dx, dy, dur } · windEnd · starFall { x, y, r, dur } · starHit { x, y, r, kills }
import { STEP_WIND, STEP_STAR, STEP_DIM, ENEMIES } from './config.js';
import { clamp, dist2 } from './math.js';
import { emit } from './run.js';
import { stepInfo, deepScale } from './difficulty.js';
import { addHazard, hpCurveScale } from './enemies.js';
import { damageEnemy, damageBoss } from './damage.js';
import { addPickup } from './loot.js';

const stepNear = [];

export function updateStep(state, dt) {
  const step = stepInfo(state);
  if (!step.rule || (state.phase !== 'playing' && state.phase !== 'cards')) return;
  if (!state.stepRun) state.stepRun = { next: 0, wind: null, stars: [] };
  if (step.id === 'wind') updateWind(state, state.stepRun, dt);
  else if (step.id === 'star') updateStars(state, state.stepRun);
  else if (step.id === 'dim') updateDim(state, dt);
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
  player.x = clamp(player.x + wx * spec.player, 20, world.width - 20);
  player.y = clamp(player.y + wy * spec.player, 30, world.height - 16);
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.midboss || enemy.practice || enemy.flare) continue;
    const push = enemy.kind === 'moth' && !enemy.elite ? spec.moth : spec.heavy;
    enemy.x += wx * push;
    enemy.y += wy * push;
  }
}

// ── 별똥별: 빨간 원(예고) → 떨어진다. 원 안의 적은 크게 다치고 빛 조각이 남는다. 나를 노리는 것 하나 + 둘레에 몇 개
function updateStars(state, run) {
  const spec = STEP_STAR;
  if (!run.next) run.next = spec.first;
  if (state.t >= run.next && state.phase === 'playing') {
    run.next = state.t + state.rng.range(spec.gap[0], spec.gap[1]);
    const { player, world } = state;
    const count = spec.count[Math.min(spec.count.length, state.act || 1) - 1];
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
  for (let i = run.stars.length - 1; i >= 0; i--) {
    const star = run.stars[i];
    if (state.t < star.at) continue;
    run.stars.splice(i, 1);
    starLand(state, star.x, star.y);
  }
}
function starLand(state, x, y) {
  const spec = STEP_STAR;
  const moth = ENEMIES.moth;
  const unit = (moth.hp + Math.floor(state.t / 90) * (moth.hpGrowthPer90s || 0)) * hpCurveScale(state, 'moth') * deepScale(state, 'mothHp');
  let kills = 0;
  for (const enemy of state.grid.query(x, y, spec.r + 60, stepNear)) {
    if (enemy.dead || enemy.practice || dist2(enemy.x, enemy.y, x, y) > (spec.r + enemy.radius * 0.6) ** 2) continue;
    const d = Math.sqrt(dist2(enemy.x, enemy.y, x, y)) || 1;
    if (damageEnemy(state, enemy, enemy.midboss ? enemy.maxHp * spec.boss : unit * spec.hit, 'skyStar', (enemy.x - x) / d, (enemy.y - y) / d, 30)) kills++;
  }
  const boss = state.boss;
  if (boss && boss.state !== 'dead' && boss.state !== 'enter' && !boss.airborne && dist2(boss.x, boss.y, x, y) < (spec.r + boss.radius) ** 2) damageBoss(state, boss.maxHp * spec.boss, 'skyStar');
  for (let i = 0; i < spec.motes; i++) {
    const a = (i / spec.motes) * Math.PI * 2 + x;
    addPickup(state, 'mote', clamp(x + Math.cos(a) * 20, 16, state.world.width - 16), clamp(y + Math.sin(a) * 14, 24, state.world.height - 16), spec.light);
  }
  emit(state, 'starHit', { x, y, r: spec.r, kills });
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
