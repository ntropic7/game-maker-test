// v0.36 속성이 적에게 하는 일(수치 kit.js ELEMENT_SPEC[…].fuse, 그림 render/traitFx.js). 진화한 무기에 맞은 적의 몸에 바로 보이는 일이 일어난다.
//   번개 = 감전되어 굳고, 옆 적으로 벼락이 줄줄이 튄다 · 화염 = 몸에 불이 붙고, 쓰러지면 터져 옆으로 번진다 · 얼음 = 통째로 얼고, 다음 한 방에 깨져 파편이 튄다
//   독 = 중독되어 녹고, 쓰러진 자리에 독구름이 남는다(보스에게 가장 세다) · 바람 = 멀리 날아가 다른 적을 들이받는다 · 폭발 = 잠시 뒤 터지고, 그 폭발에 쓰러진 적도 터진다
// 오너 테스트 #13 "아직도 속성별 무슨차이인지 크게 와닿지도 않음": 전에는 때린 자리에 물건(기둥 · 구름 · 불바다)이 하나 남을 뿐, 맞은 적은 모두 똑같이 맞았다.
// 세기는 무기가 준 피해로 정한다: 느리고 센 무기도, 빠르고 약한 무기도 같은 몫을 얻는다. 속성이 준 피해('el:무기' = 조금씩, 'et:무기' = 한 방)는 다시 몫이 되지 않는다(damage.noteHit).
// 상태(그림은 읽기만): state.elems { traits{ 무기: { pool, at, heavy, peak } } · burning[] · bursts[] · frozen[] · poisoned[] · clouds[] · flung[] · marks[] }
//   적에게 적는 것: zapUntil(감전) · burnUntil · fire(불) · frozenUntil · iceAt(얼음) · venom(독) · flungAt(날아감) · fuseAt · fuseEnd(곧 터짐)
// 사건: elGust { x, y, r }(바다) · elChain { points } · elBurst { x, y, r } · elShatter { x, y, r, big } · elCloud { x, y, r } · elCrash { x, y } · elBoom { x, y, r, gen } · elFreeze { x, y }
import { ELEMENT_SPEC } from './kit.js';
import { dist2 } from './math.js';
import { emit } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { gearMult } from './items.js';
import { tlBig, tlBoss, tlLift, tlLive, tlToss } from './toolBase.js';
import { VOYAGE_SPARK } from './voyageTable.js';

const TR_BIG = 4; // 보스 · 대장이 받는 몫
const trNear = [];
const trList = [];

export const setupTraits = () => ({ traits: {}, burning: [], bursts: [], frozen: [], poisoned: [], clouds: [], flung: [], marks: [] });

const trHeavy = enemy => tlBig(enemy) || Boolean(enemy.elite);
const trArea = state => Math.sqrt(gearMult(state, 'area'));
const trLast = state => gearMult(state, 'duration');
function trEach(list, step) {
  let write = 0;
  const count = list.length;
  for (let i = 0; i < count; i++) if (!step(list[i])) list[write++] = list[i];
  for (let i = count; i < list.length; i++) list[write++] = list[i]; // 도는 동안 새로 들어온 것도 지킨다
  list.length = write;
}

