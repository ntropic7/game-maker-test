// v0.31 캐릭터마다 따로 나오는 무기(수치 kit.js TOOL_SPEC · EVO_SPEC, 그림 render/charArt.js · charFx.js).
// 오너 테스트 #10: "공통 무기들도 있어야 하는 건 맞지만 캐릭터 전용 무기들도 많이 있어야 할 듯해."
// 피오(쏘기): 산탄 · 저격 · 핑퐁 · 분신 / 다올(실 · 장판): 장판 · 바늘 · 올가미 · 연 / 도담(만들기): 모루 · 수레(포탑 · 토템 · 허수아비는 builder.js).
// CHAR_RUN = 바탕 무기, CHAR_EVO = 진화한 무기(바탕의 움직임을 이어받지 않는다), CHAR_STEP = tools.casts에 잠깐 사는 것. true를 돌려주면 끝.
// 난수는 판의 시드 난수(state.rng)만 쓴다.
import { TOOL_SPEC, evoSpec, fusedEl } from './kit.js';
import { clamp, dist2, distToSegment, lerp, wrapAngle } from './math.js';
import { emit } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { gearMult, metaAdd, metaMult } from './items.js';
import { castAdd, castArea, castFire, castHit, castLine, castPatch, castReady, castSector, castStart, castTurn } from './casts.js';
import { TL_TAU, tlAgain, tlBig, tlBlast, tlBoss, tlCrowd, tlDamage, tlHitBoss, tlLevel, tlLift, tlLive, tlNearest, tlPace, tlPush, tlStun, tlSweepHits, tlToss } from './toolBase.js';

const ctNear = [];
const ctArea = state => gearMult(state, 'area');
const ctGolden = 2.39996; // 해바라기 씨 · 꽃자리가 고르게 퍼지는 각도
const ctFx = (tools, id, make) => tools[id] || (tools[id] = make());
const ctHit = (state, id, level) => tlDamage(state, id, tlLevel(TOOL_SPEC[id].damage, level));
const ctEvo = (state, id, level, hit) => ctHit(state, id, level) * hit;

// ── 날아가는 작은 것(산탄 · 분신의 총알 · 해바라기 씨) ── { id, x, y, vx, vy, r, left, pierce, damage, last }
// big = 보스 · 우두머리에게 주는 배수
function ctFly(state, list, dt, id, push, big = 1) {
  const boss = tlBoss(state);
  for (let i = list.length - 1; i >= 0; i--) {
    const shot = list[i];
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    const v = Math.hypot(shot.vx, shot.vy) || 1;
    shot.left -= v * dt;
    if (state.phase === 'playing') {
      if (boss && shot.last !== boss.id && dist2(boss.x, boss.y - 30, shot.x, shot.y) < (boss.radius + shot.r) ** 2) {
        damageBoss(state, shot.damage * big, 'shot', id);
        list.splice(i, 1);
        continue;
      }
      for (const enemy of state.grid.query(shot.x, shot.y, shot.r + 60, ctNear)) {
        if (!tlLive(enemy) || enemy.id === shot.last) continue;
        if (dist2(enemy.x, enemy.y - tlLift(enemy), shot.x, shot.y) > (enemy.radius + shot.r) ** 2) continue;
        shot.last = enemy.id;
        const hx = shot.vx / v;
        const hy = shot.vy / v;
        if (!damageEnemy(state, enemy, tlBig(enemy) ? shot.damage * big : shot.damage, id, hx, hy, 0)) tlPush(enemy, hx, hy, push);
        shot.pierce -= 1;
        break;
      }
    }
    if (shot.left <= 0 || shot.pierce < 0) list.splice(i, 1);
  }
}

// range 안에서 가장 튼튼한 적 n마리(보스가 있으면 먼저)
const ctTough = [];
function ctStrongest(state, x, y, range, n) {
  ctTough.length = 0;
  for (const enemy of state.grid.query(x, y, range, ctNear)) if (tlLive(enemy) && dist2(enemy.x, enemy.y, x, y) < range * range) ctTough.push(enemy);
  ctTough.sort((a, b) => b.hp - a.hp || a.id - b.id);
  const boss = tlBoss(state);
  if (boss && dist2(boss.x, boss.y, x, y) < (range + 60) ** 2) ctTough.unshift(boss);
  return ctTough.slice(0, n);
}
const ctAim = (x, y, target) => Math.atan2(target.y - (target.kind === 'boss' || target.midboss ? 30 : 0) - y, target.x - x);

// 원 안을 때리고 쓰러진 자리를 돌려준다(꽃밭: 쓰러진 자리에 또 꽃이 핀다)
function ctReap(state, x, y, r, damage, id, push, big = 1) {
  const fell = [];
  for (const enemy of state.grid.query(x, y, r + 60, ctNear)) {
    if (!tlLive(enemy) || dist2(enemy.x, enemy.y - tlLift(enemy), x, y) > (r + enemy.radius * 0.6) ** 2) continue;
    const dx = enemy.x - x;
    const dy = enemy.y - y;
    const d = Math.hypot(dx, dy) || 1;
    if (damageEnemy(state, enemy, tlBig(enemy) ? damage * big : damage, id, dx / d, dy / d, 0)) fell.push({ x: enemy.x, y: enemy.y });
    else tlPush(enemy, dx / d, dy / d, push);
  }
  if (tlHitBoss(state, x, y, r, damage * big, id)) fell.boss = true;
  return fell;
}

// 실 한 가닥에 닿은 적(바늘이 남긴 실 · 연줄): 틱마다 조금씩
function ctThread(state, x0, y0, x1, y1, half, damage, cause, key, gap, slow) {
  const reach = Math.hypot(x1 - x0, y1 - y0) / 2;
  for (const enemy of state.grid.query((x0 + x1) / 2, (y0 + y1) / 2, reach + half + 60, ctNear)) {
    if (!tlLive(enemy) || distToSegment(enemy.x, enemy.y - tlLift(enemy), x0, y0, x1, y1) > half + enemy.radius * 0.6 || !tlAgain(state, enemy, key, gap)) continue;
    if (slow) enemy.coilUntil = state.t + slow;
    damageEnemy(state, enemy, damage, cause, 0, 0, 0);
  }
  const boss = tlBoss(state);
  if (boss && distToSegment(boss.x, boss.y - 30, x0, y0, x1, y1) < half + boss.radius && tlAgain(state, boss, key, gap)) damageBoss(state, damage, 'shot', cause);
}

