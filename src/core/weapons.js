// v0.19 무기(캐릭터 안의 다양화). 피오(탄막): 반딧불(유도탄) · 회전 등불 · 별똥 + 진화(도깨비 반딧불 · 해무리 · 유성우).
// 다올(장판): 얼음 장판 · 번개 장판은 thread.js 장판이 부른다 + 진화(눈보라 얼음 조각 · 천둥 장판).
// 무기 단계는 state.cards.owned[id](0 = 없음, v0.21부터 1~5), 진화는 state.cards.evolved[id](items.isEvolved). 장비 배율은 items.gearMult.
// 수치는 config.js PIO_WEAPONS · DAOL_WEAPONS · WEAPON_EVOLVE. 설계: docs/design/afterlight-v018-roster.md, afterlight-v019-stage1.md §3
// v0.21 전설 은하수(피오)는 legend.js가 맡고 updatePioWeapons가 부른다(afterlight-v021-growth.md §4).
// v0.22 모든 무기 피해 × items.weaponPower(기본 낮춤·대장간 ★·빛 머금기), 무기 대기 × items.weaponHaste(머금은 동안 0.8). afterlight-v022-signature.md §2·§6
import { PIO_WEAPONS, DAOL_WEAPONS, WEAPON_EVOLVE, WEAPON_FORMS, WEAPON_KILL_CAUSES } from './config.js';
import { dist2 } from './math.js';
import { emit } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { gearMult, isEvolved, isFormB, itemChar, ITEMS, metaMult, metaAdd } from './items.js';
import { weaponPower, weaponHaste } from './items.js';
import { updateMilkyway, haloHeld } from './legend.js';
import { tossOrbit, callBigStar, seedFrost } from './evoForms.js';
import { EVO_SPEC, KIT_FIREFLY, fuseExtra, fusedEl } from './kit.js';

const weaponQuery = [];
const TWO_PI = Math.PI * 2;

export function weaponLevel(state, id) {
  return state.cards?.owned?.[id] || 0;
}

// 단계별 값 배열에서 그 단계 값(1단계 = 첫 값)
export function byLevel(values, level) {
  return values[Math.min(values.length, Math.max(1, level)) - 1];
}

// 무기 연출·타이머 상태. 테스트가 일부 필드만 넣은 객체로 바꿔 둘 수 있어 빠진 필드는 쓰는 곳에서 채운다.
function weaponState(state) {
  if (!state.weaponFx) state.weaponFx = { fireflyCd: 0.6, orbitAngle: 0, orbitBossAt: -9 };
  const fx = state.weaponFx;
  if (fx.meteorCd === undefined) fx.meteorCd = PIO_WEAPONS.meteor.firstAt;
  if (!fx.haloBurn) fx.haloBurn = []; // 해무리에 닿아 타는 적
  if (!fx.frozen) fx.frozen = []; // 눈보라: 언 채 쓰러지는지 지켜보는 적
  if (fx.halo === undefined) fx.halo = null; // 해무리 { r, count, rMin, rMax } (아트가 읽는다)
  return fx;
}

function bossHittable(boss) {
  return Boolean(boss && boss.state !== 'dead' && boss.state !== 'enter');
}

// 피오 무기: 반딧불 쏘기·유도, 회전 등불(해무리) 돌리기, 별똥(sim.stepNight가 사격 다음, 탄 움직이기 전에 부른다)
export function updatePioWeapons(state, dt) {
  const firefly = weaponLevel(state, 'firefly');
  const orbit = weaponLevel(state, 'orbit');
  const meteor = weaponLevel(state, 'meteor');
  if (!state.meteors) state.meteors = []; // 별똥 [{ id, x, y, at, impactAt, r, damage, evolved }] (아트: 그림자 → 떨어짐)
  if (firefly) {
    steerFireflies(state, dt);
    if (state.phase === 'playing') launchFireflies(state, dt, firefly);
  }
  if (orbit && (state.phase === 'playing' || state.phase === 'cards')) spinOrbit(state, dt, orbit);
  else if (state.orbiters && state.orbiters.length && !orbit) state.orbiters.length = 0;
  if (state.weaponFx && state.weaponFx.haloBurn && state.weaponFx.haloBurn.length) burnHalo(state, dt);
  if (meteor || state.meteors.length) updateMeteors(state, dt, meteor);
  // v0.21 전설 은하수: 단계가 없으면 그림 상태를 비우기만 한다(모든 캐릭터 판에서 틱마다 불려 state.legend를 늘 채운다)
  updateMilkyway(state, dt);
}