// 무기가 준 피해의 몫을 모은다. 큰 적이 한 번에 받는 몫에는 위가 있다(그 무기가 큰 적에게 직접 준 몫 + 한 방): 떼에게 준 피해까지 보스 하나에 몰리지 않게
function trBank(fx, weapon, share, hits) {
  const rec = fx.traits[weapon] || (fx.traits[weapon] = { pool: 0, at: -9, heavy: 0, peak: 0 });
  for (const hit of hits) {
    rec.pool += hit.amount * share;
    if (hit.boss || trHeavy(hit.enemy)) rec.heavy += hit.amount * share;
    if (hit.amount > rec.peak) rec.peak = hit.amount;
  }
  return rec;
}
function trTake(state, rec) {
  const out = { budget: rec.pool, cap: rec.heavy + rec.peak };
  rec.pool = 0;
  rec.heavy = 0;
  rec.peak = 0;
  rec.at = state.t;
  return out;
}
// 원 안의 적이 맞는다. budget = 나눠 갖는 몫(most마리까지는 나누고, 그보다 많으면 저마다 budget / most) · unit = 저마다 이만큼(most마리가 넘으면 얇아진다). 반환: 맞은 수
function trSpend(state, x, y, r, { budget = 0, unit: one = 0, cap = Infinity, most }, cause, each = null) {
  trList.length = 0;
  let weight = 0;
  for (const enemy of state.grid.query(x, y, r + 60, trNear)) {
    if (!tlLive(enemy) || dist2(enemy.x, enemy.y - tlLift(enemy), x, y) > (r + enemy.radius * 0.6) ** 2) continue;
    trList.push(enemy);
    weight += trHeavy(enemy) ? TR_BIG : 1;
  }
  const boss = tlBoss(state);
  const onBoss = Boolean(boss) && dist2(boss.x, boss.y - 30, x, y) <= (r + boss.radius) ** 2;
  if (onBoss) weight += TR_BIG;
  if (!weight) return 0;
  const unit = one ? one * Math.min(1, most / weight) : budget / Math.min(weight, most);
  const heavy = Math.min(unit * (one ? 1.5 : TR_BIG), cap);
  const hits = trList.slice();
  for (const enemy of hits) {
    const dead = damageEnemy(state, enemy, trHeavy(enemy) ? heavy : unit, cause, 0, 0, 0);
    if (each) each(enemy, dead, unit);
  }
  if (onBoss) damageBoss(state, heavy, 'shot', cause);
  return hits.length + (onBoss ? 1 : 0);
}
// 보스 · 대장은 얼거나 날아가지 않는다: 그 몫을 피해로 받는다
function trBossExtra(state, hit, amount, cause) {
  if (hit.boss) damageBoss(state, amount, 'shot', cause);
  else if (!hit.enemy.dead) damageEnemy(state, hit.enemy, amount, cause, 0, 0, 0);
}

// ── 진화한 무기가 맞힌 적(elements.js가 무기마다 한 틱에 한 번 부른다) ──
// hits: { enemy, amount(그 적에게 모인 피해), weapon, el, x, y, dead, boss }
export function fuseHits(state, fx, weapon, el, hits) {
  if (state.voyage) for (const { enemy, boss } of hits) if (!boss && !enemy.midboss) { enemy.seaEl = el; enemy.seaBy = weapon; }
  TR_HIT[el](state, fx, weapon, hits, ELEMENT_SPEC[el].fuse);
}

