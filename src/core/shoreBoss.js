// v0.33 갯마을의 중간 보스 둘: 왕집게(1막) · 왕문어(2막). 설계 docs/design/afterlight-v033-road-and-bosses.md §5
// 왕거미처럼 적 목록 안의 특별한 적(enemy.midboss)이다. 등장 · 기절 상한 · 몸통 접촉 · 2단계 문턱 · 처치 보상은 midboss.js가 맡고 여기서는 패턴만 한다.
//   왕집게  나를 가운데 두고 옆걸음으로 돈다. 큰 집게로 내려치고(치고 나면 집게가 박힌다), 옆으로 길게 달려갔다가 되돌아온다
//   왕문어  땅속으로 뻗은 다리가 내 둘레에서 솟아 나를 겨눠 쓰러지고, 몸에서 다리를 부채꼴로 내려친다
// 단계마다 다른 특기는 shoreSpecial.js(모래 속으로만 여기서 시작한다: 내려찍기와 같은 길 bossLeap.js).
// 상태(enemy.state): 왕집게 'clawUp' 집게를 든다 · 'stuck' 박혔다 · 'dashAim' · 'dash' · 왕문어 'rise' 다리가 솟는다 · 'fan' 내려친다 · 둘 다 'enter' · 'walk' · 'recover'
// 사건: crabClaw { x, y, tx, ty, dur, id } · crabDash { x, y, id } · octoRise { x, y, spots, dur, id } · octoFan { x, y, aim, n, dur, id }
// 이 파일은 midboss.js를 import하지 않는다(midboss.js가 이 파일을 읽는다: 순환 금지).
import { ENRAGE, MIDBOSS, SHORE_BOSS } from './config.js';
import { clamp } from './math.js';
import { emit } from './run.js';
import { addHazard, fieldSlow } from './enemies.js';
import { addLane, bmAim, bmRunway, bmSet, laneShare, warnMove } from './bossMoves.js';
import { pounceStart } from './bossLeap.js';
import { bossSeen, bossStride, specialTry } from './bossSpecial.js';

const SB_TAU = Math.PI * 2;
const sbPace = mb => (mb.enraged ? 1 / ENRAGE.pace : 1);
const sbStride = (state, mb) => bossStride(state, mb, mb.speed) * Math.max(MIDBOSS.fieldSlowMin, fieldSlow(mb, state.t));

// ───────────────────────── 왕집게 ─────────────────────────
export const crabFields = () => ({ slamCd: SHORE_BOSS.kingCrab.slamFirst, dashCd: SHORE_BOSS.kingCrab.dashFirst, side: 1, turnAt: 0, slams: 0, armX: 0, armY: 0, aim: Math.PI / 2, lane: null });

export function crabStep(state, mb, dt) {
  const spec = SHORE_BOSS.kingCrab;
  if (mb.state !== 'enter') {
    mb.slamCd -= dt * sbPace(mb);
    mb.dashCd -= dt * sbPace(mb);
  }
  mb.timer -= dt;
  switch (mb.state) {
    case 'walk':
      mb.timer = 0;
      crabWalk(state, mb, dt, spec);
      break;
    case 'clawUp':
      if (mb.timer > 0) break;
      mb.slams -= 1;
      if (mb.slams > 0 && state.phase === 'playing') raiseClaw(state, mb, spec, spec.slamAgain);
      else bmSet(mb, 'stuck', spec.stuck);
      break;
    case 'dashAim':
      if (state.t < mb.lane.go) break;
      bmSet(mb, 'dash', spec.dashRun);
      emit(state, 'crabDash', { x: mb.x, y: mb.y, id: mb.id });
      break;
    case 'dash': {
      const { lane } = mb;
      const at = laneShare(lane, clamp((state.t - lane.go) / lane.run, 0, 1)) * lane.len;
      mb.x = lane.x + lane.dx * at;
      mb.y = lane.y + lane.dy * at;
      if (state.t < lane.end) break;
      mb.lane = null;
      bmSet(mb, 'recover', spec.recover);
      break;
    }
    default: // 내려앉기 · 박힌 집게 빼기 · 숨 고르기
      if (mb.timer <= 0) bmSet(mb, 'walk', 0);
  }
}