// ───────── 바탕 무기 ─────────
export const CHAR_RUN = Object.freeze({
  // 산탄: 가까운 적 쪽으로 부채꼴. 코앞에서 쏠수록 많이 맞고 크게 밀린다
  scatter(state, tools, level, dt) {
    const spec = TOOL_SPEC.scatter;
    const fx = ctFx(tools, 'scatter', () => ({ cd: 0.5, list: [] }));
    ctFly(state, fx.list, dt, 'scatter', spec.push, spec.boss);
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const near = tlNearest(state, player.x, player.y, spec.look);
    if (!near) {
      fx.cd = 0.12;
      return;
    }
    castFire(state, fx, tlLevel(spec.every, level));
    const a = ctAim(player.x, player.y - 12, near);
    const n = tlLevel(spec.pellets, level);
    const far = tlLevel(spec.range, level) * Math.sqrt(ctArea(state));
    const damage = ctHit(state, 'scatter', level);
    for (let i = 0; i < n; i++) {
      const to = a + (i / (n - 1) - 0.5) * 2 * spec.half + state.rng.range(-0.05, 0.05);
      const v = spec.speed * state.rng.range(0.84, 1.08);
      fx.list.push({ id: ++tools.seq, x: player.x + Math.cos(to) * 12, y: player.y - 12 + Math.sin(to) * 12, vx: Math.cos(to) * v, vy: Math.sin(to) * v, r: spec.r, left: far, pierce: tlLevel(spec.pierce, level), damage, last: 0 });
    }
    fx.a = a;
    fx.shotAt = state.t;
    emit(state, 'toolThrow', { id: 'scatter', x: Math.round(player.x), y: Math.round(player.y - 12), a });
  },
  // 저격: 가장 튼튼한 적을 잠깐 겨눈 뒤 한 줄로 꿰뚫는다
  snipe(state, tools, level, dt) {
    const spec = TOOL_SPEC.snipe;
    const fx = ctFx(tools, 'snipe', () => ({ cd: 0.8, aims: [] }));
    const { player } = state;
    for (let i = fx.aims.length - 1; i >= 0; i--) {
      const aim = fx.aims[i];
      if (!aim.hit) {
        aim.x = player.x;
        aim.y = player.y - 14;
        if (aim.target && !aim.target.dead && aim.target.state !== 'dead') {
          aim.a = ctAim(aim.x, aim.y, aim.target);
          aim.d = Math.hypot(aim.target.x - aim.x, aim.target.y - aim.y);
        }
        if (state.phase === 'playing' && state.t >= aim.at) {
          aim.hit = true;
          const hits = castLine(state, aim.x, aim.y, aim.a, spec.len, spec.w * Math.sqrt(ctArea(state)), ctHit(state, 'snipe', level), 'snipe', { push: spec.push, aim: aim.target, rest: spec.rest });
          aim.target = null;
          castHit(state, { kind: 'snipe', weapon: 'snipe' }, aim.x + Math.cos(aim.a) * aim.d, aim.y + Math.sin(aim.a) * aim.d, 40, hits, { a: aim.a, power: 1 });
        }
      } else if (state.t > aim.at + 0.3) fx.aims.splice(i, 1);
    }
    if (!castReady(state, fx, dt)) return;
    const targets = ctStrongest(state, player.x, player.y, spec.look, tlLevel(spec.shots, level));
    if (!targets.length) {
      fx.cd = 0.15;
      return;
    }
    castFire(state, fx, tlLevel(spec.every, level));
    for (let i = 0; i < tlLevel(spec.shots, level); i++) {
      const target = targets[i % targets.length];
      const t0 = state.t + i * spec.gap;
      fx.aims.push({ id: ++tools.seq, t0, at: t0 + spec.aim, target, x: player.x, y: player.y - 14, a: ctAim(player.x, player.y - 14, target), d: 200, hit: false, len: spec.len });
    }
  },
  // 핑퐁: 공이 적에서 적으로 튕긴다. 곁에 다른 적이 없으면 내게 돌아왔다가 다시 날아간다
  pong(state, tools, level, dt) {
    const spec = TOOL_SPEC.pong;
    const fx = ctFx(tools, 'pong', () => ({ cd: 0.6, list: [] }));
    const { player } = state;
    const damage = ctHit(state, 'pong', level);
    const r = spec.r * Math.sqrt(ctArea(state));
    for (let i = fx.list.length - 1; i >= 0; i--) {
      const ball = fx.list[i];
      if (ball.home) {
        ball.tx = player.x;
        ball.ty = player.y - 14;
      } else if (ball.target && !ball.target.dead && ball.target.state !== 'dead') {
        ball.tx = ball.target.x;
        ball.ty = ball.target.y - (tlLift(ball.target) || (ball.target.kind === 'boss' ? 30 : 0));
      } else if (ball.target) { // 가는 길에 과녁이 쓰러졌다: 가던 곳에서 다음 적을 찾는다
        ball.target = tlNearest(state, ball.x, ball.y, spec.hop, enemy => enemy.id === ball.last) || null;
        if (!ball.target) ball.home = true;
        continue;
      }
      const dx = ball.tx - ball.x;
      const dy = ball.ty - ball.y;
      const d = Math.hypot(dx, dy) || 1;
      const go = spec.speed * dt;
      ball.vx = (dx / d) * spec.speed;
      ball.vy = (dy / d) * spec.speed;
      ball.x += (dx / d) * Math.min(d, go);
      ball.y += (dy / d) * Math.min(d, go);
      ball.run += go;
      if (state.phase !== 'playing') continue;
      if (ball.home) {
        if (d > 24) continue;
        ball.home = false;
        ball.last = 0;
        ball.hops -= 1;
      } else {
        const { target } = ball;
        if (d > r + target.radius) continue;
        const hx = dx / d;
        const hy = dy / d;
        ball.last = target.id;
        ball.hops -= 1;
        ball.hitAt = state.t;
        if (target.kind === 'boss') damageBoss(state, damage * spec.boss, 'shot', 'pong');
        else if (!damageEnemy(state, target, tlBig(target) ? damage * spec.boss : damage, 'pong', hx, hy, 0)) tlPush(target, hx, hy, spec.push);
        emit(state, 'toolHit', { id: 'pong', x: Math.round(ball.x), y: Math.round(ball.y) });
      }
      ball.target = ball.hops > 0 ? tlNearest(state, ball.x, ball.y, spec.hop, enemy => enemy.id === ball.last) : null;
      ball.run = 0;
      ball.leg = ball.target ? Math.max(30, Math.hypot(ball.target.x - ball.x, ball.target.y - ball.y)) : 60;
      if (ball.hops <= 0) fx.list.splice(i, 1);
      else if (!ball.target) ball.home = true;
    }
    if (!castReady(state, fx, dt)) return;
    const balls = tlLevel(spec.balls, level);
    if (fx.list.length > balls * 2) return;
    const taken = [];
    const { x, y } = player;
    for (let i = 0; i < balls; i++) {
      const target = tlNearest(state, x, y, spec.look, enemy => taken.includes(enemy)) || taken[0];
      if (!target) {
        fx.cd = 0.15;
        return;
      }
      taken.push(target);
      fx.list.push({ id: ++tools.seq, x, y: y - 14, vx: 0, vy: 0, tx: target.x, ty: target.y, target, home: false, hops: tlLevel(spec.bounces, level), last: 0, r, run: 0, leg: Math.max(30, Math.hypot(target.x - x, target.y - y)), hitAt: -9 });
    }
    castFire(state, fx, tlLevel(spec.every, level));
    emit(state, 'toolThrow', { id: 'pong', x: Math.round(x), y: Math.round(y) });
  },
  // 분신: 뒤를 따라다니면서 저마다 가까운 적을 쏜다
  twin(state, tools, level, dt) {
    const spec = TOOL_SPEC.twin;
    const fx = ctFx(tools, 'twin', () => ({ list: [], shots: [], a: Math.PI / 2 }));
    const { player } = state;
    const count = tlLevel(spec.count, level);
    if (player.moving) fx.a = Math.atan2(player.vy, player.vx);
    while (fx.list.length < count) fx.list.push({ id: ++tools.seq, x: player.x, y: player.y, vx: 0, vy: 0, moving: false, facing: player.facing || 1, cd: 0.3 + fx.list.length * 0.12, shotAt: -9 });
    fx.list.forEach((twin, i) => {
      const spread = count > 2 ? 1.15 : 0.8;
      const a = fx.a + Math.PI + (i - (count - 1) / 2) * spread;
      const tx = clamp(player.x + Math.cos(a) * spec.far, 20, state.world.width - 20);
      const ty = clamp(player.y + Math.sin(a) * spec.far * 0.8, 30, state.world.height - 16);
      const k = 1 - Math.exp(-6.5 * dt);
      const nx = lerp(twin.x, tx, k);
      const ny = lerp(twin.y, ty, k);
      twin.vx = dt > 0 ? (nx - twin.x) / dt : 0;
      twin.vy = dt > 0 ? (ny - twin.y) / dt : 0;
      twin.moving = Math.hypot(twin.vx, twin.vy) > 26;
      if (Math.abs(twin.vx) > 14) twin.facing = twin.vx < 0 ? -1 : 1;
      twin.x = nx;
      twin.y = ny;
      if (state.phase !== 'playing') return;
      twin.cd -= dt;
      if (twin.cd > 0) return;
      const near = tlNearest(state, nx, ny, spec.range);
      if (!near) {
        twin.cd = 0.1;
        return;
      }
      twin.cd += tlLevel(spec.fire, level) * tlPace(state);
      const to = ctAim(nx, ny - 14, near);
      twin.shotAt = state.t;
      if (Math.abs(Math.cos(to)) > 0.2) twin.facing = Math.cos(to) < 0 ? -1 : 1;
      fx.shots.push({ id: ++tools.seq, x: nx + Math.cos(to) * 10, y: ny - 14 + Math.sin(to) * 10, vx: Math.cos(to) * spec.speed, vy: Math.sin(to) * spec.speed, r: spec.r, left: spec.range * 1.25, pierce: tlLevel(spec.pierce, level), damage: ctHit(state, 'twin', level), last: 0 });
      emit(state, 'toolThrow', { id: 'twin', x: Math.round(nx), y: Math.round(ny - 14), a: to });
    });
    ctFly(state, fx.shots, dt, 'twin', 46, spec.boss);
  },
  // 장판(다올): 적이 모인 곳으로 저절로 날아가 깔린다. 실로 원을 두르면 그 안이 통째로 큰 장판이 된다(thread.js)
  blaze(state, tools, level, dt) {
    const spec = TOOL_SPEC.blaze;
    const fx = ctFx(tools, 'blaze', () => ({ cd: 0.9 }));
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const r = tlLevel(spec.r, level) * ctArea(state) * metaMult(state, 'daolField');
    const spots = [];
    for (let i = 0; i < tlLevel(spec.count, level) + metaAdd(state, 'daolExtra'); i++) {
      const spot = tlCrowd(state, player.x, player.y, spec.look, r, spots);
      if (!spot) break;
      spots.push(spot);
      castAdd(state, tools, {
        kind: 'field', weapon: 'blaze', x: Math.round(spot.x), y: Math.round(spot.y), x0: player.x, y0: player.y - 14, at: state.t + spec.fly + i * 0.1, until: state.t + spec.fly + i * 0.1 + tlLevel(spec.time, level) * gearMult(state, 'duration'), r, cd: spec.tick, live: false,
        damage: ctHit(state, 'blaze', level) * spec.tick, big: spec.boss,
      });
    }
    if (!spots.length) {
      fx.cd = 0.2;
      return;
    }
    castFire(state, fx, tlLevel(spec.every, level));
    emit(state, 'toolThrow', { id: 'blaze', x: Math.round(player.x), y: Math.round(player.y) });
  },
  // 바늘: 적을 꿰뚫고 지나간 자리에 실이 남아 닿는 적을 태운다
  needle(state, tools, level, dt) {
    const spec = TOOL_SPEC.needle;
    const fx = ctFx(tools, 'needle', () => ({ cd: 0.5, list: [], seams: [] }));
    ctNeedles(state, fx, level, dt);
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const count = tlLevel(spec.count, level);
    const range = tlLevel(spec.range, level) * Math.sqrt(ctArea(state));
    const taken = [];
    for (let i = 0; i < count; i++) {
      const target = tlNearest(state, player.x, player.y, range, enemy => taken.some(other => other === enemy || dist2(other.x, other.y, enemy.x, enemy.y) < 60 ** 2)) || (i ? null : tlNearest(state, player.x, player.y, range));
      if (!target) break;
      taken.push(target);
      const a = ctAim(player.x, player.y - 14, target);
      const seam = { id: ++tools.seq, x0: player.x, y0: player.y - 8, x1: player.x, y1: player.y - 8, t0: state.t, until: Infinity };
      fx.seams.push(seam);
      fx.list.push({ id: ++tools.seq, x: player.x, y: player.y - 14, a, vx: Math.cos(a) * spec.speed, vy: Math.sin(a) * spec.speed, left: range, r: spec.r, hits: new Set(), bossAt: -9, seam });
    }
    if (!taken.length) {
      fx.cd = 0.15;
      return;
    }
    castFire(state, fx, tlLevel(spec.every, level));
    emit(state, 'toolThrow', { id: 'needle', x: Math.round(player.x), y: Math.round(player.y) });
  },
  // 올가미: 떼에 던져 한데 끌어모은 뒤 조인다
  lasso(state, tools, level, dt) {
    const spec = TOOL_SPEC.lasso;
    const fx = ctFx(tools, 'lasso', () => ({ cd: 0.8 }));
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const r = tlLevel(spec.r, level) * ctArea(state);
    const spots = [];
    for (let i = 0; i < tlLevel(spec.count, level); i++) {
      const spot = tlCrowd(state, player.x, player.y, spec.look, r * 0.9, spots);
      if (!spot) break;
      spots.push(spot);
      const at = state.t + spec.fly + i * 0.18;
      castAdd(state, tools, { kind: 'lasso', weapon: 'lasso', x: spot.x, y: spot.y, x0: player.x, y0: player.y - 20, at, until: at + spec.pull, r, now: r, to: spec.to, held: null, damage: ctHit(state, 'lasso', level) });
    }
    if (!spots.length) {
      fx.cd = 0.15;
      return;
    }
    castFire(state, fx, tlLevel(spec.every, level));
    emit(state, 'toolThrow', { id: 'lasso', x: Math.round(player.x), y: Math.round(player.y) });
  },
  // 연: 실에 매달려 날면서 떼를 덮친다. 연줄에 닿은 적도 다친다
  kite(state, tools, level, dt) {
    const spec = TOOL_SPEC.kite;
    const fx = ctFx(tools, 'kite', () => ({ list: [] }));
    const { player } = state;
    const count = tlLevel(spec.count, level);
    const len = tlLevel(spec.len, level) * Math.sqrt(ctArea(state));
    const r = tlLevel(spec.r, level) * Math.sqrt(ctArea(state));
    const damage = ctHit(state, 'kite', level);
    while (fx.list.length < count) fx.list.push({ id: ++tools.seq, x: player.x, y: player.y - 40, a: -Math.PI / 2 + fx.list.length * 2, pickAt: 0, tx: player.x, ty: player.y });
    const spots = [];
    fx.list.forEach((kite, i) => {
      if (state.t >= kite.pickAt) {
        kite.pickAt = state.t + 0.3;
        const spot = tlCrowd(state, player.x, player.y, len + 30, 50, spots);
        const a = state.t * 1.5 + i * 2.1;
        kite.tx = spot ? spot.x : player.x + Math.cos(a) * len * 0.6;
        kite.ty = spot ? spot.y : player.y - 30 + Math.sin(a) * len * 0.45;
      }
      spots.push({ x: kite.tx, y: kite.ty });
      const out = Math.hypot(kite.x - player.x, kite.y - player.y);
      if (out > 600) {
        kite.x = player.x;
        kite.y = player.y - 40;
      }
      const far = out > len;
      const close = !far && dist2(kite.x, kite.y, kite.tx, kite.ty) < 44 ** 2;
      const want = far ? Math.atan2(player.y - kite.y, player.x - kite.x) : Math.atan2(kite.ty - kite.y, kite.tx - kite.x);
      const turn = spec.turn * (far ? 2 : close ? 0.15 : 1) * dt;
      kite.a = wrapAngle(kite.a + clamp(wrapAngle(want - kite.a), -turn, turn));
      const v = spec.speed * (far ? 1.25 : 1);
      kite.x += Math.cos(kite.a) * v * dt;
      kite.y += Math.sin(kite.a) * v * dt;
      kite.r = r;
      if (state.phase !== 'playing') return;
      const again = spec.again * tlPace(state);
      for (const enemy of state.grid.query(kite.x, kite.y, r + 60, ctNear)) {
        if (!tlLive(enemy) || dist2(enemy.x, enemy.y - tlLift(enemy), kite.x, kite.y) > (r + enemy.radius) ** 2 || !tlAgain(state, enemy, kite.id, again)) continue;
        const hx = Math.cos(kite.a);
        const hy = Math.sin(kite.a);
        if (!damageEnemy(state, enemy, tlBig(enemy) ? damage * spec.boss : damage, 'kite', hx, hy, 0)) tlPush(enemy, hx, hy, spec.push);
      }
      const boss = tlBoss(state);
      if (boss && dist2(boss.x, boss.y - 30, kite.x, kite.y) < (r + boss.radius) ** 2 && tlAgain(state, boss, kite.id, again)) damageBoss(state, damage * spec.boss, 'shot', 'kite');
      ctThread(state, player.x, player.y - 16, kite.x, kite.y, spec.lineR, damage * spec.line, 'kiteLine', -kite.id, again, 0);
    });
  },
  // 모루: 떼 위로 떨어진다
  anvil(state, tools, level, dt) {
    const spec = TOOL_SPEC.anvil;
    const fx = ctFx(tools, 'anvil', () => ({ cd: 0.7 }));
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const r = tlLevel(spec.r, level) * ctArea(state);
    const spots = [];
    for (let i = 0; i < tlLevel(spec.count, level); i++) {
      const spot = tlCrowd(state, player.x, player.y, spec.look, r, spots);
      if (!spot) break;
      spots.push(spot);
      castAdd(state, tools, { kind: 'anvil', weapon: 'anvil', x: Math.round(spot.x), y: Math.round(spot.y), at: state.t + spec.warn + i * 0.16, r, hit: false, damage: ctHit(state, 'anvil', level) });
    }
    if (!spots.length) {
      fx.cd = 0.15;
      return;
    }
    castFire(state, fx, tlLevel(spec.every, level));
  },
  // 수레: 떼 쪽으로 굴러가며 앞의 적을 밀고 가다가 끝에서 부서진다
  cart(state, tools, level, dt) {
    const spec = TOOL_SPEC.cart;
    const fx = ctFx(tools, 'cart', () => ({ cd: 0.8 }));
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const spots = [];
    const r = tlLevel(spec.r, level) * Math.sqrt(ctArea(state));
    for (let i = 0; i < tlLevel(spec.count, level); i++) {
      const spot = tlCrowd(state, player.x, player.y, spec.look, 80, spots);
      if (!spot) break;
      spots.push(spot);
      const a = Math.atan2(spot.y - player.y, spot.x - player.x);
      castAdd(state, tools, { kind: 'cart', weapon: 'cart', x: player.x + Math.cos(a) * 18, y: player.y + Math.sin(a) * 18, a, vx: Math.cos(a) * spec.speed, vy: Math.sin(a) * spec.speed, left: tlLevel(spec.run, level), r, damage: ctHit(state, 'cart', level), blastR: spec.blast * ctArea(state) });
    }
    if (!spots.length) {
      fx.cd = 0.15;
      return;
    }
    castFire(state, fx, tlLevel(spec.every, level));
    emit(state, 'toolThrow', { id: 'cart', x: Math.round(player.x), y: Math.round(player.y) });
  },
});

