// v0.28 함께 쓰는 새 무기 열 가지의 움직임(목록 · 수치 · 글은 kit.js, 그림은 render/toolFx.js). 설계 docs/design/afterlight-v028-draft.md §3
// 파리채 · 모기향 · 분무기 · 팽이 · 부메랑 · 굴렁쇠 · 철퇴 · 징 · 벌집 · 지뢰. (반딧불 · 회전 등불 · 운석은 옛 weapons.js가 그대로 맡는다)
// 무기마다 "어떻게 걸어야 잘 맞나"가 다르다: 분무기 · 지뢰는 도망칠 때, 굴렁쇠는 앞으로 갈 때, 철퇴는 크게 돌 때, 모기향은 떼 속을 지날 때.
// 상태는 모두 state.tools 아래(그림은 읽기만 한다). 난수는 판의 시드 난수(state.rng)만 쓴다.
// 사건: toolSwat · toolGong · toolMine { x, y, r, hits } · toolThrow { id, x, y } · toolHit { id, x, y } · beeSting { x, y }
import { TOOL_SPEC, EVO_SPEC, fusedEl } from './kit.js';
import { ENEMIES } from './config.js';
import { clamp, dist2, wrapAngle } from './math.js';
import { emit } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { gearMult } from './items.js';
import { TL_TAU, tlAgain, tlBallHits, tlBlast, tlBoss, tlDamage, tlHitBoss, tlLevel, tlLift, tlLive, tlNearest, tlPace, tlPush, tlSpark, tlSparkReset, tlSparkRoom, tlSweepHits } from './toolBase.js';
import { evoFlail, evoQueen, evoRain, evoSpray, evoStar, evoSwatter, evoWheel } from './evoTools.js';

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

export function updateTools(state, dt) {
  if (!state.draft || (state.phase !== 'playing' && state.phase !== 'cards')) return;
  const tools = state.tools || (state.tools = setupTools());
  const owned = state.cards.owned;
  tlSparkReset();
  // 진화한 무기는 움직이는 법이 바뀐다(evoTools.js)
  if (owned.swatter) (fusedEl(state, 'swatter') ? evoSwatter : tlSwatter)(state, tools.swatter, owned.swatter, dt);
  if (owned.coil) tlCoil(state, tools.coil, owned.coil, dt);
  if (owned.spray) (fusedEl(state, 'spray') ? evoSpray : tlSpray)(state, tools.spray, owned.spray, dt);
  if (owned.top) tlTop(state, tools, owned.top, dt);
  if (owned.boomerang || tools.boomerang.list.length) tlBoomerang(state, tools, owned.boomerang || 1, dt);
  if (owned.hoop || tools.hoop.list.length) tlHoop(state, tools, owned.hoop || 1, dt);
  if (owned.flail) (fusedEl(state, 'flail') ? evoFlail : tlFlail)(state, tools, owned.flail, dt);
  if (owned.gong || tools.gong.rings.length) tlGong(state, tools, owned.gong || 1, dt);
  if (owned.hive) tlHive(state, tools, owned.hive, dt);
  if (owned.landmine || tools.landmine.list.length) tlLandmine(state, tools, owned.landmine || 1, dt);
}