function crabWalk(state, mb, dt, spec) {
  const { player, world } = state;
  const dx = player.x - mb.x;
  const dy = player.y - mb.y;
  const d = Math.hypot(dx, dy) || 1;
  mb.facing = dx > 0 ? 1 : -1;
  if (state.phase === 'playing') {
    if (specialTry(state, mb, { burrow: move => { pounceStart(state, mb, move); return true; } })) return;
    if (mb.dashCd <= 0 && d < spec.dashRange) {
      mb.dashCd = spec.dashEvery;
      const a = bmAim(mb, player);
      const len = Math.min(spec.dashLen, bmRunway(mb.x, mb.y, Math.cos(a), Math.sin(a), world, mb.radius));
      mb.lane = addLane(state, mb.id, 'crabDash', mb.x, mb.y, a, len, spec.dashHalf, spec.dashWarn, spec.dashRun, { back: true });
      mb.aim = a;
      bmSet(mb, 'dashAim', spec.dashWarn);
      warnMove(state, 'crabDash', mb.x, mb.y, spec.dashWarn);
      return;
    }
    if (mb.slamCd <= 0 && d < spec.slamReach + 50) {
      mb.slamCd = spec.slamEvery;
      mb.slams = mb.phase2 ? 2 : 1;
      raiseClaw(state, mb, spec, spec.slamWarn);
      return;
    }
  }
  // 옆걸음: 멀면 비스듬히 다가오고, 가까우면 나를 가운데 두고 돈다. 맵 끝에 닿으면 반대로
  if (state.t >= mb.turnAt || mb.x < mb.radius + 6 || mb.x > world.width - mb.radius - 6 || mb.y < mb.radius + 6 || mb.y > world.height - mb.radius - 6) {
    mb.side = -mb.side;
    mb.turnAt = state.t + state.rng.range(spec.turnEvery[0], spec.turnEvery[1]);
  }
  const near = clamp((d - spec.keep) / 130, -0.5, 1);
  const around = spec.circle * (1 - 0.6 * Math.abs(near)) * mb.side;
  const step = sbStride(state, mb) * dt;
  mb.x = clamp(mb.x + ((dx / d) * near - (dy / d) * around) * step, mb.radius, world.width - mb.radius);
  mb.y = clamp(mb.y + ((dy / d) * near + (dx / d) * around) * step, mb.radius, world.height - mb.radius);
}

// 집게를 든다: 자리는 드는 순간 굳는다(그 뒤로는 따라오지 않는다)
function raiseClaw(state, mb, spec, warn) {
  const { player } = state;
  const a = bmAim(mb, player);
  const d = Math.min(spec.slamReach, Math.hypot(player.x - mb.x, player.y - mb.y));
  mb.aim = a;
  mb.armX = mb.x + Math.cos(a) * d;
  mb.armY = mb.y + Math.sin(a) * d;
  bmSet(mb, 'clawUp', warn);
  addHazard(state, 'clawSlam', mb.armX, mb.armY, spec.slamR, warn, { special: mb.id });
  emit(state, 'crabClaw', { x: mb.x, y: mb.y, tx: mb.armX, ty: mb.armY, dur: warn, id: mb.id });
}

export function crabInterrupt(state, mb) {
  mb.lane = null;
  mb.slams = 0;
}

// ───────────────────────── 왕문어 ─────────────────────────
// arms = 땅에서 솟은 다리 [{ x, y, up(솟는 시각), a(쓰러질 각), slap(내려치는 시각), end }]: 그림이 읽는다
export const octoFields = () => ({ riseCd: SHORE_BOSS.kingOcto.riseFirst, fanCd: SHORE_BOSS.kingOcto.fanFirst, arms: [], slapAt: 0, fans: 0, aim: Math.PI / 2, sea: true });

export function octoPhase2(state, mb) {
  mb.riseCd = Math.min(mb.riseCd, 1.2);
}

