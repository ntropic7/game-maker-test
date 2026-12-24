// v0.28 함께 쓰는 새 무기 열 가지의 움직임(목록 · 수치 · 글은 kit.js, 그림은 render/toolFx.js). 설계 docs/design/afterlight-v028-draft.md §3
// 파리채 · 모기향 · 분무기 · 팽이 · 부메랑 · 굴렁쇠 · 철퇴 · 징 · 벌집 · 지뢰. (반딧불 · 회전 등불 · 운석은 옛 weapons.js가 그대로 맡는다)
// 무기마다 "어떻게 걸어야 잘 맞나"가 다르다: 분무기 · 지뢰는 도망칠 때, 굴렁쇠는 앞으로 갈 때, 철퇴는 크게 돌 때, 모기향은 떼 속을 지날 때.
// 상태는 모두 state.tools 아래(그림은 읽기만 한다). 난수는 판의 시드 난수(state.rng)만 쓴다.
// 사건: toolSwat · toolGong · toolMine { x, y, r, hits } · toolThrow { id, x, y } · toolHit { id, x, y } · beeSting { x, y }
import { TOOL_SPEC, fuseExtra } from './kit.js';
import { ENEMIES } from './config.js';
import { clamp, dist2, wrapAngle } from './math.js';
import { emit } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { gearMult, weaponPower, weaponHaste } from './items.js';

const TL_TAU = Math.PI * 2;
const tlNear = [];
const tlPick = [];

export function setupTools() {
  return {
    seq: 0,
    swatter: { cd: 0.5, swings: [] }, // swings { a, t0, at, r, hit }
    coil: { tick: 0.2, r: 0 },
    spray: { a: 0, on: 0, cd: 0.6, tick: 0, range: 0, half: 0, live: false },
    top: { list: [] }, // { id, x, y, vx, vy, r, bounceAt }
    boomerang: { cd: 0.6, list: [] }, // { id, x, y, ox, oy, a, side, t, back, v, r, hits }
    hoop: { cd: 0.7, list: [], a: null }, // { id, x, y, vx, vy, r, until, hits }
    flail: { balls: [] }, // { id, x, y, vx, vy, r, speed }
    gong: { cd: 1, rings: [], second: null }, // rings { id, x, y, r, max, damage, push, hits, scale }
    hive: { bees: [], pickAt: 0 }, // { id, x, y, vx, vy, target, stuck, tick, ox, oy }
    landmine: { cd: 0.8, list: [] }, // { id, x, y, armAt }
  };
}

const tlLevel = (values, level) => values[Math.min(values.length, level) - 1];
const tlDamage = (state, id, base) => base * gearMult(state, 'damage') * weaponPower(state, id);
const tlPace = state => gearMult(state, 'cooldown') * weaponHaste(state);
const tlLive = enemy => !enemy.dead && !enemy.practice && !enemy.airborne;
const tlLift = enemy => (enemy.midboss ? 30 : 0);
function tlBoss(state) {
  const boss = state.boss;
  return boss && boss.state !== 'dead' && boss.state !== 'enter' && !boss.airborne ? boss : null;
}

