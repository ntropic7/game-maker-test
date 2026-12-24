// v0.28 속성 여섯(번개 · 화염 · 얼음 · 독 · 바람 · 폭발). 목록 · 수치는 kit.js ELEMENT_SPEC, 그림은 render/toolFx.js. 설계 docs/design/afterlight-v028-draft.md §4
// 두 가지 일을 한다: ① 가진 속성은 혼자서도 공격한다(solo) ② 진화한 무기가 맞힌 적에게 그 속성의 일을 한다(fuse)
// ②는 damage.js가 맞힌 것을 state.draft.hits에 줄 세우고, 여기서 같은 틱에 한꺼번에 처리한다. 속성이 준 피해('el:…')는 다시 줄에 서지 않는다.
// 진화 효과는 모두 "그 무기가 준 피해의 몇 배"로 센다: 느리고 센 무기도, 빠르고 약한 무기도 같은 만큼 세진다.
// 상태: state.elems { patches[] · bombs[] · whirls[] · burning[] · poisoned[] · … }. 그림은 읽기만 한다.
// 사건: elZap { points, solo } · elPop { x, y, r, solo } · elFrost { x, y, r } · elPull { x, y, r } · elSpread { x0, y0, x1, y1 } · elFreeze { x, y }
import { ELEMENT_SPEC, ownedElements } from './kit.js';
import { clamp, dist2 } from './math.js';
import { emit } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { gearMult } from './items.js';
import { hpCurveScale } from './enemies.js';
import { mothHp } from './tools.js';

const elNear = [];
const elPicks = [];
const EL_TAU = Math.PI * 2;

export function setupElements() {
  return { seq: 0, cd: {}, patches: [], bombs: [], whirls: [], burning: [], poisoned: [], drop: null, ring: null };
}

const elLive = enemy => !enemy.dead && !enemy.practice && !enemy.airborne;
const elLift = enemy => (enemy.midboss ? 30 : 0);
const elAt = (values, level) => values[Math.min(values.length, level) - 1];
function elBoss(state) {
  const boss = state.boss;
  return boss && boss.state !== 'dead' && boss.state !== 'enter' && !boss.airborne ? boss : null;
}
const elPace = state => gearMult(state, 'cooldown');

// 혼자 있는 속성의 기준 한 방: 나방 체력을 따라 크되 천천히(0.6제곱) 큰다. 그대로 따라 크면 밤이 깊을수록 무기보다 세진다(재는 틀)
// 처음(체력 10)엔 10, 3분(47)엔 25, 6분(250)엔 69. 공격력 장비는 절반만 얹힌다
function elUnit(state) {
  return 10 * (mothHp(state, hpCurveScale(state, 'moth')) / 10) ** 0.6 * Math.sqrt(gearMult(state, 'damage'));
}
const EL_BOSS_SHARE = 0.0026; // 보스에게는 hit × 최대 체력의 몫
function elStrike(state, enemy, hit, unit, id) {
  if (!elLive(enemy)) return false;
  return damageEnemy(state, enemy, enemy.midboss ? hit * EL_BOSS_SHARE * enemy.maxHp : hit * unit, `el:${id}`, 0, 0, 0);
}
function elStrikeBoss(state, x, y, r, hit, id) {
  const boss = elBoss(state);
  if (!boss || dist2(boss.x, boss.y - 30, x, y) > (r + boss.radius) ** 2) return false;
  damageBoss(state, hit * EL_BOSS_SHARE * boss.maxHp, 'shot', `el:${id}`);
  return true;
}

export function updateElements(state, dt) {
  if (!state.draft || (state.phase !== 'playing' && state.phase !== 'cards')) return;
  const fx = state.elems || (state.elems = setupElements());
  if (state.draft.hits.length) elFused(state, fx);
  if (fx.burning.length) elBurn(state, fx, dt);
  if (fx.poisoned.length) elPoison(state, fx, dt);
  if (state.phase === 'playing') {
    const unit = elUnit(state);
    for (const { id, level } of ownedElements(state)) EL_SOLO[id](state, fx, level, dt, unit);
  }
  if (!state.cards.owned.gust && fx.whirls.length) fx.whirls.length = 0;
  if (fx.patches.length) elPatches(state, fx, dt);
  if (fx.bombs.length) elBombs(state, fx);
}