// 날아가는 바늘과 남은 실
function ctNeedles(state, fx, level, dt) {
  const spec = TOOL_SPEC.needle;
  const damage = ctHit(state, 'needle', level);
  for (let i = fx.list.length - 1; i >= 0; i--) {
    const item = fx.list[i];
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.left -= spec.speed * dt;
    item.seam.x1 = item.x;
    item.seam.y1 = item.y + 6;
    tlSweepHits(state, item, item.r, damage, 'needle', 0, 9, 60);
    if (item.left > 0) continue;
    item.seam.until = state.t + tlLevel(spec.seam, level) * gearMult(state, 'duration');
    fx.list.splice(i, 1);
  }
  for (let i = fx.seams.length - 1; i >= 0; i--) {
    const seam = fx.seams[i];
    if (state.t >= seam.until) {
      fx.seams.splice(i, 1);
      continue;
    }
    if (state.phase === 'playing') ctThread(state, seam.x0, seam.y0, seam.x1, seam.y1, spec.seamR, damage * spec.seamHit, 'stitch', seam.id, spec.tick * tlPace(state), 0.4);
  }
}

// ───────── 진화한 무기 ─────────
export const CHAR_EVO = Object.freeze({
  // 해바라기: 발밑에 핀 해바라기가 씨를 사방으로 뿌린다
  scatter(state, tools, level, dt) {
    const evo = evoSpec(state, 'scatter');
    const fx = ctFx(tools, 'scatter', () => ({ cd: 0.5, list: [] }));
    const { player } = state;
    const bloom = fx.bloom || (fx.bloom = { a: 0, left: 0, next: 0, at: -9, born: state.t });
    ctFly(state, fx.list, dt, 'scatter', evo.push);
    if (state.phase !== 'playing') return;
    if (bloom.left > 0) {
      bloom.next -= dt;
      const damage = ctEvo(state, 'scatter', level, evo.hit);
      const far = evo.far * Math.sqrt(ctArea(state));
      while (bloom.left > 0 && bloom.next <= 0) {
        bloom.next += evo.span / evo.burst;
        bloom.left -= 1;
        bloom.a = wrapAngle(bloom.a + ctGolden);
        const cos = Math.cos(bloom.a);
        const sin = Math.sin(bloom.a);
        fx.list.push({ id: ++tools.seq, x: player.x + cos * 26, y: player.y - 6 + sin * 20, vx: cos * evo.speed, vy: sin * evo.speed, r: evo.r, left: far, pierce: evo.pierce, damage, last: 0, seed: true });
      }
      return;
    }
    if (!castReady(state, fx, dt)) return;
    if (!tlNearest(state, player.x, player.y, evo.look)) {
      fx.cd = 0.15;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every);
    bloom.left = evo.burst;
    bloom.next = 0;
    bloom.at = state.t;
    castStart(state, 'bloom', player.x, player.y);
  },
  // 빛의 창: 머리 위에 뜬 창이 차례로 날아가 모두 꿰뚫는다
  snipe(state, tools, level, dt) {
    const evo = evoSpec(state, 'snipe');
    const fx = ctFx(tools, 'snipe', () => ({ cd: 0.8, aims: [] }));
    fx.aims.length = 0;
    const { player } = state;
    const spears = fx.spears || (fx.spears = Array.from({ length: evo.count }, (_, i) => ({ id: ++tools.seq, readyAt: state.t + 0.3 + i * 0.12, t0: state.t + i * 0.12 })));
    spears.forEach((spear, i) => {
      const a = -Math.PI / 2 + (i - (evo.count - 1) / 2) * 0.5;
      spear.a = a;
      spear.x = player.x + Math.cos(a) * 54;
      spear.y = player.y - 30 + Math.sin(a) * 48;
    });
    if (!castReady(state, fx, dt)) return;
    const ready = spears.find(spear => state.t >= spear.readyAt);
    if (!ready) return;
    const targets = ctStrongest(state, player.x, player.y, evo.look, evo.count);
    if (!targets.length) {
      fx.cd = 0.15;
      return;
    }
    fx.turn = ((fx.turn || 0) + 1) % targets.length;
    const a = ctAim(ready.x, ready.y, targets[fx.turn]);
    castAdd(state, tools, { kind: 'spear', weapon: 'snipe', x: ready.x, y: ready.y, a, vx: Math.cos(a) * evo.speed, vy: Math.sin(a) * evo.speed, left: evo.run, r: evo.r * Math.sqrt(ctArea(state)), hits: new Set(), bossAt: -9, damage: ctEvo(state, 'snipe', level, evo.hit) });
    castStart(state, 'spear', ready.x, ready.y, { a });
    ready.t0 = state.t + 0.1;
    ready.readyAt = state.t + evo.every * tlPace(state);
    fx.cd = evo.gap * tlPace(state);
  },
  // 핀볼: 내 둘레 기둥 사이를 공이 별 모양으로 튕긴다. 기둥에 맞을 때마다 둘레가 터진다
  pong(state, tools, level, dt) {
    const evo = evoSpec(state, 'pong');
    const fx = ctFx(tools, 'pong', () => ({ cd: 0.6, list: [] }));
    fx.list.length = 0;
    const { player } = state;
    const area = Math.sqrt(ctArea(state));
    const table = fx.table || (fx.table = { a: -Math.PI / 2, posts: Array.from({ length: evo.posts }, () => ({ x: player.x, y: player.y, hitAt: -9 })), at: 0, to: 2, k: 0, born: state.t });
    table.a = wrapAngle(table.a + evo.spin * dt);
    table.posts.forEach((post, i) => {
      const a = table.a + (i / evo.posts) * TL_TAU;
      post.x = player.x + Math.cos(a) * evo.far * area;
      post.y = player.y - 10 + Math.sin(a) * evo.far * area * 0.86;
    });
    const from = table.posts[table.at];
    const to = table.posts[table.to];
    const ball = fx.ball || (fx.ball = { id: ++tools.seq, x: from.x, y: from.y, vx: 0, vy: 0, r: evo.r, hits: new Set(), bossAt: -9 });
    ball.r = evo.r * area;
    const leg = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const busy = state.phase === 'playing' && (table.k > 0 || tlNearest(state, player.x, player.y, evo.far * area + 90));
    if (busy) table.k = Math.min(1, table.k + ((evo.speed / tlPace(state)) * dt) / leg);
    const px = ball.x;
    const py = ball.y;
    ball.x = lerp(from.x, to.x, table.k);
    ball.y = lerp(from.y, to.y, table.k);
    if (!busy) return;
    ball.vx = ball.x - px;
    ball.vy = ball.y - py;
    tlSweepHits(state, ball, ball.r, ctEvo(state, 'pong', level, evo.hit), 'pong', 0, 9, evo.push, evo.boss);
    if (table.k < 1) return;
    to.hitAt = state.t;
    table.at = table.to;
    table.to = (table.to + 2) % evo.posts;
    table.k = 0;
    ball.hits.clear();
    ball.bossAt = -9;
    const r = evo.boom * area;
    const hits = tlBlast(state, to.x, to.y, r, ctEvo(state, 'pong', level, evo.boomHit), 'pong', evo.push, to.x, to.y, null, evo.boss);
    castHit(state, { kind: 'post', weapon: 'pong' }, to.x, to.y, r, hits, { power: 0.8 });
  },
  // 수호신: 커다란 내가 나타나 등불 지팡이를 좌우로 휘두른다
  twin(state, tools, level, dt) {
    const evo = evoSpec(state, 'twin');
    const fx = ctFx(tools, 'twin', () => ({ list: [], shots: [], a: 0 }));
    fx.list.length = 0;
    fx.shots.length = 0;
    if (fx.cd === undefined) fx.cd = 0.5;
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const spot = tlCrowd(state, player.x, player.y, evo.look, 90);
    if (!spot) {
      fx.cd = 0.15;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every);
    const a = Math.atan2(spot.y - player.y, spot.x - player.x);
    castAdd(state, tools, { kind: 'guardian', weapon: 'twin', x: player.x, y: player.y, a, side: Math.cos(a) < 0 ? -1 : 1, n: 0, at: state.t + evo.windup, end: state.t + evo.windup + evo.gap * (evo.swings - 1) + 0.34, r: evo.r * Math.sqrt(ctArea(state)), damage: ctEvo(state, 'twin', level, evo.hit) });
    castStart(state, 'guardian', player.x, player.y);
  },
  // 꽃밭: 장판에 꽃이 피고, 적이 다가오면 터진다. 쓰러진 자리에도 꽃이 핀다
  blaze(state, tools, level, dt) {
    const spec = TOOL_SPEC.blaze;
    const evo = evoSpec(state, 'blaze');
    const fx = ctFx(tools, 'blaze', () => ({ cd: 0.9 }));
    const { player } = state;
    const plant = (x, y, r, until, at) => {
      const n = clamp(Math.round((r / 74) * evo.flowers), 5, 14);
      const flowers = [];
      for (let i = 0; i < n; i++) {
        const d = r * 0.88 * Math.sqrt((i + 0.5) / n);
        const a = i * ctGolden + tools.seq;
        flowers.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.9, at: at + 0.08 + i * 0.03 });
      }
      castAdd(state, tools, { kind: 'garden', weapon: 'blaze', x, y, x0: player.x, y0: player.y - 14, at, until, r, cd: spec.tick, live: false, flowers, damage: ctHit(state, 'blaze', level) * spec.tick, big: spec.boss, popDamage: ctEvo(state, 'blaze', level, evo.hit), popR: evo.r * Math.sqrt(ctArea(state)) });
    };
    // 실로 원을 두른 자리(thread.js가 깐 큰 장판)에도 꽃이 핀다
    if (state.thread) {
      for (const ring of state.thread.loops) {
        if (ring.garden) continue;
        ring.garden = true;
        plant(ring.cx, ring.cy, clamp(ring.r, 60, 170), ring.until, state.t);
      }
    }
    if (!castReady(state, fx, dt)) return;
    const r = evo.bed * ctArea(state) * metaMult(state, 'daolField');
    const spots = [];
    for (let i = 0; i < evo.beds + metaAdd(state, 'daolExtra'); i++) {
      const spot = tlCrowd(state, player.x, player.y, spec.look + 20, r, spots);
      if (!spot) break;
      spots.push(spot);
      const at = state.t + spec.fly + i * 0.12;
      plant(Math.round(spot.x), Math.round(spot.y), r, at + evo.time * gearMult(state, 'duration'), at);
    }
    if (!spots.length) {
      fx.cd = 0.2;
      return;
    }
    castFire(state, fx, evo.every);
    emit(state, 'toolThrow', { id: 'blaze', x: Math.round(player.x), y: Math.round(player.y) });
  },
  // 오로라: 실 위로 빛의 장막이 서고(닿은 적은 thread.js가 센다), every초마다 장막을 따라 빛이 달린다
  silk(state, tools, level, dt) {
    const evo = evoSpec(state, 'silk');
    const fx = ctFx(tools, 'silk', () => ({ cd: 0.8, flare: null }));
    const { thread } = state;
    if (!thread) return;
    const { flare } = fx;
    if (flare) {
      const was = flare.k;
      flare.k = Math.min(1, flare.k + dt / evo.run);
      const { points } = thread;
      const from = Math.floor(was * points.length);
      const to = Math.floor(flare.k * points.length);
      const damage = ctEvo(state, 'silk', level, evo.hit);
      const r = evo.reach * Math.sqrt(ctArea(state));
      for (let i = from; i < to && state.phase === 'playing'; i += 3) {
        const p = points[i];
        if (!p) break;
        flare.x = p.x;
        flare.y = p.y;
        const q = points[Math.min(points.length - 1, i + 2)];
        const a = Math.atan2(q.y - p.y, q.x - p.x);
        for (const enemy of state.grid.query(p.x, p.y, r + 40, ctNear)) {
          if (!tlLive(enemy) || flare.hits.has(enemy.id) || dist2(enemy.x, enemy.y - tlLift(enemy), p.x, p.y) > (r + enemy.radius * 0.6) ** 2) continue;
          flare.hits.add(enemy.id);
          const side = (enemy.x - p.x) * -Math.sin(a) + (enemy.y - p.y) * Math.cos(a) < 0 ? -1 : 1;
          const hx = -Math.sin(a) * side;
          const hy = Math.cos(a) * side;
          if (!damageEnemy(state, enemy, damage, 'flare', hx, hy, 0)) tlPush(enemy, hx, hy, evo.push);
        }
        if (!flare.boss && tlHitBoss(state, p.x, p.y, r, damage, 'flare')) flare.boss = true;
      }
      if (flare.k >= 1) fx.flare = null;
      return;
    }
    if (!castReady(state, fx, dt) || thread.length < 90) return;
    castFire(state, fx, evo.every);
    fx.flare = { k: 0, hits: new Set(), boss: false, x: thread.points[0].x, y: thread.points[0].y };
    castStart(state, 'flare', state.player.x, state.player.y);
  },
  // 재봉틀: 커다란 바늘이 떼를 가로질러 박음질하고, 실을 당겨 한 줄로 조인다
  needle(state, tools, level, dt) {
    const evo = evoSpec(state, 'needle');
    const fx = ctFx(tools, 'needle', () => ({ cd: 0.5, list: [], seams: [] }));
    fx.list.length = 0;
    fx.seams.length = 0;
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const spot = tlCrowd(state, player.x, player.y, evo.look, 90);
    if (!spot) {
      fx.cd = 0.15;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every);
    const next = tlCrowd(state, spot.x, spot.y, evo.len * 0.6, 70, [spot]);
    const a = next ? Math.atan2(next.y - spot.y, next.x - spot.x) : state.rng.range(-0.5, 0.5);
    const back = evo.len * (next ? 0.36 : 0.5);
    const x0 = spot.x - Math.cos(a) * back;
    const y0 = spot.y - Math.sin(a) * back;
    castAdd(state, tools, { kind: 'sew', weapon: 'needle', x: x0, y: y0, x0, y0, a, len: evo.len, n: evo.stabs, i: 0, at: state.t + 0.12, pullAt: 0, r: evo.r * Math.sqrt(ctArea(state)), damage: ctEvo(state, 'needle', level, evo.hit), pullDamage: ctEvo(state, 'needle', level, evo.pullHit) });
    castStart(state, 'sew', spot.x, spot.y);
  },
  // 실뜨기: 떼 위에 별 모양으로 실을 걸고, 한꺼번에 조인다
  lasso(state, tools, level, dt) {
    const evo = evoSpec(state, 'lasso');
    const fx = ctFx(tools, 'lasso', () => ({ cd: 0.8 }));
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const r = evo.r * Math.sqrt(ctArea(state));
    const spot = tlCrowd(state, player.x, player.y, evo.look, r * 0.8);
    if (!spot) {
      fx.cd = 0.15;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every);
    const t1 = state.t + 0.1 + evo.weave;
    castAdd(state, tools, { kind: 'cradle', weapon: 'lasso', x: spot.x, y: spot.y, a: state.rng.range(0, TL_TAU), n: evo.nodes, i: 0, at: state.t + 0.1, tightAt: t1, until: t1 + evo.tight, r, now: r, to: evo.to, held: null, lineDamage: ctEvo(state, 'lasso', level, evo.lineHit), damage: ctEvo(state, 'lasso', level, evo.hit) });
    castStart(state, 'cradle', spot.x, spot.y);
  },
  // 봉황: 하늘에서 떼를 스치듯 내려왔다 올라간다. 떨어진 깃털이 터진다
  kite(state, tools, level, dt) {
    const evo = evoSpec(state, 'kite');
    const fx = ctFx(tools, 'kite', () => ({ list: [] }));
    fx.list.length = 0;
    if (fx.cd === undefined) fx.cd = 0.5;
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const spot = tlCrowd(state, player.x, player.y, evo.look, 100);
    if (!spot) {
      fx.cd = 0.15;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every);
    fx.dir = fx.dir === 1 ? -1 : 1;
    const area = Math.sqrt(ctArea(state));
    const x0 = spot.x - (fx.dir * evo.wide) / 2;
    castAdd(state, tools, { kind: 'phoenix', weapon: 'kite', x: x0, y: spot.y - evo.rise, cx: spot.x, cy: spot.y, dir: fx.dir, k: 0, vx: fx.dir, vy: 1, r: evo.r * area, hits: new Set(), bossAt: -9, dropped: 0, damage: ctEvo(state, 'kite', level, evo.hit), featherDamage: ctEvo(state, 'kite', level, evo.featherHit), featherR: evo.featherR * area });
    castStart(state, 'phoenix', spot.x, spot.y);
  },
  // 초가집: 하늘에서 집이 떨어진다
  anvil(state, tools, level, dt) {
    const evo = evoSpec(state, 'anvil');
    const fx = ctFx(tools, 'anvil', () => ({ cd: 0.7 }));
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const area = Math.sqrt(ctArea(state));
    const spot = tlCrowd(state, player.x, player.y, evo.look, evo.r * area * 0.9);
    if (!spot) {
      fx.cd = 0.15;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every);
    castAdd(state, tools, { kind: 'house', weapon: 'anvil', x: Math.round(spot.x), y: Math.round(spot.y), at: state.t + evo.warn, r: evo.r * area, r2: evo.r2 * area, hit: 0, damage: ctEvo(state, 'anvil', level, evo.hit), damage2: ctEvo(state, 'anvil', level, evo.hit2) });
    castStart(state, 'house', spot.x, spot.y);
  },
  // 기관차: 떼와 떼를 잇는 철길이 깔리고 기차가 지나간다
  cart(state, tools, level, dt) {
    const evo = evoSpec(state, 'cart');
    const fx = ctFx(tools, 'cart', () => ({ cd: 0.8 }));
    if (!castReady(state, fx, dt)) return;
    const { player } = state;
    const first = tlCrowd(state, player.x, player.y, evo.look, 90);
    if (!first) {
      fx.cd = 0.2;
      return;
    }
    if (!castTurn(state, tools)) return;
    castFire(state, fx, evo.every);
    const second = tlCrowd(state, player.x, player.y, evo.look, 90, [first]);
    const path = ctRails(state, first, second, evo.run);
    castAdd(state, tools, { kind: 'train', weapon: 'cart', x: path[0], y: path[1], path, long: ctRailLength(path), s: -evo.lay * evo.speed, go: state.t + evo.lay, r: evo.r * Math.sqrt(ctArea(state)), damage: ctEvo(state, 'cart', level, evo.hit) });
    castStart(state, 'train', first.x, first.y);
  },
});