export function octoStep(state, mb, dt) {
  const spec = SHORE_BOSS.kingOcto;
  if (mb.state !== 'enter') {
    mb.riseCd -= dt * sbPace(mb);
    mb.fanCd -= dt * sbPace(mb);
  }
  mb.timer -= dt;
  if (mb.arms.length && state.t >= mb.arms[0].end) mb.arms.length = 0;
  switch (mb.state) {
    case 'walk':
      mb.timer = 0;
      octoWalk(state, mb, dt, spec);
      break;
    case 'rise':
      // 솟은 다리가 그 순간의 내 쪽으로 쓰러진다
      if (mb.slapAt && state.t >= mb.slapAt) {
        mb.slapAt = 0;
        for (const arm of mb.arms) {
          arm.a = bmAim(arm, state.player);
          arm.slap = state.t + spec.slapWarn;
          addLane(state, mb.id, 'armSlap', arm.x, arm.y, arm.a, spec.slapLen, spec.slapHalf, spec.slapWarn);
        }
        warnMove(state, 'armSlap', state.player.x, state.player.y, spec.slapWarn);
      }
      if (mb.timer <= 0) bmSet(mb, 'recover', spec.recover);
      break;
    case 'fan':
      if (mb.timer > 0) break;
      if (mb.fans > 0 && state.phase === 'playing') castFan(state, mb, spec, spec.fanAgain);
      else bmSet(mb, 'recover', spec.recover);
      break;
    default:
      if (mb.timer <= 0) bmSet(mb, 'walk', 0);
  }
}

function octoWalk(state, mb, dt, spec) {
  const { player, world, rng } = state;
  const dx = player.x - mb.x;
  const dy = player.y - mb.y;
  const d = Math.hypot(dx, dy) || 1;
  mb.facing = dx > 0 ? 1 : -1;
  if (state.phase === 'playing') {
    if (specialTry(state, mb)) return;
    const seen = bossSeen(state, mb); // 서서 하는 공격이라 화면에 보일 때만
    if (seen && mb.fanCd <= 0) {
      mb.fanCd = spec.fanEvery;
      mb.fans = mb.phase2 ? 2 : 1;
      castFan(state, mb, spec, spec.fanWarn);
      return;
    }
    if (seen && mb.riseCd <= 0) {
      mb.riseCd = spec.riseEvery;
      const count = mb.phase2 ? spec.riseCount2 : spec.riseCount;
      const turn = rng.range(0, SB_TAU);
      const up = state.t + spec.riseWarn;
      mb.arms.length = 0;
      mb.slapAt = up + spec.slapAfter;
      for (let i = 0; i < count; i++) {
        const a = turn + (i / (count - 1)) * SB_TAU;
        const r = i ? rng.range(spec.riseNear[0], spec.riseNear[1]) : 0; // 하나는 발밑, 나머지는 둘레
        const arm = { x: clamp(player.x + Math.cos(a) * r, 40, world.width - 40), y: clamp(player.y + Math.sin(a) * r, 60, world.height - 40), up, a: 0, slap: 0, end: mb.slapAt + spec.slapWarn + 0.6 };
        mb.arms.push(arm);
        addHazard(state, 'armRise', arm.x, arm.y, spec.riseR, spec.riseWarn, { special: mb.id, quiet: true });
      }
      bmSet(mb, 'rise', spec.riseWarn + spec.slapAfter + spec.slapWarn + 0.3);
      warnMove(state, 'armRise', player.x, player.y, spec.riseWarn);
      emit(state, 'octoRise', { x: mb.x, y: mb.y, spots: mb.arms, dur: spec.riseWarn, id: mb.id });
      return;
    }
  }
  if (d > spec.keep) {
    const step = Math.min(d - spec.keep, sbStride(state, mb) * (mb.wet ? 1.4 : 1) * dt);
    mb.x += (dx / d) * step;
    mb.y += (dy / d) * step;
  }
}

// 다리를 부채꼴로 내려친다. 두 번째는 앞의 틈을 메운다
function castFan(state, mb, spec, warn) {
  const second = mb.phase2 && mb.fans === 1;
  const n = spec.fanArms + (second ? 1 : 0);
  if (!second) mb.aim = bmAim(mb, state.player);
  mb.fans -= 1;
  for (let i = 0; i < n; i++) addLane(state, mb.id, 'armFan', mb.x, mb.y, mb.aim + (i - (n - 1) / 2) * spec.fanSpread, spec.fanLen, spec.fanHalf, warn);
  bmSet(mb, 'fan', warn);
  warnMove(state, 'armFan', mb.x, mb.y, warn);
  emit(state, 'octoFan', { x: mb.x, y: mb.y, aim: mb.aim, n, dur: warn, id: mb.id });
}

export function octoInterrupt(state, mb) {
  mb.arms.length = 0;
  mb.slapAt = 0;
  mb.fans = 0;
}