// ───────── 진화한 무기가 맞힌 적 ─────────
// 줄: { enemy, amount(그 적에게 모인 피해), weapon, el, x, y, dead }. 한 틱에 무기마다 cap개까지만 다루고, 넘친 몫은 다룬 것에 얹는다(그림이 넘치지 않게)
const elGroups = new Map();
function elFused(state, fx) {
  elGroups.clear();
  for (const hit of state.draft.hits) {
    const list = elGroups.get(hit.weapon);
    if (list) list.push(hit);
    else elGroups.set(hit.weapon, [hit]);
  }
  state.draft.hits.length = 0;
  for (const [weapon, hits] of elGroups) {
    const el = hits[0].el;
    const spec = ELEMENT_SPEC[el].fuse;
    const step = Math.max(1, hits.length / spec.cap);
    const boost = Math.min(2.5, step);
    for (let i = 0; i < hits.length; i += step) {
      const hit = hits[Math.floor(i)];
      EL_FUSED[el](state, fx, hit, hit.amount * boost, spec, `el:${weapon}`);
    }
  }
}

// 가까운 다른 적 count마리(맞은 적 제외)
function elNeighbors(state, x, y, r, skip, count) {
  elPicks.length = 0;
  for (const enemy of state.grid.query(x, y, r + 20, elNear)) {
    if (!elLive(enemy) || enemy === skip) continue;
    const d2 = dist2(enemy.x, enemy.y, x, y);
    if (d2 <= r * r) elPicks.push({ enemy, d2 });
  }
  elPicks.sort((a, b) => a.d2 - b.d2);
  if (elPicks.length > count) elPicks.length = count;
  return elPicks;
}
// 원 안의 다른 적 모두(맞은 적 제외). body = 몸집의 몇 배까지 걸쳐도 닿은 것으로 보나
function elAround(state, x, y, r, skip, body) {
  const out = [];
  for (const enemy of state.grid.query(x, y, r + 40, elNear)) {
    if (elLive(enemy) && enemy !== skip && dist2(enemy.x, enemy.y, x, y) <= (r + enemy.radius * body) ** 2) out.push(enemy);
  }
  return out;
}
// 보스 하나만 있을 때: 튀거나 끌 옆 적이 없으니 그 몫을 보스에게 바로 준다
function elBossExtra(state, hit, amount, cause) {
  if (hit.boss) damageBoss(state, amount, 'shot', cause);
  else if (!hit.enemy.dead) damageEnemy(state, hit.enemy, amount, cause, 0, 0, 0);
}
const elBig = hit => hit.boss || hit.enemy.midboss || hit.enemy.elite;