// ── v0.35 바다: 부순 배에서 속성이 한 번 더 터진다 ──
// 진화한 무기에 맞은 배(seaEl)를 들이받아 부수면 그 속성이 둘레의 배로 옮아간다. 무엇으로 진화했느냐에 따라 이어 부수는 모습이 달라진다.
// unit = 벌레 한 마리의 체력. 사건은 속성의 것을 그대로 쓰고, 바람만 새로 낸다: elGust { x, y, r }
export function smashElement(state, foe, unit) {
  const fx = state.elems;
  if (!foe.seaEl || !fx) return;
  const spec = VOYAGE_SPARK[foe.seaEl];
  foe.frozenUntil = 0; // 쓰러질 때 저절로 깨지는 얼음 · 저절로 남는 독구름과 겹치지 않게
  foe.crackAt = undefined;
  if (foe.venom) foe.venom.done = true;
  TR_SMASH[foe.seaEl](state, fx, foe, spec, (foe.radius >= 40 ? 1.4 : 1) * unit, `et:${foe.seaBy}`);
}
const trAround = (state, foe, r) => state.grid.query(foe.x, foe.y, r + 60, trNear).filter(other => other !== foe && tlLive(other) && dist2(other.x, other.y, foe.x, foe.y) < (r + other.radius * 0.6) ** 2);
const TR_SMASH = Object.freeze({
  thunder(state, fx, foe, spec, unit, cause) {
    const points = [{ x: Math.round(foe.x), y: Math.round(foe.y) }];
    const used = new Set([foe]);
    for (let i = 0; i < spec.jumps; i++) {
      const from = points[points.length - 1];
      let next = null;
      let bestD = spec.reach ** 2;
      for (const other of state.grid.query(from.x, from.y, spec.reach, trNear)) {
        const d = dist2(other.x, other.y, from.x, from.y);
        if (used.has(other) || !tlLive(other) || d >= bestD) continue;
        next = other;
        bestD = d;
      }
      if (!next) break;
      used.add(next);
      points.push({ x: Math.round(next.x), y: Math.round(next.y - tlLift(next)) });
      if (!damageEnemy(state, next, unit * spec.hit, cause, 0, 0, 0)) trShock(state, next, ELEMENT_SPEC.thunder.fuse);
    }
    if (points.length < 2) points.unshift({ x: points[0].x + 26, y: points[0].y - 230 }); // 옆에 아무도 없으면 하늘에서 내리친다
    emit(state, 'elChain', { points });
  },
  flame(state, fx, foe, spec, unit) {
    const heat = unit * spec.hit;
    if (foe.fire) Object.assign(foe.fire, { heat, r: spec.r, wide: true }); // 타던 배는 stepBurning이 다음 틱에 터뜨린다
    else fx.bursts.push({ x: foe.x, y: foe.y, heat, r: spec.r, weapon: foe.seaBy, gen: 0 });
  },
  frost(state, fx, foe, spec, unit, cause) {
    emit(state, 'elShatter', { x: Math.round(foe.x), y: Math.round(foe.y), r: spec.r, big: true });
    for (const other of trAround(state, foe, spec.r)) if (!damageEnemy(state, other, unit * spec.hit, cause, 0, 0, 0) && !other.midboss) traitFreeze(state, other, spec.freeze, spec.shatter, 0, foe.seaBy);
  },
  venom(state, fx, foe, spec, unit) {
    trCloud(state, fx, foe.x, foe.y, unit * spec.pool, foe.seaBy, { ...ELEMENT_SPEC.venom.fuse, ...spec });
  },
  gust(state, fx, foe, spec, unit, cause) {
    emit(state, 'elGust', { x: Math.round(foe.x), y: Math.round(foe.y), r: spec.r });
    for (const other of trAround(state, foe, spec.r)) {
      const d = Math.hypot(other.x - foe.x, other.y - foe.y) || 1;
      if (!other.midboss) {
        other.pushX = (other.pushX || 0) + ((other.x - foe.x) / d) * spec.push;
        other.pushY = (other.pushY || 0) + ((other.y - foe.y) / d) * spec.push;
      }
      damageEnemy(state, other, unit * spec.hit, cause, 0, 0, 0);
    }
    const shots = state.enemyShots;
    for (let i = shots.length - 1; i >= 0; i--) if (dist2(shots[i].x, shots[i].y, foe.x, foe.y) < spec.r ** 2) shots.splice(i, 1);
  },
  blast(state, fx, foe, spec, unit) {
    trMark(state, fx, foe.x, foe.y, spec.r, state.t + spec.delay, unit * spec.hit, 0, foe.seaBy, 1);
  },
});

// 얼린다: 언 적은 다음 한 방이 더 아프다(damage.js shatter). 언 적이 세게 맞거나 쓰러지면 깨지며 파편이 튄다(stepFrozen). ice = 파편 하나의 피해. elements.js도 쓴다
export function traitFreeze(state, enemy, time, shatter, ice = 0, cause = null) {
  const fx = state.elems;
  enemy.froze = state.t;
  const freeze = time * trLast(state);
  enemy.stun = Math.max(enemy.stun || 0, freeze);
  enemy.frozenUntil = Math.max(enemy.frozenUntil || 0, state.t + freeze);
  enemy.shatter = Math.max(enemy.shatter || 1, shatter);
  enemy.iceAt = state.t;
  enemy.ice = ice;
  enemy.iceBy = cause;
  if (fx && !fx.frozen.includes(enemy)) fx.frozen.push(enemy);
  emit(state, 'elFreeze', { x: Math.round(enemy.x), y: Math.round(enemy.y) });
}
const trCanFreeze = (state, enemy, gap) => !enemy.dead && !enemy.midboss && !(enemy.froze !== undefined && state.t - enemy.froze < gap);

