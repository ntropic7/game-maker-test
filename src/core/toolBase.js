// 함께 쓰는 무기가 같이 쓰는 셈: 과녁 찾기 · 때리기 · 밀기 · 되때리기 간격 · 불티(tools.js와 진화한 무기 evoTools.js가 함께 쓴다).
// 무기 id가 곧 처치 원인이다(kit.js KIT_CAUSE_WEAPON). 난수는 판의 시드 난수(state.rng)만 쓴다.
import { clamp, dist2 } from './math.js';
import { emit } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { gearMult, weaponPower, weaponHaste } from './items.js';

export const TL_TAU = Math.PI * 2;
const tlQuery = [];

export const tlLevel = (values, level) => values[Math.min(values.length, level) - 1];
export const tlDamage = (state, id, base) => base * gearMult(state, 'damage') * weaponPower(state, id);
export const tlPace = state => gearMult(state, 'cooldown') * weaponHaste(state);
export const tlLive = enemy => !enemy.dead && !enemy.practice && !enemy.airborne;
export const tlLift = enemy => (enemy.midboss ? 30 : 0);
export function tlBoss(state) {
  const boss = state.boss;
  return boss && boss.state !== 'dead' && boss.state !== 'enter' && !boss.airborne ? boss : null;
}

// 민다: 순간이동처럼 튀지 않게 속도로. 우두머리는 덜, 막 보스는 안 밀린다
export function tlPush(enemy, dx, dy, push) {
  if (!push || enemy.dead || enemy.midboss) return;
  const k = enemy.elite || enemy.radius > 18 ? 0.4 : 1;
  enemy.kvx = dx * push * k;
  enemy.kvy = dy * push * k;
}
export function tlHitBoss(state, x, y, r, damage, id) {
  const boss = tlBoss(state);
  if (!boss || dist2(boss.x, boss.y - 30, x, y) > (r + boss.radius) ** 2) return false;
  damageBoss(state, damage, 'shot', id);
  return true;
}
// 원 안 모두에게. from이 있으면 그 자리에서 바깥으로 민다(없으면 원 가운데에서)
export function tlBlast(state, x, y, r, damage, id, push = 0, fromX = x, fromY = y) {
  let hits = 0;
  for (const enemy of state.grid.query(x, y, r + 60, tlQuery)) {
    if (!tlLive(enemy)) continue;
    const reach = r + enemy.radius * 0.6;
    if (dist2(enemy.x, enemy.y - tlLift(enemy), x, y) > reach * reach) continue;
    hits++;
    const dx = enemy.x - fromX;
    const dy = enemy.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    if (!damageEnemy(state, enemy, damage, id, 0, 0, 0)) tlPush(enemy, dx / d, dy / d, push);
  }
  if (tlHitBoss(state, x, y, r, damage, id)) hits++;
  return hits;
}
// 가장 가까운 과녁(보스 포함). 없으면 null
export function tlNearest(state, x, y, range, skip = null) {
  let best = null;
  let bestD = range * range;
  for (const enemy of state.grid.query(x, y, range, tlQuery)) {
    if (!tlLive(enemy) || (skip && skip(enemy))) continue;
    const d = dist2(enemy.x, enemy.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = enemy;
    }
  }
  const boss = tlBoss(state);
  if (boss && !(skip && skip(boss)) && dist2(boss.x, boss.y - 30, x, y) - boss.radius ** 2 < bestD) best = boss;
  return best;
}
// 같은 적을 다시 때리기까지(무기 조각마다 따로)
export function tlAgain(state, enemy, key, gap) {
  const memo = enemy.toolAt || (enemy.toolAt = {});
  if (memo[key] !== undefined && state.t - memo[key] < gap) return false;
  memo[key] = state.t;
  return true;
}
// 맞은 불티는 틱마다 조금만(그림 · 소리가 넘치지 않게)
let tlSparks = 0;
export const tlSparkReset = () => { tlSparks = 0; };
// 불티를 하나 더 써도 되면 센다(벌처럼 제 사건을 따로 내는 것)
export const tlSparkRoom = () => (tlSparks < 6 ? ++tlSparks : 0);
export function tlSpark(state, id, x, y) {
  if (tlSparks >= 6) return;
  tlSparks++;
  emit(state, 'toolHit', { id, x: Math.round(x), y: Math.round(y) });
}