const EL_FUSED = Object.freeze({
  thunder(state, fx, hit, amount, spec, cause) {
    const list = elNeighbors(state, hit.x, hit.y, spec.jump * Math.sqrt(gearMult(state, 'area')), hit.enemy, spec.targets).map(item => item.enemy);
    if (elBig(hit)) elBossExtra(state, hit, amount * spec.boss, cause);
    if (!list.length) return;
    const points = [{ x: Math.round(hit.x), y: Math.round(hit.y) }];
    for (const enemy of list) {
      points.push({ x: Math.round(enemy.x), y: Math.round(enemy.y - elLift(enemy)) });
      damageEnemy(state, enemy, amount * spec.share, cause, 0, 0, 0);
    }
    emit(state, 'elZap', { points, solo: false });
  },
  flame(state, fx, hit, amount, spec, cause) {
    if (hit.boss) {
      damageBoss(state, amount * spec.boss, 'shot', cause);
      return;
    }
    elIgnite(fx, hit.enemy, amount * spec.dps, cause, state.t + spec.time);
    if (hit.dead) elSpreadFire(state, fx, hit.enemy, spec);
  },
  frost(state, fx, hit, amount, spec, cause) {
    elBossExtra(state, hit, amount * (elBig(hit) ? spec.boss : spec.share), cause);
    const { enemy } = hit;
    if (hit.boss || enemy.dead) return;
    enemy.chillUntil = state.t + spec.slowTime * gearMult(state, 'duration'); // enemies.fieldSlow
    if (enemy.midboss) return;
    enemy.chill = (enemy.chill || 0) + 1;
    if (enemy.chill < spec.need || (enemy.froze !== undefined && state.t - enemy.froze < spec.gap)) return;
    elFreeze(state, enemy, spec.freeze * (enemy.elite ? 0.5 : 1), spec.shatter);
  },
  venom(state, fx, hit, amount, spec, cause) {
    if (hit.boss) {
      damageBoss(state, amount * spec.boss, 'shot', cause);
      return;
    }
    const { enemy } = hit;
    if (!enemy.venom) {
      enemy.venom = { pool: 0, n: 0, cause, until: 0 };
      fx.poisoned.push(enemy);
    }
    const venom = enemy.venom;
    venom.n = Math.min(spec.max, venom.n + 1);
    venom.pool += amount * (0.5 + spec.per * venom.n); // 쌓일수록 더 깊이 밴다
    venom.until = state.t + spec.time;
    venom.cause = cause;
  },
  gust(state, fx, hit, amount, spec, cause) {
    const r = spec.r * Math.sqrt(gearMult(state, 'area'));
    if (elBig(hit)) elBossExtra(state, hit, amount * spec.boss, cause);
    const list = elAround(state, hit.x, hit.y, r, hit.enemy, 0);
    const caught = list.length;
    const share = amount * spec.share * Math.min(1, spec.most / Math.max(1, caught));
    for (const enemy of list) {
      const dx = hit.x - enemy.x;
      const dy = hit.y - enemy.y;
      const d = Math.hypot(dx, dy) || 1;
      if (damageEnemy(state, enemy, share, cause, 0, 0, 0) || enemy.midboss) continue;
      const pull = spec.pull * (enemy.elite ? 0.4 : 1) * clamp(d / 46, 0.2, 1);
      enemy.kvx = (dx / d) * pull;
      enemy.kvy = (dy / d) * pull;
    }
    if (caught) emit(state, 'elPull', { x: Math.round(hit.x), y: Math.round(hit.y), r });
  },
  blast(state, fx, hit, amount, spec, cause) {
    const r = spec.r * gearMult(state, 'area');
    if (elBig(hit)) elBossExtra(state, hit, amount * spec.boss, cause);
    const list = elAround(state, hit.x, hit.y, r, hit.enemy, 0.5);
    const share = amount * spec.share * Math.min(1, spec.most / Math.max(1, list.length));
    for (const enemy of list) damageEnemy(state, enemy, share, cause, 0, 0, 0);
    emit(state, 'elPop', { x: Math.round(hit.x), y: Math.round(hit.y), r, solo: false });
  },
});

function elFreeze(state, enemy, time, shatter) {
  enemy.chill = 0;
  enemy.froze = state.t;
  const freeze = time * gearMult(state, 'duration');
  enemy.stun = Math.max(enemy.stun || 0, freeze);
  enemy.frozenUntil = Math.max(enemy.frozenUntil || 0, state.t + freeze); // 언 적은 더 아프다(damage.js shatter), 그림도 같은 표시를 읽는다
  enemy.shatter = Math.max(enemy.shatter || 1, shatter);
  emit(state, 'elFreeze', { x: Math.round(enemy.x), y: Math.round(enemy.y) });
}

