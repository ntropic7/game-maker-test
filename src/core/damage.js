// 피해 적용의 단일 경로. 적·보스 처치 판정과 사건 발행을 한곳에 모아 중복 보상과 순환 import를 막는다.
// 보스의 단계 전환·격파 연출은 boss.js가 매 틱 hp를 보고 처리한다.
import { BOSS, BOSS_SOAK, EMBER_POWERS, EVOLVE, META } from './config.js';
import { emit } from './run.js';
import { resetDropTimers } from './line.js';
import { dropLoot } from './loot.js';
import { shellHit } from './captives.js';
import { ELEMENT_SPEC, KIT_CAUSE_WEAPON, KIT_SOAK } from './kit.js';
import { forgeStar } from './items.js';

// v0.28 무기마다 준 피해를 세고(결과 화면 · 재는 틀), 진화한 무기가 맞힌 것을 줄 세운다(elements.js가 같은 틱에 비운다).
// 속성은 같은 적에게 again초마다 한 번만 불리되, 그 사이 모인 피해를 한꺼번에 들고 간다: 자주 때리는 무기도 느린 무기도 같은 몫을 받는다.
// 속성이 준 피해('el:무기' = 조금씩, 'et:무기' = 벼락 · 폭발 같은 한 방)는 그 무기 몫으로만 세고 다시 줄에 서지 않는다.
function noteHit(state, target, amount, real, cause, source, dead, boss) {
  const key = source || cause;
  const from = KIT_CAUSE_WEAPON[key] || key;
  const element = from.startsWith('el:') || from.startsWith('et:');
  const finish = from.startsWith('fin:'); // 대장간 ★5 필살(finisher.js)
  const id = element ? from.slice(3) : finish ? from.slice(4) : from;
  const all = state.stats.byWeapon;
  const row = all[id] || (all[id] = { dmg: 0, kills: 0 });
  row.dmg += real;
  if (state.arena) state.arena.sum += amount; // 시험장의 초당 피해는 떠오르는 숫자의 합이다(남은 체력에서 자르지 않는다: 강화한 만큼 오른다)
  if (dead) {
    row.kills += 1;
    if (!finish && forgeStar(state, id) >= META.forge.max) state.draft.finish[id] = (state.draft.finish[id] || 0) + 1;
  }
  const fused = element ? null : state.draft.fused[id];
  if (!fused) return;
  const memo = target.fuseHit || (target.fuseHit = {});
  const rec = memo[id] || (memo[id] = { sum: 0, at: -9 });
  rec.sum += amount;
  if (!dead && state.t - rec.at < ELEMENT_SPEC[fused.el].fuse.again) return;
  state.draft.hits.push({ enemy: target, amount: rec.sum, weapon: id, el: fused.el, x: target.x, y: target.y - (boss || target.midboss ? 30 : 0), dead, boss });
  rec.sum = 0;
  rec.at = state.t;
}

// ── v0.31 맞는 반응(오너 테스트 #10 "타격감 있는 이펙트가 없다") ──
// 때린 것(한 방)과 스치는 것(불 · 안개 · 장판처럼 조금씩 계속 들어가는 피해)을 가른다.
// 한 방: 방향과 세기를 적에게 적어 두고(그림이 읽어 납작 눌렸다 튕긴다) 작은 몹은 아주 짧게 움찔한다.
// 스치는 것: 번쩍이지 않는다. 0.5초마다 모인 만큼을 숫자로만 알린다(전에는 이것까지 번쩍여 떼 전체가 깜빡였다).
const HIT_TICKS = new Set(['burn', 'ember', 'emberPool', 'breath', 'hole', 'halo', 'crater', 'fire', 'stitch', 'veil', 'kiteLine']);
const HIT_STAGGER = Object.freeze({ moth: 0.13, gnawer: 0.12, apple: 0.1, worm: 0.12, spiderling: 0.13, biter: 0.09, spider: 0.08, burr: 0.08, hopper: 0.1, starbug: 0.08 });
const HIT_STAGGER_GAP = 0.5; // 한 번 움찔한 뒤 이만큼은 다시 움찔하지 않는다(빠른 무기가 적을 세워 두지 못하게)
const HIT_TICK_SHOW = 0.5;
function markHit(state, enemy, amount, cause, dirX, dirY) {
  if (HIT_TICKS.has(cause) || cause.startsWith('el:') || (amount < enemy.maxHp * 0.02 && !enemy.midboss && !enemy.elite)) {
    if (enemy.tickAt === undefined || state.t - enemy.tickAt > 1) {
      enemy.tickAt = state.t;
      enemy.tickSum = 0;
    }
    enemy.tickSum += amount;
    if (state.t - enemy.tickAt < HIT_TICK_SHOW) return true;
    // 진화한 무기의 불 · 독 · 회오리가 작은 몹을 깎는 숫자는 띄우지 않는다: 떼 전체에 숫자가 깔려 정작 때리는 것이 안 보였다
    if (cause.startsWith('el:') && !enemy.midboss && !enemy.elite && state.draft && state.draft.fused[cause.slice(3)]) return true;
    emit(state, 'enemyTick', { x: enemy.x, y: enemy.y, id: enemy.id, kind: enemy.kind, amount: enemy.tickSum, part: enemy.tickSum / enemy.maxHp, cause });
    enemy.tickAt = state.t;
    enemy.tickSum = 0;
    return true;
  }
  enemy.flash = 0.08;
  let hx = dirX;
  let hy = dirY;
  if (!hx && !hy) {
    hx = enemy.x - state.player.x;
    hy = enemy.y - state.player.y;
  }
  const d = Math.hypot(hx, hy) || 1;
  enemy.hitX = hx / d;
  enemy.hitY = hy / d;
  enemy.hitK = Math.min(1, 0.55 + (amount / Math.max(1, enemy.maxHp)) * 0.6);
  const hold = HIT_STAGGER[enemy.kind];
  if (hold && !enemy.midboss && !enemy.elite && !enemy.carrying && enemy.state !== 'telegraph' && enemy.state !== 'dash' && enemy.state !== 'charge' && !(enemy.staggerOk > state.t)) {
    enemy.stagger = hold;
    enemy.staggerOk = state.t + HIT_STAGGER_GAP;
  }
  return false;
}