// ── 파리채 ── 가까운 적 쪽으로 휘둘러(windup) 바닥을 내리친다. 손에 든 것이라 맞는 자리는 내리치는 순간의 내 자리에서 잰다
function tlSwatter(state, fx, level, dt) {
  const spec = TOOL_SPEC.swatter;
  const { player } = state;
  const r = tlLevel(spec.radius, level) * gearMult(state, 'area');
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
  const cloud = fusedEl(state, 'coil');
  fx.r = tlLevel(spec.radius, level) * gearMult(state, 'area') * (cloud ? EVO_SPEC.coil.grow : 1);
  if (cloud && state.phase === 'playing') evoRain(state, fx, tlDamage(state, 'coil', tlLevel(spec.damage, level)), dt);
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
  fx.range = tlLevel(spec.range, level) * gearMult(state, 'area');
  fx.half = tlLevel(spec.half, level);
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
  const evo = fusedEl(state, 'top') ? EVO_SPEC.top : null; // 왕팽이: 첫째 팽이가 커져 적을 뚫고 다닌다
  const count = tlLevel(spec.count, level) + (evo ? 1 : 0);
  const speed = tlLevel(spec.speed, level);
  while (list.length < count) {
    const a = state.rng.range(0, TL_TAU);
    list.push({ id: ++tools.seq, x: player.x, y: player.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: spec.r, bounceAt: -9, hitAt: state.t });
    emit(state, 'toolThrow', { id: 'top', x: Math.round(player.x), y: Math.round(player.y) });
  }
  if (list.length > count) list.length = count;
  const small = spec.r * gearMult(state, 'area');
  const base = tlDamage(state, 'top', tlLevel(spec.damage, level));
  for (const top of list) {
    const king = Boolean(evo) && top === list[0];
    const r = king ? small * evo.r : small;
    const damage = king ? base * evo.hit : base;
    const again = (king ? evo.again : spec.again) * tlPace(state);
    top.king = king;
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
      // 왕팽이가 화면 끝에 부딪히면 그 둘레가 크게 울린다
      if (king && wall && state.phase === 'playing' && state.t - (top.shockAt || -9) > evo.gap) {
        top.shockAt = state.t;
        const shock = evo.shock * gearMult(state, 'area');
        const hits = tlBlast(state, bx, by, shock, base * evo.hit * evo.shockHit, 'top', evo.push);
        emit(state, 'toolShock', { x: Math.round(bx), y: Math.round(by), r: shock, hits });
      }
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
      damageEnemy(state, enemy, enemy.midboss || enemy.radius >= 40 ? damage * spec.bossScale : damage, 'top', -dx / d, -dy / d, enemy.midboss || enemy.elite ? 0 : spec.knock); // 큰 보스 곁에서는 쉬지 않고 튕겨 다른 무기보다 몇 배 셌다
      top.hitAt = state.t;
      tlSpark(state, 'top', enemy.x, enemy.y);
      if (bounced || king) continue;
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
      damageBoss(state, damage * spec.bossScale, 'shot', 'top');
      top.hitAt = state.t;
      if (king) continue; // 보스도 뚫고 지나간다(되때리기 간격마다 한 번)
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
    if (item.star) { // 표창(evoTools.js)
      if (evoStar(state, item, dt)) {
        fx.list.splice(i, 1);
        continue;
      }
      tlSweepHits(state, item, item.r, damage * (item.stayUntil ? EVO_SPEC.boomerang.hit : 1), 'boomerang', item.stayUntil ? 0 : spec.knock, item.stayUntil ? EVO_SPEC.boomerang.gap : spec.again);
      continue;
    }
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
  const star = Boolean(fusedEl(state, 'boomerang'));
  const count = tlLevel(spec.count, level);
  const far = tlLevel(spec.far, level) * Math.sqrt(gearMult(state, 'area'));
  const aim = Math.atan2(near.y - player.y, near.x - player.x);
  for (let i = 0; i < count; i++) {
    const a = aim + (count > 1 ? (i - (count - 1) / 2) * (count > 2 ? 0.6 : 0.42) : 0);
    fx.list.push({
      id: ++tools.seq, x: player.x, y: player.y - 14, ox: player.x, oy: player.y - 14, a, side: i % 2 ? -1 : 1, t: 0, dur: (far / spec.speed) * 1.15, far, back: false, v: 0,
      r: tlLevel(spec.r, level) * gearMult(state, 'area') * (star ? EVO_SPEC.boomerang.r : 1), hits: new Set(), bossAt: -9, star, stayUntil: 0,
    });
  }
  emit(state, 'toolThrow', { id: 'boomerang', x: Math.round(player.x), y: Math.round(player.y) });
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
    if (item.wheel) { // 수레바퀴(evoTools.js)
      if (evoWheel(state, item, dt)) {
        fx.list.splice(i, 1);
        continue;
      }
      tlSweepHits(state, item, item.r, damage, 'hoop', 0, 0.35, EVO_SPEC.hoop.push);
      continue;
    }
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
  const evo = fusedEl(state, 'hoop') ? EVO_SPEC.hoop : null;
  const count = evo ? evo.count : tlLevel(spec.count, level);
  const r = tlLevel(spec.r, level) * gearMult(state, 'area') * (evo ? evo.r : 1);
  const speed = evo ? evo.speed : spec.speed;
  for (let i = 0; i < count; i++) {
    const a = aim + (i - (count - 1) / 2) * spec.fan * (evo ? 1.5 : 1);
    const item = { id: ++tools.seq, x: player.x, y: player.y - 10, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r, until: state.t + tlLevel(spec.life, level) * gearMult(state, 'duration'), hits: new Set(), bossAt: -9 };
    if (evo) Object.assign(item, { wheel: true, back: false, turnAt: state.t + evo.out * gearMult(state, 'duration'), until: Infinity });
    fx.list.push(item);
  }
  emit(state, 'toolThrow', { id: 'hoop', x: Math.round(player.x), y: Math.round(player.y) });
}

// ── 철퇴 ── 늘어나는 사슬에 매달린 쇠공. 걸으면 끌려오고 방향을 바꾸면 휘둘린다. 빠를수록 아프다
const TL_CHAIN = 62; // 사슬 당기는 힘(1/s²)
function tlFlail(state, tools, level, dt) {
  const spec = TOOL_SPEC.flail;
  const { player } = state;
  const balls = tools.flail.balls;
  if (!balls.length) balls.push({ id: ++tools.seq, x: player.x + 40, y: player.y + 20, vx: 0, vy: 0, r: 16, speed: 0 });
  const len = tlLevel(spec.len, level) * gearMult(state, 'area');
  const r = tlLevel(spec.r, level) * gearMult(state, 'area');
  const base = tlDamage(state, 'flail', tlLevel(spec.damage, level));
  const [ball] = balls;
  const dx = player.x - ball.x;
  const dy = player.y - 12 - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d > len) {
    const pull = (d - len) * TL_CHAIN;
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
  ball.r = r;
  ball.speed = Math.min(620, v);
  if (state.phase !== 'playing') return;
  const k = clamp((ball.speed - spec.slowAt) / (spec.fastAt - spec.slowAt), 0, 1);
  tlBallHits(state, ball, base * (spec.minScale + (spec.maxScale - spec.minScale) * k), spec.again * tlPace(state), spec.push * (0.4 + k), spec);
}

// ── 징 ── 소리 고리가 퍼지며 지나는 적을 한 번씩 때리고 밀어낸다
function tlGong(state, tools, level, dt) {
  const spec = TOOL_SPEC.gong;
  const fx = tools.gong;
  const { player } = state;
  for (let i = fx.rings.length - 1; i >= 0; i--) {
    const ring = fx.rings[i];
    ring.r += (ring.back ? -1 : 1) * (ring.bell ? EVO_SPEC.gong.speed : spec.speed) * dt;
    const edge = Math.min(ring.r, ring.max);
    for (const enemy of state.grid.query(ring.x, ring.y, (ring.back ? ring.max : ring.r) + 60, tlNear)) {
      if (!tlLive(enemy) || ring.hits.has(enemy.id)) continue;
      const dx = enemy.x - ring.x;
      const dy = enemy.y - tlLift(enemy) - ring.y;
      const d = Math.hypot(dx, dy) || 1;
      // 나갈 때는 안쪽부터, 되돌아올 때는 바깥쪽부터 맞는다
      if (ring.back ? d + enemy.radius * 0.6 < edge || d > ring.max + 30 : d > edge + enemy.radius * 0.6) continue;
      ring.hits.add(enemy.id);
      if (!damageEnemy(state, enemy, ring.damage, 'gong', 0, 0, 0)) tlPush(enemy, dx / d, dy / d, ring.push);
    }
    const boss = tlBoss(state);
    if (!ring.boss && boss && (ring.back ? dist2(boss.x, boss.y - 30, ring.x, ring.y) > Math.max(0, edge - boss.radius) ** 2 : true) && tlHitBoss(state, ring.x, ring.y, ring.back ? ring.max : edge, ring.damage, 'gong')) ring.boss = true;
    if (ring.back ? ring.r <= 16 : ring.r >= ring.max) {
      if (ring.bell && !ring.back) {
        // 범종: 끝에 닿은 울림이 되돌아오며 한 번 더 때린다(되돌아올 때는 밀지 않는다)
        ring.back = true;
        ring.boss = false;
        ring.r = ring.max;
        ring.damage *= EVO_SPEC.gong.back;
        ring.push = 0;
        ring.hits.clear();
      } else fx.rings.splice(i, 1);
    }
  }
  if (!state.cards.owned.gong || state.phase !== 'playing') return;
  const ringOut = scale => {
    const bell = Boolean(fusedEl(state, 'gong'));
    const max = tlLevel(spec.radius, level) * gearMult(state, 'area') * (bell ? EVO_SPEC.gong.radius : 1);
    fx.rings.push({ id: ++tools.seq, x: player.x, y: player.y - 8, r: 12, max, damage: tlDamage(state, 'gong', tlLevel(spec.damage, level)) * scale, push: spec.push * scale, hits: new Set(), scale, bell, back: false });
    emit(state, 'toolGong', { x: Math.round(player.x), y: Math.round(player.y), r: max, scale, bell });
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
  const count = tlLevel(spec.count, level);
  while (bees.length < count) bees.push({ id: ++tools.seq, x: player.x, y: player.y - 30, vx: 0, vy: 0, target: null, stuck: false, tick: 0, ox: 0, oy: 0 });
  if (bees.length > count) bees.length = count;
  const damage = tlDamage(state, 'hive', tlLevel(spec.damage, level));
  if (fusedEl(state, 'hive')) evoQueen(state, tools.hive, damage, dt);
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
    if (tlSparkRoom()) emit(state, 'beeSting', { x: Math.round(bee.x), y: Math.round(bee.y) });
  }
}

// ── 지뢰 ── 걷는 동안 발밑에 놓는다. 적이 밟으면 터진다
function tlLandmine(state, tools, level, dt) {
  const spec = TOOL_SPEC.landmine;
  const fx = tools.landmine;
  const { player } = state;
  if (state.phase !== 'playing') return;
  const evo = fusedEl(state, 'landmine') ? EVO_SPEC.landmine : null; // 지뢰밭: 셋씩 놓고 이어서 터진다
  const r = tlLevel(spec.radius, level) * gearMult(state, 'area') * (evo ? evo.r : 1);
  const damage = tlDamage(state, 'landmine', tlLevel(spec.damage, level)) * (evo ? evo.hit : 1);
  const boss = tlBoss(state);
  for (let i = fx.list.length - 1; i >= 0; i--) {
    const mine = fx.list[i];
    if (state.t < mine.armAt || (mine.boomAt && state.t < mine.boomAt)) continue;
    let stepped = Boolean(mine.boomAt) || Boolean(boss) && dist2(boss.x, boss.y, mine.x, mine.y) < (spec.trigger + boss.radius) ** 2;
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
    if (evo) {
      for (const next of fx.list) {
        const d2 = dist2(next.x, next.y, mine.x, mine.y);
        // 곁에 적이 있는 지뢰만 이어서 터진다(빈 곳에서 헛되이 터지지 않게)
        if (!next.boomAt && d2 < evo.chain ** 2 && tlNearest(state, next.x, next.y, r * 0.95)) next.boomAt = state.t + evo.delay * (1 + Math.sqrt(d2) / evo.chain);
      }
    }
  }
  if (!state.cards.owned.landmine) return;
  fx.cd -= dt;
  if (fx.cd > 0 || Math.hypot(player.vx, player.vy) < spec.walk) return;
  for (const mine of fx.list) if (dist2(mine.x, mine.y, player.x, player.y) < spec.spacing ** 2) return;
  fx.cd = tlLevel(spec.every, level) * tlPace(state);
  const lay = (x, y) => fx.list.push({ id: ++tools.seq, x: Math.round(clamp(x, 12, state.world.width - 12)), y: Math.round(clamp(y, 12, state.world.height - 12)), armAt: state.t + spec.arm, at: state.t, boomAt: 0 });
  if (evo) {
    const v = Math.hypot(player.vx, player.vy) || 1;
    for (const side of [-1, 1]) lay(player.x - (player.vy / v) * evo.side * side - (player.vx / v) * 16, player.y + (player.vx / v) * evo.side * side - (player.vy / v) * 16);
  }
  lay(player.x, player.y);
  const max = tlLevel(spec.max, level) + (evo ? evo.max : 0);
  while (fx.list.length > max) fx.list.shift();
  emit(state, 'toolDrop', { x: Math.round(player.x), y: Math.round(player.y) });
}

// 지금 나오는 나방 한 마리 체력(진화 순간의 큰 한 방 · 혼자 있는 속성이 센 정도를 여기에 맞춘다)
export function mothHp(state, curve) {
  const moth = ENEMIES.moth;
  const growth = moth.hpGrowthPer90s ? Math.floor(state.t / 90) * moth.hpGrowthPer90s : 0;
  return (moth.hp + growth) * curve;
}
