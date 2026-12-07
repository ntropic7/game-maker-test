// 피오 이동과 피격. 입력은 크기 0~1의 방향 벡터 하나뿐이다.
import { PLAYER, WEAVER } from './config.js';
import { gearMult } from './items.js';
import { clamp, damp } from './math.js';
import { emit, showRuleTip } from './run.js';
import { loseHeat, heatShield } from './heat.js';
import { threadShield } from './thread.js';

const PONTOON_SWAY_AFTER = 1.0; // 배다리 위에 가만히 서 있을 수 있는 시간(초). 1.5초면 기슭 대비 피격이 1/3 아래(F18)
import { settle } from './terrain.js';

export function updatePlayer(state, dt, input) {
  const player = state.player;
  const magnitude = Math.min(1, Math.hypot(input.x, input.y));
  // v0.17 다올(감고 다니는 캐릭터)은 조금 빠르다
  // v0.19 가벼운 신(장비 speed)이 더한다
  const speed = PLAYER.speed * (state.experiment === 'weaver' ? WEAVER.speedScale : 1) * gearMult(state, 'speed');
  const targetVx = magnitude > 0 ? (input.x / Math.max(magnitude, 1e-6)) * magnitude * speed : 0;
  const targetVy = magnitude > 0 ? (input.y / Math.max(magnitude, 1e-6)) * magnitude * speed : 0;
  // 빠르게 붙되 순간 정지·출발이 딱딱하지 않게 짧은 가감속을 준다. v0.19: 18 → 26, 반대로 돌 때 34(방향 전환이 굼뜨지 않게)
  const turning = player.vx * targetVx + player.vy * targetVy < 0;
  const sharp = turning ? 34 : 26;
  player.vx = damp(player.vx, targetVx, sharp, dt);
  player.vy = damp(player.vy, targetVy, sharp, dt);
  const px = player.x;
  const py = player.y;
  player.x = clamp(player.x + player.vx * dt, 20, state.world.width - 20);
  player.y = clamp(player.y + player.vy * dt, 30, state.world.height - 16);
  // 나루: 물에는 들어가지 못하고 기슭을 따라 미끄러진다(다리 위는 건넌다).
  if (state.terrain && settle(state, player, px, py)) {
    if (player.x === px) player.vx *= 0.3;
    if (player.y === py) player.vy *= 0.3;
  }
  if (state.terrain && player.y > state.terrain.top && player.y < state.terrain.bottom) {
    const crossing = state.terrain.crossings.find(item => player.x >= item.x && player.x <= item.x + item.w);
    if (crossing) {
      if (player.onCrossing !== crossing.id) {
        // 다리에 올라선 순간: 다리 선택 기록(오너 질문 q1 옆에서 읽는다, 검토 게이트 P0)
        player.onCrossing = crossing.id;
        state.stats.crossings[crossing.id] = (state.stats.crossings[crossing.id] || 0) + 1;
        if (!state.stats.firstCrossing) state.stats.firstCrossing = { id: crossing.id, t: Math.round(state.t) };
        if (!crossing.ground) showRuleTip(state, 'pontoonPeople', '배다리는 사람만 건너.', 2.6);
      }
      player.lastCrossing = crossing.id;
      player.lastCrossingAt = state.t;
      if (!crossing.ground) player.pontoonAt = state.t;
      // 배다리는 출렁여서 가만히 오래 서 있을 수 없다(적이 못 오르는 안전지대가 되지 않게, F18)
      if (!crossing.ground && Math.hypot(player.vx, player.vy) < 30) {
        player.pontoonStill = (player.pontoonStill || 0) + dt;
        if (player.pontoonStill > PONTOON_SWAY_AFTER) {
          player.pontoonStill = 0;
          const north = player.y < (crossing.y + crossing.h / 2);
          player.y = north ? crossing.y - 40 : crossing.y + crossing.h + 40;
          emit(state, 'pontoonSway', { x: player.x, y: player.y });
          showRuleTip(state, 'pontoonSway', '출렁인다, 오래 못 서!', 2.6, 'neoul');
        }
      } else {
        player.pontoonStill = 0;
      }
    }
  } else {
    player.pontoonStill = 0;
    player.onCrossing = null;
  }
  player.moving = Math.hypot(player.vx, player.vy) > 12;
  if (Math.abs(player.vx) > 8) player.facing = player.vx > 0 ? 1 : -1;
  player.inv = Math.max(0, player.inv - dt);
  player.hurt = Math.max(0, player.hurt - dt);
}

export function hurtPlayer(state, cause) {
  const player = state.player;
  if (player.inv > 0 || state.phase !== 'playing') return false;
  // 스침 불꽃: 열기 25 이상이면 하트 대신 열기가 흩어진다(방패)
  if (heatShield(state)) {
    player.inv = PLAYER.invulnerable;
    player.hurt = 0.25;
    repel(state);
    emit(state, 'heatShield', { x: player.x, y: player.y, cause });
    showRuleTip(state, 'heatShield', '불씨가 대신 맞았어!', 2.4);
    return true;
  }
  // 빛실 올가미: 실이 240 이상이면 하트 대신 실이 끊어진다(방패)
  if (threadShield(state)) {
    player.inv = PLAYER.invulnerable;
    player.hurt = 0.25;
    repel(state);
    emit(state, 'threadShield', { x: player.x, y: player.y, cause });
    showRuleTip(state, 'threadShield', '빛실이 대신 끊어졌어!', 2.4);
    return true;
  }
  // 잔칫상 목도리: 쓰러질 피격 1번을 대신 맞고 날아간다.
  if (player.hearts <= 1 && player.guard) {
    player.guard = false;
    player.inv = PLAYER.invulnerable;
    player.hurt = 0.35;
    emit(state, 'scarfSaved', { x: player.x, y: player.y, cause });
    repel(state);
    return true;
  }
  player.hearts -= 1;
  loseHeat(state); // 스침 불꽃: 맞으면 판돈(열기)을 잃는다
  player.inv = PLAYER.invulnerable;
  player.hurt = 0.35;
  state.stats.heartsLost += 1;
  emit(state, 'playerHit', { x: player.x, y: player.y, hearts: player.hearts, cause });
  repel(state);
  if (player.hearts <= 0) {
    state.phase = 'fallen';
    state.result = 'fallen';
    state.endTimer = 0;
    state.stats.deathCause = cause;
    emit(state, 'fallen', { x: player.x, y: player.y, cause });
  }
  return true;
}

// 맞은 순간 등불이 번쩍이며 가까운 적을 밀어내 숨 돌릴 틈을 만든다.
function repel(state) {
  const { player } = state;
  const r = PLAYER.hurtRepel;
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.kind === 'lump') continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > r || d < 0.001) continue;
    const push = (r - d + 30) * 6;
    enemy.kvx = (dx / d) * push;
    enemy.kvy = (dy / d) * push;
  }
  emit(state, 'hurtPulse', { x: player.x, y: player.y, r });
}

export function healPlayer(state, amount) {
  const player = state.player;
  const before = player.hearts;
  player.hearts = Math.min(player.maxHearts, player.hearts + amount);
  if (player.hearts > before) emit(state, 'heal', { x: player.x, y: player.y, hearts: player.hearts });
}
