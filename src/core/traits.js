// v0.33 속성의 특기: 진화한 무기가 때린 자리에 every초마다 큰 것 하나를 남긴다(수치 kit.js ELEMENT_SPEC[…].trait, 그림 render/traitFx.js).
//   번개 = 둘레의 다른 적에게 벼락 · 화염 = 불바다 · 얼음 = 길을 막는 얼음 기둥 · 독 = 떼를 쫓는 독구름 · 바람 = 적을 끌고 달리는 회오리 · 폭발 = 두 번째 큰 폭발
// 오너 메모 #12: "무기 진화시 속성에 따라 색칠? 이런 것만 바뀌는 것 같아. 기능적으로라도 조금 바꿔 주고"
// 세기는 무기가 준 피해로 정한다: 무기가 준 피해 × share를 모아 두었다가(pool) 한 번에 쓴다. 느리고 센 무기도, 빠르고 약한 무기도 같은 몫을 얻는다.
// 몫은 닿은 적이 나눠 맞는다(most마리까지. 큰 적은 네 몫). 특기가 준 피해('el:무기' = 조금씩, 'et:무기' = 한 방)는 다시 몫이 되지 않는다(damage.noteHit).
// 큰 적이 한 번에 받는 몫에는 위가 있다(cap = 그 무기가 큰 적에게 직접 준 피해 × share + 한 방): 넓게 치는 무기(범종)가 떼에게 준 피해까지 보스 하나에 몰리면 보스가 녹는다.
// 상태(그림은 읽기만): state.elems { traits{ 무기: { pool, at } } · bolts[] · fires[] · spikes[] · clouds[] · gusts[] · quakes[] }
// 사건: traitBolt { x, y, r } · traitFire { x, y, r } · traitSpikes { x, y, r } · traitShatter { x, y, r } · traitCloud { x, y, r } · traitGust { x, y, r } · traitQuake { x, y, r }(예고) · traitBoom { x, y, r }(터짐)
import { ELEMENT_SPEC } from './kit.js';
import { clamp, dist2 } from './math.js';
import { emit } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { gearMult } from './items.js';
import { TL_TAU, tlBig, tlBoss, tlCrowd, tlLift, tlLive, tlPush } from './toolBase.js';

const TR_BIG = 4; // 보스 · 대장이 받는 몫
const TR_TICKS = new Set(['flame', 'venom', 'gust']); // 조금씩 계속 들어가는 특기(번쩍이지 않고 숫자도 작다)
const trNear = [];
const trList = [];

export const setupTraits = () => ({ traits: {}, bolts: [], fires: [], spikes: [], clouds: [], gusts: [], quakes: [] });

const trHeavy = enemy => tlBig(enemy) || Boolean(enemy.elite);
// item의 몫(budget) 가운데 k만큼을 원 안의 적이 나눠 맞는다. 반환: 맞은 수
function trSpend(state, item, x, y, r, k, each = null) {
  const { cause, spec: { most } } = item;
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
  const unit = (item.budget * k) / Math.min(weight, most);
  const heavy = Math.min(unit * TR_BIG, item.cap * k);
  const hits = trList.slice();
  for (const enemy of hits) if (!damageEnemy(state, enemy, trHeavy(enemy) ? heavy : unit, cause, 0, 0, 0) && each) each(enemy);
  if (onBoss) damageBoss(state, heavy, 'shot', cause);
  return hits.length + (onBoss ? 1 : 0);
}

// 얼린다: 언 적은 더 아프다(damage.js shatter). elements.js도 쓴다
export function traitFreeze(state, enemy, time, shatter) {
  enemy.chill = 0;
  enemy.froze = state.t;
  const freeze = time * gearMult(state, 'duration');
  enemy.stun = Math.max(enemy.stun || 0, freeze);
  enemy.frozenUntil = Math.max(enemy.frozenUntil || 0, state.t + freeze);
  enemy.shatter = Math.max(enemy.shatter || 1, shatter);
  emit(state, 'elFreeze', { x: Math.round(enemy.x), y: Math.round(enemy.y) });
}

// 이번 틱에 이 무기가 맞힌 것(hits)으로 몫을 모은다. 때가 되면 특기를 부른다. 자리 = 맞은 적들의 한가운데에 가장 가까운 적(보스가 맞았으면 보스)
export function feedTrait(state, fx, weapon, el, hits) {
  const spec = ELEMENT_SPEC[el].trait;
  const rec = fx.traits[weapon] || (fx.traits[weapon] = { pool: 0, at: -9, heavy: 0, peak: 0 });
  let cx = 0;
  let cy = 0;
  let big = null;
  for (const hit of hits) {
    rec.pool += hit.amount * spec.share;
    if (hit.boss || trHeavy(hit.enemy)) rec.heavy += hit.amount * spec.share;
    if (hit.amount > rec.peak) rec.peak = hit.amount;
    cx += hit.x / hits.length;
    cy += hit.y / hits.length;
    if (hit.boss || hit.enemy.midboss) big = hit;
  }
  if (state.phase !== 'playing' || state.t < rec.at + spec.every) return;
  let spot = big;
  let best = Infinity;
  if (!spot) {
    for (const hit of hits) {
      const d2 = dist2(hit.x, hit.y, cx, cy);
      if (d2 < best) {
        best = d2;
        spot = hit;
      }
    }
  }
  const give = { budget: rec.pool, cap: rec.heavy + rec.peak, cause: `${TR_TICKS.has(el) ? 'el' : 'et'}:${weapon}`, big: Boolean(big) };
  rec.pool = 0;
  rec.heavy = 0;
  rec.peak = 0;
  rec.at = state.t;
  TR_CAST[el](state, fx, Math.round(spot.x), Math.round(spot.y), give, spec);
}