// ── 철길: 두 떼를 지나는 부드러운 S자 [x0, y0, x1, y1, …](12px 간격) ──
function ctRails(state, first, second, run) {
  const { player } = state;
  // 둘째 떼가 없으면 나를 스쳐 지나는 쪽으로
  const a = second ? Math.atan2(second.y - first.y, second.x - first.x) : Math.atan2(first.y - player.y, first.x - player.x) + Math.PI / 2;
  const gap = second ? Math.hypot(second.x - first.x, second.y - first.y) : 0;
  const out = Math.max(170, (run - gap) / 2);
  const bend = second ? 0.7 : 0.42;
  const step = (from, to, far) => ({ x: from.x + Math.cos(to) * far, y: from.y + Math.sin(to) * far });
  const enter = step(first, a + Math.PI + bend, out);
  const leave = step(second || first, second ? a + bend : a - bend, out);
  const knots = [step(enter, a + Math.PI, out), enter, first, ...(second ? [second] : []), leave, step(leave, a, out)];
  // 매듭 사이를 잘게 나눈 뒤 같은 간격으로 다시 놓는다
  const path = [enter.x, enter.y];
  let left = 12;
  let [x, y] = path;
  for (let i = 1; i < knots.length - 2; i++) {
    const [p0, p1, p2, p3] = [knots[i - 1], knots[i], knots[i + 1], knots[i + 2]];
    for (let k = 1; k <= 60; k++) {
      const nx = ctCurve(p0.x, p1.x, p2.x, p3.x, k / 60);
      const ny = ctCurve(p0.y, p1.y, p2.y, p3.y, k / 60);
      left -= Math.hypot(nx - x, ny - y);
      x = nx;
      y = ny;
      if (left > 0) continue;
      left += 12;
      path.push(x, y);
    }
  }
  return path;
}
const ctCurve = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
function ctRailLength(path) {
  let sum = 0;
  for (let i = 2; i < path.length; i += 2) sum += Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]);
  return sum;
}
// 철길 위 s만큼 간 자리 { x, y, a }(끝을 벗어나면 끝의 방향으로 이어 간다). 그림도 이것으로 칸마다 놓는다
export function trainAt(item, s, out = {}) {
  const { path } = item;
  const last = path.length / 2 - 1;
  const step = item.long / last;
  const at = clamp(s / step, 0, last - 0.001);
  const i = Math.floor(at);
  const k = at - i;
  const x0 = path[i * 2];
  const y0 = path[i * 2 + 1];
  const x1 = path[i * 2 + 2];
  const y1 = path[i * 2 + 3];
  out.a = Math.atan2(y1 - y0, x1 - x0);
  const over = s < 0 ? s : s > item.long ? s - item.long : 0;
  out.x = lerp(x0, x1, k) + Math.cos(out.a) * over;
  out.y = lerp(y0, y1, k) + Math.sin(out.a) * over;
  return out;
}