const TR_HIT = Object.freeze({
  // 번개: 맞은 적에서 옆 적으로 벼락이 튄다. 줄 하나가 jumps마리까지 잇는다
  thunder(state, fx, weapon, hits, spec) {
    const rec = trBank(fx, weapon, spec.share, hits);
    for (const hit of hits) if (!hit.boss) trShock(state, hit.enemy, spec);
    if (state.t < rec.at + spec.every) return;
    const { budget, cap } = trTake(state, rec);
    const cause = `et:${weapon}`;
    const chains = [];
    const used = new Set();
    const want = Math.min(spec.chains, 1 + Math.floor(hits.length / 3));
    while (chains.length < want) { // 서로 멀리 떨어진 적에서 시작한다
      let best = null;
      let bestD = -1;
      for (const hit of hits) {
        if (used.has(hit.enemy)) continue;
        let d = 1e9;
        for (const chain of chains) d = Math.min(d, dist2(hit.x, hit.y, chain.points[0].x, chain.points[0].y));
        if (hit.boss || hit.enemy.midboss) d = 2e9; // 큰 적을 때렸으면 거기부터
        if (d > bestD) {
          bestD = d;
          best = hit;
        }
      }
      if (!best) break;
      used.add(best.enemy);
      chains.push({ points: [{ x: Math.round(best.x), y: Math.round(best.y) }], targets: [], start: best });
    }
    const boss = tlBoss(state);
    let weight = 0;
    for (let j = 0; j < spec.jumps; j++) {
      for (const chain of chains) {
        const from = chain.points[chain.points.length - 1];
        if (boss && !used.has(boss) && dist2(boss.x, boss.y - 30, from.x, from.y) < spec.reach ** 2) {
          used.add(boss);
          chain.targets.push(boss);
          chain.points.push({ x: Math.round(boss.x), y: Math.round(boss.y - 30) });
          weight += TR_BIG;
          continue;
        }
        let next = null;
        let bestD = spec.reach ** 2;
        for (const enemy of state.grid.query(from.x, from.y, spec.reach, trNear)) {
          if (!tlLive(enemy) || used.has(enemy)) continue;
          const d = dist2(enemy.x, enemy.y, from.x, from.y);
          if (d < bestD) {
            bestD = d;
            next = enemy;
          }
        }
        if (!next) continue;
        used.add(next);
        chain.targets.push(next);
        chain.points.push({ x: Math.round(next.x), y: Math.round(next.y - tlLift(next)) });
        weight += trHeavy(next) ? TR_BIG : 1;
      }
    }
    if (!weight) { // 옆에 아무도 없다: 맞은 적에게 하늘에서 한 번 더 내리친다
      const { start, points } = chains[0];
      points.unshift({ x: points[0].x + 26, y: points[0].y - 230 });
      emit(state, 'elChain', { points });
      if (start.boss) damageBoss(state, Math.min(budget, cap), 'shot', cause);
      else if (!start.enemy.dead) damageEnemy(state, start.enemy, trHeavy(start.enemy) ? Math.min(budget, cap) : budget * 0.5, cause, 0, 0, 0);
      return;
    }
    const unit = budget / Math.min(weight, spec.most);
    for (const chain of chains) {
      if (!chain.targets.length) continue;
      emit(state, 'elChain', { points: chain.points });
      for (const target of chain.targets) {
        if (target === boss) damageBoss(state, Math.min(unit * TR_BIG, cap), 'shot', cause);
        else if (!damageEnemy(state, target, trHeavy(target) ? Math.min(unit * TR_BIG, cap) : unit, cause, 0, 0, 0)) trShock(state, target, spec);
      }
    }
  },
  // 화염: 몸에 불이 붙는다. 타다 쓰러지면 터진다
  flame(state, fx, weapon, hits, spec) {
    for (const hit of hits) {
      if (hit.boss) damageBoss(state, hit.amount * spec.boss, 'shot', `el:${weapon}`);
      else trIgnite(state, fx, hit.enemy, hit.amount, weapon, spec, 0);
    }
  },
  // 얼음: 닿자마자 통째로 언다
  frost(state, fx, weapon, hits, spec) {
    for (const hit of hits) {
      const { enemy } = hit;
      if (hit.boss || trHeavy(enemy)) trBossExtra(state, hit, hit.amount * spec.boss, `el:${weapon}`);
      if (hit.boss || enemy.dead) continue;
      enemy.chillUntil = state.t + spec.slowTime * trLast(state); // enemies.fieldSlow
      if (trCanFreeze(state, enemy, spec.gap)) traitFreeze(state, enemy, spec.freeze * (enemy.elite ? 0.5 : 1), spec.shatter, hit.amount * spec.shard, weapon);
    }
  },
  // 독: 맞을수록 깊이 밴다. 쓰러지면 독구름이 된다
  venom(state, fx, weapon, hits, spec) {
    for (const hit of hits) {
      if (hit.boss) {
        damageBoss(state, hit.amount * spec.boss, 'shot', `el:${weapon}`);
        continue;
      }
      const { enemy } = hit;
      if (hit.dead) {
        trCloud(state, fx, enemy.x, enemy.y, hit.amount * spec.cloud, weapon, spec);
        continue;
      }
      trPoison(state, fx, enemy, hit.amount * (trHeavy(enemy) ? spec.boss : 1), weapon, spec);
    }
  },
  // 바람: 멀리 날아가 부딪힌다
  gust(state, fx, weapon, hits, spec) {
    for (const hit of hits) {
      const { enemy } = hit;
      if (hit.boss || trHeavy(enemy)) trBossExtra(state, hit, hit.amount * spec.boss, `el:${weapon}`);
      if (hit.boss || enemy.dead || enemy.midboss) continue;
      let dx = enemy.x - state.player.x;
      let dy = enemy.y - state.player.y;
      const d = Math.hypot(dx, dy) || 1;
      dx /= d;
      dy /= d;
      if (enemy.hitX !== undefined && enemy.hitX * dx + enemy.hitY * dy > -0.2) { // 때린 쪽으로. 내 쪽으로는 날리지 않는다
        dx = enemy.hitX;
        dy = enemy.hitY;
      }
      trFling(state, fx, enemy, dx, dy, 1, hit.amount * spec.share, weapon, spec, 0);
    }
  },
  // 폭발: 맞은 자리가 잠시 뒤 터진다
  blast(state, fx, weapon, hits, spec) {
    const rec = trBank(fx, weapon, spec.share, hits);
    for (const hit of hits) {
      if (hit.boss || hit.enemy.dead) continue;
      hit.enemy.fuseAt = state.t;
      hit.enemy.fuseEnd = state.t + spec.delay;
    }
    if (state.t < rec.at + spec.every) return;
    const { budget, cap } = trTake(state, rec);
    const r = spec.r * trArea(state);
    const spots = [];
    const want = Math.min(spec.spots, 1 + Math.floor(hits.length / 4));
    for (const hit of [...hits].sort((a, b) => (b.boss || b.enemy.midboss ? 1 : 0) - (a.boss || a.enemy.midboss ? 1 : 0) || b.amount - a.amount)) {
      if (spots.length >= want) break;
      if (spots.every(spot => dist2(spot.x, spot.y, hit.x, hit.y) > (r * 1.25) ** 2)) spots.push(hit);
    }
    for (const spot of spots) trMark(state, fx, spot.x, spot.y, r, state.t + spec.delay, budget / spots.length, cap, weapon, 0);
  },
});

