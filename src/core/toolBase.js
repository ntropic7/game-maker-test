// 무기가 같이 쓰는 셈: 과녁 찾기 · 때리기 · 밀기 · 띄우기 · 되때리기 간격 · 불티(tools.js · evoTools.js · charTools.js · elements.js가 함께 쓴다).
// 무기 id가 곧 처치 원인이다(kit.js KIT_CAUSE_WEAPON). 난수는 판의 시드 난수(state.rng)만 쓴다.
import { clamp, dist2 } from './math.js';
import { emit } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { forgePace, forgeSize, gearMult, weaponPower, weaponHaste } from './items.js';

export const TL_TAU = Math.PI * 2;
const tlQuery = [];

export const tlLevel = (values, level) => values[Math.min(values.length, level) - 1];
export const tlDamage = (state, id, base) => base * gearMult(state, 'damage') * weaponPower(state, id);
// id를 주면 그 무기의 대장간 ★ 몫까지(★2 크기 · ★4 쿨타임)
export const tlPace = (state, id = null) => gearMult(state, 'cooldown') * weaponHaste(state) * (id ? forgePace(state, id) : 1);
export const tlArea = (state, id) => gearMult(state, 'area') * forgeSize(state, id);
export const tlLive = enemy => !enemy.dead && !enemy.practice && !enemy.airborne;
// 보스와 보스만 한 적(대장). 무기마다 정한 보스 배수가 여기에 붙는다
export const tlBig = enemy => Boolean(enemy.midboss) || enemy.radius >= 40;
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
export function tlBlast(state, x, y, r, damage, id, push = 0, fromX = x, fromY = y, after = null, big = 1) {
  let hits = 0;
  for (const enemy of state.grid.query(x, y, r + 60, tlQuery)) {
    if (!tlLive(enemy)) continue;
    const reach = r + enemy.radius * 0.6;
    if (dist2(enemy.x, enemy.y - tlLift(enemy), x, y) > reach * reach) continue;
    hits++;
    const dx = enemy.x - fromX;
    const dy = enemy.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    if (!damageEnemy(state, enemy, tlBig(enemy) ? damage * big : damage, id, dx / d, dy / d, 0)) {
      tlPush(enemy, dx / d, dy / d, push);
      if (after) after(enemy);
    }
  }
  if (tlHitBoss(state, x, y, r, damage * big, id)) hits++;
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
// range 안 적 가운데 둘레(r)가 가장 붐비는 자리 { x, y, n }. 가까운 순으로 고르게 열둘만 견준다. skip = 이미 고른 자리들
// 보스는 다섯, 해적선(hull)은 네 마리로 친다: 바다에서 넓은 무기가 배를 두고 물고기 떼에만 떨어졌다
const tlPicks = [];
export function tlCrowd(state, x, y, range, r, skip = null) {
  tlPicks.length = 0;
  for (const enemy of state.grid.query(x, y, range, tlQuery)) {
    if (!tlLive(enemy)) continue;
    const d2 = dist2(enemy.x, enemy.y, x, y);
    if (d2 <= range * range && !(skip && skip.some(spot => dist2(spot.x, spot.y, enemy.x, enemy.y) < r * r))) tlPicks.push({ x: enemy.x, y: enemy.y - tlLift(enemy), d2, w: enemy.midboss ? 5 : enemy.hull ? 4 : 1 });
  }
  const boss = tlBoss(state);
  if (boss && dist2(boss.x, boss.y, x, y) <= range * range) tlPicks.push({ x: boss.x, y: boss.y - 20, d2: 0, w: 5 });
  if (!tlPicks.length) return null;
  tlPicks.sort((a, b) => a.d2 - b.d2);
  const step = Math.max(1, Math.floor(tlPicks.length / 12));
  let best = null;
  let bestN = -1;
  for (let i = 0; i < tlPicks.length; i += step) {
    let n = 0;
    for (const other of tlPicks) if (dist2(other.x, other.y, tlPicks[i].x, tlPicks[i].y) <= r * r) n += other.w;
    if (n > bestN) {
      bestN = n;
      best = tlPicks[i];
    }
  }
  return { x: best.x, y: best.y, n: bestN };
}
// 바다의 배는 멀리서부터 보이고 그 거리에서 쏜다: 가까이 와야 닿던 다올의 장판 · 침 · 올가미는 바다에서 더 멀리 던진다
// (쪽배가 보인 뒤 금이 갈 때까지 피오 1.4초 · 도담 1.2초인데 다올만 2.7초였다)
const TL_SEA_LOOK = 1.6;
export const tlSeaLook = (state, look) => (state.voyage ? look * TL_SEA_LOOK : look);
// 바다의 배는 한자리에 서 있지 않다: 배를 겨눠 던진 것(다올의 장판 · 연꽃)은 그 배에 올라붙어 함께 간다. 물 위에 깔면 배가 그냥 지나가 버린다
export function tlBoard(state, item) {
  if (!state.voyage) return;
  if (item.ship === undefined) {
    item.ship = null;
    let near = 14 ** 2;
    for (const enemy of state.grid.query(item.x, item.y, 60, tlQuery)) {
      const d = enemy.hull && tlLive(enemy) ? dist2(enemy.x, enemy.y, item.x, item.y) : Infinity;
      if (d < near) { near = d; item.ship = enemy; }
    }
  }
  if (!item.ship || item.ship.dead) return;
  item.x = item.ship.x;
  item.y = item.ship.y;
}
// (x, y)를 지나는 길이 len의 줄 가운데 적이 가장 많이 걸리는 방향. from부터 n가지를 견준다(일섬)
const tlLined = [];
export function tlBestLine(state, x, y, len, half, n, from = 0) {
  tlLined.length = 0;
  for (const enemy of state.grid.query(x, y, len / 2, tlQuery)) if (tlLive(enemy)) tlLined.push(enemy);
  let best = from;
  let bestN = -1;
  for (let i = 0; i < n; i++) {
    const a = from + (i / n) * Math.PI;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    let sum = 0;
    for (const enemy of tlLined) if (Math.abs((enemy.y - y) * cos - (enemy.x - x) * sin) < half) sum += enemy.midboss ? 5 : 1;
    if (sum > bestN) {
      bestN = sum;
      best = a;
    }
  }
  return best;
}
// 앞줄이 휜 물결(파동 · 해일)에 닿은 적마다 each(enemy). item.x, y = 앞줄 가운데, 끝은 lag만큼 뒤처진다. band = 물결의 두께
export function tlFront(state, item, half, lag, band, each) {
  const cos = Math.cos(item.a);
  const sin = Math.sin(item.a);
  const back = (lag + band) * 0.5;
  for (const enemy of state.grid.query(item.x - cos * back, item.y - sin * back, half + band + 60, tlQuery)) {
    if (!tlLive(enemy)) continue;
    const dx = enemy.x - item.x;
    const dy = enemy.y - tlLift(enemy) - item.y;
    const side = dy * cos - dx * sin;
    if (Math.abs(side) > half + enemy.radius * 0.6) continue;
    const along = dx * cos + dy * sin + lag * Math.min(1, (side / half) ** 2);
    if (along > enemy.radius * 0.7 || along < -band - enemy.radius * 0.6) continue;
    each(enemy);
  }
}
export function tlFrontBoss(state, item, half, lag, band) {
  const boss = tlBoss(state);
  if (!boss) return false;
  const cos = Math.cos(item.a);
  const sin = Math.sin(item.a);
  const dx = boss.x - item.x;
  const dy = boss.y - 30 - item.y;
  const side = dy * cos - dx * sin;
  const along = dx * cos + dy * sin + lag * Math.min(1, (side / half) ** 2);
  return Math.abs(side) < half + boss.radius && along < boss.radius && along > -band - boss.radius;
}

// 잠깐 멈춰 세운다(막 보스는 그대로, 대장 · 덩치는 짧게)
export function tlStun(enemy, seconds) {
  if (enemy.dead || enemy.midboss) return;
  enemy.stun = Math.max(enemy.stun || 0, seconds * (enemy.elite || enemy.radius > 18 ? 0.4 : 1));
}
// 띄워 올린다: h까지 떠올랐다 떨어지는 동안(sec) 멈춰 있다. 자리는 땅 그대로이고 그림만 뜬다(renderer가 읽는다)
export function tlToss(state, enemy, h, sec) {
  if (enemy.dead || enemy.midboss || (enemy.tossAt !== undefined && state.t < enemy.tossAt + enemy.tossFor)) return;
  const k = enemy.elite || enemy.radius > 18 ? 0.35 : 1;
  enemy.tossAt = state.t;
  enemy.tossFor = sec;
  enemy.tossH = h * k;
  tlStun(enemy, sec);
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
export function tlSpark(state, id, x, y) {
  if (tlSparks >= 6) return;
  tlSparks++;
  emit(state, 'toolHit', { id, x: Math.round(x), y: Math.round(y) });
}

// 날아가는 것(부메랑 · 굴렁쇠)이 닿은 적: 저마다 한 번씩만(hits)
export function tlSweepHits(state, item, r, damage, id, knock, bossGap, push = 0, bossScale = 1) {
  for (const enemy of state.grid.query(item.x, item.y, r + 60, tlQuery)) {
    if (!tlLive(enemy) || item.hits.has(enemy.id)) continue;
    const reach = r + enemy.radius;
    const dx = enemy.x - item.x;
    const dy = enemy.y - tlLift(enemy) - item.y;
    if (dx * dx + dy * dy > reach * reach) continue;
    item.hits.add(enemy.id);
    const d = Math.hypot(dx, dy) || 1;
    if (!damageEnemy(state, enemy, tlBig(enemy) ? damage * bossScale : damage, id, dx / d, dy / d, enemy.midboss || enemy.elite ? 0 : knock) && push) {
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

// 줄에 매달린 쇠공: 공에 맞으면 밀려나고, 줄에 닿으면 chain배로 다친다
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
  // 줄에 닿은 적(공보다 약하게, 밀지 않는다)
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
