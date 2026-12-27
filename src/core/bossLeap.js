// v0.27 보스 내려찍기(설계 docs/design/afterlight-v027-embers.md §3): 세 막 보스가 체력 절반 아래(2단계)에서 함께 쓰는 큰 동작 하나.
// leapCrouch 웅크림 → leapAir 뛰어올라 그림자가 피오를 따라온다 → leapDrop 자리가 굳고 빨간 원(예고) → 쿵 → recover 숨 고르기.
// 뜬 동안(airborne)은 아무것도 맞지 않고 몸에 닿아도 아프지 않다. 내려찍는 원은 위험 장판(addHazard 'leap')이라
// 예고 · 판정 · 봇의 회피가 다른 빨간 원과 같은 길이다. 큰 몸이 하늘에서 떨어지는 그림은 render/bossArt.js baLeapPose.
// 사건: bossLeap { x, y, kind, id, dur } 웅크림 · bossLeapUp { x, y, kind, id } 뛰어오름 · bossSlam { x, y, r, kind, id } 쿵
import { LEAP } from './config.js';
import { clamp, dist2 } from './math.js';
import { emit } from './run.js';
import { addHazard } from './enemies.js';
import { addWeb } from './webs.js';
import { bmHops } from './bossMoves.js';

const LEAP_STATES = Object.freeze(['leapCrouch', 'leapAir', 'leapDrop']);
export const isLeaping = b => Boolean(b) && LEAP_STATES.includes(b.state);
const leapKind = b => (b.kind === 'boss' ? b.type : b.kind);

function leapSet(b, next, time) {
  b.state = next;
  b.timer = time;
  b.timerMax = time;
}

// 2단계 동안 대기 시간이 준다(성난 보스는 pace만큼 빠르게)
export function leapWait(b, dt, pace = 1) {
  if (b.phase2) b.leapCd = (b.leapCd ?? LEAP.first) - dt * pace;
}

// 걷기 상태에서 부른다: 차례가 됐고 피오가 가까우면 웅크린다(true)
export function leapStart(state, b) {
  if (!b.phase2 || (b.leapCd ?? LEAP.first) > 0 || state.phase !== 'playing') return false;
  if (dist2(b.x, b.y, state.player.x, state.player.y) > LEAP.range ** 2) return false;
  b.leapCd = LEAP.every;
  leapSet(b, 'leapCrouch', LEAP.crouch);
  emit(state, 'bossLeap', { x: b.x, y: b.y, id: b.id, kind: leapKind(b), dur: LEAP.crouch });
  return true;
}

// v0.33 천장에서 덮치기(왕거미 4단계 특기 BOSS_SPECIAL.pounce): 같은 동작을 작고 빠르게 hops번 잇는다. 내려앉은 자리에 거미줄이 남는다
// under(왕집게 BOSS_SPECIAL.burrow) = 하늘이 아니라 갯벌 속으로 숨어 발밑에서 솟는다
export function pounceStart(state, b, spec) {
  b.leap = { ...spec, left: bmHops(b, spec) - 1 };
  leapSet(b, 'leapCrouch', spec.crouch);
  emit(state, 'bossLeap', { x: b.x, y: b.y, id: b.id, kind: leapKind(b), dur: spec.crouch, under: Boolean(spec.under) });
}

// 뛰는 동안의 한 틱(뛰는 중이 아니면 false). hold(b)는 자리를 싸움터 안으로 되돌리는 함수(장수풍뎅이의 무대)
export function leapStep(state, b, dt, hold = null) {
  if (!isLeaping(b)) {
    b.airborne = false; // 뜬 사이에 다른 상태로 바뀌었으면 땅으로(허공에 갇혀 안 맞는 보스가 남지 않게)
    return false;
  }
  b.timer -= dt;
  const { player, world } = state;
  const spec = b.leap || LEAP;
  if (b.state === 'leapCrouch') {
    if (b.timer <= 0) {
      leapSet(b, 'leapAir', spec.air);
      b.airborne = true;
      emit(state, 'bossLeapUp', { x: b.x, y: b.y, id: b.id, kind: leapKind(b), under: Boolean(spec.under) });
    }
  } else if (b.state === 'leapAir') {
    if (spec.air - b.timer > spec.rise) {
      const dx = player.x - b.x;
      const dy = player.y - b.y;
      const d = Math.hypot(dx, dy) || 1;
      const step = Math.min(d, spec.track * dt);
      b.x = clamp(b.x + (dx / d) * step, b.radius, world.width - b.radius);
      b.y = clamp(b.y + (dy / d) * step, b.radius, world.height - b.radius);
      if (hold) hold(b);
    }
    if (b.timer <= 0) {
      leapSet(b, 'leapDrop', spec.drop);
      addHazard(state, spec.under ? 'burrow' : b.leap ? 'pounce' : 'leap', b.x, b.y, spec.r, spec.drop, { special: b.leap ? b.id : null });
    }
  } else if (b.timer <= 0) {
    b.airborne = false;
    b.leapAt = state.t;
    emit(state, 'bossSlam', { x: b.x, y: b.y, r: spec.r, id: b.id, kind: leapKind(b), under: Boolean(spec.under) });
    if (b.leap) {
      if (spec.web) addWeb(state, b.x, b.y, spec.web, spec.webLife);
      if (spec.left > 0 && state.phase === 'playing') {
        b.leap.left -= 1;
        leapSet(b, 'leapCrouch', spec.again);
        return true;
      }
      b.leap = null;
      b.steady = false;
    }
    leapSet(b, 'recover', LEAP.recover);
  }
  return true;
}