// 가까운 적 count마리(연습 무리 제외)
function nearestTargets(state, x, y, range, count) {
  const list = [];
  for (const enemy of state.grid.query(x, y, range, weaponQuery)) {
    if (enemy.dead || enemy.practice) continue;
    const d2 = dist2(enemy.x, enemy.y, x, y);
    if (d2 > range * range) continue;
    list.push({ enemy, d2 });
  }
  list.sort((a, b) => a.d2 - b.d2);
  return list.slice(0, count).map(item => item.enemy);
}

// ── 반딧불 ──
function launchFireflies(state, dt, level) {
  const spec = state.draft ? KIT_FIREFLY : PIO_WEAPONS.firefly;
  const fx = weaponState(state);
  fx.fireflyCd -= dt;
  if (fx.fireflyCd > 0) return;
  const { player } = state;
  const evolved = isEvolved(state, 'firefly');
  // 도깨비 반딧불(진화): 마리 +2. v0.21 피오 특기 부채살 2단계(pioExtra 2): +1마리 · 멀리 쏘기(pioRange): 추적 범위
  const count = byLevel(spec.count, level) + (evolved ? WEAPON_EVOLVE.firefly.extra : 0) + (!state.draft && metaAdd(state, 'pioExtra') >= 2 ? 1 : 0) + (evolved ? 0 : fuseExtra(state, 'firefly', 'count', 0)); // v0.28 진화하면 두 마리 더
  const targets = nearestTargets(state, player.x, player.y, spec.seek * metaMult(state, 'pioRange'), count);
  if (!targets.length) {
    fx.fireflyCd = 0.3;
    return;
  }
  fx.fireflyCd += byLevel(spec.interval, level) * gearMult(state, 'cooldown') * metaMult(state, 'pioCooldown') * weaponHaste(state); // v0.21 피오 특기 연사
  const hop = isFormB(state, 'firefly') ? WEAPON_FORMS.firefly : null; // v0.27 튀는 반딧불
  const damage = byLevel(spec.damage, level) * gearMult(state, 'damage') * weaponPower(state, 'firefly') * (hop ? hop.damageScale : 1);
  const pierce = hop ? 0 : byLevel(spec.pierce, level);
  const life = spec.life * gearMult(state, 'duration');
  for (let i = 0; i < count; i++) {
    const target = targets[i % targets.length];
    // 부채꼴로 흩어 날린 뒤 휘어 들어간다
    const a = Math.atan2(target.y - player.y, target.x - player.x) + (i - (count - 1) / 2) * 0.7;
    const shot = { x: player.x, y: player.y - 14, vx: Math.cos(a) * spec.speed, vy: Math.sin(a) * spec.speed, life, damage, from: 'firefly', r: spec.r, pierce, hitId: 0, homing: true, target };
    if (evolved) shot.burst = true; // combat.updateShots가 맞힌 자리에서 fireflyBurst를 부른다
    if (hop) shot.hops = hop.hops; // combat.updateShots가 맞힐 때마다 evoForms.hopFirefly를 부른다
    state.shots.push(shot);
  }
  emit(state, 'fireflies', { x: player.x, y: player.y - 14, count, evolved });
}