// ── 감전 ──
function trShock(state, enemy, spec) {
  if (enemy.dead) return;
  enemy.zapUntil = state.t + 0.32;
  if (enemy.midboss || enemy.shockOk > state.t) return; // 쉬지 않고 때리는 무기가 적을 영영 세워 두지 못하게
  enemy.shockOk = state.t + spec.rest;
  enemy.stun = Math.max(enemy.stun || 0, spec.stun * (enemy.elite || enemy.radius > 18 ? 0.4 : 1));
}

// ── 불 ── pool = 앞으로 탈 피해, heat = 쓰러질 때 터질 피해
function trIgnite(state, fx, enemy, amount, weapon, spec, gen) {
  if (!enemy.fire) {
    enemy.fire = { pool: 0, heat: 0, weapon, tick: 0, gen };
    fx.burning.push(enemy);
  }
  const { fire } = enemy;
  fire.pool += amount * (trHeavy(enemy) ? spec.boss : spec.dps);
  fire.heat += amount * spec.heat;
  fire.weapon = weapon;
  fire.gen = Math.min(fire.gen, gen);
  enemy.burnUntil = Math.max(enemy.burnUntil || 0, state.t + spec.time);
}
function stepBurning(state, fx, enemy, spec, dt) {
  const { fire } = enemy;
  if (enemy.dead) {
    if (fx.bursts.length < spec.queue) fx.bursts.push({ x: enemy.x, y: enemy.y, heat: fire.wide ? fire.heat : Math.min(fire.heat, enemy.maxHp * spec.full), r: fire.r, weapon: fire.weapon, gen: fire.gen });
    enemy.fire = null;
    return true;
  }
  fire.tick += dt;
  if (fire.tick >= 0.2) {
    const bite = fire.pool < enemy.maxHp * 0.01 ? fire.pool : fire.pool * Math.min(1, fire.tick * 0.9);
    fire.tick = 0;
    fire.pool -= bite;
    if (bite > 0) damageEnemy(state, enemy, bite, `el:${fire.weapon}`, 0, 0, 0);
    if (enemy.dead) return false; // 다음 틱에 터진다
  }
  if (state.t < enemy.burnUntil || fire.pool > enemy.maxHp * 0.01) return false;
  enemy.fire = null;
  return true;
}
// 한 틱에 둘까지만 터진다: 한꺼번에 쓰러져도 타닥타닥 이어서 터진다
function stepBursts(state, fx, spec) {
  for (let n = 0; n < 2 && fx.bursts.length; n++) {
    const burst = fx.bursts.shift();
    const r = burst.r || spec.r * trArea(state) * (burst.gen ? 0.86 : 1);
    emit(state, 'elBurst', { x: Math.round(burst.x), y: Math.round(burst.y), r, gen: burst.gen });
    trSpend(state, burst.x, burst.y, r, { unit: burst.heat, most: spec.most }, `et:${burst.weapon}`, (enemy, dead, unit) => {
      if (burst.gen < spec.depth) trIgnite(state, fx, enemy, unit * 0.7, burst.weapon, spec, burst.gen + 1);
    });
  }
}

