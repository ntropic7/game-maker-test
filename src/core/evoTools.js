// v0.30 진화한 도구의 움직임(수치 kit.js EVO_SPEC, 이름 · 한 줄 KIT_EVOLVED, 그림 render/evoArt.js · toolFx.js).
// 오너 테스트 #9: "진화하면 좀 더 진화하는 느낌을 주면 좋겠어 지금은 단순 속성부여같아보여." → 무기마다 진화하면 움직이는 법이 바뀐다.
//   파리채 → 쌍파리채(둘이 마주친다) · 모기향 → 먹구름(비가 쏟아진다) · 분무기 → 스프링클러(돌면서 사방으로) · 부메랑 → 표창(멀리서 머물며 벤다)
//   굴렁쇠 → 수레바퀴(되돌아온다) · 철퇴 → 쌍철퇴(저절로 돈다) · 벌집 → 여왕벌(떼를 뚫고 다닌다)
// 왕팽이 · 범종 · 지뢰밭은 바탕 움직임에 붙은 것이 작아 tools.js 안에 있다. 난수는 판의 시드 난수만 쓴다.
// 사건: toolSwat { …, clap, wide } · toolRain { x, y, r } · queenDash { x, y, a } · toolTurn { id, x, y }
import { TOOL_SPEC, EVO_SPEC } from './kit.js';
import { clamp, dist2, lerp, wrapAngle } from './math.js';
import { emit } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { gearMult } from './items.js';
import { TL_TAU, tlBallHits, tlBlast, tlBoss, tlDamage, tlHitBoss, tlLevel, tlLift, tlLive, tlNearest, tlPace, tlPush, tlSweepHits } from './toolBase.js';

const evoNear = [];
const evoPick = [];

