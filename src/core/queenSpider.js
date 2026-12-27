// v0.21 중간 보스 2 왕거미(6:40, Core-R). 설계: docs/design/afterlight-v021-growth.md §3.2
// 왕밤송이처럼 적 목록 안의 특별한 적(kind 'queenSpider', enemy.midboss = true)이라 모든 무기·등대 폭발이 그대로 맞힌다.
// 등장·자리 고정(밀림 없음)·기절 상한·2단계 문턱·몸통 접촉·처치 보상은 midboss.js(왕밤송이와 같은 길)가 맡고, 여기서는 패턴만 한다.
// 패턴(예고 0.9초 이상): ① 거미줄 부채 fanAim → fan(덩이 5개, 떨어진 자리마다 거미줄 판)
//   ② 실 당기기 pullAim(예고선 1초) → pull(선 안의 피오를 왕거미 쪽으로 120 끈다) ③ 새끼 거미 6마리 summon(12초마다, 2단계 8초)
// 체력 50% 아래(2단계)는 거미줄 판이 커지고 소환이 잦아진다.
// 사건(왕밤송이 사건 이름 규칙 + kind): midbossFanAim {x, y, aim, targets, r, dur} · midbossFan {x, y, targets, r}
//   · midbossPullAim {x, y, tx, ty, dur, width} · midbossPull {x, y, tx, ty, hit} · midbossSummon {x, y, count, dur}
// 이 파일은 midboss.js를 import하지 않는다(midboss.js가 이 파일을 읽는다: 순환 금지).
import { MIDBOSS, PLAYER, ENRAGE, BOSS_SPECIAL, ENEMIES } from './config.js';
import { clamp, distToSegment } from './math.js';
import { emit } from './run.js';
import { spawnEnemy, fieldSlow } from './enemies.js';
import { addWeb } from './webs.js';
import { pounceStart } from './bossLeap.js';
import { bossSeen, bossStride, specialEnd, specialTry } from './bossSpecial.js';

const QUEEN_SPIDERLING_MAX = 14; // 살아 있는 새끼 거미가 이만큼이면 소환을 거른다(쌓여서 화면을 덮지 않게)

// 등장할 때 왕거미만의 칸(midboss.spawnMidboss가 overrides에 섞는다)
export function queenSpawnFields() {
  const spec = MIDBOSS.queenSpider;
  return { fanCd: spec.fanFirst, pullCd: spec.pullFirst, summonCd: spec.summonFirst, aim: 0, targets: [], tx: 0, ty: 0, pulling: null };
}

// 2단계에 들어선 순간(midboss.updateMidboss가 한 번 부른다): 곧 한 번 부르고, 그 뒤로 더 자주 부른다
export function queenPhase2(state, mb) {
  mb.summonCd = Math.min(mb.summonCd, 1.5);
}

// 기절로 패턴이 끊길 때(midboss.js): 끌던 실을 놓는다
export function queenInterrupt(state, mb) {
  mb.pulling = null;
  mb.laying = false;
}

function setQueenState(mb, next, time) {
  mb.state = next;
  mb.timer = time;
  mb.timerMax = time;
}

// 거미줄 판 반지름(2단계면 크다)
function queenWebR(mb) {
  const spec = MIDBOSS.queenSpider;
  return mb.phase2 ? spec.webR2 : spec.webR;
}

// 한 틱 패턴(기절이 아닐 때 midboss.updateMidboss가 부른다)
export function queenStep(state, mb, dt) {
  const spec = MIDBOSS.queenSpider;
  if (mb.state !== 'enter') {
    // v0.22 성난 보스: 패턴 대기 ×ENRAGE.pace(midboss.midbossPace)
    const pace = mb.enraged ? 1 / ENRAGE.pace : 1;
    mb.fanCd -= dt * pace;
    mb.pullCd -= dt * pace;
    mb.summonCd -= dt * pace;
  }
  mb.timer -= dt;
  switch (mb.state) {
    case 'enter':
      if (mb.timer <= 0) setQueenState(mb, 'walk', 0);
      break;
    case 'walk':
      mb.timer = 0; // 걷기는 시간 제한이 없다(거울 timer가 음수로 흐르지 않게)
      queenWalk(state, mb, dt);
      break;
    case 'fanAim':
      if (mb.timer <= 0) {
        setQueenState(mb, 'fan', spec.fanFlight);
        emit(state, 'midbossFan', { x: mb.x, y: mb.y, targets: mb.targets, r: queenWebR(mb), id: mb.id, kind: mb.kind });
      }
      break;
    case 'fan':
      // 덩이가 날아가 떨어지면 자리마다 거미줄 판
      if (mb.timer <= 0) {
        const r = queenWebR(mb);
        for (const spot of mb.targets) addWeb(state, spot.x, spot.y, r, spec.webLife);
        setQueenState(mb, 'recover', spec.recover);
      }
      break;
    case 'pullAim':
      if (mb.timer <= 0) queenPullFire(state, mb);
      break;
    case 'pull':
      queenPullDrag(state, mb, dt);
      if (mb.timer <= 0) {
        mb.pulling = null;
        setQueenState(mb, 'recover', spec.recover);
      }
      break;
    case 'summon':
      if (mb.timer <= 0) {
        if (mb.laying) {
          // 알 낳기(3단계 특기)
          mb.laying = false;
          layEggs(state, mb);
          specialEnd(mb);
        } else queenSummon(state, mb);
        setQueenState(mb, 'recover', spec.recover);
      }
      break;
    case 'recover':
    default:
      if (mb.timer <= 0) setQueenState(mb, 'walk', 0);
      break;
  }
}