// ── 얼음 ── 언 적이 세게 맞거나(damage.js가 crackAt을 적는다) 쓰러지면 깨진다
function stepFrozen(state, enemy, spec) {
  const over = state.t >= enemy.frozenUntil;
  const cracked = enemy.crackAt !== undefined && enemy.crackAt > enemy.iceAt + 0.12;
  if (!enemy.dead && !cracked) {
    if (!over) return false;
    enemy.shatter = 1;
    return true;
  }
  if (enemy.dead && over && !cracked) return true;
  const { ice, iceBy } = enemy;
  enemy.ice = 0;
  enemy.shatter = 1;
  if (!enemy.dead) {
    enemy.frozenUntil = state.t;
    enemy.stun = Math.min(enemy.stun || 0, 0.1);
  }
  const r = spec.r * trArea(state);
  emit(state, 'elShatter', { x: Math.round(enemy.x), y: Math.round(enemy.y), r, big: Boolean(enemy.elite) });
  if (!(ice > 0) || !iceBy) return true;
  let left = spec.shards;
  for (const other of state.grid.query(enemy.x, enemy.y, r + 30, trNear).slice()) {
    if (left <= 0) break;
    if (!tlLive(other) || other === enemy || dist2(other.x, other.y, enemy.x, enemy.y) > (r + other.radius) ** 2) continue;
    left--;
    if (!damageEnemy(state, other, ice, `et:${iceBy}`, 0, 0, 0) && trCanFreeze(state, other, spec.gap)) traitFreeze(state, other, spec.freeze * 0.7 * (other.elite ? 0.5 : 1), spec.shatter, ice * 0.5, iceBy);
  }
  return true;
}