// v0.27 막 보스가 순식간에 녹지 않게 넘치는 피해를 줄인다(config BOSS_SOAK). 새는 통: 찬 만큼이 초마다 비워진다
// v0.28 주워 쓰는 판은 상한이 더 낮다(kit.KIT_SOAK). loose = 기절처럼 더 받는 때의 배율
function soakBoss(state, b, amount, loose = 1) {
  const spec = state.draft ? KIT_SOAK : BOSS_SOAK;
  const cap = b.maxHp * (b.soakCap || spec.perSec) * loose; // soakCap = v0.35 바다의 보스(voyageTable.js)
  b.soak = Math.max(0, (b.soak || 0) - cap * (state.t - (b.soakAt ?? state.t)));
  b.soakAt = state.t;
  const full = Math.min(amount, Math.max(0, cap * spec.burst - b.soak));
  b.soak += full;
  return full + (amount - full) * spec.over;
}

export function damageEnemy(state, enemy, amount, cause, dirX = 0, dirY = 0, knockback = 6) {
  if (enemy.dead) return false;
  if (enemy.airborne) return false; // v0.27 뛰어올라 떠 있는 보스는 맞지 않는다(bossLeap.js)
  // 덮치기로 마음먹은 꼬리물이(예고·돌진 중)는 피해를 절반만 받는다: 자동 사격만으로 막지 말고 꼬리를 점선 밖으로 빼야 한다.
  if (enemy.kind === 'biter' && (enemy.state === 'telegraph' || enemy.state === 'dash') && cause !== 'burst' && cause !== 'comet') amount *= 0.5;
  // 합창 자장가로 잠든 적은 더 아프게 맞는다.
  if (enemy.sleep > 0) amount *= EVOLVE.chorus.damageTaken;
  // v0.18 다올 얼음 장판 3단계: 언 적은 모든 피해 ×1.5(깨짐). v0.36 얼음 속성: 언 적이 세게 맞으면 깨진다(traits.stepFrozen)
  if (enemy.shatter > 1 && enemy.frozenUntil > state.t) {
    amount *= enemy.shatter;
    if (amount > enemy.maxHp * 0.04 && !HIT_TICKS.has(cause) && !cause.startsWith('el:')) enemy.crackAt = state.t;
  }
  // v0.27 끈끈이(불씨 능력)를 밟은 적
  if (enemy.snaredUntil > state.t) amount *= EMBER_POWERS.webs.hurt;
  // v0.22 어둠 껍데기(captives.js): 닫힌 동안 무기 피해 ×0.2(금 간 뒤 ×0.6), "팅" 사건. 등대 폭발은 껍데기와 상관없다.
  if (enemy.shell && enemy.shell.on && cause !== 'burst') amount *= shellHit(state, enemy);
  if (enemy.midboss && cause !== 'burst' && state.night.acts) amount = soakBoss(state, enemy, amount);
  if (enemy.hull) amount = Math.min(amount, Math.max(0, enemy.hp - enemy.hull)); // v0.35 해적선: 탄으로는 금이 갈 만큼까지만 깎인다. 부수는 것은 뱃머리(voyage.js)
  enemy.hp -= amount;
  const tick = markHit(state, enemy, amount, cause, dirX, dirY);
  if (state.draft) noteHit(state, enemy, amount, Math.max(0, Math.min(amount, enemy.hp + amount)), cause, null, enemy.hp <= 0, false);
  if (knockback && enemy.kind !== 'lump') {
    enemy.x += dirX * knockback;
    enemy.y += dirY * knockback;
  }
  if (enemy.hp <= 0) {
    killEnemy(state, enemy, cause, amount);
    return true;
  }
  if (!tick) emit(state, 'enemyHit', { x: enemy.x, y: enemy.y, id: enemy.id, kind: enemy.kind, amount, part: amount / enemy.maxHp, cause });
  return false;
}