// 불: 태울 피해(pool)를 품고 1.1초마다 절반쯤 탄다. 타다 쓰러지면 남은 불이 옆으로 옮는다
function elIgnite(fx, enemy, pool, cause, until) {
  if (!enemy.fire) {
    enemy.fire = { pool: 0, cause, tick: 0, gen: 0 };
    fx.burning.push(enemy);
  }
  enemy.fire.pool += pool;
  enemy.fire.cause = cause;
  enemy.burnUntil = Math.max(enemy.burnUntil || 0, until); // 타는 그림은 옛 표시를 그대로 쓴다
}
function elSpreadFire(state, fx, enemy, spec) {
  const fire = enemy.fire;
  if (!fire || fire.pool <= 0 || fire.gen >= 3) return;
  const list = elNeighbors(state, enemy.x, enemy.y, spec.spread, enemy, spec.spreadCap).map(item => item.enemy);
  for (const other of list) {
    elIgnite(fx, other, fire.pool / Math.max(2, list.length), fire.cause, state.t + spec.time);
    other.fire.gen = fire.gen + 1;
    emit(state, 'elSpread', { x0: Math.round(enemy.x), y0: Math.round(enemy.y), x1: Math.round(other.x), y1: Math.round(other.y) });
  }
  fire.pool = 0;
}
function elBurn(state, fx, dt) {
  const spec = ELEMENT_SPEC.flame.fuse;
  let write = 0;
  const list = fx.burning;
  const count = list.length;
  for (let i = 0; i < count; i++) {
    const enemy = list[i];
    const fire = enemy.fire;
    if (enemy.dead) {
      elSpreadFire(state, fx, enemy, spec);
      enemy.fire = null;
      continue;
    }
    fire.tick += dt;
    if (fire.tick >= 0.2) {
      const share = Math.min(1, fire.tick * 0.9);
      fire.tick = 0;
      const bite = fire.pool < enemy.maxHp * 0.01 ? fire.pool : fire.pool * share;
      fire.pool -= bite;
      damageEnemy(state, enemy, bite, fire.cause, 0, 0, 0);
      if (enemy.dead) {
        fire.pool += Math.max(0, -enemy.hp); // 넘친 불도 옮는다
        elSpreadFire(state, fx, enemy, spec);
        enemy.fire = null;
        continue;
      }
    }
    if (fire.pool <= 0.01) {
      enemy.fire = null;
      continue;
    }
    list[write++] = enemy;
  }
  // 옮겨붙어 뒤에 새로 들어온 것도 지킨다
  for (let i = count; i < list.length; i++) list[write++] = list[i];
  list.length = write;
}

// 독: 천천히 밴 만큼 깎인다. 쓰러지면 남은 독이 구름으로 퍼진다
function elPoison(state, fx, dt) {
  const spec = ELEMENT_SPEC.venom.fuse;
  let write = 0;
  const list = fx.poisoned;
  const count = list.length;
  for (let i = 0; i < count; i++) {
    const enemy = list[i];
    const venom = enemy.venom;
    if (!enemy.dead) {
      venom.tick = (venom.tick || 0) + dt;
      if (venom.tick >= 0.25) {
        const bite = venom.pool < enemy.maxHp * 0.01 ? venom.pool : venom.pool * Math.min(1, venom.tick * 0.55);
        venom.tick = 0;
        venom.pool -= bite;
        damageEnemy(state, enemy, bite, venom.cause, 0, 0, 0);
        if (enemy.dead) venom.pool += Math.max(0, -enemy.hp);
      }
    }
    if (enemy.dead) {
      if (venom.pool > 0 && fx.patches.filter(item => item.kind === 'cloud').length < spec.clouds) {
        fx.patches.push({ id: ++fx.seq, kind: 'cloud', x: enemy.x, y: enemy.y, r: spec.cloudR * gearMult(state, 'area'), at: state.t, until: state.t + spec.cloudTime * gearMult(state, 'duration'), tick: 0, dps: (venom.pool * spec.cloudShare) / spec.cloudTime, cause: venom.cause, unit: false });
      }
      enemy.venom = null;
      continue;
    }
    if (venom.pool <= 0.01 || (state.t > venom.until && venom.pool < enemy.maxHp * 0.02)) {
      enemy.venom = null;
      continue;
    }
    list[write++] = enemy;
  }
  for (let i = count; i < list.length; i++) list[write++] = list[i];
  list.length = write;
}