// 민다: 순간이동처럼 튀지 않게 속도로. 우두머리는 덜, 막 보스는 안 밀린다
function tlPush(enemy, dx, dy, push) {
  if (!push || enemy.dead || enemy.midboss) return;
  const k = enemy.elite || enemy.radius > 18 ? 0.4 : 1;
  enemy.kvx = dx * push * k;
  enemy.kvy = dy * push * k;
}
function tlHitBoss(state, x, y, r, damage, id) {
  const boss = tlBoss(state);
  if (!boss || dist2(boss.x, boss.y - 30, x, y) > (r + boss.radius) ** 2) return false;
  damageBoss(state, damage, 'shot', id);
  return true;
}
// 원 안 모두에게. from이 있으면 그 자리에서 바깥으로 민다(없으면 원 가운데에서)
function tlBlast(state, x, y, r, damage, id, push = 0, fromX = x, fromY = y) {
  let hits = 0;
  for (const enemy of state.grid.query(x, y, r + 60, tlNear)) {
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
function tlNearest(state, x, y, range, skip = null) {
  let best = null;
  let bestD = range * range;
  for (const enemy of state.grid.query(x, y, range, tlNear)) {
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
function tlAgain(state, enemy, key, gap) {
  const memo = enemy.toolAt || (enemy.toolAt = {});
  if (memo[key] !== undefined && state.t - memo[key] < gap) return false;
  memo[key] = state.t;
  return true;
}
// 맞은 불티는 틱마다 조금만(그림 · 소리가 넘치지 않게)
let tlSparks = 0;
function tlSpark(state, id, x, y) {
  if (tlSparks >= 6) return;
  tlSparks++;
  emit(state, 'toolHit', { id, x: Math.round(x), y: Math.round(y) });
}

export function updateTools(state, dt) {
  if (!state.draft || (state.phase !== 'playing' && state.phase !== 'cards')) return;
  const tools = state.tools || (state.tools = setupTools());
  const owned = state.cards.owned;
  tlSparks = 0;
  if (owned.swatter) tlSwatter(state, tools.swatter, owned.swatter, dt);
  if (owned.coil) tlCoil(state, tools.coil, owned.coil, dt);
  if (owned.spray) tlSpray(state, tools.spray, owned.spray, dt);
  if (owned.top) tlTop(state, tools, owned.top, dt);
  if (owned.boomerang || tools.boomerang.list.length) tlBoomerang(state, tools, owned.boomerang || 1, dt);
  if (owned.hoop || tools.hoop.list.length) tlHoop(state, tools, owned.hoop || 1, dt);
  if (owned.flail) tlFlail(state, tools, owned.flail, dt);
  if (owned.gong || tools.gong.rings.length) tlGong(state, tools, owned.gong || 1, dt);
  if (owned.hive) tlHive(state, tools, owned.hive, dt);
  if (owned.landmine || tools.landmine.list.length) tlLandmine(state, tools, owned.landmine || 1, dt);
}

// ── 파리채 ── 가까운 적 쪽으로 휘둘러(windup) 바닥을 내리친다. 손에 든 것이라 맞는 자리는 내리치는 순간의 내 자리에서 잰다
function tlSwatter(state, fx, level, dt) {
  const spec = TOOL_SPEC.swatter;
  const { player } = state;
  const r = tlLevel(spec.radius, level) * gearMult(state, 'area') * fuseExtra(state, 'swatter', 'radius', 1);
  for (const swing of fx.swings) {
    if (swing.hit || state.t < swing.at) continue;
    swing.hit = true;
    const reach = spec.reach + r * 0.25;
    swing.x = player.x + Math.cos(swing.a) * reach;
    swing.y = player.y - 8 + Math.sin(swing.a) * reach;
    swing.r = r;
    const hits = tlBlast(state, swing.x, swing.y, r, tlDamage(state, 'swatter', tlLevel(spec.damage, level)), 'swatter', spec.push, player.x, player.y);
    emit(state, 'toolSwat', { x: Math.round(swing.x), y: Math.round(swing.y), r, a: swing.a, hits });
  }
  if (fx.swings.length && state.t > fx.swings[fx.swings.length - 1].at + 0.24) fx.swings.length = 0;
  fx.cd -= dt;
  if (fx.cd > 0) return;
  const near = tlNearest(state, player.x, player.y, spec.look);
  if (!near) {
    fx.cd = 0.15;
    return;
  }
  fx.cd += tlLevel(spec.every, level) * tlPace(state);
  const first = Math.atan2(near.y - player.y, near.x - player.x);
  const swings = tlLevel(spec.swings, level);
  fx.swings.length = 0;
  for (let i = 0; i < swings; i++) {
    const a = i ? first + Math.PI : first; // 두 번째는 등 뒤
    const t0 = state.t + i * spec.gap;
    fx.swings.push({ a, t0, at: t0 + spec.windup, x: player.x, y: player.y, r, hit: false });
  }
}

// ── 모기향 ──
function tlCoil(state, fx, level, dt) {
  const spec = TOOL_SPEC.coil;
  const { player } = state;
  fx.r = tlLevel(spec.radius, level) * gearMult(state, 'area') * fuseExtra(state, 'coil', 'radius', 1);
  fx.tick -= dt;
  if (fx.tick > 0) return;
  fx.tick += spec.tick * tlPace(state);
  const damage = tlDamage(state, 'coil', tlLevel(spec.damage, level));
  for (const enemy of state.grid.query(player.x, player.y, fx.r + 60, tlNear)) {
    if (!tlLive(enemy)) continue;
    const reach = fx.r + enemy.radius * 0.5;
    if (dist2(enemy.x, enemy.y - tlLift(enemy), player.x, player.y - 8) > reach * reach) continue;
    enemy.coilUntil = state.t + spec.tick + 0.2; // enemies.fieldSlow
    damageEnemy(state, enemy, damage, 'coil', 0, 0, 0);
  }
  tlHitBoss(state, player.x, player.y - 8, fx.r, damage, 'coil');
}

// ── 분무기 ── 걷는 반대쪽으로. 멈춰 있으면 가까운 적 쪽으로 돌린다
function tlSpray(state, fx, level, dt) {
  const spec = TOOL_SPEC.spray;
  const { player } = state;
  let want = fx.a;
  if (player.moving) want = Math.atan2(-player.vy, -player.vx);
  else {
    const near = tlNearest(state, player.x, player.y, spec.range[spec.range.length - 1] + 40);
    if (near) want = Math.atan2(near.y - player.y, near.x - player.x);
  }
  fx.a = wrapAngle(fx.a + clamp(wrapAngle(want - fx.a), -spec.turn * dt, spec.turn * dt));
  fx.range = tlLevel(spec.range, level) * gearMult(state, 'area') * fuseExtra(state, 'spray', 'range', 1);
  fx.half = tlLevel(spec.half, level) * fuseExtra(state, 'spray', 'half', 1);
  fx.live = fx.on > 0;
  if (fx.on <= 0) {
    fx.cd -= dt;
    if (fx.cd > 0) return;
    if (!tlNearest(state, player.x, player.y, fx.range + 60)) {
      fx.cd = 0.15;
      return;
    }
    const on = tlLevel(spec.on, level) * gearMult(state, 'duration');
    fx.on = on;
    fx.cd += Math.max(0.12, tlLevel(spec.every, level) * tlPace(state) - on);
    fx.tick = 0;
    fx.live = true;
    emit(state, 'toolThrow', { id: 'spray', x: Math.round(player.x), y: Math.round(player.y) });
  }
  fx.on -= dt;
  fx.tick -= dt;
  if (fx.tick > 0) return;
  fx.tick += spec.tick;
  const damage = tlDamage(state, 'spray', tlLevel(spec.damage, level));
  const y0 = player.y - 12;
  for (const enemy of state.grid.query(player.x, y0, fx.range + 40, tlNear)) {
    if (!tlLive(enemy)) continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - tlLift(enemy) - y0;
    const d = Math.hypot(dx, dy) || 1;
    if (d > fx.range + enemy.radius * 0.6) continue;
    // 코앞에서는 각도가 넓어진다(몸에 붙은 적도 맞게)
    if (Math.abs(wrapAngle(Math.atan2(dy, dx) - fx.a)) > fx.half + Math.min(1.2, enemy.radius / d)) continue;
    damageEnemy(state, enemy, damage, 'spray', dx / d, dy / d, enemy.midboss || enemy.elite ? 0 : spec.push * spec.tick);
  }
  const boss = tlBoss(state);
  if (boss) {
    const dx = boss.x - player.x;
    const dy = boss.y - 30 - y0;
    const d = Math.hypot(dx, dy) || 1;
    if (d < fx.range + boss.radius && Math.abs(wrapAngle(Math.atan2(dy, dx) - fx.a)) < fx.half + boss.radius / d) damageBoss(state, damage, 'shot', 'spray');
  }
}

// ── 팽이 ── 화면 상자 안을 늘 돌아다닌다. 벽에 맞거나 seek초 동안 아무도 못 맞히면 가까운 적 쪽으로 방향을 튼다
function tlTop(state, tools, level, dt) {
  const spec = TOOL_SPEC.top;
  const { player } = state;
  const list = tools.top.list;
  const count = tlLevel(spec.count, level) + fuseExtra(state, 'top', 'count', 0);
  const speed = tlLevel(spec.speed, level);
  while (list.length < count) {
    const a = state.rng.range(0, TL_TAU);
    list.push({ id: ++tools.seq, x: player.x, y: player.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: spec.r, bounceAt: -9, hitAt: state.t });
    emit(state, 'toolThrow', { id: 'top', x: Math.round(player.x), y: Math.round(player.y) });
  }
  if (list.length > count) list.length = count;
  const r = spec.r * gearMult(state, 'area') * fuseExtra(state, 'top', 'r', 1);
  const again = spec.again * tlPace(state);
  const damage = tlDamage(state, 'top', tlLevel(spec.damage, level));
  for (const top of list) {
    top.r = r;
    const v = Math.hypot(top.vx, top.vy) || 1;
    top.vx *= speed / v;
    top.vy *= speed / v;
    top.x += top.vx * dt;
    top.y += top.vy * dt;
    const bx = clamp(top.x, Math.max(r, player.x - spec.halfW), Math.min(state.world.width - r, player.x + spec.halfW));
    const by = clamp(top.y, Math.max(r, player.y - spec.halfH), Math.min(state.world.height - r, player.y + spec.halfH));
    const wall = bx !== top.x || by !== top.y;
    if (wall || state.t - top.hitAt > spec.seek) {
      top.hitAt = state.t;
      if (bx !== top.x) top.vx = (top.x < bx ? 1 : -1) * Math.abs(top.vx);
      if (by !== top.y) top.vy = (top.y < by ? 1 : -1) * Math.abs(top.vy);
      top.x = bx;
      top.y = by;
      // 상자 안의 적만 노린다. 화면 밖의 적을 노리면 벽에 붙어 떨기만 한다
      const near = tlNearest(state, top.x, top.y, 300);
      if (near && Math.abs(near.x - player.x) < spec.halfW && Math.abs(near.y - player.y) < spec.halfH) {
        const a = Math.atan2(near.y - top.y, near.x - top.x) + state.rng.range(-0.25, 0.25);
        top.vx = Math.cos(a) * speed;
        top.vy = Math.sin(a) * speed;
      }
    }
    if (state.phase !== 'playing') continue;
    let bounced = false;
    for (const enemy of state.grid.query(top.x, top.y, r + 60, tlNear)) {
      if (!tlLive(enemy)) continue;
      const dx = top.x - enemy.x;
      const dy = top.y - (enemy.y - tlLift(enemy));
      const reach = r + enemy.radius;
      if (dx * dx + dy * dy > reach * reach) continue;
      if (!tlAgain(state, enemy, top.id, again)) continue;
      const d = Math.hypot(dx, dy) || 1;
      damageEnemy(state, enemy, damage, 'top', -dx / d, -dy / d, enemy.midboss || enemy.elite ? 0 : spec.knock);
      top.hitAt = state.t;
      tlSpark(state, 'top', enemy.x, enemy.y);
      if (bounced) continue;
      // 맞은 적의 반대쪽으로 튕긴다. 방금 튕겼으면(plough초) 뚫고 지나가 떼 속을 헤집는다
      const dot = (top.vx * dx + top.vy * dy) / d;
      if (dot < 0 && state.t - top.bounceAt > spec.plough) {
        top.vx -= (2 * dot * dx) / d;
        top.vy -= (2 * dot * dy) / d;
        top.bounceAt = state.t;
        bounced = true;
      }
    }
    const boss = tlBoss(state);
    if (boss && dist2(boss.x, boss.y - 30, top.x, top.y) < (r + boss.radius) ** 2 && tlAgain(state, boss, top.id, again)) {
      damageBoss(state, damage, 'shot', 'top');
      top.hitAt = state.t;
      const dx = top.x - boss.x;
      const dy = top.y - boss.y + 30;
      const d = Math.hypot(dx, dy) || 1;
      top.vx = (dx / d) * speed;
      top.vy = (dy / d) * speed;
      top.bounceAt = state.t;
    }
  }
}

// ── 부메랑 ── 던진 자리에서 far까지 갔다가 지금 내 자리로 돌아온다. 갈 때 한 번, 올 때 한 번
function tlBoomerang(state, tools, level, dt) {
  const spec = TOOL_SPEC.boomerang;
  const fx = tools.boomerang;
  const { player } = state;
  const damage = tlDamage(state, 'boomerang', tlLevel(spec.damage, level));
  for (let i = fx.list.length - 1; i >= 0; i--) {
    const item = fx.list[i];
    item.t += dt;
    if (!item.back) {
      const k = Math.min(1, item.t / item.dur);
      const out = item.far * (1 - (1 - k) ** 2);
      const bend = Math.sin(k * Math.PI * 0.5) * 34 * item.side; // 옆으로 휘어 나간다
      item.x = item.ox + Math.cos(item.a) * out - Math.sin(item.a) * bend;
      item.y = item.oy + Math.sin(item.a) * out + Math.cos(item.a) * bend;
      if (k >= 1) {
        item.back = true;
        item.v = 60;
        item.hits.clear();
      }
    } else {
      item.v = Math.min(560, item.v + 900 * dt);
      const dx = player.x - item.x;
      const dy = player.y - 14 - item.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 22 || item.t > 6) {
        fx.list.splice(i, 1);
        continue;
      }
      item.x += (dx / d) * Math.min(d, item.v * dt);
      item.y += (dy / d) * Math.min(d, item.v * dt);
    }
    tlSweepHits(state, item, item.r, damage, 'boomerang', spec.knock, spec.again);
  }
  if (!state.cards.owned.boomerang || state.phase !== 'playing') return;
  fx.cd -= dt;
  if (fx.cd > 0) return;
  const near = tlNearest(state, player.x, player.y, spec.look);
  if (!near) {
    fx.cd = 0.2;
    return;
  }
  fx.cd += tlLevel(spec.every, level) * tlPace(state);
  const count = tlLevel(spec.count, level) + fuseExtra(state, 'boomerang', 'count', 0);
  const far = tlLevel(spec.far, level) * Math.sqrt(gearMult(state, 'area'));
  const aim = Math.atan2(near.y - player.y, near.x - player.x);
  for (let i = 0; i < count; i++) {
    const a = aim + (count > 1 ? (i - (count - 1) / 2) * (count > 2 ? 0.6 : 0.42) : 0);
    fx.list.push({
      id: ++tools.seq, x: player.x, y: player.y - 14, ox: player.x, oy: player.y - 14, a, side: i % 2 ? -1 : 1, t: 0, dur: (far / spec.speed) * 1.15, far, back: false, v: 0,
      r: tlLevel(spec.r, level) * gearMult(state, 'area') * fuseExtra(state, 'boomerang', 'r', 1), hits: new Set(), bossAt: -9,
    });
  }
  emit(state, 'toolThrow', { id: 'boomerang', x: Math.round(player.x), y: Math.round(player.y) });
}

// 날아가는 것(부메랑 · 굴렁쇠)이 닿은 적: 저마다 한 번씩만(hits)
function tlSweepHits(state, item, r, damage, id, knock, bossGap, push = 0) {
  for (const enemy of state.grid.query(item.x, item.y, r + 60, tlNear)) {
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
    damageBoss(state, damage, 'shot', id);
  }
}

// ── 굴렁쇠 ── 걷는 쪽으로(멈춰 있으면 마지막에 걷던 쪽)
function tlHoop(state, tools, level, dt) {
  const spec = TOOL_SPEC.hoop;
  const fx = tools.hoop;
  const { player, world } = state;
  if (player.moving) fx.a = Math.atan2(player.vy, player.vx);
  const damage = tlDamage(state, 'hoop', tlLevel(spec.damage, level));
  for (let i = fx.list.length - 1; i >= 0; i--) {
    const item = fx.list[i];
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    if (state.t >= item.until || item.x < -20 || item.y < -20 || item.x > world.width + 20 || item.y > world.height + 20) {
      fx.list.splice(i, 1);
      continue;
    }
    tlSweepHits(state, item, item.r, damage, 'hoop', 0, 0.35, spec.push);
  }
  if (!state.cards.owned.hoop || state.phase !== 'playing') return;
  fx.cd -= dt;
  if (fx.cd > 0) return;
  let aim = fx.a;
  if (aim === null || !player.moving) {
    const near = tlNearest(state, player.x, player.y, 320);
    if (near) aim = Math.atan2(near.y - player.y, near.x - player.x);
  }
  if (aim === null) {
    fx.cd = 0.2;
    return;
  }
  fx.cd += tlLevel(spec.every, level) * tlPace(state);
  const count = tlLevel(spec.count, level) + fuseExtra(state, 'hoop', 'count', 0);
  const r = tlLevel(spec.r, level) * gearMult(state, 'area') * fuseExtra(state, 'hoop', 'r', 1);
  for (let i = 0; i < count; i++) {
    const a = aim + (i - (count - 1) / 2) * spec.fan;
    fx.list.push({ id: ++tools.seq, x: player.x, y: player.y - 10, vx: Math.cos(a) * spec.speed, vy: Math.sin(a) * spec.speed, r, until: state.t + tlLevel(spec.life, level) * gearMult(state, 'duration'), hits: new Set(), bossAt: -9 });
  }
  emit(state, 'toolThrow', { id: 'hoop', x: Math.round(player.x), y: Math.round(player.y) });
}

// ── 철퇴 ── 늘어나는 사슬에 매달린 쇠공. 걸으면 끌려오고 방향을 바꾸면 휘둘린다. 빠를수록 아프다
const TL_CHAIN = 62; // 사슬 당기는 힘(1/s²)
function tlFlail(state, tools, level, dt) {
  const spec = TOOL_SPEC.flail;
  const { player } = state;
  const balls = tools.flail.balls;
  const count = 1 + fuseExtra(state, 'flail', 'balls', 0);
  while (balls.length < count) balls.push({ id: ++tools.seq, x: player.x + (balls.length ? -40 : 40), y: player.y + 20, vx: 0, vy: 0, r: 16, speed: 0 });
  if (balls.length > count) balls.length = count;
  const len = tlLevel(spec.len, level) * gearMult(state, 'area');
  const r = tlLevel(spec.r, level) * gearMult(state, 'area') * fuseExtra(state, 'flail', 'r', 1);
  const base = tlDamage(state, 'flail', tlLevel(spec.damage, level));
  const again = spec.again * tlPace(state);
  const live = state.phase === 'playing';
  balls.forEach((ball, index) => {
    const len2 = index ? len * 0.62 : len; // 둘째 공은 짧은 사슬
    const dx = player.x - ball.x;
    const dy = player.y - 12 - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > len2) {
      const pull = (d - len2) * TL_CHAIN;
      ball.vx += (dx / d) * pull * dt;
      ball.vy += (dy / d) * pull * dt;
      // 사슬 끝에서 바깥으로 달아나는 속도는 줄이고, 옆으로 도는 속도는 살린다(휘두르는 맛)
      const out = -(ball.vx * dx + ball.vy * dy) / d;
      if (out > 0) {
        ball.vx += (dx / d) * out * Math.min(1, 9 * dt);
        ball.vy += (dy / d) * out * Math.min(1, 9 * dt);
      }
    }
    // 멈춰 있어도 천천히 돈다(가만히 선 사람 둘레도 지킨다)
    const idle = player.moving ? 0 : 300;
    if (idle) {
      ball.vx += (dy / d) * idle * dt;
      ball.vy += (-dx / d) * idle * dt;
    }
    const drag = Math.exp(-0.75 * dt);
    ball.vx *= drag;
    ball.vy *= drag;
    const v = Math.hypot(ball.vx, ball.vy);
    if (v > 620) {
      ball.vx *= 620 / v;
      ball.vy *= 620 / v;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (dist2(ball.x, ball.y, player.x, player.y) > 420 * 420) {
      ball.x = player.x;
      ball.y = player.y;
    }
    ball.r = r * (index ? 0.8 : 1);
    ball.speed = Math.min(620, v);
    if (!live) return;
    const k = clamp((ball.speed - spec.slowAt) / (spec.fastAt - spec.slowAt), 0, 1);
    const damage = base * (spec.minScale + (spec.maxScale - spec.minScale) * k);
    for (const enemy of state.grid.query(ball.x, ball.y, ball.r + 60, tlNear)) {
      if (!tlLive(enemy)) continue;
      const ex = enemy.x - ball.x;
      const ey = enemy.y - tlLift(enemy) - ball.y;
      const reach = ball.r + enemy.radius;
      if (ex * ex + ey * ey > reach * reach || !tlAgain(state, enemy, ball.id, again)) continue;
      const ed = Math.hypot(ex, ey) || 1;
      if (!damageEnemy(state, enemy, damage, 'flail', 0, 0, 0)) tlPush(enemy, ex / ed, ey / ed, spec.push * (0.4 + k));
      tlSpark(state, 'flail', enemy.x, enemy.y);
    }
    // 사슬에 닿은 적(공보다 약하게, 밀지 않는다)
    const cx = player.x - ball.x;
    const cy = player.y - 12 - ball.y;
    const len22 = cx * cx + cy * cy || 1;
    for (const enemy of state.grid.query((player.x + ball.x) / 2, (player.y + ball.y) / 2, Math.sqrt(len22) / 2 + 60, tlNear)) {
      if (!tlLive(enemy)) continue;
      const ey = enemy.y - tlLift(enemy);
      const at = clamp(((enemy.x - ball.x) * cx + (ey - ball.y) * cy) / len22, 0, 1);
      const reach = spec.chainR + enemy.radius;
      if (dist2(enemy.x, ey, ball.x + cx * at, ball.y + cy * at) > reach * reach || !tlAgain(state, enemy, -ball.id, again)) continue;
      damageEnemy(state, enemy, damage * spec.chain, 'flail', 0, 0, 0);
    }
    const boss = tlBoss(state);
    if (boss && dist2(boss.x, boss.y - 30, ball.x, ball.y) < (ball.r + boss.radius) ** 2 && tlAgain(state, boss, ball.id, again)) damageBoss(state, damage, 'shot', 'flail');
  });
}

// ── 징 ── 소리 고리가 퍼지며 지나는 적을 한 번씩 때리고 밀어낸다
function tlGong(state, tools, level, dt) {
  const spec = TOOL_SPEC.gong;
  const fx = tools.gong;
  const { player } = state;
  for (let i = fx.rings.length - 1; i >= 0; i--) {
    const ring = fx.rings[i];
    ring.r += spec.speed * dt;
    for (const enemy of state.grid.query(ring.x, ring.y, ring.r + 60, tlNear)) {
      if (!tlLive(enemy) || ring.hits.has(enemy.id)) continue;
      const dx = enemy.x - ring.x;
      const dy = enemy.y - tlLift(enemy) - ring.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > Math.min(ring.r, ring.max) + enemy.radius * 0.6) continue;
      ring.hits.add(enemy.id);
      if (!damageEnemy(state, enemy, ring.damage, 'gong', 0, 0, 0)) tlPush(enemy, dx / d, dy / d, ring.push);
    }
    if (!ring.boss && tlHitBoss(state, ring.x, ring.y, Math.min(ring.r, ring.max), ring.damage, 'gong')) ring.boss = true;
    if (ring.r >= ring.max) fx.rings.splice(i, 1);
  }
  if (!state.cards.owned.gong || state.phase !== 'playing') return;
  const ringOut = scale => {
    const max = tlLevel(spec.radius, level) * gearMult(state, 'area') * fuseExtra(state, 'gong', 'radius', 1);
    fx.rings.push({ id: ++tools.seq, x: player.x, y: player.y - 8, r: 12, max, damage: tlDamage(state, 'gong', tlLevel(spec.damage, level)) * scale, push: spec.push * scale, hits: new Set(), scale });
    emit(state, 'toolGong', { x: Math.round(player.x), y: Math.round(player.y), r: max, scale });
  };
  if (fx.second !== null && state.t >= fx.second) {
    fx.second = null;
    ringOut(spec.secondScale);
  }
  fx.cd -= dt;
  if (fx.cd > 0) return;
  if (!tlNearest(state, player.x, player.y, tlLevel(spec.radius, level) + 50)) {
    fx.cd = 0.15;
    return;
  }
  fx.cd += tlLevel(spec.every, level) * tlPace(state);
  ringOut(1);
  if (tlLevel(spec.rings, level) > 1) fx.second = state.t + spec.second;
}

// ── 벌집 ── 가장 튼튼한 적부터. 벌마다 다른 적을 고르되 큰 적에는 셋까지 붙는다
function tlHive(state, tools, level, dt) {
  const spec = TOOL_SPEC.hive;
  const { player } = state;
  const bees = tools.hive.bees;
  const count = tlLevel(spec.count, level) + fuseExtra(state, 'hive', 'count', 0);
  while (bees.length < count) bees.push({ id: ++tools.seq, x: player.x, y: player.y - 30, vx: 0, vy: 0, target: null, stuck: false, tick: 0, ox: 0, oy: 0 });
  if (bees.length > count) bees.length = count;
  const damage = tlDamage(state, 'hive', tlLevel(spec.damage, level));
  const gap = tlLevel(spec.tick, level) * tlPace(state);
  const lost = bee => !bee.target || bee.target.dead || bee.target.airborne || bee.target.state === 'dead' || dist2(bee.target.x, bee.target.y, player.x, player.y) > (spec.look * 1.5) ** 2;
  if (state.t >= tools.hive.pickAt && bees.some(lost)) {
    tools.hive.pickAt = state.t + 0.12;
    tlPick.length = 0;
    for (const enemy of state.grid.query(player.x, player.y, spec.look, tlNear)) {
      if (tlLive(enemy) && dist2(enemy.x, enemy.y, player.x, player.y) <= spec.look ** 2) tlPick.push({ enemy, score: enemy.hp * (enemy.midboss ? 3 : enemy.elite ? 2 : 1), room: enemy.midboss || enemy.elite ? 4 : 1 });
    }
    const boss = tlBoss(state);
    if (boss && dist2(boss.x, boss.y, player.x, player.y) < (spec.look * 1.3) ** 2) tlPick.push({ enemy: boss, score: 1e9, room: 5 });
    tlPick.sort((a, b) => b.score - a.score || a.enemy.id - b.enemy.id);
    for (const slot of tlPick) for (const bee of bees) if (bee.target === slot.enemy) slot.room--;
    for (const bee of bees) {
      if (!lost(bee)) continue;
      const slot = tlPick.find(item => item.room > 0) || tlPick[bee.id % Math.max(1, tlPick.length)];
      bee.target = slot ? slot.enemy : null;
      bee.stuck = false;
      if (slot) {
        slot.room--;
        const a = bee.id * 2.399;
        bee.ox = Math.cos(a) * slot.enemy.radius * 0.6;
        bee.oy = Math.sin(a) * slot.enemy.radius * 0.45 - (slot.enemy.midboss || slot.enemy === boss ? 30 : 4);
      }
    }
  }
  for (const bee of bees) {
    let tx;
    let ty;
    if (bee.target && !bee.target.dead) {
      tx = bee.target.x + bee.ox;
      ty = bee.target.y + bee.oy;
    } else {
      const a = state.t * 2.6 + bee.id * 1.7;
      tx = player.x + Math.cos(a) * 34;
      ty = player.y - 26 + Math.sin(a * 1.3) * 16;
      bee.target = null;
      bee.stuck = false;
    }
    if (bee.stuck) {
      bee.x = tx;
      bee.y = ty;
    } else {
      const dx = tx - bee.x;
      const dy = ty - bee.y;
      const d = Math.hypot(dx, dy) || 1;
      const speed = bee.target ? spec.speed : 190;
      bee.vx = (dx / d) * speed;
      bee.vy = (dy / d) * speed;
      const move = Math.min(d, speed * dt);
      bee.x += (dx / d) * move;
      bee.y += (dy / d) * move;
      if (bee.target && d - move < spec.stick) {
        bee.stuck = true;
        bee.tick = 0.05;
      }
    }
    if (!bee.stuck || state.phase !== 'playing') continue;
    bee.tick -= dt;
    if (bee.tick > 0) continue;
    bee.tick += gap;
    if (bee.target === state.boss) damageBoss(state, damage * spec.bossScale, 'shot', 'hive');
    else damageEnemy(state, bee.target, damage * (bee.target.midboss || bee.target.elite ? spec.bossScale : 1), 'hive', 0, 0, 0);
    for (const enemy of state.grid.query(bee.x, bee.y, spec.splashR + 20, tlNear)) {
      if (enemy !== bee.target && tlLive(enemy) && dist2(enemy.x, enemy.y, bee.x, bee.y) < (spec.splashR + enemy.radius * 0.5) ** 2) damageEnemy(state, enemy, damage * spec.splash, 'hive', 0, 0, 0);
    }
    if (tlSparks < 6) {
      tlSparks++;
      emit(state, 'beeSting', { x: Math.round(bee.x), y: Math.round(bee.y) });
    }
  }
}

// ── 지뢰 ── 걷는 동안 발밑에 놓는다. 적이 밟으면 터진다
function tlLandmine(state, tools, level, dt) {
  const spec = TOOL_SPEC.landmine;
  const fx = tools.landmine;
  const { player } = state;
  if (state.phase !== 'playing') return;
  const r = tlLevel(spec.radius, level) * gearMult(state, 'area') * fuseExtra(state, 'landmine', 'radius', 1);
  const damage = tlDamage(state, 'landmine', tlLevel(spec.damage, level));
  const boss = tlBoss(state);
  for (let i = fx.list.length - 1; i >= 0; i--) {
    const mine = fx.list[i];
    if (state.t < mine.armAt) continue;
    let stepped = Boolean(boss) && dist2(boss.x, boss.y, mine.x, mine.y) < (spec.trigger + boss.radius) ** 2;
    if (!stepped) {
      for (const enemy of state.grid.query(mine.x, mine.y, spec.trigger + 60, tlNear)) {
        if (!tlLive(enemy) || dist2(enemy.x, enemy.y, mine.x, mine.y) > (spec.trigger + enemy.radius) ** 2) continue;
        stepped = true;
        break;
      }
    }
    if (!stepped) continue;
    fx.list.splice(i, 1);
    const hits = tlBlast(state, mine.x, mine.y, r, damage, 'landmine', spec.push);
    emit(state, 'toolMine', { x: Math.round(mine.x), y: Math.round(mine.y), r, hits });
  }
  if (!state.cards.owned.landmine) return;
  fx.cd -= dt;
  if (fx.cd > 0 || Math.hypot(player.vx, player.vy) < spec.walk) return;
  for (const mine of fx.list) if (dist2(mine.x, mine.y, player.x, player.y) < spec.spacing ** 2) return;
  fx.cd = tlLevel(spec.every, level) * tlPace(state);
  fx.list.push({ id: ++tools.seq, x: Math.round(player.x), y: Math.round(player.y), armAt: state.t + spec.arm, at: state.t });
  const max = tlLevel(spec.max, level) + fuseExtra(state, 'landmine', 'max', 0);
  if (fx.list.length > max) fx.list.shift();
  emit(state, 'toolDrop', { x: Math.round(player.x), y: Math.round(player.y) });
}

// 지금 나오는 나방 한 마리 체력(진화 순간의 큰 한 방 · 혼자 있는 속성이 센 정도를 여기에 맞춘다)
export function mothHp(state, curve) {
  const moth = ENEMIES.moth;
  const growth = moth.hpGrowthPer90s ? Math.floor(state.t / 90) * moth.hpGrowthPer90s : 0;
  return (moth.hp + growth) * curve;
}