// 유도: 목표가 사라지면 가장 가까운 적으로 바꾸고, 초당 turn 라디안까지 꺾는다
function steerFireflies(state, dt) {
  const spec = PIO_WEAPONS.firefly;
  for (const shot of state.shots) {
    if (!shot.homing) continue;
    if (!shot.target || shot.target.dead) shot.target = nearestTargets(state, shot.x, shot.y, spec.seek * metaMult(state, 'pioRange'), 1)[0] || null;
    const target = shot.target;
    if (!target) continue;
    const want = Math.atan2(target.y - shot.y, target.x - shot.x);
    const have = Math.atan2(shot.vy, shot.vx);
    let diff = want - have;
    while (diff > Math.PI) diff -= TWO_PI;
    while (diff < -Math.PI) diff += TWO_PI;
    const nimble = shot.hops !== undefined; // 튀는 반딧불은 더 빠르고 잘 꺾는다(튄 뒤 과녁을 놓치지 않게)
    const limit = spec.turn * (nimble ? 2 : 1) * dt;
    const turn = Math.max(-limit, Math.min(limit, diff));
    const a = have + turn;
    const speed = nimble ? WEAPON_FORMS.firefly.speed : spec.speed;
    shot.vx = Math.cos(a) * speed;
    shot.vy = Math.sin(a) * speed;
  }
}

// 도깨비 반딧불(진화): 반딧불이 맞힌 자리에서 펑. 반지름 burstRadius(× 범위) 안 적 모두에게 burstDamage(× 피해). 처치 원인 fireflyBurst
export function fireflyBurst(state, x, y) {
  const spec = WEAPON_EVOLVE.firefly;
  const r = spec.burstRadius * gearMult(state, 'area');
  const damage = spec.burstDamage * gearMult(state, 'damage') * weaponPower(state, 'firefly');
  let kills = 0;
  for (const enemy of state.grid.query(x, y, r + 24, weaponQuery)) {
    if (enemy.dead || enemy.practice) continue;
    const reach = r + enemy.radius * 0.5;
    if (dist2(enemy.x, enemy.y, x, y) > reach * reach) continue;
    if (damageEnemy(state, enemy, damage, 'fireflyBurst', 0, 0, 0)) kills++;
  }
  const boss = state.boss;
  if (bossHittable(boss) && dist2(boss.x, boss.y - 30, x, y) < (r + boss.radius) ** 2) damageBoss(state, damage, 'shot', 'fireflyBurst');
  emit(state, 'fireflyBurst', { x: Math.round(x), y: Math.round(y), r, kills });
  return kills;
}

// ── 회전 등불 · 해무리 ──
// 등불 자리는 객체를 다시 써서(새로 만들지 않아서) 렌더 보간(interp.js px·py)이 이어진다.
function spinOrbit(state, dt, level) {
  const spec = PIO_WEAPONS.orbit;
  const fx = weaponState(state);
  const { player } = state;
  const evolved = isEvolved(state, 'orbit');
  const area = gearMult(state, 'area');
  fx.orbitAngle = (fx.orbitAngle + spec.spin * dt * (state.phase === 'cards' ? 0.1 : 1)) % TWO_PI;
  if (fusedEl(state, 'orbit')) {
    liftLanterns(state, fx, dt, level);
    return;
  }
  let count = byLevel(spec.count, level);
  let radius = byLevel(spec.radius, level) * area;
  if (evolved) {
    // 해무리: 등불 6개, 반지름이 rMin ↔ rMax로 breath초마다 한 번 숨쉰다(판 시각 기준이라 결정적)
    const halo = WEAPON_EVOLVE.orbit;
    count = halo.count;
    const breathe = 0.5 - 0.5 * Math.cos((state.t * TWO_PI) / halo.breath);
    radius = (halo.rMin + (halo.rMax - halo.rMin) * breathe) * area;
    fx.halo = { r: radius, count, rMin: halo.rMin * area, rMax: halo.rMax * area };
  } else {
    fx.halo = null;
  }
  // v0.27 던지는 등불: 던지는 동안 반지름이 멀리까지 뻗었다 돌아오고, 그동안은 더 세고 크다
  const toss = isFormB(state, 'orbit') ? tossOrbit(state, fx, dt, state.phase === 'playing') : null;
  if (toss) radius += (WEAPON_FORMS.orbit.far * area - radius) * toss.k;
  fx.toss = toss ? toss.k : 0; // 그림: 날아가는 등불의 꼬리
  const damage = byLevel(spec.damage, level) * gearMult(state, 'damage') * weaponPower(state, 'orbit') * (toss ? toss.damage : 1);
  const knock = byLevel(spec.knock, level);
  // 같은 적을 다시 때리기까지(perEnemyCd)가 등불의 대기다: 빛을 머금은 동안 × weaponHaste
  const hitGap = (toss ? toss.gap : spec.perEnemyCd) * weaponHaste(state);
  // v0.21 5단계 커다란 등불: 닿는 반지름이 단계를 따른다(등불 객체 r로 아트에 알린다)
  const hitR = toss ? toss.hitR * area : byLevel(spec.hitR, level);
  if (!state.orbiters) state.orbiters = [];
  const orbs = state.orbiters;
  if (orbs.length > count) orbs.length = count;
  const cy = player.y - 14;
  for (let i = 0; i < count; i++) {
    const a = fx.orbitAngle + (i * TWO_PI) / count;
    const x = player.x + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (orbs[i]) {
      orbs[i].x = x;
      orbs[i].y = y;
      orbs[i].a = a;
      orbs[i].r = hitR;
    } else {
      orbs.push({ x, y, a, r: hitR });
    }
    if (state.phase === 'playing') lanternHits(state, fx, x, y, hitR, damage, hitGap, knock, evolved);
  }
}