// ───────── 혼자 있는 속성 ─────────
function elDue(state, fx, id, dt, every) {
  fx.cd[id] = (fx.cd[id] ?? 0.6) - dt;
  if (fx.cd[id] > 0) return false;
  fx.cd[id] += every;
  if (fx.cd[id] < 0) fx.cd[id] = every;
  return true;
}
// range 안 적 가운데 둘레가 가장 붐비는 자리(가까운 순으로 고르게 열둘만 견준다). skip = 이미 고른 자리들
function elCrowd(state, x, y, range, r, skip = null) {
  elPicks.length = 0;
  for (const enemy of state.grid.query(x, y, range, elNear)) {
    if (!elLive(enemy)) continue;
    const d2 = dist2(enemy.x, enemy.y, x, y);
    if (d2 <= range * range && !(skip && skip.some(spot => dist2(spot.x, spot.y, enemy.x, enemy.y) < r * r))) elPicks.push({ x: enemy.x, y: enemy.y - elLift(enemy), d2, w: enemy.midboss ? 5 : 1 });
  }
  const boss = elBoss(state);
  if (boss && dist2(boss.x, boss.y, x, y) <= range * range) elPicks.push({ x: boss.x, y: boss.y - 20, d2: 0, w: 5 });
  if (!elPicks.length) return null;
  elPicks.sort((a, b) => a.d2 - b.d2);
  const step = Math.max(1, Math.floor(elPicks.length / 12));
  let best = null;
  let bestN = -1;
  for (let i = 0; i < elPicks.length; i += step) {
    let n = 0;
    for (const other of elPicks) if (dist2(other.x, other.y, elPicks[i].x, elPicks[i].y) <= r * r) n += other.w;
    if (n > bestN) {
      bestN = n;
      best = elPicks[i];
    }
  }
  return { x: best.x, y: best.y, n: bestN };
}