// 날아가는 것(부메랑 · 굴렁쇠 · 여왕벌)이 닿은 적: 저마다 한 번씩만(hits)
export function tlSweepHits(state, item, r, damage, id, knock, bossGap, push = 0, bossScale = 1) {
  for (const enemy of state.grid.query(item.x, item.y, r + 60, tlQuery)) {
    if (!tlLive(enemy) || item.hits.has(enemy.id)) continue;
    const reach = r + enemy.radius;
    const dx = enemy.x - item.x;
    const dy = enemy.y - tlLift(enemy) - item.y;
    if (dx * dx + dy * dy > reach * reach) continue;
    item.hits.add(enemy.id);
    const d = Math.hypot(dx, dy) || 1;
    if (!damageEnemy(state, enemy, damage, id, dx / d, dy / d, enemy.midboss || enemy.elite ? 0 : knock) && push) {
      // 굴러가는 길 옆으로 밀려난다
      const v = Math.hypot(item.vx, item.vy) || 1;
      const side = (item.vx * dy - item.vy * dx) / v > 0 ? 1 : -1;
      tlPush(enemy, (-item.vy / v) * side * 0.8 + (item.vx / v) * 0.5, (item.vx / v) * side * 0.8 + (item.vy / v) * 0.5, push);
    }
    tlSpark(state, id, enemy.x, enemy.y);
  }
  const boss = tlBoss(state);
  if (boss && state.t - item.bossAt >= bossGap && dist2(boss.x, boss.y - 30, item.x, item.y) < (r + boss.radius) ** 2) {
    item.bossAt = state.t;
    damageBoss(state, damage * bossScale, 'shot', id);
  }
}

// 사슬에 매달린 쇠공(철퇴 · 쌍철퇴): 공에 맞으면 밀려나고, 사슬에 닿으면 chain배로 다친다
export function tlBallHits(state, ball, damage, again, push, spec) {
  const { player } = state;
  for (const enemy of state.grid.query(ball.x, ball.y, ball.r + 60, tlQuery)) {
    if (!tlLive(enemy)) continue;
    const ex = enemy.x - ball.x;
    const ey = enemy.y - tlLift(enemy) - ball.y;
    const reach = ball.r + enemy.radius;
    if (ex * ex + ey * ey > reach * reach || !tlAgain(state, enemy, ball.id, again)) continue;
    const ed = Math.hypot(ex, ey) || 1;
    if (!damageEnemy(state, enemy, damage, 'flail', 0, 0, 0)) tlPush(enemy, ex / ed, ey / ed, push);
    tlSpark(state, 'flail', enemy.x, enemy.y);
  }
  // 사슬에 닿은 적(공보다 약하게, 밀지 않는다)
  const cx = player.x - ball.x;
  const cy = player.y - 12 - ball.y;
  const len22 = cx * cx + cy * cy || 1;
  for (const enemy of state.grid.query((player.x + ball.x) / 2, (player.y + ball.y) / 2, Math.sqrt(len22) / 2 + 60, tlQuery)) {
    if (!tlLive(enemy)) continue;
    const ey = enemy.y - tlLift(enemy);
    const at = clamp(((enemy.x - ball.x) * cx + (ey - ball.y) * cy) / len22, 0, 1);
    const reach = spec.chainR + enemy.radius;
    if (dist2(enemy.x, ey, ball.x + cx * at, ball.y + cy * at) > reach * reach || !tlAgain(state, enemy, -ball.id, again)) continue;
    damageEnemy(state, enemy, damage * spec.chain, 'flail', 0, 0, 0);
  }
  const boss = tlBoss(state);
  if (boss && dist2(boss.x, boss.y - 30, ball.x, ball.y) < (ball.r + boss.radius) ** 2 && tlAgain(state, boss, ball.id, again)) damageBoss(state, damage, 'shot', 'flail');
}
