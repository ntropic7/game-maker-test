// 피해 적용의 단일 경로. 적·보스 처치 판정과 사건 발행을 한곳에 모아 중복 보상과 순환 import를 막는다.
// 보스의 단계 전환·격파 연출은 boss.js가 매 틱 hp를 보고 처리한다.
import { BOSS, EVOLVE } from './config.js';
import { emit } from './run.js';
import { resetDropTimers } from './line.js';
import { settle } from './terrain.js';
import { dropLoot } from './loot.js';
import { shellHit } from './captives.js';

export function damageEnemy(state, enemy, amount, cause, dirX = 0, dirY = 0, knockback = 6) {
  if (enemy.dead) return false;
  // 덮치기로 마음먹은 꼬리물이(예고·돌진 중)는 피해를 절반만 받는다: 자동 사격만으로 막지 말고 꼬리를 점선 밖으로 빼야 한다.
  if (enemy.kind === 'biter' && (enemy.state === 'telegraph' || enemy.state === 'dash') && cause !== 'burst' && cause !== 'comet') amount *= 0.5;
  // 합창 자장가로 잠든 적은 더 아프게 맞는다.
  if (enemy.sleep > 0) amount *= EVOLVE.chorus.damageTaken;
  // v0.18 다올 얼음 장판 3단계: 언 적은 모든 피해 ×1.5(깨짐)
  if (enemy.shatter > 1 && enemy.frozenUntil > state.t) amount *= enemy.shatter;
  // v0.22 어둠 껍데기(captives.js): 닫힌 동안 무기 피해 ×0.2(금 간 뒤 ×0.6), "팅" 사건. 등대 폭발은 껍데기와 상관없다.
  if (enemy.shell && enemy.shell.on && cause !== 'burst') amount *= shellHit(state, enemy);
  enemy.hp -= amount;
  enemy.flash = 0.08;
  if (knockback && enemy.kind !== 'lump') {
    const ox = enemy.x;
    const oy = enemy.y;
    enemy.x += dirX * knockback;
    enemy.y += dirY * knockback;
    if (state.terrain) settle(state, enemy, ox, oy, 'ground');
  }
  if (enemy.hp <= 0) {
    killEnemy(state, enemy, cause);
    return true;
  }
  emit(state, 'enemyHit', { x: enemy.x, y: enemy.y, kind: enemy.kind });
  return false;
}

export function killEnemy(state, enemy, cause) {
  if (enemy.dead) return;
  enemy.dead = true;
  if (cause !== 'dissolve') {
    state.stats.kills += 1;
    if (state.stats.byCause) state.stats.byCause[cause] = (state.stats.byCause[cause] || 0) + 1; // v0.18 원인별 처치(무기 몫)
    // v0.19 종류별 처치(도감·결과). 우두머리는 elite로 따로 센다.
    const kinds = state.stats.kinds || (state.stats.kinds = {});
    const kindKey = enemy.elite ? 'elite' : enemy.kind;
    kinds[kindKey] = (kinds[kindKey] || 0) + 1;
    if (state.stats.firstKillAt === null) state.stats.firstKillAt = state.t;
    state.combo.count = state.combo.timer > 0 ? state.combo.count + 1 : 1;
    state.combo.timer = 1.2;
  }
  if (enemy.kind === 'biter') resetDropTimers(state);
  // v0.19: 보통 적을 쓰러뜨릴 때마다 온 화면을 멈추던 정지 프레임(0.035~0.06초)을 없앴다. 꼬리물이·재덩이·밤송이가 잦아지면
  // 조작이 계속 끊겼다(오너: 이동이 뻑뻑하다). 손맛은 렌더 쪽 번쩍임·흔들림이 맡는다. 우두머리만 짧게 멈춘다.
  if (cause !== 'dissolve' && enemy.elite) state.hitStop = Math.max(state.hitStop, 0.07);
  emit(state, 'enemyKilled', { x: enemy.x, y: enemy.y, kind: enemy.kind, cause, combo: state.combo.count, elite: Boolean(enemy.elite) });
  if (cause !== 'dissolve') dropLoot(state, enemy, cause); // v0.19 빛 방울(pickups.js)
}

// 등껍질 상태 40%(장수풍뎅이는 v0.23부터 70%), 돌등 충돌 기절 중 300%. 등대 폭발(burst)은 등껍질과 무관한 고정 피해다.
export function damageBoss(state, amount, cause) {
  const boss = state.boss;
  if (!boss || boss.state === 'dead' || boss.state === 'enter') return 0;
  // 등대 폭발은 언제나 고정 피해(v0.12와 같다, QA X0). 빛실 고리·떼기 파도는 껍질과 상관없는 고정 피해이고 기절 중이면 3배.
  const fixed = cause === 'loop' || cause === 'release';
  // v0.23 PM: 장수풍뎅이 등껍질은 0.7(config BOSS.beetleShellMultiplier), 나루 해오라기는 0.4 그대로
  const shellMul = boss.type === 'beetle' ? BOSS.beetleShellMultiplier : BOSS.shellMultiplier;
  const multiplier = cause === 'burst' ? 1 : boss.state === 'stun' ? BOSS.stunMultiplier : fixed ? 1 : shellMul;
  // v0.22 어둠 껍데기(captives.js): 등껍질·기절 배율 위에 ×0.2(금 간 뒤 ×0.6)를 더 곱한다. 등대 폭발(껍데기가 깨지는 피해 포함)은 그대로.
  const dealt = amount * multiplier * (boss.shell && boss.shell.on && cause !== 'burst' ? shellHit(state, boss) : 1);
  boss.hp = Math.max(0, boss.hp - dealt);
  boss.flash = 0.08;
  boss.damageTaken += dealt;
  emit(state, 'bossHit', { x: boss.x, y: boss.y - 40, amount: Math.round(dealt), cause, stunned: boss.state === 'stun' });
  return dealt;
}
