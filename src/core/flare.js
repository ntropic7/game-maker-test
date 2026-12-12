// v0.26 등대 불길(설계 docs/design/afterlight-v026-story-flare.md §3): "밤 벌레는 불빛에 몰려들고, 불빛에 탄다".
// 충전된 등대에 사람을 데려오면(lighthouse.burst) 폭발 반경 바깥의 나방이 등대 불로 날아들어 탄다.
// 꺼진 등롱을 밝히면(pickups.lightLanternPost) 둘레 나방이 잠깐 등롱으로 날아들어 탄다.
// 나방 하나의 비행은 moth.flare = { x, y, until, burnR, cause }. 매 틱 enemies.updateMoth가 flareStep을 먼저 부른다.
// 사건: flare { x, y, r, inner, count, source }(끌기 시작) · flareEnd { source, burned }(마지막 나방이 타거나 풀린 뒤)
// 이 파일은 enemies.js를 읽지 않는다(묶음 도구는 순환 import를 막는다). 밤 세기 배율은 부르는 쪽이 넘긴다.
import { FLARE } from './config.js';
import { dist2 } from './math.js';
import { emit } from './run.js';
import { killEnemy } from './damage.js';
import { sideOf } from './terrain.js';

const pulled = [];

// (x, y)를 중심으로 한 원(inner~outer) 안의 나방을 불꽃 자리(tx, ty, 기본은 중심)로 끈다. 반환값: 끌린 나방 수.
// source: 'bank'(등대) | 'lantern'(등롱). 우두머리 나방 · 연습 무리 · 이미 끌리는 나방은 빼고,
// 나루(지형 있는 밤)는 불과 같은 기슭의 나방만 끈다(강 위를 날지 않게).
export function startFlare(state, x, y, inner, outer, { source = 'bank', time = FLARE.maxTime, burnR = FLARE.burnR, cause = 'flare', tx = x, ty = y } = {}) {
  const in2 = inner * inner;
  const out2 = outer * outer;
  const side = state.terrain ? sideOf(state, y) : null;
  const run = { id: (state.flareSeq = (state.flareSeq || 0) + 1), source, x: tx, y: ty, until: state.t + time, burned: 0, count: 0 };
  for (const enemy of state.grid.query(x, y, outer + 24, pulled)) {
    if (enemy.dead || enemy.kind !== 'moth' || enemy.elite || enemy.practice || enemy.flare) continue;
    const d2 = dist2(enemy.x, enemy.y, x, y);
    if (d2 < in2 || d2 > out2) continue;
    if (side !== null && sideOf(state, enemy.y) !== side) continue;
    enemy.flare = { run: run.id, x: tx, y: ty, until: run.until, burnR, cause };
    // 다른 길(물결 띠 · 막 쉼표 물러남 · 장날 고리 · 허수아비)보다 불이 먼저다
    enemy.streamUntil = 0;
    enemy.retreatUntil = 0;
    enemy.goal = null;
    enemy.kvx = 0;
    enemy.kvy = 0;
    enemy.stun = 0;
    run.count += 1;
  }
  pulled.length = 0;
  const count = run.count;
  (state.flares || (state.flares = [])).push(run);
  emit(state, 'flare', { x, y, tx, ty, r: outer, inner, count, source });
  return count;
}

// 나방 한 틱. 불에 끌리는 중이면 true(다른 움직임은 건너뛴다).
export function flareStep(state, moth, dt) {
  const flare = moth.flare;
  if (!flare) return false;
  if (state.t >= flare.until) {
    moth.flare = null;
    return false;
  }
  const dx = flare.x - moth.x;
  const dy = flare.y - moth.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d <= flare.burnR) {
    burnMoth(state, moth, flare);
    return true;
  }
  const step = Math.min(d, FLARE.speed * dt);
  moth.x += (dx / d) * step;
  moth.y += (dy / d) * step;
  moth.facing = dx > 0 ? 1 : -1;
  if (d - step <= flare.burnR) burnMoth(state, moth, flare);
  return true;
}

function burnMoth(state, moth, flare) {
  moth.flare = null;
  if (moth.dead) return;
  killEnemy(state, moth, flare.cause);
  const run = state.flares && state.flares.find(item => item.id === flare.run);
  if (run) run.burned += 1;
}

// 매 틱(sim): 끝난 끌기를 정리하고 flareEnd를 낸다(UI가 "+N 처치"를 더한다).
export function updateFlares(state) {
  const runs = state.flares;
  if (!runs || !runs.length) return;
  for (let i = runs.length - 1; i >= 0; i--) {
    const run = runs[i];
    if (state.t < run.until && run.burned < run.count) continue;
    runs.splice(i, 1);
    if (run.source === 'bank') state.stats.flareKills = (state.stats.flareKills || 0) + run.burned;
    emit(state, 'flareEnd', { x: run.x, y: run.y, source: run.source, burned: run.burned, count: run.count });
  }
}

// 등대 폭발 피해에 곱하는 밤 세기. 적 체력이 밤 진행표(hpCurve)를 따라 늘어난 만큼 폭발도 따라간다.
// hpScale은 부르는 쪽(lighthouse.burst)이 enemies.hpCurveScale(state, 'moth')로 넘긴다.
export function flareDamageScale(hpScale) {
  return FLARE.nightScale ? Math.max(1, hpScale || 1) : 1;
}

// 끌기 반경(등대): 폭발 반경 + pullExtra, 최대 pullMax. 금빛 귀환이면 goldPull.
export function flarePullRadius(burstR, gold = false) {
  return gold ? Math.max(FLARE.goldPull, burstR) : Math.min(FLARE.pullMax, burstR + FLARE.pullExtra);
}