// 등불 하나가 닿은 적과 보스(회전 등불 · 풍등)
function lanternHits(state, fx, x, y, hitR, damage, hitGap, knock, halo = false) {
  const { player } = state;
  for (const enemy of state.grid.query(x, y, hitR + 60, weaponQuery)) {
    if (enemy.dead || enemy.practice) continue;
    const reach = hitR + enemy.radius;
    const d2 = dist2(enemy.x, enemy.y, x, y);
    if (d2 > reach * reach) continue;
    if (halo) igniteHalo(state, fx, enemy);
    if (enemy.orbitHitAt !== undefined && state.t - enemy.orbitHitAt < hitGap) continue;
    enemy.orbitHitAt = state.t;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    damageEnemy(state, enemy, damage, 'orbit', dx / d, dy / d, knock ? knock * 0.15 : 4);
    emit(state, 'orbitHit', { x: enemy.x, y: enemy.y });
  }
  const boss = state.boss;
  if (bossHittable(boss) && state.t - fx.orbitBossAt >= hitGap && dist2(boss.x, boss.y - 30, x, y) < (hitR + boss.radius) ** 2) {
    fx.orbitBossAt = state.t;
    damageBoss(state, damage, 'shot', 'orbit');
  }
}

// v0.30 풍등(회전 등불의 진화): 등불이 두 갈래로 끝없이 떠올라 돌면서 멀리 퍼져 나간다. 자리는 판 시각으로만 정한다
function liftLanterns(state, fx, dt, level) {
  const spec = PIO_WEAPONS.orbit;
  const evo = EVO_SPEC.orbit;
  const { player } = state;
  const area = gearMult(state, 'area');
  const pace = state.phase === 'cards' ? 0.1 : 1;
  fx.halo = null;
  fx.toss = 0;
  fx.lift = ((fx.lift || 0) + (dt * pace) / evo.time) % 1;
  fx.liftA = ((fx.liftA || 0) + evo.spin * dt * pace) % TWO_PI;
  if (!state.orbiters) state.orbiters = [];
  const orbs = state.orbiters;
  while (orbs.length < evo.count) orbs.push({ x: player.x, y: player.y - 14, a: 0, r: evo.hitR, k: 1 });
  if (orbs.length > evo.count) orbs.length = evo.count;
  const damage = byLevel(spec.damage, level) * evo.hit * gearMult(state, 'damage') * weaponPower(state, 'orbit');
  const knock = byLevel(spec.knock, level);
  const hitGap = evo.gap * weaponHaste(state);
  const perArm = evo.count / evo.arms;
  for (let i = 0; i < evo.count; i++) {
    const orb = orbs[i];
    const k = (fx.lift + Math.floor(i / evo.arms) / perArm) % 1; // 0 = 막 떠올랐다, 1 = 다 퍼졌다
    const a = ((i % evo.arms) / evo.arms) * TWO_PI + k * evo.turns * TWO_PI + fx.liftA;
    const d = (evo.from + (evo.far - evo.from) * k) * (0.55 + 0.45 * area);
    orb.x = player.x + Math.cos(a) * d;
    orb.y = player.y - 14 + Math.sin(a) * d;
    if (k < orb.k) { // 끝까지 간 등불은 사라지고 안쪽에서 새로 뜬다: 자리를 이어 그리지 않는다
      orb.px = orb.x;
      orb.py = orb.y;
    }
    orb.k = k;
    orb.a = a;
    orb.r = evo.hitR * area * (0.7 + 0.45 * k);
    if (state.phase === 'playing') lanternHits(state, fx, orb.x, orb.y, orb.r, damage, hitGap, knock);
  }
}

