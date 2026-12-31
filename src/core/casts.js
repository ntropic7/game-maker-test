// v0.31 판에 잠깐 나타났다 사라지는 큰 공격(거인의 손 · 고래 · 소독차 · 혜성 …)을 한 목록(state.tools.casts)에서 다룬다.
// 진화한 무기(evoTools.js)와 캐릭터 무기(charTools.js)가 같이 쓴다. 그림(render/castFx.js)은 이 목록을 읽기만 한다.
// 하나 = { id, kind, weapon, t0, x, y, … }. 종류마다 매 틱 움직이는 함수가 있고, true를 돌려주면 목록에서 빠진다.
// 사건: castStart { kind, x, y }(나타남) · castHit { kind, weapon, x, y, r, hits, a, power }(때림: 섬광 · 소리 · 화면 밀림이 여기서 나온다)
import { emit } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { forgeMore } from './items.js';
import { fusedEl } from './kit.js';
import { dist2, wrapAngle } from './math.js';
import { TL_TAU, tlBig, tlBoss, tlCrowd, tlLift, tlLive, tlPace, tlPush, tlStun, tlToss } from './toolBase.js';

const castNear = [];

export function castAdd(state, tools, item) {
  item.id = ++tools.seq;
  if (item.t0 === undefined) item.t0 = state.t;
  tools.casts.push(item);
  return item;
}
export function castStart(state, kind, x, y, extra = null) {
  emit(state, 'castStart', { kind, x: Math.round(x), y: Math.round(y), ...extra });
}
export function castHit(state, item, x, y, r, hits, extra = null) {
  emit(state, 'castHit', { kind: item.kind, weapon: item.weapon, x: Math.round(x), y: Math.round(y), r, hits, ...extra });
}

// 큰 한 방은 차례로 떨어뜨린다: 진화한 무기 넷이 같은 순간에 때리면 무엇이 때렸는지 보이지 않는다(오너 테스트 #10 "이펙트가 너무 정신없어")
export function castTurn(state, tools, gap = 0.17) {
  if (state.t < tools.beatAt) return false;
  tools.beatAt = state.t + gap;
  return true;
}
// 쿨타임이 찼나. 찼으면 fx.cd는 0에 머문다(과녁을 찾은 뒤 castFire로 다시 채운다)
export function castReady(state, fx, dt) {
  fx.cd = Math.max(0, fx.cd - dt);
  return fx.cd <= 0 && state.phase === 'playing';
}
// 대장간 ★3을 단 진화 무기는 세 번에 한 번 연달아 나간다(바탕 무기는 개수가 하나 는다)
const CAST_AGAIN = 0.42;
export function castFire(state, fx, every, id = null) {
  fx.cd = every * tlPace(state, id);
  if (!id || !fusedEl(state, id) || !forgeMore(state, id)) return;
  fx.beat = ((fx.beat || 0) + 1) % 4;
  if (fx.beat === 3) fx.cd = Math.min(fx.cd, CAST_AGAIN);
}

// 떼 한 곳(first)에서 시작해 n곳까지 고른다: 각성한 무기는 한 번에 여러 곳을 때린다. 떼가 하나뿐이면 그 둘레에 흩는다
export function castSpots(state, first, n, look, r) {
  const spots = [first];
  const { player } = state;
  while (spots.length < n) {
    const next = tlCrowd(state, player.x, player.y, look * 1.1, r, spots);
    if (next) spots.push(next);
    else {
      const a = state.rng.range(0, TL_TAU);
      spots.push({ x: first.x + Math.cos(a) * r * 0.9, y: first.y + Math.sin(a) * r * 0.75 });
    }
  }
  return spots;
}

// 납작한 원(rx × ry) 안 모두에게. push = 바깥으로, squeeze = 가운데로, stun · toss = 멈춤 · 띄움, light = 떨어뜨리는 빛의 배수, boss = 보스에게 주는 배수
export function castArea(state, x, y, rx, ry, damage, id, { push = 0, squeeze = 0, stun = 0, toss = 0, tossFor = 0.42, light = 1, boss: bossMul = 1, share = 0 } = {}) {
  let hits = 0;
  for (const enemy of state.grid.query(x, y, Math.max(rx, ry) + 60, castNear)) {
    if (!tlLive(enemy)) continue;
    const dx = enemy.x - x;
    const dy = enemy.y - tlLift(enemy) - y;
    const pad = enemy.radius * 0.6;
    if ((dx / (rx + pad)) ** 2 + (dy / (ry + pad)) ** 2 > 1) continue;
    hits++;
    const d = Math.hypot(dx, dy) || 1;
    if (light > 1) enemy.lightMul = light;
    if (damageEnemy(state, enemy, share && enemy.midboss ? enemy.maxHp * share : tlBig(enemy) ? damage * bossMul : damage, id, dx / d, dy / d, 0)) continue;
    if (light > 1) enemy.lightMul = 1;
    if (squeeze) tlPush(enemy, -dx / d, -dy / d, squeeze * Math.min(1, d / 60));
    else if (push) tlPush(enemy, dx / d, dy / d, push);
    if (toss) tlToss(state, enemy, toss, tossFor);
    if (stun) tlStun(enemy, stun);
  }
  const boss = tlBoss(state);
  if (boss && ((boss.x - x) / (rx + boss.radius)) ** 2 + ((boss.y - 30 - y) / (ry + boss.radius)) ** 2 <= 1) {
    damageBoss(state, share ? boss.maxHp * share : damage * bossMul, 'shot', id);
    hits++;
  }
  return hits;
}

