// v0.40 무엇을 겨눌까. 저절로 나가는 무기는 모두 여기서 과녁을 고른다(설계 docs/design/afterlight-v040-clear-eyes.md §1).
// 오너 테스트 #16: "타겟팅방식을 모르겠는데 보스는 안때리고 반대쪽 잡몹만 때려서 답답한것도 있음. 강한적만 하기엔 그러면 잡몹처리가힘들거나 …"
// 전에는 거의 모든 무기가 "가장 가까운 적"이나 "가장 붐비는 곳"이었다. 떼가 늘 나를 에워싸는 게임이라 보스가 화면에 있어도 기본 사격은 세 발에 한 발만 보스 쪽으로 나갔다.
//
// 한 곳을 겨누는 무기(기본 사격 · 산탄 · 대검 · 벼락탑 …)의 차례
//   1. 잠깐만 때릴 수 있는 것: 등대를 움켜쥔 집게 · 감은 다리 · 거미 알
//   2. 몸에 닿으면 다치는 적이 내 코앞(AIM.hug)까지 왔으면 그 적. 내 자리에서 쏘는 무기만
//   3. 무기가 닿는 곳에 있는 보스
//   4. 가장 가까운 적. 노리던 적이 아직 비슷하게 가까우면 바꾸지 않는다
// 내 자리에서 한쪽으로 크게 쏘는 무기(섬광포 · 해일 · 월광 · 수호신 · 충차)는 1 → 3 → 가장 붐비는 곳. 보스를 옆에 두고 등 뒤로 쏘면 한 방이 클수록 더 답답하다. 떼는 가는 길에서 함께 맞는다
// 어디든 떨어뜨리는 무기(장판 · 유탄 · 운석 …)는 가장 붐비는 곳을 고르되, 보스가 닿는 곳에 있으면 보스와 떼를 번갈아 때린다. 한 번에 여러 곳이면 한 곳은 늘 보스다
// 가장 튼튼한 적을 고르는 무기(저격 · 빛의 창 · 쇠뇌)는 1 → 3 → 체력 순
// 주민은 늘 가장 가까운 적을 쏜다(combat.nearestEnemy): 잡몹은 주민과 넓은 무기가, 보스는 내가 맡는다
//
// state.aim = { who, big, bigAt, foe, foeAt, turn }: 지금 겨눈 것. 그림(render/aimFx.js)이 읽어 과녁 표시를 그린다
import { dist2 } from './math.js';

export const AIM = Object.freeze({
  hug: 62, // 코앞: 적의 몸 가장자리까지의 거리
  far: 1.4, // 피오의 기본 사격(섬광포도)은 보스를 이만큼 더 멀리서도 겨눈다. 화면에 보이는 보스에는 탄이 닿는다
  keep: 0.72, // 노리던 적보다 이만큼 더 가까운 적이 있어야 갈아탄다
  swap: 1.15, // 떨어뜨리는 무기가 보스와 떼를 번갈아 고르는 사이(초). 자리를 계속 고쳐 잡는 무기(용 · 송골매)도 이 동안은 한쪽에 머문다
  edge: 0.3, // 보스는 몸이 크다: 반지름의 이만큼을 더한 거리까지 닿는다고 친다
});
// 몸에 닿아도 다치지 않는 적(enemies.js가 같은 목록으로 접촉 피해를 거른다)
export const AIM_HARMLESS = new Set(['gnawer', 'owl', 'kingBurr', 'wisp', 'queenSpider', 'kingCrab', 'kingOcto', 'spiderEgg']);
const aimNear = [];
const AIM_LIFT = 30; // 큰 몸은 발밑이 아니라 몸 가운데로 잰다

export const aimLive = enemy => !enemy.dead && !enemy.practice && !enemy.airborne;
// 지금 몸에 닿으면 다치는가
export const aimTouch = enemy => enemy.state !== 'telegraph' && !AIM_HARMLESS.has(enemy.kind) && !enemy.flare && enemy.phase !== 'air' && enemy.phase !== 'wait' && !enemy.soft && enemy.grip === undefined;
// 잠깐만 때릴 수 있는 것(때려야 풀린다)
export const aimWeak = enemy => Boolean(enemy.bossPart) || enemy.kind === 'spiderEgg';
export const aimBody = foe => (foe.kind === 'boss' || foe.midboss ? foe.y - AIM_LIFT : foe.y);

function aimOf(state) {
  return state.aim || (state.aim = { who: 'base', big: null, bigAt: -9, foe: null, foeAt: -9, turn: {} });
}
// 지금 과녁을 고르는 무기(번갈아 고르기는 무기마다 따로 센다)
export function aimWho(state, id) {
  aimOf(state).who = id;
}
const aimIsBig = foe => foe.kind === 'boss' || Boolean(foe.midboss) || aimWeak(foe);
export function aimNote(state, foe) {
  const aim = aimOf(state);
  if (aimIsBig(foe)) {
    aim.big = foe;
    aim.bigAt = state.t;
  } else {
    aim.foe = foe;
    aim.foeAt = state.t;
  }
}