// 해무리에 닿은 적: burnTime초(× 지속) 동안 탄다. 렌더가 이미 그리는 불티(enemy.burnUntil)도 함께 켠다.
function igniteHalo(state, fx, enemy) {
  const until = state.t + WEAPON_EVOLVE.orbit.burnTime * gearMult(state, 'duration');
  enemy.haloUntil = until;
  enemy.burnUntil = Math.max(enemy.burnUntil || 0, until);
  if (!enemy.haloBurning) {
    enemy.haloBurning = true;
    fx.haloBurn.push(enemy);
  }
}

// 해무리 화상: 초당 burnDps(× 피해). 처치 원인 halo
function burnHalo(state, dt) {
  const list = state.weaponFx.haloBurn;
  const dps = WEAPON_EVOLVE.orbit.burnDps * gearMult(state, 'damage') * weaponPower(state, 'orbit');
  const live = state.phase === 'playing';
  for (let i = list.length - 1; i >= 0; i--) {
    const enemy = list[i];
    if (enemy.dead || !(enemy.haloUntil > state.t)) {
      enemy.haloBurning = false;
      list.splice(i, 1);
      continue;
    }
    if (live) damageEnemy(state, enemy, dps * dt, 'halo', 0, 0, 0);
  }
}

// ── 별똥 · 유성우 ──
// 그림자(warn초) 뒤 떨어진다. 떨어질 자리는 고를 때의 적 자리(그 사이 비켜난 적은 맞지 않는다).
function updateMeteors(state, dt, level) {
  const list = state.meteors;
  if (list.length) {
    // 먼저 예고한 것부터 떨어뜨린다(사건 순서가 예고 순서와 같게)
    let keep = 0;
    for (let i = 0; i < list.length; i++) {
      const meteor = list[i];
      if (state.t >= meteor.impactAt) meteorImpact(state, meteor);
      else list[keep++] = meteor;
    }
    list.length = keep;
  }
  if (!level || state.phase !== 'playing') return;
  const fx = weaponState(state);
  if (isFormB(state, 'meteor')) {
    callBigStar(state, fx, dt); // v0.27 큰 별
    return;
  }
  const shower = Boolean(fusedEl(state, 'meteor')); // v0.30 유성우: 쉬지 않고 쏟아지고, 사이사이 큰 별이 떨어진다
  if (shower) callBigStar(state, fx, dt, EVO_SPEC.meteor.star);
  fx.meteorCd -= dt;
  if (fx.meteorCd > 0) return;
  const spec = PIO_WEAPONS.meteor;
  const evo = WEAPON_EVOLVE.meteor;
  const evolved = shower || isEvolved(state, 'meteor');
  const { player } = state;
  const range = evolved ? evo.range : spec.range;
  const pool = meteorTargets(state, player.x, player.y, range);
  if (!pool.length) {
    fx.meteorCd = evolved ? evo.every : spec.retry;
    return;
  }
  fx.meteorCd += (shower ? EVO_SPEC.meteor.every : evolved ? evo.every : byLevel(spec.interval, level)) * gearMult(state, 'cooldown') * metaMult(state, 'pioCooldown') * weaponHaste(state); // v0.21 피오 특기 연사
  const count = evolved ? 1 : byLevel(spec.count, level);
  const r = (evolved ? evo.radius : byLevel(spec.radius, level)) * gearMult(state, 'area');
  // 피해는 고르는(예고) 순간에 정한다: 머금은 동안 예고한 별똥은 머금기가 끝난 뒤 떨어져도 그 피해 그대로
  const damage = (evolved ? evo.damage : spec.damage) * gearMult(state, 'damage') * weaponPower(state, 'meteor');
  for (let i = 0; i < count && pool.length; i++) {
    // 과녁은 시드 난수로 고른다(같은 적에 두 번 떨어지지 않게 고른 적은 뺀다)
    const k = state.rng.int(0, pool.length - 1);
    const target = pool[k];
    pool[k] = pool[pool.length - 1];
    pool.pop();
    fx.meteorSeq = (fx.meteorSeq || 0) + 1;
    const meteor = { id: fx.meteorSeq, x: Math.round(target.x), y: Math.round(target.y), at: state.t, impactAt: state.t + spec.warn, r, damage, evolved };
    state.meteors.push(meteor);
    emit(state, 'meteorWarn', { id: meteor.id, x: meteor.x, y: meteor.y, r, impactAt: meteor.impactAt, evolved });
  }
}