// 붙잡은 적을 가운데로 끈다(작은 적만 다 끌려오고 큰 적은 조금)
function ctDrag(item, dt, speed) {
  for (const enemy of item.held) {
    if (enemy.dead || enemy.midboss) continue;
    const dx = item.x - enemy.x;
    const dy = item.y - enemy.y;
    const d = Math.hypot(dx, dy);
    if (d <= item.now * 0.5 || d < 6) continue;
    const go = Math.min(d - 4, speed * (enemy.elite || enemy.radius > 18 ? 0.3 : 1) * dt);
    enemy.x += (dx / d) * go;
    enemy.y += (dy / d) * go;
  }
}
function ctCatch(state, item, seconds) {
  item.held = [];
  for (const enemy of state.grid.query(item.x, item.y, item.r + 60, ctNear)) {
    if (!tlLive(enemy) || dist2(enemy.x, enemy.y, item.x, item.y) > (item.r + enemy.radius * 0.6) ** 2) continue;
    item.held.push(enemy);
    tlStun(enemy, seconds);
  }
}

// ───────── 나타났다 사라지는 것 ─────────
export const CHAR_STEP = Object.freeze({
  spear(state, tools, item, dt) {
    const evo = evoSpec(state, 'snipe');
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.left -= evo.speed * dt;
    tlSweepHits(state, item, item.r, item.damage, 'snipe', 0, 9, evo.push, evo.boss);
    return item.left <= 0;
  },
  guardian(state, tools, item) {
    const evo = evoSpec(state, 'twin');
    item.x = state.player.x;
    item.y = state.player.y;
    if (item.n < evo.swings && state.t >= item.at + item.n * evo.gap) {
      const spin = item.n % 2 ? -item.side : item.side;
      item.n += 1;
      const hits = castSector(state, item.x, item.y - 10, item.r, item.a, evo.half, item.damage, 'twin', { push: evo.push, stun: evo.stun, spin, boss: evo.boss });
      castHit(state, item, item.x, item.y - 10, item.r, hits, { a: item.a, spin, power: 1.4 });
    }
    return state.t >= item.end;
  },
  // 장판: 날아가 깔리는 순간 한 번 크게, 그 뒤로는 조금씩
  field(state, tools, item, dt) {
    if (state.t < item.at) return false;
    if (!item.live) {
      item.live = true;
      const hits = tlBlast(state, item.x, item.y, item.r, item.damage * TOOL_SPEC.blaze.land, 'field', 60, item.x, item.y, null, item.big);
      castHit(state, item, item.x, item.y, item.r, hits, { power: 0.6 });
    }
    return castPatch(state, item, dt, 'ember', TOOL_SPEC.blaze.tick, 'deep');
  },
  garden(state, tools, item, dt) {
    const evo = evoSpec(state, 'blaze');
    if (state.t < item.at) return false;
    if (!item.live) {
      item.live = true;
      castHit(state, item, item.x, item.y, item.r, 0, { power: 0.5 });
    }
    if (state.phase === 'playing') {
      for (const flower of item.flowers) {
        if (state.t < flower.at || state.t < (tools.popAt || 0)) continue;
        if (!tlNearest(state, flower.x, flower.y, evo.near)) continue;
        tools.popAt = state.t + 0.035; // 한꺼번에 터지지 않고 줄지어 터진다
        flower.at = state.t + evo.regrow;
        flower.popAt = state.t;
        ctPop(state, tools, item, flower.x, flower.y, 1);
      }
    }
    return castPatch(state, item, dt, 'ember', TOOL_SPEC.blaze.tick, 'deep');
  },
  sprout(state, tools, item) {
    if (state.t < item.at) return false;
    ctPop(state, tools, item, item.x, item.y, item.gen + 1);
    return true;
  },
  sew(state, tools, item) {
    const evo = evoSpec(state, 'needle');
    if (state.phase !== 'playing') return false;
    while (item.i < item.n && state.t >= item.at) {
      const k = item.i / (item.n - 1);
      item.x = item.x0 + Math.cos(item.a) * item.len * k;
      item.y = item.y0 + Math.sin(item.a) * item.len * k;
      item.i += 1;
      item.stabAt = item.at;
      item.at += evo.gap;
      const hits = castArea(state, item.x, item.y, item.r, item.r * 0.9, item.damage, 'needle', { toss: evo.toss, tossFor: 0.36, boss: evo.boss });
      castHit(state, { kind: 'stab', weapon: 'needle' }, item.x, item.y, item.r, hits, { power: 0.5 });
      if (item.i === item.n) item.pullAt = state.t + 0.16;
    }
    if (item.pullAt && !item.pulled && state.t >= item.pullAt) {
      item.pulled = true;
      const cos = Math.cos(item.a);
      const sin = Math.sin(item.a);
      let hits = 0;
      for (const enemy of state.grid.query(item.x0 + (cos * item.len) / 2, item.y0 + (sin * item.len) / 2, item.len / 2 + evo.pull + 40, ctNear)) {
        if (!tlLive(enemy)) continue;
        const dx = enemy.x - item.x0;
        const dy = enemy.y - tlLift(enemy) - item.y0;
        const along = dx * cos + dy * sin;
        const side = dy * cos - dx * sin;
        if (along < -20 || along > item.len + 20 || Math.abs(side) > evo.pull) continue;
        hits++;
        const s = side < 0 ? 1 : -1;
        if (damageEnemy(state, enemy, tlBig(enemy) ? item.pullDamage * evo.boss : item.pullDamage, 'needle', -sin * s, cos * s, 0)) continue;
        tlPush(enemy, -sin * s, cos * s, 240 * Math.min(1, Math.abs(side) / 40));
        tlStun(enemy, evo.stun);
      }
      const boss = tlBoss(state);
      if (boss && distToSegment(boss.x, boss.y - 30, item.x0, item.y0, item.x0 + cos * item.len, item.y0 + sin * item.len) < evo.pull * 0.6 + boss.radius) damageBoss(state, item.pullDamage * evo.boss, 'shot', 'needle');
      castHit(state, { kind: 'seam', weapon: 'needle' }, item.x0 + (cos * item.len) / 2, item.y0 + (sin * item.len) / 2, item.len / 2, hits, { a: item.a, power: 1.2 });
    }
    return Boolean(item.pulled) && state.t > item.pullAt + 0.34;
  },
  lasso(state, tools, item, dt) {
    const spec = TOOL_SPEC.lasso;
    if (state.t < item.at) return false;
    if (!item.held) ctCatch(state, item, spec.pull + 0.1);
    const k = clamp((state.t - item.at) / (item.until - item.at), 0, 1);
    item.now = lerp(item.r, item.to, k * k);
    ctDrag(item, dt, item.r / spec.pull);
    if (k < 1) return false;
    const hits = castArea(state, item.x, item.y, item.r * 0.62, item.r * 0.56, item.damage, 'lasso', { stun: spec.stun, push: 40, boss: spec.boss });
    castHit(state, item, item.x, item.y, item.r * 0.62, hits, { power: 1 });
    return true;
  },
  cradle(state, tools, item, dt) {
    const evo = evoSpec(state, 'lasso');
    if (state.t < item.at || state.phase !== 'playing') return false;
    if (!item.held) ctCatch(state, item, evo.weave + evo.tight);
    // 실을 한 가닥씩 건다(별 모양: 마디를 셋씩 건너뛴다)
    while (item.i < item.n && state.t >= item.at + (item.i / item.n) * evo.weave) {
      const from = item.a + ((item.i * 3) % item.n) * (TL_TAU / item.n);
      const to = item.a + ((item.i * 3 + 3) % item.n) * (TL_TAU / item.n);
      const x0 = item.x + Math.cos(from) * item.r;
      const y0 = item.y + Math.sin(from) * item.r * 0.9;
      const x1 = item.x + Math.cos(to) * item.r;
      const y1 = item.y + Math.sin(to) * item.r * 0.9;
      item.i += 1;
      castLine(state, x0, y0, Math.atan2(y1 - y0, x1 - x0), Math.hypot(x1 - x0, y1 - y0), 13, item.lineDamage, 'lasso', { boss: evo.boss });
    }
    if (state.t < item.tightAt) return false;
    const k = clamp((state.t - item.tightAt) / (item.until - item.tightAt), 0, 1);
    item.now = lerp(item.r, item.to, k * k);
    ctDrag(item, dt, item.r / evo.tight);
    if (k < 1) return false;
    const hits = castArea(state, item.x, item.y, item.r * 0.66, item.r * 0.6, item.damage, 'lasso', { push: evo.push, stun: evo.stun, toss: evo.toss, boss: evo.boss });
    castHit(state, item, item.x, item.y, item.r * 0.72, hits, { power: 1.6 });
    return true;
  },
  phoenix(state, tools, item, dt) {
    const evo = evoSpec(state, 'kite');
    const px = item.x;
    const py = item.y;
    item.k = Math.min(1, item.k + dt / evo.dive);
    // 가운데(떼가 있는 곳)를 낮고 빠르게 지난다
    const u = item.k * 2 - 1;
    item.x = item.cx + ((item.dir * evo.wide) / 2) * u;
    item.y = item.cy - evo.rise * u * u;
    if (dt > 0) {
      item.vx = (item.x - px) / dt;
      item.vy = (item.y - py) / dt;
    }
    if (Math.abs(u) < 0.62) tlSweepHits(state, item, item.r, item.damage, 'kite', 0, 9, evo.push, evo.boss);
    while (item.dropped < evo.feathers && item.k > 0.2 + (item.dropped / evo.feathers) * 0.6) {
      item.dropped += 1;
      const x = item.x + state.rng.range(-50, 50);
      castAdd(state, tools, { kind: 'feather', weapon: 'kite', x, y: item.cy + state.rng.range(-54, 60), at: state.t + 0.42 + state.rng.range(0, 0.14), r: item.featherR, damage: item.featherDamage });
    }
    return item.k >= 1;
  },
  feather(state, tools, item) {
    if (state.t < item.at || state.phase !== 'playing') return false;
    const hits = tlBlast(state, item.x, item.y, item.r, item.damage, 'kite', 110, item.x, item.y, null, evoSpec(state, 'kite').boss);
    castHit(state, item, item.x, item.y, item.r, hits, { power: 0.5 });
    return true;
  },
  anvil(state, tools, item) {
    if (!item.hit && state.t >= item.at) {
      const spec = TOOL_SPEC.anvil;
      item.hit = true;
      const hits = castArea(state, item.x, item.y, item.r, item.r * 0.88, item.damage, 'anvil', { push: spec.push, stun: spec.stun, boss: spec.boss });
      castHit(state, item, item.x, item.y, item.r, hits, { power: 1.2 });
    }
    return state.t > item.at + 0.42;
  },
  house(state, tools, item) {
    const evo = evoSpec(state, 'anvil');
    if (item.hit === 0 && state.t >= item.at) {
      item.hit = 1;
      const hits = castArea(state, item.x, item.y, item.r, item.r * 0.86, item.damage, 'anvil', { push: evo.push, stun: evo.stun, toss: evo.toss });
      castHit(state, item, item.x, item.y, item.r, hits, { power: 1.7 });
    }
    // 한 번 더 퉁 튀면서 먼지가 크게 퍼진다
    if (item.hit === 1 && state.t >= item.at + evo.second) {
      item.hit = 2;
      const hits = castArea(state, item.x, item.y, item.r2, item.r2 * 0.86, item.damage2, 'anvil', { push: evo.push * 0.8 });
      castHit(state, item, item.x, item.y, item.r2, hits, { power: 1, second: true });
    }
    return state.t > item.at + evo.second + 0.5;
  },
  cart(state, tools, item, dt) {
    const spec = TOOL_SPEC.cart;
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.left -= spec.speed * dt;
    if (state.phase !== 'playing') return false;
    ctPlough(state, item, item.x, item.y, item.r, item.damage, item.vx / spec.speed, item.vy / spec.speed, spec.push, spec.again, false, spec.boss);
    const { width, height } = state.world;
    if (item.left > 0 && item.x > 0 && item.y > 0 && item.x < width && item.y < height) return false;
    const hits = tlBlast(state, item.x, item.y, item.blastR, item.damage * spec.blastHit, 'cart', 200);
    castHit(state, item, item.x, item.y, item.blastR, hits, { power: 0.8 });
    return true;
  },
  train(state, tools, item, dt) {
    const evo = evoSpec(state, 'cart');
    item.s += evo.speed * dt;
    const at = trainAt(item, item.s, ctSpot);
    item.x = at.x;
    item.y = at.y;
    if (state.phase === 'playing') {
      for (let i = 0; i < evo.cars; i++) {
        const s = item.s - i * evo.gap;
        if (s < 0 || s > item.long) continue;
        const car = trainAt(item, s, ctSpot);
        ctPlough(state, item, car.x, car.y, item.r, i ? item.damage * evo.carHit : item.damage, Math.cos(car.a), Math.sin(car.a), evo.push, evo.again, true, evo.boss);
      }
    }
    return item.s - evo.cars * evo.gap > item.long;
  },
});
const ctSpot = { x: 0, y: 0, a: 0 };