// ── 쌍파리채 ── 앞에서 한 번, 등 뒤에서 한 번. 양쪽에서 마주치며 사이의 적을 가운데로 몰아친다
export function evoSwatter(state, fx, level, dt) {
  const spec = TOOL_SPEC.swatter;
  const evo = EVO_SPEC.swatter;
  const { player } = state;
  const r = tlLevel(spec.radius, level) * gearMult(state, 'area');
  for (const swing of fx.swings) {
    if (swing.hit || state.t < swing.at) continue;
    swing.hit = true;
    const reach = spec.reach + r * 0.3;
    swing.r = r;
    swing.x = player.x + Math.cos(swing.a) * reach;
    swing.y = player.y - 8 + Math.sin(swing.a) * reach;
    const hits = evoClap(state, swing, r, r * evo.wide, tlDamage(state, 'swatter', tlLevel(spec.damage, level)));
    emit(state, 'toolSwat', { x: Math.round(swing.x), y: Math.round(swing.y), r, a: swing.a, hits, clap: true, wide: evo.wide });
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
  fx.swings.length = 0;
  for (let i = 0; i < 2; i++) {
    const t0 = state.t + i * (spec.gap + 0.06);
    fx.swings.push({ a: i ? first + Math.PI : first, t0, at: t0 + evo.windup, x: player.x, y: player.y, r, hit: false, clap: true });
  }
}
// 겨눈 쪽으로 r, 그 옆으로 half까지의 길쭉한 자리
function evoClap(state, swing, r, half, damage) {
  const cos = Math.cos(swing.a);
  const sin = Math.sin(swing.a);
  let hits = 0;
  for (const enemy of state.grid.query(swing.x, swing.y, half + 60, evoNear)) {
    if (!tlLive(enemy)) continue;
    const dx = enemy.x - swing.x;
    const dy = enemy.y - tlLift(enemy) - swing.y;
    const along = dx * cos + dy * sin;
    const across = -dx * sin + dy * cos;
    const pad = enemy.radius * 0.6;
    if ((along / (r + pad)) ** 2 + (across / (half + pad)) ** 2 > 1) continue;
    hits++;
    const pull = -Math.sign(across) * Math.min(1, Math.abs(across) / (half * 0.5));
    if (!damageEnemy(state, enemy, damage, 'swatter', 0, 0, 0)) tlPush(enemy, -sin * pull + cos * 0.45, cos * pull + sin * 0.45, EVO_SPEC.swatter.squeeze);
  }
  if (tlHitBoss(state, swing.x, swing.y, r * 1.2, damage, 'swatter')) hits++;
  return hits;
}

// ── 먹구름 ── 둘레의 구름이 계속 해치는 것(tools.tlCoil)에 더해, 적 머리 위로 빗줄기가 떨어진다
export function evoRain(state, fx, damage, dt) {
  const evo = EVO_SPEC.coil;
  const { player } = state;
  fx.rain = (fx.rain ?? 0.2) - dt;
  if (fx.rain > 0) return;
  const reach = fx.r * evo.reach;
  evoPick.length = 0;
  for (const enemy of state.grid.query(player.x, player.y, reach, evoNear)) if (tlLive(enemy) && dist2(enemy.x, enemy.y, player.x, player.y) < reach * reach) evoPick.push(enemy);
  const boss = tlBoss(state);
  if (boss && dist2(boss.x, boss.y, player.x, player.y) < (reach + boss.radius) ** 2) evoPick.push(boss);
  if (!evoPick.length) {
    fx.rain = 0.1;
    return;
  }
  fx.rain += evo.every * tlPace(state);
  const r = evo.splash * gearMult(state, 'area');
  for (let i = 0; i < evo.drops && evoPick.length; i++) {
    const k = state.rng.int(0, evoPick.length - 1);
    const { x, y } = evoPick[k];
    const lift = evoPick[k] === boss ? 24 : 0;
    evoPick[k] = evoPick[evoPick.length - 1];
    evoPick.pop();
    tlBlast(state, x, y - lift, r, damage * evo.hit, 'coil');
    emit(state, 'toolRain', { x: Math.round(x), y: Math.round(y), r });
  }
}

// ── 스프링클러 ── 네 줄기가 쉬지 않고 돈다. 어느 쪽으로 걷든 둘레를 모두 훑는다
export function evoSpray(state, fx, level, dt) {
  const spec = TOOL_SPEC.spray;
  const evo = EVO_SPEC.spray;
  const { player } = state;
  fx.arms = evo.arms;
  fx.half = evo.half;
  fx.range = tlLevel(spec.range, level) * gearMult(state, 'area') * evo.range;
  if (state.phase !== 'playing') return;
  fx.a = wrapAngle(fx.a + evo.spin * dt);
  // 둘레에 아무도 없으면 물을 잠근다(잠깐 비었다고 깜박이지 않게 조금 더 튼다)
  fx.on -= dt;
  if (fx.on <= 0.3 && tlNearest(state, player.x, player.y, fx.range + 90)) fx.on = 0.9;
  fx.live = fx.on > 0;
  fx.tick -= dt;
  if (!fx.live || fx.tick > 0) return;
  fx.tick = Math.max(0, fx.tick + spec.tick * tlPace(state));
  const damage = tlDamage(state, 'spray', tlLevel(spec.damage, level));
  const step = TL_TAU / evo.arms;
  const y0 = player.y - 12;
  const wet = (dx, dy, d, pad) => {
    const rel = wrapAngle(Math.atan2(dy, dx) - fx.a);
    return Math.abs(rel - Math.round(rel / step) * step) <= evo.half + Math.min(1.2, pad / d);
  };
  for (const enemy of state.grid.query(player.x, y0, fx.range + 40, evoNear)) {
    if (!tlLive(enemy)) continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - tlLift(enemy) - y0;
    const d = Math.hypot(dx, dy) || 1;
    if (d > fx.range + enemy.radius * 0.6 || !wet(dx, dy, d, enemy.radius)) continue;
    damageEnemy(state, enemy, damage, 'spray', dx / d, dy / d, enemy.midboss || enemy.elite ? 0 : spec.push * spec.tick);
  }
  const boss = tlBoss(state);
  if (boss) {
    const dx = boss.x - player.x;
    const dy = boss.y - 30 - y0;
    const d = Math.hypot(dx, dy) || 1;
    if (d < fx.range + boss.radius && wet(dx, dy, d, boss.radius)) damageBoss(state, damage, 'shot', 'spray');
  }
}

// ── 표창 ── 부메랑처럼 휘어 나가 멀리서 멈춰 돌며 여러 번 베고 돌아온다. 다 날아갔으면 true(목록에서 뺀다)
export function evoStar(state, item, dt) {
  const evo = EVO_SPEC.boomerang;
  const { player } = state;
  item.t += dt;
  if (item.stayUntil) {
    item.x += Math.cos(item.a) * evo.drift * dt;
    item.y += Math.sin(item.a) * evo.drift * dt;
    if (state.t >= item.cutAt) {
      item.cutAt += evo.gap;
      item.hits.clear();
    }
    if (state.t >= item.stayUntil) {
      item.stayUntil = 0;
      item.back = true;
      item.v = 80;
      item.hits.clear();
      emit(state, 'toolTurn', { id: 'boomerang', x: Math.round(item.x), y: Math.round(item.y) });
    }
    return false;
  }
  if (!item.back) {
    const k = Math.min(1, item.t / item.dur);
    const out = item.far * (1 - (1 - k) ** 2);
    const bend = Math.sin(k * Math.PI * 0.5) * 34 * item.side;
    item.x = item.ox + Math.cos(item.a) * out - Math.sin(item.a) * bend;
    item.y = item.oy + Math.sin(item.a) * out + Math.cos(item.a) * bend;
    if (k >= 1) {
      item.stayUntil = state.t + evo.stay * gearMult(state, 'duration');
      item.cutAt = state.t + evo.gap;
      item.hits.clear();
    }
    return false;
  }
  item.v = Math.min(620, item.v + 1100 * dt);
  const dx = player.x - item.x;
  const dy = player.y - 14 - item.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d < 24 || item.t > 8) return true;
  item.x += (dx / d) * Math.min(d, item.v * dt);
  item.y += (dy / d) * Math.min(d, item.v * dt);
  return false;
}