const trArea = state => Math.sqrt(gearMult(state, 'area'));
const trPush = (list, item, max) => {
  if (list.length >= max) list.shift();
  list.push(item);
};
const TR_CAST = Object.freeze({
  thunder(state, fx, x, y, give, spec) {
    const spots = give.big ? [{ x, y }] : []; // 큰 적을 때렸으면 그 적부터
    while (spots.length < spec.bolts) {
      const spot = tlCrowd(state, x, y, spec.range, spec.r, [{ x, y }, ...spots]);
      if (!spot) break;
      spots.push(spot);
    }
    if (!spots.length) spots.push({ x, y }); // 둘레에 아무도 없으면 때린 적에게 한 번 더
    spots.forEach((spot, i) => fx.bolts.push({ x: Math.round(spot.x), y: Math.round(spot.y), at: state.t + 0.04 + i * spec.gap, r: spec.r * trArea(state), ...give, budget: give.budget / spots.length, cap: (give.cap * 1.5) / spots.length, spec }));
  },
  flame(state, fx, x, y, give, spec) {
    const life = spec.life * gearMult(state, 'duration');
    const r = spec.r * trArea(state);
    trPush(fx.fires, { id: ++fx.seq, x, y, r, at: state.t, until: state.t + life, tick: 0.12, ...give, spec }, spec.max);
    emit(state, 'traitFire', { x, y, r });
  },
  frost(state, fx, x, y, give, spec) {
    const turn = state.rng.range(0, TL_TAU);
    const area = trArea(state);
    for (let i = 0; i < spec.spikes; i++) {
      const a = turn + (i / spec.spikes) * TL_TAU;
      trPush(fx.spikes, { id: ++fx.seq, x: x + Math.cos(a) * spec.ring * area, y: y + Math.sin(a) * spec.ring * area * 0.86, r: spec.r * area, at: state.t + i * 0.025, until: state.t + spec.life * gearMult(state, 'duration') + i * 0.05, up: false, ...give, budget: give.budget / spec.spikes, cap: (give.cap * 1.5) / spec.spikes, spec }, spec.max);
    }
    emit(state, 'traitSpikes', { x, y, r: (spec.ring + spec.r) * area });
  },
  venom(state, fx, x, y, give, spec) {
    const r = spec.r * trArea(state);
    trPush(fx.clouds, { id: ++fx.seq, x, y, r, at: state.t, until: state.t + spec.life * gearMult(state, 'duration'), tick: 0.2, pickAt: 0, tx: x, ty: y, ...give, spec }, spec.max);
    emit(state, 'traitCloud', { x, y, r });
  },
  gust(state, fx, x, y, give, spec) {
    const r = spec.r * trArea(state);
    trPush(fx.gusts, { id: ++fx.seq, x, y, r, at: state.t, until: state.t + spec.life, tick: 0.1, pickAt: 0, tx: x, ty: y, ...give, spec }, spec.max);
    emit(state, 'traitGust', { x, y, r });
  },
  blast(state, fx, x, y, give, spec) {
    const r = spec.r * gearMult(state, 'area');
    fx.quakes.push({ x, y, r, at: state.t, hitAt: state.t + spec.delay, ...give, spec });
    emit(state, 'traitQuake', { x, y, r, dur: spec.delay });
  },
});

// 다음 떼 쪽으로 옮겨 간다(독구름 · 회오리)
function trChase(state, item, dt) {
  const { spec } = item;
  if (state.t >= item.pickAt) {
    item.pickAt = state.t + 0.45;
    const spot = tlCrowd(state, item.x, item.y, spec.look, item.r * 0.8);
    if (spot) {
      item.tx = spot.x;
      item.ty = spot.y;
    }
  }
  const dx = item.tx - item.x;
  const dy = item.ty - item.y;
  const d = Math.hypot(dx, dy) || 1;
  const go = Math.min(d, spec.speed * dt);
  item.x += (dx / d) * go;
  item.y += (dy / d) * go;
}

function trEach(list, step) {
  let write = 0;
  const count = list.length;
  for (let i = 0; i < count; i++) if (!step(list[i])) list[write++] = list[i];
  for (let i = count; i < list.length; i++) list[write++] = list[i];
  list.length = write;
}