// 굴러가는 것(수레 · 기차): 닿은 적을 앞으로 밀고 간다. aside = 옆으로 튕겨 낸다(기차)
function ctPlough(state, item, x, y, r, damage, cos, sin, push, again, aside = false, big = 1) {
  for (const enemy of state.grid.query(x, y, r + 60, ctNear)) {
    if (!tlLive(enemy)) continue;
    const dx = enemy.x - x;
    const dy = enemy.y - tlLift(enemy) - y;
    if (dx * dx + dy * dy > (r + enemy.radius) ** 2 || !tlAgain(state, enemy, item.id, again)) continue;
    const s = dy * cos - dx * sin < 0 ? -1 : 1;
    const hx = aside ? cos * 0.4 - sin * 0.9 * s : cos;
    const hy = aside ? sin * 0.4 + cos * 0.9 * s : sin;
    if (damageEnemy(state, enemy, tlBig(enemy) ? damage * big : damage, 'cart', hx, hy, 0)) continue;
    tlPush(enemy, hx, hy, push);
    if (aside) tlToss(state, enemy, 26, 0.3);
  }
  const boss = tlBoss(state);
  if (boss && dist2(boss.x, boss.y - 30, x, y) < (r + boss.radius) ** 2 && tlAgain(state, boss, item.id, again)) damageBoss(state, damage * big, 'shot', 'cart');
}