// ── 독 ──
function trPoison(state, fx, enemy, amount, weapon, spec) {
  if (enemy.dead) return;
  if (!enemy.venom) {
    enemy.venom = { pool: 0, n: 0, weapon, until: 0, tick: 0 };
    fx.poisoned.push(enemy);
  }
  const { venom } = enemy;
  venom.n = Math.min(spec.max, venom.n + 1);
  venom.pool += amount * (spec.base + spec.per * venom.n); // 쌓일수록 더 깊이 밴다
  venom.until = state.t + spec.time;
  venom.weapon = weapon;
}
function stepPoison(state, fx, enemy, spec, dt) {
  const { venom } = enemy;
  if (!enemy.dead) {
    venom.tick += dt;
    if (venom.tick >= 0.25) {
      const bite = venom.pool < enemy.maxHp * 0.01 ? venom.pool : venom.pool * Math.min(1, venom.tick * 0.62);
      venom.tick = 0;
      venom.pool -= bite;
      if (bite > 0) damageEnemy(state, enemy, bite, `el:${venom.weapon}`, 0, 0, 0);
    }
  }
  if (enemy.dead) {
    if (!venom.done) trCloud(state, fx, enemy.x, enemy.y, venom.pool + enemy.maxHp * spec.rot, venom.weapon, spec);
    enemy.venom = null;
    return true;
  }
  if (venom.pool <= 0.01 || (state.t > venom.until && venom.pool < enemy.maxHp * 0.02)) {
    enemy.venom = null;
    return true;
  }
  return false;
}
// 독구름: 가까이서 또 쓰러지면 새로 생기지 않고 그 구름이 커진다
function trCloud(state, fx, x, y, power, weapon, spec) {
  const base = spec.r * trArea(state);
  for (const cloud of fx.clouds) {
    if (dist2(cloud.x, cloud.y, x, y) > (cloud.r * 0.9) ** 2) continue;
    cloud.pool += power;
    cloud.until = state.t + spec.life * trLast(state);
    cloud.r = Math.min(base * spec.grow, cloud.r + base * 0.07);
    cloud.x += (x - cloud.x) * 0.14;
    cloud.y += (y - cloud.y) * 0.14;
    return;
  }
  if (fx.clouds.length >= spec.clouds) fx.clouds.shift();
  fx.clouds.push({ id: ++fx.seq, x, y, r: base, at: state.t, until: state.t + spec.life * trLast(state), tick: 0.15, pool: power, weapon });
  emit(state, 'elCloud', { x: Math.round(x), y: Math.round(y), r: base });
}
function stepCloud(state, fx, cloud, spec, dt) {
  if (state.t >= cloud.until) return true;
  cloud.tick -= dt;
  if (cloud.tick > 0) return false;
  cloud.tick += 0.3;
  const share = Math.min(1, 0.3 / Math.max(0.3, (cloud.until - state.t) * 0.6));
  const bite = cloud.pool * share;
  cloud.pool -= bite;
  trSpend(state, cloud.x, cloud.y, cloud.r, { budget: bite, cap: bite, most: spec.most }, `el:${cloud.weapon}`, (enemy, dead) => {
    if (dead) trCloud(state, fx, enemy.x, enemy.y, enemy.maxHp * spec.rot, cloud.weapon, spec);
    else {
      enemy.coilUntil = state.t + 0.5; // enemies.fieldSlow
      enemy.sickUntil = state.t + 0.4;
    }
  });
  return false;
}