// ── 수레바퀴 ── out초 굴러가다 멈칫하고, 그때 내가 있는 쪽으로 되돌아 나를 지나간다. 다 굴렀으면 true
export function evoWheel(state, item, dt) {
  const evo = EVO_SPEC.hoop;
  const { player, world } = state;
  if (!item.back && (state.t >= item.turnAt || item.x < item.r || item.y < item.r || item.x > world.width - item.r || item.y > world.height - item.r)) {
    item.back = true;
    item.turnAt = state.t;
    item.hits.clear();
    const a = Math.atan2(player.y - 10 - item.y, player.x - item.x);
    item.vx = Math.cos(a) * evo.speed;
    item.vy = Math.sin(a) * evo.speed;
    item.until = state.t + evo.out * 1.75 * gearMult(state, 'duration');
    emit(state, 'toolTurn', { id: 'hoop', x: Math.round(item.x), y: Math.round(item.y) });
  }
  // 되도는 앞뒤로 느려졌다가 다시 빨라진다
  const k = clamp(Math.abs(state.t - item.turnAt) / 0.28, 0.12, 1);
  item.x += item.vx * k * dt;
  item.y += item.vy * k * dt;
  return state.t >= item.until;
}

// ── 쌍철퇴 ── 걷지 않아도 두 공이 마주 보고 힘껏 돈다(늘 가장 아프다)
export function evoFlail(state, tools, level, dt) {
  const spec = TOOL_SPEC.flail;
  const evo = EVO_SPEC.flail;
  const { player } = state;
  const { flail } = tools;
  const { balls } = flail;
  while (balls.length < 2) balls.push({ id: ++tools.seq, x: player.x, y: player.y, vx: 0, vy: 0, r: 16, speed: 0 });
  if (flail.spin === undefined) flail.spin = Math.atan2(balls[0].y - player.y, balls[0].x - player.x);
  const live = state.phase === 'playing';
  if (live) flail.spin = wrapAngle(flail.spin + evo.spin * dt);
  const area = gearMult(state, 'area');
  const reach = tlLevel(spec.len, level) * area * (evo.reach + evo.breathe * Math.sin(state.t * 1.9));
  const damage = tlDamage(state, 'flail', tlLevel(spec.damage, level)) * spec.maxScale * evo.hit;
  balls.forEach((ball, i) => {
    const a = flail.spin + i * Math.PI;
    ball.join = Math.min(1, (ball.join || 0) + dt * 2.6); // 끌려오던 자리에서 부드럽게 돌기 시작한다
    const x = lerp(ball.x, player.x + Math.cos(a) * reach, ball.join);
    const y = lerp(ball.y, player.y - 12 + Math.sin(a) * reach, ball.join);
    if (dt > 0) {
      ball.vx = (x - ball.x) / dt;
      ball.vy = (y - ball.y) / dt;
    }
    ball.x = x;
    ball.y = y;
    ball.r = tlLevel(spec.r, level) * area * evo.r;
    ball.speed = reach * evo.spin;
    if (live) tlBallHits(state, ball, damage, spec.again * tlPace(state), spec.push * 1.2, spec);
  });
}