// 별똥 과녁 후보: range 안 적(연습 무리 제외) + 보스(몸통 자리)
function meteorTargets(state, x, y, range) {
  const pool = [];
  for (const enemy of state.grid.query(x, y, range, weaponQuery)) {
    if (enemy.dead || enemy.practice) continue;
    if (dist2(enemy.x, enemy.y, x, y) > range * range) continue;
    pool.push(enemy);
  }
  const boss = state.boss;
  if (bossHittable(boss) && dist2(boss.x, boss.y - 30, x, y) <= range * range) pool.push({ x: boss.x, y: boss.y - 30 });
  return pool;
}

function meteorImpact(state, meteor) {
  let kills = 0;
  for (const enemy of state.grid.query(meteor.x, meteor.y, meteor.r + 24, weaponQuery)) {
    if (enemy.dead || enemy.practice) continue;
    const reach = meteor.r + enemy.radius * 0.5;
    const d2 = dist2(enemy.x, enemy.y, meteor.x, meteor.y);
    if (d2 > reach * reach) continue;
    const d = Math.sqrt(d2) || 1;
    if (damageEnemy(state, enemy, meteor.damage, 'meteor', (enemy.x - meteor.x) / d, (enemy.y - meteor.y) / d, PIO_WEAPONS.meteor.knock)) kills++;
  }
  const boss = state.boss;
  if (bossHittable(boss) && dist2(boss.x, boss.y - 30, meteor.x, meteor.y) < (meteor.r + boss.radius) ** 2) damageBoss(state, meteor.damage, 'shot', 'meteor');
  emit(state, 'meteorFall', { id: meteor.id, x: meteor.x, y: meteor.y, r: meteor.r, kills, evolved: meteor.evolved });
}