// ── 바람 ── 날아가는 몹: 적의 자리는 enemies.js가 kvx · kvy로 옮긴다. 여기서는 부딪히는 것만 본다
function trFling(state, fx, enemy, dx, dy, k, amount, weapon, spec, gen) {
  const light = enemy.elite || enemy.radius > 18 ? 0.35 : 1;
  const push = spec.push * k * light;
  if (Math.hypot(enemy.kvx, enemy.kvy) > push * 0.9 && enemy.flungAt !== undefined && state.t - enemy.flungAt < 0.25) return;
  enemy.kvx = dx * push;
  enemy.kvy = dy * push;
  enemy.flungAt = state.t;
  enemy.stun = Math.max(enemy.stun || 0, spec.daze * light);
  tlToss(state, enemy, spec.toss * k, 0.44);
  const item = fx.flung.find(it => it.enemy === enemy);
  if (item) Object.assign(item, { left: spec.crash, amount, weapon, gen, hits: new Set() });
  else if (fx.flung.length < spec.max) fx.flung.push({ enemy, left: spec.crash, amount, weapon, gen, hits: new Set() });
}
function stepFlung(state, fx, item, spec) {
  const { enemy } = item;
  const v = Math.hypot(enemy.kvx, enemy.kvy);
  if (enemy.dead || item.left <= 0 || v < spec.push * 0.22) return true;
  for (const other of state.grid.query(enemy.x, enemy.y, enemy.radius + 40, trNear).slice()) {
    if (other === enemy || !tlLive(other) || item.hits.has(other.id)) continue;
    const reach = (enemy.radius + other.radius) * 0.95;
    if (dist2(other.x, other.y - tlLift(other), enemy.x, enemy.y) > reach * reach) continue;
    item.hits.add(other.id);
    item.left--;
    const dx = enemy.kvx / v;
    const dy = enemy.kvy / v;
    emit(state, 'elCrash', { x: Math.round((enemy.x + other.x) / 2), y: Math.round((enemy.y + other.y) / 2) });
    const dead = damageEnemy(state, other, item.amount, `et:${item.weapon}`, dx, dy, 0);
    if (!dead && !other.midboss && item.gen < spec.depth) trFling(state, fx, other, dx, dy, 0.72, item.amount * 0.6, item.weapon, spec, item.gen + 1);
    enemy.kvx *= 0.8;
    enemy.kvy *= 0.8;
    if (item.left <= 0) break;
  }
  if (!enemy.dead && item.hits.size) damageEnemy(state, enemy, item.amount * spec.self * item.hits.size, `et:${item.weapon}`, 0, 0, 0);
  if (item.hits.size) item.hits.clear();
  return enemy.dead || item.left <= 0;
}

// ── 폭발 ──
function trMark(state, fx, x, y, r, hitAt, budget, cap, weapon, gen) {
  if (fx.marks.length >= 18) return;
  fx.marks.push({ x: Math.round(x), y: Math.round(y), r, at: state.t, hitAt, budget, cap, weapon, gen });
}
function stepMark(state, fx, mark, spec) {
  if (state.t < mark.hitAt) return false;
  emit(state, 'elBoom', { x: mark.x, y: mark.y, r: mark.r, gen: mark.gen });
  let more = 2; // 이 폭발에 쓰러진 적 가운데 둘까지 이어서 터진다
  trSpend(state, mark.x, mark.y, mark.r, mark.gen ? { unit: mark.budget, most: spec.most } : { budget: mark.budget, cap: mark.cap, most: spec.most }, `et:${mark.weapon}`, (enemy, dead, unit) => {
    if (dead) {
      if (mark.gen < spec.depth && more > 0) {
        more--;
        trMark(state, fx, enemy.x, enemy.y, spec.r * trArea(state) * 0.72, state.t + 0.1 + more * 0.06, Math.min(unit, enemy.maxHp) * spec.next, 0, mark.weapon, mark.gen + 1); // budget = 저마다 받는 피해
      }
      return;
    }
    const dx = enemy.x - mark.x;
    const dy = enemy.y - mark.y;
    const d = Math.hypot(dx, dy) || 1;
    if (enemy.midboss) return;
    const k = enemy.elite || enemy.radius > 18 ? 0.4 : 1;
    enemy.kvx = (dx / d) * spec.push * k;
    enemy.kvy = (dy / d) * spec.push * k;
  });
  return true;
}

export function updateTraits(state, fx, dt) {
  if (state.phase !== 'playing') return;
  if (fx.burning.length) trEach(fx.burning, enemy => stepBurning(state, fx, enemy, ELEMENT_SPEC.flame.fuse, dt));
  if (fx.bursts.length) stepBursts(state, fx, ELEMENT_SPEC.flame.fuse);
  if (fx.frozen.length) trEach(fx.frozen, enemy => stepFrozen(state, enemy, ELEMENT_SPEC.frost.fuse));
  if (fx.poisoned.length) trEach(fx.poisoned, enemy => stepPoison(state, fx, enemy, ELEMENT_SPEC.venom.fuse, dt));
  if (fx.clouds.length) trEach(fx.clouds, cloud => stepCloud(state, fx, cloud, ELEMENT_SPEC.venom.fuse, dt));
  if (fx.flung.length) trEach(fx.flung, item => stepFlung(state, fx, item, ELEMENT_SPEC.gust.fuse));
  if (fx.marks.length) trEach(fx.marks, mark => stepMark(state, fx, mark, ELEMENT_SPEC.blast.fuse));
}