// 걷기: 피오 쪽으로 다가가다(keep에서 멈춤) 준비된 패턴을 하나 고른다. 우선순위 실 당기기 > 소환 > 거미줄 부채.
function queenWalk(state, mb, dt) {
  const spec = MIDBOSS.queenSpider;
  const { player } = state;
  const dx = player.x - mb.x;
  const dy = player.y - mb.y;
  const d = Math.hypot(dx, dy) || 1;
  mb.facing = dx > 0 ? 1 : -1;
  if (state.phase === 'playing') {
    // v0.33 그 단계의 특기(bossSpecial.js)가 먼저. 알 낳기 · 천장에서 덮치기는 여기서 시작한다
    if (specialTry(state, mb, {
      eggs: () => {
        mb.laying = true;
        setQueenState(mb, 'summon', spec.summonTime);
        emit(state, 'midbossSummon', { x: mb.x, y: mb.y, count: BOSS_SPECIAL.eggs.count, dur: spec.summonTime, id: mb.id, kind: mb.kind });
        return true;
      },
      pounce: move => {
        pounceStart(state, mb, move);
        return true;
      },
    })) return;
    const seen = bossSeen(state, mb); // 셋 다 제자리에서 하는 공격이라 화면에 보일 때만(v0.33)
    if (seen && mb.pullCd <= 0) {
      mb.pullCd = spec.pullEvery;
      mb.aim = Math.atan2(dy, dx);
      mb.tx = mb.x + Math.cos(mb.aim) * spec.pullRange;
      mb.ty = mb.y + Math.sin(mb.aim) * spec.pullRange;
      setQueenState(mb, 'pullAim', spec.pullTelegraph);
      emit(state, 'midbossPullAim', { x: mb.x, y: mb.y, tx: mb.tx, ty: mb.ty, dur: spec.pullTelegraph, width: spec.pullWidth, id: mb.id, kind: mb.kind });
      return;
    }
    if (seen && mb.summonCd <= 0) {
      mb.summonCd = mb.phase2 ? spec.summonEvery2 : spec.summonEvery;
      setQueenState(mb, 'summon', spec.summonTime);
      emit(state, 'midbossSummon', { x: mb.x, y: mb.y, count: spec.summonCount, dur: spec.summonTime, id: mb.id, kind: mb.kind });
      return;
    }
    if (seen && mb.fanCd <= 0) {
      mb.fanCd = spec.fanEvery;
      queenAimFan(state, mb, Math.atan2(dy, dx), d);
      setQueenState(mb, 'fanAim', spec.fanTelegraph);
      emit(state, 'midbossFanAim', { x: mb.x, y: mb.y, aim: mb.aim, targets: mb.targets, r: queenWebR(mb), dur: spec.fanTelegraph, id: mb.id, kind: mb.kind });
      return;
    }
  }
  if (d > spec.keep) {
    const step = Math.min(d - spec.keep, bossStride(state, mb, mb.speed) * Math.max(MIDBOSS.fieldSlowMin, fieldSlow(mb, state.t)) * dt);
    mb.x += (dx / d) * step;
    mb.y += (dy / d) * step;
  }
}