// ── 다올 장판 무기 ──
// 얼음 장판: 고리를 닫는 순간 안의 적이 언다(stun = 못 움직이고 못 때린다). 3단계는 언 적이 모든 피해 ×1.5(damage.js)
// 눈보라(진화): 얼리기 +1초, 언 채 쓰러지면 얼음 조각(shatterFrozen)
export function freezeInside(state, enemies, x, y) {
  const level = weaponLevel(state, 'iceField');
  if (!level || !enemies.length) return 0;
  const spec = DAOL_WEAPONS.iceField;
  const evolved = isEvolved(state, 'iceField');
  const freeze = (byLevel(spec.freeze, level) + (evolved ? WEAPON_EVOLVE.iceField.freezeAdd : 0)) * gearMult(state, 'duration');
  const shatter = byLevel(spec.shatter, level);
  const fx = evolved ? weaponState(state) : null;
  let count = 0;
  for (const enemy of enemies) {
    if (enemy.dead) continue;
    enemy.stun = Math.max(enemy.stun || 0, freeze);
    enemy.frozenUntil = state.t + freeze;
    enemy.shatter = shatter;
    if (fx && !enemy.iceWatched) {
      enemy.iceWatched = true;
      fx.frozen.push(enemy);
    }
    count++;
  }
  if (count) {
    state.stats.exp.freezes = (state.stats.exp.freezes || 0) + count;
    emit(state, 'freeze', { x, y, count, evolved });
    seedFrost(state, enemies); // v0.27 번지는 얼음(둘째 진화일 때만)
  }
  return count;
}

// 눈보라: 지켜보던 언 적이 지난 확인 뒤에 언 채로 쓰러졌으면 그 자리에서 얼음 조각 6개가 사방으로 튄다(조각 처치는 iceShard).
// damage.js를 건드리지 않으려고 매 틱 목록을 훑는다(thread.updateThreadEffects가 부른다. 한 틱 늦게 튈 수 있다).
// 보스가 쓰러질 때 한꺼번에 흩어지는 적(dissolve)은 튀지 않는다.
export function shatterFrozen(state) {
  const fx = state.weaponFx;
  if (!fx || !fx.frozen || !fx.frozen.length) {
    if (fx) fx.frozenScanT = state.t;
    return;
  }
  const since = fx.frozenScanT ?? state.t;
  const dissolving = Boolean(state.boss && state.boss.state === 'dead');
  for (let i = fx.frozen.length - 1; i >= 0; i--) {
    const enemy = fx.frozen[i];
    if (enemy.dead) {
      fx.frozen.splice(i, 1);
      enemy.iceWatched = false;
      if (enemy.frozenUntil > since && !dissolving) iceShards(state, enemy.x, enemy.y);
    } else if (!(enemy.frozenUntil > state.t)) {
      fx.frozen.splice(i, 1);
      enemy.iceWatched = false;
    }
  }
  fx.frozenScanT = state.t;
}

function iceShards(state, x, y) {
  const spec = WEAPON_EVOLVE.iceField;
  const damage = spec.shardDamage * gearMult(state, 'damage') * weaponPower(state, 'iceField');
  const life = spec.shardLife * gearMult(state, 'area'); // 범위 장비는 조각이 날아가는 거리
  // 조각 방향은 자리마다 조금씩 돌린다(난수를 쓰지 않아 다른 판 흐름을 바꾸지 않는다)
  const base = (((Math.round(x) * 7 + Math.round(y) * 13) % 60) * Math.PI) / 180;
  for (let i = 0; i < spec.shards; i++) {
    const a = base + (i * TWO_PI) / spec.shards;
    state.shots.push({ x, y, vx: Math.cos(a) * spec.shardSpeed, vy: Math.sin(a) * spec.shardSpeed, life, damage, from: 'iceShard', r: spec.shardR, pierce: 0, hitId: 0 });
  }
  emit(state, 'iceShards', { x: Math.round(x), y: Math.round(y), count: spec.shards });
}