// 한 줄(x, y에서 a쪽으로 len, 반폭 half)에 걸린 모두에게. 맞은 적은 줄 옆으로 밀려난다. 반환: 맞힌 수
// aim = 겨눈 적(이 적만 온 피해를 받고, 줄에 걸린 나머지는 rest배)
export function castLine(state, x, y, a, len, half, damage, id, { push = 0, stun = 0, toss = 0, boss: bossMul = 1, aim = null, rest = 1 } = {}) {
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  let hits = 0;
  for (const enemy of state.grid.query(x + (cos * len) / 2, y + (sin * len) / 2, len / 2 + half + 60, castNear)) {
    if (!tlLive(enemy)) continue;
    const dx = enemy.x - x;
    const dy = enemy.y - tlLift(enemy) - y;
    const along = dx * cos + dy * sin;
    const side = dy * cos - dx * sin;
    if (along < -enemy.radius || along > len + enemy.radius || Math.abs(side) > half + enemy.radius * 0.7) continue;
    hits++;
    const s = side < 0 ? -1 : 1;
    const hx = cos * 0.7 - sin * 0.7 * s;
    const hy = sin * 0.7 + cos * 0.7 * s;
    if (damageEnemy(state, enemy, (tlBig(enemy) ? damage * bossMul : damage) * (aim && enemy !== aim ? rest : 1), id, hx, hy, 0)) continue;
    if (push) tlPush(enemy, hx, hy, push);
    if (toss) tlToss(state, enemy, toss, 0.42);
    if (stun) tlStun(enemy, stun);
  }
  const boss = tlBoss(state);
  if (boss) {
    const along = (boss.x - x) * cos + (boss.y - 30 - y) * sin;
    const side = (boss.y - 30 - y) * cos - (boss.x - x) * sin;
    if (along > -boss.radius && along < len + boss.radius && Math.abs(side) < half + boss.radius) {
      damageBoss(state, damage * bossMul, 'shot', id);
      hits++;
    }
  }
  return hits;
}
// 부채꼴(반지름 r, a에서 양옆으로 half). 휘두르는 쪽(spin 1 · -1)으로 쓸려 나간다
export function castSector(state, x, y, r, a, half, damage, id, { push = 0, stun = 0, spin = 0, boss: bossMul = 1 } = {}) {
  let hits = 0;
  const inside = (dx, dy, pad) => {
    const d = Math.hypot(dx, dy) || 1;
    return d < r + pad * 0.6 && (d < pad + 16 || Math.abs(wrapAngle(Math.atan2(dy, dx) - a)) < half + Math.min(1, pad / d));
  };
  for (const enemy of state.grid.query(x, y, r + 60, castNear)) {
    if (!tlLive(enemy)) continue;
    const dx = enemy.x - x;
    const dy = enemy.y - tlLift(enemy) - y;
    if (!inside(dx, dy, enemy.radius)) continue;
    hits++;
    const d = Math.hypot(dx, dy) || 1;
    const hx = dx / d - (dy / d) * 0.55 * spin;
    const hy = dy / d + (dx / d) * 0.55 * spin;
    if (damageEnemy(state, enemy, tlBig(enemy) ? damage * bossMul : damage, id, hx, hy, 0)) continue;
    if (push) tlPush(enemy, hx, hy, push);
    if (stun) tlStun(enemy, stun);
  }
  const boss = tlBoss(state);
  if (boss && inside(boss.x - x, boss.y - 30 - y, boss.radius)) {
    damageBoss(state, damage * bossMul, 'shot', id);
    hits++;
  }
  return hits;
}

// 바닥에 남아 틱마다 해치는 자리(안개 · 불길 · 장판). slow = 느려지게('deep'이면 절반으로)
export function castPatch(state, item, dt, cause, tick, slow = false) {
  item.cd -= dt;
  if (item.cd <= 0) {
    item.cd += tick * tlPace(state, item.weapon);
    for (const enemy of state.grid.query(item.x, item.y, item.r + 40, castNear)) {
      if (!tlLive(enemy) || dist2(enemy.x, enemy.y, item.x, item.y) > (item.r + enemy.radius * 0.5) ** 2) continue;
      if (slow) enemy.coilUntil = state.t + tick + 0.25;
      if (slow === 'deep') enemy.emberUntil = state.t + tick + 0.1;
      damageEnemy(state, enemy, tlBig(enemy) ? item.damage * (item.big || 1) : item.damage, cause, 0, 0, 0);
    }
    const boss = tlBoss(state);
    if (boss && dist2(boss.x, boss.y - 20, item.x, item.y) < (item.r + boss.radius) ** 2) damageBoss(state, item.damage * (item.big || 1), 'shot', cause);
  }
  return state.t >= item.until;
}