// 거미줄 부채: 피오 쪽(aim)을 가운데로 fanSpread 라디안에 덩이 fanCount개. 떨어지는 거리는 피오 거리(fanMin~fanMax).
// 자리는 예고를 시작할 때 정한다(그림이 예고 동안 떨어질 자리를 그린다).
function queenAimFan(state, mb, aim, d) {
  const spec = MIDBOSS.queenSpider;
  const reach = clamp(d, spec.fanMin, spec.fanMax);
  const { width, height } = state.world;
  mb.aim = aim;
  mb.targets = [];
  for (let i = 0; i < spec.fanCount; i++) {
    const a = aim + (spec.fanCount > 1 ? i / (spec.fanCount - 1) - 0.5 : 0) * spec.fanSpread;
    mb.targets.push({
      x: Math.round(clamp(mb.x + Math.cos(a) * reach, 20, width - 20) * 10) / 10,
      y: Math.round(clamp(mb.y + Math.sin(a) * reach, 30, height - 20) * 10) / 10,
    });
  }
}

// 실 당기기: 예고가 끝나는 순간 실이 예고선을 따라 뻗는다. 선 안(pullWidth + 피오 피격 반지름)이면 끌려간다.
function queenPullFire(state, mb) {
  const spec = MIDBOSS.queenSpider;
  const { player } = state;
  const hit = state.phase === 'playing' && distToSegment(player.x, player.y, mb.x, mb.y, mb.tx, mb.ty) < spec.pullWidth + PLAYER.hurtRadius;
  mb.pulling = hit ? { left: spec.pullDist } : null;
  setQueenState(mb, 'pull', spec.pullTime);
  emit(state, 'midbossPull', { x: mb.x, y: mb.y, tx: mb.tx, ty: mb.ty, hit, id: mb.id, kind: mb.kind });
}

// 끌기: pullTime초 동안 pullDist를 왕거미 쪽으로. 몸 앞 pullStop에서 멈춘다(끌려와 바로 몸에 닿지는 않게). 맵 밖으로는 안 간다.
function queenPullDrag(state, mb, dt) {
  const pull = mb.pulling;
  if (!pull || pull.left <= 0) return;
  const spec = MIDBOSS.queenSpider;
  const { player } = state;
  const dx = mb.x - player.x;
  const dy = mb.y - player.y;
  const d = Math.hypot(dx, dy) || 1;
  const room = d - (mb.radius + spec.pullStop);
  const step = Math.min(pull.left, (spec.pullDist / spec.pullTime) * dt, Math.max(0, room));
  if (step <= 0) return;
  pull.left -= step;
  player.x = clamp(player.x + (dx / d) * step, 20, state.world.width - 20);
  player.y = clamp(player.y + (dy / d) * step, 30, state.world.height - 16);
}

// 알 낳기(3단계 특기): 시간 안에 깨면 새끼가 나오지 않는다(부화는 stepBoss.hatchEggs)
function layEggs(state, mb) {
  const spec = BOSS_SPECIAL.eggs;
  let alive = 0;
  for (const enemy of state.enemies) if (enemy.kind === 'spiderEgg' && !enemy.dead) alive++;
  const count = Math.min(spec.count, spec.max - alive);
  const { width, height } = state.world;
  const base = state.rng.range(0, Math.PI * 2);
  for (let i = 0; i < count; i++) {
    const a = base + (i / spec.count) * Math.PI * 2;
    spawnEnemy(state, 'spiderEgg', clamp(mb.x + Math.cos(a) * spec.r, 30, width - 30), clamp(mb.y + Math.sin(a) * spec.r, 40, height - 30), { hatch: ENEMIES.spiderEgg.hatch + i * 0.35 });
  }
}

// 새끼 거미 summonCount마리를 둘레 summonR에 고르게 부른다
function queenSummon(state, mb) {
  const spec = MIDBOSS.queenSpider;
  let alive = 0;
  for (const enemy of state.enemies) if (enemy.kind === 'spiderling' && !enemy.dead) alive++;
  const count = Math.max(0, Math.min(spec.summonCount, QUEEN_SPIDERLING_MAX - alive));
  const { width, height } = state.world;
  for (let i = 0; i < count; i++) {
    const a = mb.aim + (i / spec.summonCount) * Math.PI * 2;
    spawnEnemy(state, 'spiderling', clamp(mb.x + Math.cos(a) * spec.summonR, 10, width - 10), clamp(mb.y + Math.sin(a) * spec.summonR, 10, height - 10));
  }
  mb.summoned = (mb.summoned || 0) + count;
}

// 피오가 지금 실 예고선 안에 있나(봇·테스트용)
export function inQueenPullLine(state, mb, margin = 0) {
  if (!mb || mb.state !== 'pullAim') return false;
  const { player } = state;
  return distToSegment(player.x, player.y, mb.x, mb.y, mb.tx, mb.ty) < MIDBOSS.queenSpider.pullWidth + PLAYER.hurtRadius + margin;
}