// 번개 장판: 장판(ring)마다 주기적으로 안의 적에게 번개, 가까운 적으로 튄다. inside = 지금 장판 안의 적 목록
export function zapField(state, ring, inside, dt) {
  const level = ring.zap || 0;
  if (!level) return;
  const spec = DAOL_WEAPONS.zapField;
  ring.zapCd = (ring.zapCd ?? 0.3) - dt;
  if (ring.zapCd > 0) return;
  ring.zapCd = byLevel(spec.interval, level) * gearMult(state, 'cooldown') * weaponHaste(state); // v0.22 장판 주기도 머금은 동안 짧다
  // v0.21 달무리에 붙잡힌 적은 내리치기 전까지 건너뛴다(legend.haloHeld)
  const alive = inside.filter(enemy => !enemy.dead && !enemy.practice && !haloHeld(state, enemy));
  if (!alive.length) return;
  const strikes = byLevel(spec.strikes, level);
  const chain = byLevel(spec.chain, level);
  const power = gearMult(state, 'damage') * weaponPower(state, 'zapField');
  const chainRange = spec.chainRange * gearMult(state, 'area');
  const exp = state.stats.exp;
  for (let s = 0; s < strikes; s++) {
    const first = alive[state.rng.int(0, alive.length - 1)];
    if (!first || first.dead) continue;
    const points = [{ x: Math.round(first.x), y: Math.round(first.y) }];
    const hit = new Set([first]);
    if (damageEnemy(state, first, spec.damage * power, 'zap', 0, 0, 0)) exp.zapKills = (exp.zapKills || 0) + 1;
    let from = first;
    for (let c = 0; c < chain; c++) {
      let next = null;
      let best = chainRange * chainRange;
      for (const enemy of state.grid.query(from.x, from.y, chainRange, weaponQuery)) {
        if (enemy.dead || enemy.practice || hit.has(enemy) || haloHeld(state, enemy)) continue;
        const d2 = dist2(enemy.x, enemy.y, from.x, from.y);
        if (d2 < best) {
          best = d2;
          next = enemy;
        }
      }
      if (!next) break;
      hit.add(next);
      points.push({ x: Math.round(next.x), y: Math.round(next.y) });
      if (damageEnemy(state, next, spec.chainDamage * power, 'zap', 0, 0, 0)) exp.zapKills = (exp.zapKills || 0) + 1;
      from = next;
    }
    exp.zaps = (exp.zaps || 0) + 1;
    emit(state, 'fieldZap', { x: points[0].x, y: points[0].y, points });
  }
}

// 천둥 장판(번개 장판 진화): 번개 장판이 붙은 장판마다 every초(× 재사용)에 한 번 안의 모든 적에게 damage(× 피해).
// 첫 천둥은 장판이 깔리고 0.5초 뒤. 장판 안 보스도 맞는다(장판처럼 껍질 무시). 반환: 쓰러뜨린 수(thread.js가 장판 처치로 센다)
export function thunderField(state, ring, inside, dt, bossInside = false) {
  if (!ring.zap || !isEvolved(state, 'zapField')) return 0;
  const spec = WEAPON_EVOLVE.zapField;
  ring.thunderCd = (ring.thunderCd ?? 0.5) - dt;
  if (ring.thunderCd > 0) return 0;
  ring.thunderCd = spec.every * gearMult(state, 'cooldown') * weaponHaste(state);
  const damage = spec.damage * gearMult(state, 'damage') * weaponPower(state, 'zapField');
  let hits = 0;
  let kills = 0;
  for (const enemy of inside) {
    if (enemy.dead || enemy.practice || haloHeld(state, enemy)) continue;
    hits++;
    if (damageEnemy(state, enemy, damage, 'thunder', 0, 0, 0)) kills++;
  }
  if (bossInside) {
    damageBoss(state, damage, 'loop', 'thunder');
    hits++;
  }
  if (hits) {
    const exp = state.stats.exp;
    exp.thunders = (exp.thunders || 0) + 1;
    emit(state, 'thunder', { id: ring.id, x: Math.round(ring.cx), y: Math.round(ring.cy), r: Math.round(ring.r), hits, kills });
  }
  return kills;
}

// ── 무기별 처치(가방 "무기별 몫"·QA) ──
// 이 판 캐릭터의 무기마다 처치 수 { split: 12, firefly: 30, … }. 원인 표는 config.js WEAPON_KILL_CAUSES.
export function weaponKills(state) {
  const byCause = state.stats?.byCause || {};
  const char = itemChar(state);
  const out = {};
  for (const item of ITEMS) {
    if (item.cat !== 'weapon' || !item.chars.includes(char)) continue;
    let kills = 0;
    for (const cause of WEAPON_KILL_CAUSES[item.id] || []) kills += byCause[cause] || 0;
    out[item.id] = kills;
  }
  return out;
}