const aimFinal = state => {
  const { boss } = state;
  return boss && boss.state !== 'dead' && boss.state !== 'enter' && !boss.airborne ? boss : null;
};
const aimWithin = (foe, x, y, range) => dist2(foe.x, aimBody(foe), x, y) < (range + foe.radius * AIM.edge) ** 2;

// 무기가 닿는 곳에 있는 보스. 둘이면(장수풍뎅이와 함께 온 왕밤송이) 가까운 쪽. 없으면 null
export function aimBoss(state, x, y, range) {
  const last = aimFinal(state);
  const mid = state.director && state.director.midboss;
  const a = last && aimWithin(last, x, y, range) ? last : null;
  const b = mid && aimLive(mid) && mid.state !== 'enter' && aimWithin(mid, x, y, range) ? mid : null;
  if (a && b) return dist2(a.x, aimBody(a), x, y) <= dist2(b.x, aimBody(b), x, y) ? a : b;
  return a || b;
}
// 닿는 곳의 집게 · 다리 · 거미 알 가운데 가까운 것
export function aimPart(state, x, y, range) {
  let best = null;
  let bestD = Infinity;
  for (const enemy of state.grid.query(x, y, range + 40, aimNear)) {
    if (!aimWeak(enemy) || !aimLive(enemy)) continue;
    const d = dist2(enemy.x, enemy.y, x, y);
    if (d < bestD && d < (range + enemy.radius * 0.5) ** 2) {
      bestD = d;
      best = enemy;
    }
  }
  return best;
}

// 한 곳을 겨누는 무기의 과녁. skip(enemy)이면 건너뛴다(여러 발이 저마다 다른 적을 고를 때). far = 보스에게만 늘려 주는 사거리의 배수
export function aimFoe(state, x, y, range, skip = null, far = 1) {
  const { player } = state;
  const own = dist2(x, y, player.x, player.y) < 400; // 설치물 · 분신이 고를 때는 내 코앞을 따지지 않는다
  let near = null;
  let nearD = range * range;
  let part = null;
  let partD = Infinity;
  let hug = null;
  let hugD = Infinity;
  for (const enemy of state.grid.query(x, y, range + 40, aimNear)) {
    if (!aimLive(enemy) || (skip && skip(enemy))) continue;
    const d = dist2(enemy.x, enemy.y, x, y);
    if (aimWeak(enemy)) {
      if (d < partD && d < (range + enemy.radius * 0.5) ** 2) {
        partD = d;
        part = enemy;
      }
      continue;
    }
    if (d < nearD) {
      nearD = d;
      near = enemy;
    }
    if (own && !enemy.midboss && d < hugD && d < (AIM.hug + enemy.radius) ** 2 && aimTouch(enemy)) {
      hugD = d;
      hug = enemy;
    }
  }
  let boss = part || hug ? null : aimBoss(state, x, y, range * far);
  if (boss && skip && skip(boss)) boss = null;
  let best = part || hug || boss || near;
  if (!best) return null;
  if (best === near && own && !skip) {
    const { foe } = aimOf(state);
    if (foe && foe !== near && aimLive(foe) && !foe.midboss) {
      const d = dist2(foe.x, foe.y, x, y);
      if (d < range * range && d * AIM.keep * AIM.keep < nearD) best = foe;
    }
  }
  if (own || aimIsBig(best)) aimNote(state, best);
  return best;
}

// 보스 차례인가: 무기마다 한 번은 보스, 한 번은 떼. 못 쏘고 다음 틱에 다시 물어도 swap초 동안은 같은 답이다
function aimTurn(state) {
  const aim = aimOf(state);
  const turn = aim.turn[aim.who] || (aim.turn[aim.who] = { boss: false, at: -9 });
  if (state.t - turn.at >= AIM.swap) {
    turn.boss = !turn.boss;
    turn.at = state.t;
  }
  return turn.boss;
}
// 내 자리에서 한쪽으로 크게 쏘는 무기(toolBase.tlAhead)의 과녁: 닿는 곳에 보스가 있으면 언제나 보스
export function aimAhead(state, x, y, range, far = 1) {
  const foe = aimPart(state, x, y, range) || aimBoss(state, x, y, range * far);
  if (foe) aimNote(state, foe);
  return foe;
}
// 떨어뜨리는 무기(toolBase.tlCrowd)가 이번에 보스를 때릴 차례면 그 보스. taken = 이번에 이미 고른 자리들
export function aimSpot(state, x, y, range, r, taken = null) {
  const foe = aimPart(state, x, y, range) || aimBoss(state, x, y, range);
  if (!foe) return null;
  aimNote(state, foe); // 떼 차례에도 적어 둔다: 보스가 닿는 곳에 있는 동안 과녁 표시가 깜빡이지 않게
  if (taken && taken.length) {
    const reach = (r + foe.radius * 0.5) ** 2;
    if (taken.some(spot => dist2(spot.x, spot.y, foe.x, aimBody(foe)) < reach)) return null; // 이미 보스에 한 발 떨어진다
  } else if (!aimTurn(state)) return null;
  return foe;
}
