// v0.33 갯마을의 마지막 보스 이무기(state.boss, type 'imugi'). 설계 docs/design/afterlight-v033-road-and-bosses.md §5
// 등장 · 경직 · 2단계 · 내려찍기 · 특기 · 쓰러짐은 boss.js가 장수풍뎅이와 같은 길로 하고, 여기서는 이무기의 움직임과 기본 공격 둘만 한다.
//   긴 몸으로 지나가기  물속(땅속)으로 잠긴다 → 붉은 띠 → 머리부터 꼬리까지 지나간다(반쯤 다치면 옆에서 한 번 더)
//   물대포             입을 벌리고 물덩이를 부채꼴로 뱉는다(반쯤 다치면 세 번)
// 지나가거나 에워싸는(shoreSpecial.js wrap) 동안에는 긴 몸 어디를 맞혀도 맞는다: boss.x, boss.y가 나와 가장 가까운 몸통이다(그림은 lane · ring으로 그린다)
// 상태(boss.state): 'walk' 똬리를 틀고 미끄러진다 · 'sink' 잠긴다 · 'passAim' 잠긴 채 띠를 보인다 · 'pass' · 'spit' · 'stun' 갯벌에 얹혔다 · 'recover'
// 사건: imugiSink { x, y } · imugiPass { x, y, a } · imugiSurface { x, y } · imugiSpitAim { x, y, a, dur } · imugiSpit { x, y, a, n }
import { IMUGI, SPINES } from './config.js';
import { clamp, distToSegment } from './math.js';
import { emit, newId } from './run.js';
import { dropFrom } from './line.js';
import { fieldSlow } from './enemies.js';
import { wetAt } from './tideField.js';
import { addLane, bmAim, bmSet, clearMoves, warnMove } from './bossMoves.js';
import { bossSeen, bossStride, specialDue, specialTry } from './bossSpecial.js';

export const imugiFields = () => ({ passCd: IMUGI.passFirst, spitCd: IMUGI.spitFirst, passes: 0, spits: 0, spitAim: 0, lane: null, sea: true });
// 잠겨 있는 동안(맞지 않는다)의 두 상태
export const imugiUnder = boss => boss.state === 'sink' || boss.state === 'passAim';

// hold = 자리를 싸움터 안으로 되돌리는 함수(boss.js arenaClamp)
export function imugiStep(state, boss, dt, pace, hold) {
  const { player } = state;
  boss.passCd -= dt * pace;
  boss.spitCd -= dt * pace;
  boss.timer -= dt;
  switch (boss.state) {
    case 'walk':
      boss.timer = 0;
      glide(state, boss, dt, pace, hold);
      break;
    case 'sink':
      if (boss.timer <= 0) aimPass(state, boss, IMUGI.passWarn);
      break;
    case 'passAim':
      if (state.t < boss.lane.go) break;
      boss.airborne = false;
      boss.hitLine = false;
      bmSet(boss, 'pass', boss.lane.end - state.t);
      emit(state, 'imugiPass', { x: boss.x, y: boss.y, a: boss.lane.a });
      break;
    case 'pass': {
      const { lane } = boss;
      const at = Math.min(lane.pos, lane.len);
      const tail = clamp(lane.pos - lane.tail, 0, at);
      const near = clamp((player.x - lane.x) * lane.dx + (player.y - lane.y) * lane.dy, tail, at);
      boss.x = lane.x + lane.dx * near;
      boss.y = lane.y + lane.dy * near;
      shoveMobs(state, lane, tail, at, dt);
      if (!boss.hitLine) {
        // 몸이 가로지른 자리부터 뒤에 선 사람을 놓친다
        const index = state.line.findIndex(villager => distToSegment(villager.x, villager.y, lane.x + lane.dx * tail, lane.y + lane.dy * tail, lane.x + lane.dx * at, lane.y + lane.dy * at) < lane.half);
        if (index >= 0) {
          boss.hitLine = true;
          dropFrom(state, index, 'charge');
        }
      }
      if (state.t < lane.end) break;
      boss.x = lane.x + lane.dx * lane.len;
      boss.y = lane.y + lane.dy * lane.len;
      boss.passes -= 1;
      if (boss.passes > 0 && state.phase === 'playing') {
        boss.airborne = true;
        aimPass(state, boss, IMUGI.passAgain);
      } else surface(state, boss, hold);
      break;
    }
    case 'spit':
      if (boss.timer > 0) break;
      spitFan(state, boss);
      boss.spits -= 1;
      if (boss.spits > 0 && state.phase === 'playing') {
        boss.spitAim = bmAim(boss, player);
        bmSet(boss, 'spit', IMUGI.spitGap);
      } else bmSet(boss, 'recover', IMUGI.recover);
      break;
    case 'stun':
      if (boss.lane) {
        clearMoves(state, 'boss');
        boss.lane = null;
      }
      if (boss.timer > 0) break;
      emit(state, 'bossRecover', { x: boss.x, y: boss.y });
      bmSet(boss, 'walk', 0);
      break;
    default:
      if (boss.timer > 0) break;
      if (boss.tired) strand(state, boss);
      else bmSet(boss, 'walk', 0);
  }
}