export function updateTraits(state, fx, dt) {
  if (state.phase !== 'playing') return;
  if (fx.bolts.length) {
    trEach(fx.bolts, bolt => {
      if (state.t < bolt.at) return false;
      emit(state, 'traitBolt', { x: bolt.x, y: bolt.y, r: bolt.r });
      trSpend(state, bolt, bolt.x, bolt.y, bolt.r, 1);
      return true;
    });
  }
  if (fx.fires.length) {
    trEach(fx.fires, fire => {
      if (state.t >= fire.until) return true;
      fire.tick -= dt;
      if (fire.tick > 0) return false;
      fire.tick += fire.spec.tick;
      trSpend(state, fire, fire.x, fire.y, fire.r, fire.spec.tick / fire.spec.life, enemy => { enemy.burnUntil = Math.max(enemy.burnUntil || 0, state.t + 0.5); });
      return false;
    });
  }
  if (fx.spikes.length) trEach(fx.spikes, spike => stepSpike(state, spike, dt));
  if (fx.clouds.length) {
    trEach(fx.clouds, cloud => {
      if (state.t >= cloud.until) return true;
      trChase(state, cloud, dt);
      cloud.tick -= dt;
      if (cloud.tick > 0) return false;
      cloud.tick += cloud.spec.tick;
      trSpend(state, cloud, cloud.x, cloud.y, cloud.r, cloud.spec.tick / cloud.spec.life, enemy => { enemy.coilUntil = state.t + 0.5; });
      return false;
    });
  }
  if (fx.gusts.length) trEach(fx.gusts, gust => stepGust(state, gust, dt));
  if (fx.quakes.length) {
    trEach(fx.quakes, quake => {
      if (state.t < quake.hitAt) return false;
      emit(state, 'traitBoom', { x: quake.x, y: quake.y, r: quake.r });
      trSpend(state, quake, quake.x, quake.y, quake.r, 1, enemy => {
        const dx = enemy.x - quake.x;
        const dy = enemy.y - quake.y;
        const d = Math.hypot(dx, dy) || 1;
        tlPush(enemy, dx / d, dy / d, quake.spec.push);
      });
      return true;
    });
  }
}

// 얼음 기둥: 솟는 순간 둘레를 얼리고, 서 있는 동안 적을 밀어내 길을 막고, 깨지면서 한 번 더 친다
function stepSpike(state, spike, dt) {
  const { spec } = spike;
  if (state.t < spike.at) return false;
  if (!spike.up) {
    spike.up = true;
    trSpend(state, spike, spike.x, spike.y, spike.r + 12, spec.land, enemy => {
      enemy.chillUntil = Math.max(enemy.chillUntil || 0, state.t + 1.6);
      if (!enemy.midboss && !(enemy.froze !== undefined && state.t - enemy.froze < ELEMENT_SPEC.frost.fuse.gap)) traitFreeze(state, enemy, spec.freeze * (enemy.elite ? 0.5 : 1), spec.shatter);
    });
  }
  if (state.t >= spike.until) {
    emit(state, 'traitShatter', { x: Math.round(spike.x), y: Math.round(spike.y), r: spike.r });
    trSpend(state, spike, spike.x, spike.y, spike.r + 26, 1 - spec.land);
    return true;
  }
  for (const enemy of state.grid.query(spike.x, spike.y, spike.r + 40, trNear)) {
    if (!tlLive(enemy) || enemy.midboss) continue;
    const dx = enemy.x - spike.x;
    const dy = enemy.y - spike.y;
    const d = Math.hypot(dx, dy) || 1;
    const over = spike.r + enemy.radius * 0.5 - d;
    if (over <= 0) continue;
    const go = Math.min(over, 170 * dt);
    enemy.x += (dx / d) * go;
    enemy.y += (dy / d) * go;
  }
  return false;
}

// 회오리: 다음 떼까지 달리며 둘레의 적을 안으로 끌고 간다
function stepGust(state, gust, dt) {
  const { spec } = gust;
  if (state.t >= gust.until) return true;
  trChase(state, gust, dt);
  for (const enemy of state.grid.query(gust.x, gust.y, gust.r + 30, trNear)) {
    if (!tlLive(enemy) || enemy.midboss) continue;
    const dx = gust.x - enemy.x;
    const dy = gust.y - enemy.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > gust.r + enemy.radius * 0.4 || d < 12) continue;
    const k = spec.pull * (trHeavy(enemy) || enemy.radius > 18 ? 0.25 : 1) * dt * clamp(1.2 - d / gust.r, 0.35, 1);
    enemy.x += (dx / d) * Math.min(d - 8, k) - (dy / d) * k * 0.55;
    enemy.y += (dy / d) * Math.min(d - 8, k) + (dx / d) * k * 0.55;
  }
  gust.tick -= dt;
  if (gust.tick > 0) return false;
  gust.tick += spec.tick;
  trSpend(state, gust, gust.x, gust.y, gust.r * 0.8, spec.tick / spec.life);
  return false;
}