// 꽃이 터진다. 쓰러진 자리에 새 꽃이 피어 조금 뒤 또 터진다(gen번까지)
function ctPop(state, tools, item, x, y, gen) {
  const evo = evoSpec(state, 'blaze');
  const fell = ctReap(state, x, y, item.popR, item.popDamage, 'petal', evo.push, evo.boss);
  castHit(state, { kind: 'petal', weapon: 'blaze' }, x, y, item.popR, fell.length, { power: 0.5 });
  if (gen >= evo.gens) return;
  let grown = 0;
  for (const spot of fell) {
    if (grown >= evo.grow || tools.casts.reduce((n, other) => n + (other.kind === 'sprout' ? 1 : 0), 0) >= evo.sprouts) break;
    grown++;
    castAdd(state, tools, { kind: 'sprout', weapon: 'blaze', x: spot.x, y: spot.y, at: state.t + evo.delay + state.rng.range(0, 0.16), gen, popR: item.popR, popDamage: item.popDamage });
  }
}

// 실에 닿은 적(thread.js가 틱마다 부른다): 처음 닿는 순간은 한 방(번쩍임 · 숫자 · 살짝 밀림), 그 뒤로는 조금씩.
// 오너 테스트 #10 "그은 선에도 데미지가 들어가나?" → 들어가는데 보이지 않았다
export function threadTouch(state, enemy, dps, px, py, big) {
  const spec = TOOL_SPEC.silk;
  const veil = Boolean(fusedEl(state, 'silk'));
  const damage = dps * spec.tick * (enemy.midboss || enemy.elite ? big : 1);
  enemy.coilUntil = Math.max(enemy.coilUntil || 0, state.t + spec.tick + 0.2); // 닿아 있는 동안 느려진다
  const first = enemy.silkT === undefined || state.t - enemy.silkT > spec.fresh;
  if (!first && state.t - enemy.silkT < spec.tick * tlPace(state)) return false;
  enemy.silkT = state.t;
  if (!first) return damageEnemy(state, enemy, damage, veil ? 'veil' : 'burn', 0, 0, 0);
  const dx = enemy.x - px;
  const dy = enemy.y - py;
  const d = Math.hypot(dx, dy) || 1;
  if (damageEnemy(state, enemy, damage * spec.touch, 'silk', dx / d, dy / d, 0)) return true;
  tlPush(enemy, dx / d, dy / d, spec.push);
  return false;
}