export function killEnemy(state, enemy, cause, amount = 0) {
  if (enemy.dead) return;
  enemy.dead = true;
  if (cause !== 'dissolve') {
    state.stats.kills += 1;
    if (state.stats.byCause) state.stats.byCause[cause] = (state.stats.byCause[cause] || 0) + 1; // v0.18 원인별 처치(무기 몫)
    // v0.19 종류별 처치(도감·결과). 우두머리는 elite로 따로 센다.
    const kinds = state.stats.kinds || (state.stats.kinds = {});
    const kindKey = enemy.skin === 'ghost' ? 'ghostShip' : enemy.elite && !enemy.hull ? 'elite' : (!enemy.midboss && enemy.look) || enemy.kind; // v0.33 마을마다 다른 몹은 도감도 따로다(보스의 look은 단계 숫자). v0.35 유령선과 기함도 제 이름으로
    kinds[kindKey] = (kinds[kindKey] || 0) + 1;
    if (state.stats.firstKillAt === null) state.stats.firstKillAt = state.t;
    state.combo.count = state.combo.timer > 0 ? state.combo.count + 1 : 1;
    state.combo.timer = 1.2;
  }
  if (enemy.kind === 'biter') resetDropTimers(state);
  // v0.19: 보통 적을 쓰러뜨릴 때마다 온 화면을 멈추던 정지 프레임(0.035~0.06초)을 없앴다. 꼬리물이·재덩이·밤송이가 잦아지면
  // 조작이 계속 끊겼다(오너: 이동이 뻑뻑하다). 손맛은 렌더 쪽 번쩍임·흔들림이 맡는다. 우두머리만 짧게 멈춘다.
  if (cause !== 'dissolve' && enemy.elite) state.hitStop = Math.max(state.hitStop, 0.07);
  emit(state, 'enemyKilled', { x: enemy.x, y: enemy.y, id: enemy.id, kind: enemy.kind, cause, amount, hitX: enemy.hitX || 0, hitY: enemy.hitY || 0, combo: state.combo.count, elite: Boolean(enemy.elite), ...(enemy.look ? { look: enemy.look } : null) });
  if (cause !== 'dissolve') dropLoot(state, enemy, cause); // v0.19 빛 방울(pickups.js)
  // v0.27 불씨 능력이 읽는 쓰러진 자리(emberRun.readDead: 연쇄 폭발 · 불나방 친구)
  const embers = state.embers;
  if (embers && embers.on && (embers.on.chain || embers.on.friend) && cause !== 'dissolve' && !enemy.midboss && embers.dead.length < 60) embers.dead.push({ x: enemy.x, y: enemy.y, kind: enemy.kind, cause });
}

// 등껍질 상태 40%(장수풍뎅이는 v0.23부터 70%), 돌등 충돌 기절 중 300%. 등대 폭발(burst)은 등껍질과 무관한 고정 피해다.
// v0.28 source = 때린 무기 id나 처치 원인(cause의 'shot' · 'loop'는 껍질 배율만 정한다). 없으면 cause로 센다
export function damageBoss(state, amount, cause, source = null) {
  const boss = state.boss;
  if (!boss || boss.state === 'dead' || boss.state === 'enter' || boss.airborne) return 0;
  // 등대 폭발은 언제나 고정 피해(v0.12와 같다, QA X0). 빛실 고리·떼기 파도는 껍질과 상관없는 고정 피해이고 기절 중이면 3배.
  const fixed = cause === 'loop' || cause === 'release';
  const multiplier = cause === 'burst' ? 1 : boss.state === 'stun' ? BOSS.stunMultiplier : fixed ? 1 : BOSS.shellMultiplier;
  // v0.22 어둠 껍데기(captives.js): 등껍질·기절 배율 위에 ×0.2(금 간 뒤 ×0.6)를 더 곱한다. 등대 폭발(껍데기가 깨지는 피해 포함)은 그대로.
  let dealt = amount * multiplier * (boss.shell && boss.shell.on && cause !== 'burst' ? shellHit(state, boss) : 1);
  const stunned = boss.state === 'stun';
  if (cause !== 'burst' && state.night.acts && (!stunned || state.draft)) dealt = soakBoss(state, boss, dealt, (state.draft ? KIT_SOAK.last : 1) * (stunned ? KIT_SOAK.stun : 1));
  boss.hp = Math.max(0, boss.hp - dealt);
  if (state.draft) noteHit(state, boss, dealt, dealt, cause, source, false, true);
  boss.flash = 0.08;
  boss.damageTaken += dealt;
  emit(state, 'bossHit', { x: boss.x, y: boss.y - 40, amount: Math.round(dealt), real: dealt, cause, stunned: boss.state === 'stun' });
  return dealt;
}