const EL_SOLO = Object.freeze({
  // 가까운 적부터 벼락, 옆으로 조금 튄다
  thunder(state, fx, level, dt, unit) {
    const spec = ELEMENT_SPEC.thunder.solo;
    if (!elDue(state, fx, 'thunder', dt, elAt(spec.every, level) * elPace(state))) return;
    const { player } = state;
    const first = elNeighbors(state, player.x, player.y, spec.range, null, elAt(spec.count, level)).map(item => item.enemy);
    const boss = elBoss(state);
    if (boss && dist2(boss.x, boss.y, player.x, player.y) < spec.range ** 2) {
      emit(state, 'elZap', { points: [{ x: Math.round(boss.x), y: Math.round(boss.y - 220) }, { x: Math.round(boss.x), y: Math.round(boss.y - 30) }], solo: true });
      elStrikeBoss(state, boss.x, boss.y - 30, 10, spec.hit, 'thunder');
    }
    if (!first.length) {
      if (!boss) fx.cd.thunder = 0.2;
      return;
    }
    for (const enemy of first) {
      const points = [{ x: Math.round(enemy.x), y: Math.round(enemy.y - 210) }, { x: Math.round(enemy.x), y: Math.round(enemy.y - elLift(enemy)) }];
      const x = enemy.x;
      const y = enemy.y;
      elStrike(state, enemy, spec.hit, unit, 'thunder');
      for (const { enemy: other } of elNeighbors(state, x, y, spec.jump, enemy, elAt(spec.chain, level)).slice()) {
        points.push({ x: Math.round(other.x), y: Math.round(other.y - elLift(other)) });
        elStrike(state, other, spec.hit * 0.7, unit, 'thunder');
      }
      emit(state, 'elZap', { points, solo: true });
    }
  },
  // 몰린 곳에 불구덩이
  flame(state, fx, level, dt, unit) {
    const spec = ELEMENT_SPEC.flame.solo;
    if (!elDue(state, fx, 'flame', dt, elAt(spec.every, level) * elPace(state))) return;
    const r = elAt(spec.r, level) * gearMult(state, 'area');
    const spot = elCrowd(state, state.player.x, state.player.y, spec.range, r);
    if (!spot) {
      fx.cd.flame = 0.25;
      return;
    }
    const life = elAt(spec.life, level) * gearMult(state, 'duration');
    fx.patches.push({ id: ++fx.seq, kind: 'fire', x: Math.round(spot.x), y: Math.round(spot.y), r, at: state.t, until: state.t + life, tick: 0.1, dps: spec.hit, cause: 'flame', unit: true });
    emit(state, 'elFire', { x: Math.round(spot.x), y: Math.round(spot.y), r });
  },
  // 둘레로 냉기
  frost(state, fx, level, dt, unit) {
    const spec = ELEMENT_SPEC.frost.solo;
    if (!elDue(state, fx, 'frost', dt, elAt(spec.every, level) * elPace(state))) return;
    const { player } = state;
    const r = elAt(spec.r, level) * gearMult(state, 'area');
    const slow = elAt(spec.slow, level) * gearMult(state, 'duration');
    const freeze = elAt(spec.freeze, level);
    let hits = 0;
    for (const enemy of state.grid.query(player.x, player.y, r + 40, elNear)) {
      if (!elLive(enemy) || dist2(enemy.x, enemy.y - elLift(enemy), player.x, player.y) > (r + enemy.radius * 0.5) ** 2) continue;
      hits++;
      if (elStrike(state, enemy, spec.hit, unit, 'frost')) continue;
      enemy.chillUntil = Math.max(enemy.chillUntil || 0, state.t + slow);
      if (freeze && !enemy.midboss && !(enemy.froze !== undefined && state.t - enemy.froze < 2.4)) elFreeze(state, enemy, freeze * (enemy.elite ? 0.5 : 1), 1.35);
    }
    if (elStrikeBoss(state, player.x, player.y, r, spec.hit, 'frost')) hits++;
    if (!hits) {
      fx.cd.frost = 0.25;
      return;
    }
    emit(state, 'elFrost', { x: Math.round(player.x), y: Math.round(player.y), r });
  },
  // 걸어간 자리에 독 웅덩이
  venom(state, fx, level, dt) {
    const spec = ELEMENT_SPEC.venom.solo;
    const { player } = state;
    if (!player.moving) return;
    if (!elDue(state, fx, 'venom', dt, elAt(spec.every, level))) return;
    if (fx.patches.filter(item => item.kind === 'pool').length >= spec.cap) return;
    fx.patches.push({ id: ++fx.seq, kind: 'pool', x: Math.round(player.x), y: Math.round(player.y + 4), r: elAt(spec.r, level) * gearMult(state, 'area'), at: state.t, until: state.t + elAt(spec.life, level) * gearMult(state, 'duration'), tick: 0.15, dps: spec.hit, cause: 'venom', unit: true });
  },
  // 떼를 찾아다니는 회오리
  gust(state, fx, level, dt, unit) {
    const spec = ELEMENT_SPEC.gust.solo;
    const { player } = state;
    const count = elAt(spec.count, level);
    while (fx.whirls.length < count) fx.whirls.push({ id: ++fx.seq, x: player.x + (fx.whirls.length ? 60 : -60), y: player.y - 40, tx: player.x, ty: player.y, tick: 0, pickAt: 0, r: 0, born: state.t });
    if (fx.whirls.length > count) fx.whirls.length = count;
    const r = elAt(spec.r, level) * gearMult(state, 'area');
    const pull = elAt(spec.pull, level);
    fx.whirls.forEach((whirl, index) => {
      whirl.r = r;
      if (state.t >= whirl.pickAt) {
        whirl.pickAt = state.t + 0.7;
        const others = index ? [fx.whirls[0]] : null;
        const spot = elCrowd(state, player.x, player.y, spec.look, r, others);
        const a = state.t * 0.9 + index * Math.PI;
        whirl.tx = spot ? spot.x : player.x + Math.cos(a) * 90;
        whirl.ty = spot ? spot.y : player.y + Math.sin(a) * 90;
      }
      const dx = whirl.tx - whirl.x;
      const dy = whirl.ty - whirl.y;
      const d = Math.hypot(dx, dy) || 1;
      // 멀리 뒤처지면 빨리 따라온다
      const speed = spec.speed * (dist2(whirl.x, whirl.y, player.x, player.y) > 300 * 300 ? 4 : 1);
      whirl.x += (dx / d) * Math.min(d, speed * dt);
      whirl.y += (dy / d) * Math.min(d, speed * dt);
      whirl.tick -= dt;
      const bite = whirl.tick <= 0;
      if (bite) whirl.tick = spec.tick * elPace(state);
      for (const enemy of state.grid.query(whirl.x, whirl.y, r + 30, elNear)) {
        if (!elLive(enemy)) continue;
        const ex = whirl.x - enemy.x;
        const ey = whirl.y - enemy.y;
        const ed = Math.hypot(ex, ey) || 1;
        if (ed > r + enemy.radius * 0.4) continue;
        if (!enemy.midboss && ed > 14) {
          const k = pull * (enemy.elite || enemy.radius > 18 ? 0.3 : 1) * dt;
          enemy.x += (ex / ed) * Math.min(ed, k) - (ey / ed) * k * 0.5;
          enemy.y += (ey / ed) * Math.min(ed, k) + (ex / ed) * k * 0.5;
        }
        if (bite) elStrike(state, enemy, spec.hit, unit, 'gust');
      }
      if (bite) elStrikeBoss(state, whirl.x, whirl.y, r, spec.hit, 'gust');
    });
  },
  // 몰린 곳에 폭죽을 던진다
  blast(state, fx, level, dt, unit) {
    const spec = ELEMENT_SPEC.blast.solo;
    if (!elDue(state, fx, 'blast', dt, elAt(spec.every, level) * elPace(state))) return;
    const { player } = state;
    const r = elAt(spec.r, level) * gearMult(state, 'area');
    const spots = [];
    for (let i = 0; i < elAt(spec.count, level); i++) {
      const spot = elCrowd(state, player.x, player.y, spec.range, r, spots);
      if (!spot) break;
      spots.push(spot);
      fx.bombs.push({ id: ++fx.seq, x0: player.x, y0: player.y - 20, x: Math.round(spot.x), y: Math.round(spot.y), at: state.t, hitAt: state.t + spec.flight + i * 0.12, r, damage: spec.hit });
    }
    if (!spots.length) fx.cd.blast = 0.25;
  },
});