// 큰 몸이 지나가는 자리의 작은 몹은 옆으로 밀려난다
function shoveMobs(state, lane, from, to, dt) {
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.midboss) continue;
    const rx = enemy.x - lane.x;
    const ry = enemy.y - lane.y;
    const along = rx * lane.dx + ry * lane.dy;
    if (along < from - 20 || along > to + 40) continue;
    const off = ry * lane.dx - rx * lane.dy;
    const room = lane.half + enemy.radius * 0.7 - Math.abs(off);
    if (room <= 0) continue;
    const step = Math.min(room, 460 * dt) * (off < 0 ? -1 : 1);
    enemy.x -= lane.dy * step;
    enemy.y += lane.dx * step;
  }
}

function glide(state, boss, dt, pace, hold) {
  const { player } = state;
  const dx = player.x - boss.x;
  const dy = player.y - boss.y;
  const d = Math.hypot(dx, dy) || 1;
  boss.facing = dx > 0 ? 1 : -1;
  if (d > IMUGI.keep) {
    const deep = state.tide && state.tide.level > 0.5 ? IMUGI.swim : 1;
    const step = Math.min(d - IMUGI.keep, bossStride(state, boss, IMUGI.speed * deep) * Math.max(0.75, fieldSlow(boss, state.t)) * (boss.enraged ? 1.15 : 1) * dt);
    boss.x += (dx / d) * step;
    boss.y += (dy / d) * step;
  }
  hold(boss);
  if (state.phase !== 'playing') return;
  // 멀면 화면 밖이다: 특기나 물대포를 쓰지 않고, 먼저 몸으로 지나와 가까이 솟는다
  const far = d > IMUGI.far;
  if (!far && specialTry(state, boss)) return;
  // 특기 차례면 지나가기를 미룬다(그러지 않으면 특기 사이가 15초를 넘었다)
  if (boss.passCd <= (far ? IMUGI.passEvery - IMUGI.chase : 0) && (far || !specialDue(state, boss))) {
    boss.passCd = IMUGI.passEvery;
    boss.passes = boss.phase2 ? 2 : 1;
    boss.airborne = true;
    bmSet(boss, 'sink', IMUGI.sink);
    emit(state, 'imugiSink', { x: boss.x, y: boss.y });
    return;
  }
  if (boss.spitCd <= 0 && bossSeen(state, boss)) {
    boss.spitCd = IMUGI.spitEvery;
    boss.spits = boss.phase2 ? IMUGI.spitWaves2 : IMUGI.spitWaves;
    boss.spitAim = bmAim(boss, player);
    bmSet(boss, 'spit', IMUGI.spitWarn);
    emit(state, 'imugiSpitAim', { x: boss.x, y: boss.y, a: boss.spitAim, dur: IMUGI.spitWarn });
  }
}