// ── 여왕벌 ── 떼가 가장 길게 늘어선 쪽으로 뚫고 지나가고, 숨을 고른 뒤 그 자리에서 다시 난다. 적이 없으면 내 어깨 위로 돌아온다
export function evoQueen(state, hive, damage, dt) {
  const evo = EVO_SPEC.hive;
  const { player } = state;
  const queen = hive.queen || (hive.queen = { x: player.x, y: player.y - 44, vx: 0, vy: 0, a: 0, left: 0, until: state.t + 0.4, hits: new Set(), bossAt: -9 });
  if (queen.left <= 0) {
    const far = dist2(queen.x, queen.y, player.x, player.y) > evo.look ** 2;
    const aim = state.phase === 'playing' && state.t >= queen.until && !far ? evoQueenAim(state, queen) : null;
    if (aim) {
      queen.a = aim.a;
      queen.left = aim.d + evo.past;
      queen.hits.clear();
      emit(state, 'queenDash', { x: Math.round(queen.x), y: Math.round(queen.y), a: aim.a });
    } else {
      // 쉬는 동안: 가까우면 제자리에서 떠 있고, 과녁이 없거나 멀면 내게로
      const back = far || state.t >= queen.until;
      const tx = back ? player.x + 24 : queen.x;
      const ty = (back ? player.y - 48 : queen.y) + Math.sin(state.t * 5) * 0.6;
      const dx = tx - queen.x;
      const dy = ty - queen.y;
      const d = Math.hypot(dx, dy) || 1;
      const step = Math.min(d, 430 * dt);
      queen.vx = back && d > 4 ? (dx / d) * 430 : 0;
      queen.vy = back && d > 4 ? (dy / d) * 430 : 0;
      queen.x += (dx / d) * step;
      queen.y += (dy / d) * step;
      return;
    }
  }
  const step = Math.min(queen.left, evo.speed * dt);
  queen.vx = Math.cos(queen.a) * evo.speed;
  queen.vy = Math.sin(queen.a) * evo.speed;
  queen.x += Math.cos(queen.a) * step;
  queen.y += Math.sin(queen.a) * step;
  queen.left -= step;
  if (queen.left <= 0.5) {
    queen.left = 0;
    queen.until = state.t + evo.rest * tlPace(state);
  }
  tlSweepHits(state, queen, evo.r * gearMult(state, 'area'), damage * evo.hit, 'hive', 0, 0.3, evo.push, evo.bossScale);
}
// 과녁 고르기: 가까운 적 가운데 몇을 견줘, 그쪽으로 날 때 가장 많이 꿰는 쪽
function evoQueenAim(state, queen) {
  const evo = EVO_SPEC.hive;
  evoPick.length = 0;
  for (const enemy of state.grid.query(queen.x, queen.y, evo.look, evoNear)) {
    if (tlLive(enemy) && dist2(enemy.x, enemy.y, state.player.x, state.player.y) < (evo.look * 1.1) ** 2) evoPick.push({ x: enemy.x, y: enemy.y - tlLift(enemy), n: enemy.midboss ? 9 : enemy.elite ? 4 : 1 });
  }
  const boss = tlBoss(state);
  if (boss && dist2(boss.x, boss.y, queen.x, queen.y) < (evo.look * 1.2) ** 2) evoPick.push({ x: boss.x, y: boss.y - 30, n: 9 });
  if (!evoPick.length) return null;
  let best = null;
  const every = Math.max(1, Math.floor(evoPick.length / evo.lines));
  for (let i = 0; i < evoPick.length; i += every) {
    const dx = evoPick[i].x - queen.x;
    const dy = evoPick[i].y - queen.y;
    const d = Math.hypot(dx, dy);
    if (d < 8) continue;
    let n = 0;
    for (const spot of evoPick) {
      const along = ((spot.x - queen.x) * dx + (spot.y - queen.y) * dy) / d;
      if (along < -10 || along > d + evo.past) continue;
      if (Math.abs((spot.x - queen.x) * dy - (spot.y - queen.y) * dx) / d < evo.r + 12) n += spot.n;
    }
    if (!best || n > best.n) best = { a: Math.atan2(dy, dx), d, n };
  }
  return best;
}