function elPatches(state, fx, dt) {
  if (state.phase !== 'playing') return;
  const unit = elUnit(state);
  let write = 0;
  const list = fx.patches;
  for (const patch of list) {
    if (state.t >= patch.until) continue;
    list[write++] = patch;
    patch.tick -= dt;
    if (patch.tick > 0) continue;
    const gap = 0.3;
    patch.tick += gap;
    for (const enemy of state.grid.query(patch.x, patch.y, patch.r + 40, elNear)) {
      if (!elLive(enemy) || dist2(enemy.x, enemy.y, patch.x, patch.y) > (patch.r + enemy.radius * 0.5) ** 2) continue;
      if (patch.unit) {
        if (patch.kind === 'fire') enemy.burnUntil = Math.max(enemy.burnUntil || 0, state.t + 0.4);
        elStrike(state, enemy, patch.dps * gap, unit, patch.cause);
      } else damageEnemy(state, enemy, patch.dps * gap, patch.cause, 0, 0, 0);
    }
    if (patch.unit) elStrikeBoss(state, patch.x, patch.y, patch.r, patch.dps * gap, patch.cause);
  }
  list.length = write;
}

function elBombs(state, fx) {
  const unit = elUnit(state);
  let write = 0;
  const list = fx.bombs;
  for (const bomb of list) {
    if (state.t < bomb.hitAt) {
      list[write++] = bomb;
      continue;
    }
    for (const enemy of state.grid.query(bomb.x, bomb.y, bomb.r + 40, elNear)) {
      if (elLive(enemy) && dist2(enemy.x, enemy.y - elLift(enemy), bomb.x, bomb.y) <= (bomb.r + enemy.radius * 0.5) ** 2) elStrike(state, enemy, bomb.damage, unit, 'blast');
    }
    elStrikeBoss(state, bomb.x, bomb.y, bomb.r, bomb.damage, 'blast');
    emit(state, 'elPop', { x: bomb.x, y: bomb.y, r: bomb.r, solo: true });
  }
  list.length = write;
}
export const EL_ANGLE = EL_TAU / 6; // 여섯 속성을 둥글게 늘어놓을 때(도감 · 진화 연출)