// 다음에 지나갈 길: 늘 지금 내 자리를 지난다. 두 번째는 앞의 길과 엇갈린다
function aimPass(state, boss, warn) {
  const { player, rng } = state;
  const last = boss.lane;
  const a = last && boss.passes < 2 && boss.phase2 ? last.a + rng.sign() * rng.range(1.15, 1.75) : bmAim(boss, player) + rng.range(-0.35, 0.35);
  boss.lane = addLane(state, 'boss', 'imugiPass', player.x - Math.cos(a) * IMUGI.passFrom, player.y - Math.sin(a) * IMUGI.passFrom, a, IMUGI.passLen, IMUGI.half, warn, IMUGI.passRun, { tail: IMUGI.tail });
  boss.x = boss.lane.x;
  boss.y = boss.lane.y;
  bmSet(boss, 'passAim', warn);
  warnMove(state, 'imugiPass', player.x, player.y, warn);
}
// 지나간 쪽에서 나와 near만큼 떨어진 자리로 솟는다(끝까지 가 버리면 때릴 틈이 없다: 장수풍뎅이보다 싸움이 두 배 길었다).
// 마른 땅이면 얹혀서 힘이 빠지고(×3), 물속이면 그대로 헤엄친다
function surface(state, boss, hold) {
  const { player } = state;
  boss.lane = null;
  const dx = boss.x - player.x;
  const dy = boss.y - player.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d > IMUGI.near) {
    boss.x = player.x + (dx / d) * IMUGI.near;
    boss.y = player.y + (dy / d) * IMUGI.near;
  }
  boss.x = clamp(boss.x, boss.radius, state.world.width - boss.radius);
  boss.y = clamp(boss.y, boss.radius, state.world.height - boss.radius);
  hold(boss);
  emit(state, 'imugiSurface', { x: boss.x, y: boss.y });
  // 특기 차례면 솟자마자 쓴다(늘 내 가까이라 보인다). 지쳐서 얹히는 것은 특기가 끝난 뒤다.
  // 얹힌 뒤로 미루면 그사이 내가 멀어져 다시 지나가기만 했다(특기 사이 15~25초)
  bmSet(boss, 'walk', 0);
  if (specialTry(state, boss)) boss.tired = true;
  else strand(state, boss);
}

// 마른 땅이면 얹혀서 힘이 빠지고(세 배로 맞는다), 물속이면 숨만 고른다
function strand(state, boss) {
  boss.tired = false;
  if (wetAt(state, boss.x, boss.y)) {
    bmSet(boss, 'recover', IMUGI.recover);
    return;
  }
  bmSet(boss, 'stun', IMUGI.beach);
  state.stats.stunned += 1;
  emit(state, 'bossStun', { x: boss.x, y: boss.y, stoneX: boss.x, stoneY: boss.y, broken: false, by: 'beach' });
}

function spitFan(state, boss) {
  const odd = boss.spits % 2; // 겹쳐 쏠 때는 사이를 메운다
  const n = IMUGI.spitCount - (odd ? 0 : 1);
  for (let i = 0; i < n; i++) {
    const a = boss.spitAim + (i - (n - 1) / 2) * IMUGI.spitSpread;
    state.enemyShots.push({ id: newId(state), x: boss.x + Math.cos(a) * 46, y: boss.y - 30 + Math.sin(a) * 46, vx: Math.cos(a) * IMUGI.spitSpeed, vy: Math.sin(a) * IMUGI.spitSpeed, life: IMUGI.spitLife, r: IMUGI.spitR, kind: 'water', from: 'imugi' });
  }
  if (state.enemyShots.length > SPINES.cap) state.enemyShots.splice(0, state.enemyShots.length - SPINES.cap);
  emit(state, 'imugiSpit', { x: boss.x, y: boss.y, a: boss.spitAim, n });
}
