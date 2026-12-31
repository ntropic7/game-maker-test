// v0.19 새벽 등대 지키기: 등대 불빛(체력). 빛갉이가 갉으면 줄고, 주민을 맡기거나 수리하면 찬다. 0이면 밤이 진다.
// 설계: docs/design/afterlight-v019-stage1.md §6. 상태는 state.lighthouse.hp / maxHp.
import { BEACON } from './config.js';
import { emit } from './run.js';
import { voyShellHp } from './voyageHull.js';
import { SHIP_GEAR } from './voyageTable.js';

// 튼튼한 등대 단계별 최대치 더하기·초당 회복. v0.21 공통 훈련 beacon(state.meta.beacon, meta.applyMeta)도 더한다.
export function beaconMax(state) {
  const sturdy = state.cards?.owned?.sturdy || 0;
  return (state.voyage ? voyShellHp(state) : BEACON.hp) + (sturdy ? BEACON.sturdyHp[Math.min(BEACON.sturdyHp.length, sturdy) - 1] : 0) + (state.meta?.beacon || 0);
}

// cap = 이번 틱에 같은 까닭(cause)으로 깎일 수 있는 합계의 한도(갉는 벌레가 몇 마리든)
export function damageLighthouse(state, amount, cause = 'gnaw', cap = Infinity) {
  const lighthouse = state.lighthouse;
  if (state.voyage && state.voyage.parts.plates) amount *= 1 - SHIP_GEAR.plates.guard; // 갯마을: 거북에 두른 방패판
  if (cap < Infinity) {
    if (lighthouse.capAt !== state.t) { lighthouse.capAt = state.t; lighthouse.capSum = 0; }
    amount = Math.min(amount, cap - lighthouse.capSum);
    lighthouse.capSum += Math.max(0, amount);
  }
  if (!(amount > 0) || state.phase !== 'playing' || lighthouse.hp <= 0) return;
  lighthouse.hp = Math.max(0, lighthouse.hp - amount);
  state.stats.beaconLost = (state.stats.beaconLost || 0) + amount;
  const by = state.stats.beaconBy ||= {}; // 까닭마다 깎인 몫(재는 틀 · 판 기록)
  by[cause] = (by[cause] || 0) + amount;
  // 갉을 때마다 내지 않고 0.5초에 한 번까지(연출·소리 과부하 방지)
  if (state.t - (lighthouse.hitAt ?? -9) >= BEACON.hitEventGap || lighthouse.hp <= 0) {
    lighthouse.hitAt = state.t;
    emit(state, 'lighthouseHit', { x: lighthouse.x, y: lighthouse.y, hp: Math.ceil(lighthouse.hp), maxHp: lighthouse.maxHp, cause });
  }
  if (!lighthouse.lowWarned && lighthouse.hp <= lighthouse.maxHp * BEACON.lowAt) {
    lighthouse.lowWarned = true;
    emit(state, 'lighthouseLow', { x: lighthouse.x, y: lighthouse.y, hp: Math.ceil(lighthouse.hp), maxHp: lighthouse.maxHp });
  }
  if (lighthouse.hp <= 0) {
    state.phase = 'fallen';
    state.result = 'fallen';
    state.endTimer = 0;
    state.stats.deathCause = 'lighthouse';
    emit(state, 'lighthouseOut', { x: lighthouse.x, y: lighthouse.y, cause });
    emit(state, 'fallen', { x: state.player.x, y: state.player.y, cause: 'lighthouse' });
  }
}

export function repairLighthouse(state, amount, source = 'bank') {
  const lighthouse = state.lighthouse;
  if (!(amount > 0) || lighthouse.hp >= lighthouse.maxHp) return 0;
  const before = lighthouse.hp;
  lighthouse.hp = Math.min(lighthouse.maxHp, lighthouse.hp + amount);
  // 다시 40% 위로 오르면 다음에 또 경고한다
  if (lighthouse.hp > lighthouse.maxHp * BEACON.lowAt) lighthouse.lowWarned = false;
  const gained = lighthouse.hp - before;
  if (gained >= 1 || source !== 'regen') emit(state, 'lighthouseRepair', { x: lighthouse.x, y: lighthouse.y, amount: Math.round(gained * 10) / 10, hp: Math.ceil(lighthouse.hp), maxHp: lighthouse.maxHp, source });
  return gained;
}

// 매 틱: 최대치 갱신(튼튼한 등대), 자연 회복
export function updateBeacon(state, dt) {
  const lighthouse = state.lighthouse;
  const max = beaconMax(state);
  if (max !== lighthouse.maxHp) {
    // 최대치가 늘면 늘어난 만큼 바로 채운다
    if (max > lighthouse.maxHp) lighthouse.hp += max - lighthouse.maxHp;
    lighthouse.maxHp = max;
    lighthouse.hp = Math.min(lighthouse.hp, max);
  }
  const sturdy = state.cards?.owned?.sturdy || 0;
  if (sturdy && state.phase === 'playing' && lighthouse.hp < lighthouse.maxHp && lighthouse.hp > 0) {
    const regen = BEACON.sturdyRegen[Math.min(BEACON.sturdyRegen.length, sturdy) - 1] * dt;
    lighthouse.hp = Math.min(lighthouse.maxHp, lighthouse.hp + regen);
    if (lighthouse.hp > lighthouse.maxHp * BEACON.lowAt) lighthouse.lowWarned = false;
  }
}

// HUD 요약
export function beaconSnapshot(state) {
  const lighthouse = state.lighthouse;
  return {
    hp: Math.ceil(lighthouse.hp),
    maxHp: lighthouse.maxHp,
    low: lighthouse.hp <= lighthouse.maxHp * BEACON.lowAt,
    gnawers: state.enemies.reduce((sum, enemy) => sum + (!enemy.dead && ((enemy.kind === 'gnawer' && enemy.state === 'gnaw') || enemy.grip !== undefined || enemy.phase === 'knock') ? 1 : 0), 0), // grip · knock = 거북에 붙은 바다의 적
  };
}
