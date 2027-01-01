// 자동 사격: 피오는 aim.js의 차례대로(보스가 보이면 보스 먼저), 행렬의 주민은 가장 가까운 적을 쏜다. 줄이 길수록 탄이 늘어나는 것이 곧 성장의 모습이다.
import { villagersResting, heatFromKill } from './heat.js';
import { PLAYER, LINE, EVOLVE, EXPERIMENT, OVERDRIVE, PIO_WEAPONS, WEAPON_FORMS } from './config.js';
import { dist2 } from './math.js';
import { AIM, aimFoe, aimWho } from './aim.js';
import { emit, overdriveOn } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { forgeMore, forgePace, forgeSize, gearMult, isEvolved, isFormB, itemLevel } from './items.js';
import { metaMult, metaAdd } from './items.js';
import { weaponPower, weaponHaste } from './items.js';
import { byLevel, fireflyBurst } from './weapons.js';
import { sweepPillar, hopFirefly } from './evoForms.js';
import { KIT_FIREFLY, KIT_SPLIT_PIERCE, fuseExtra } from './kit.js';

const MAX_ENEMY_RADIUS = 60; // v0.19 왕밤송이·큰 재덩이도 테두리에서 바로 맞게(Core-C 보고). v0.27 막 보스 몸집 54·58
// 큰 몸은 발밑이 아니라 몸 가운데(발에서 이만큼 위)를 겨누고 맞힌다
const bodyLift = target => (target.kind === 'boss' || target.midboss ? 30 : 0);
const nearby = [];
// 탄 처치 원인(무기별 처치 몫, config WEAPON_KILL_CAUSES): 이 목록의 탄은 from을 그대로, 나머지(피오 빛탄)는 'shot'
const SHOT_KILL_CAUSES = new Set(['cannon', 'firefly', 'turret', 'phoenix', 'iceShard', 'star', 'villager']);

function bossTargetable(boss) {
  return boss && boss.state !== 'dead' && boss.state !== 'enter' && !boss.airborne;
}

// 실험: 자동 사격이 이 적을 지나치는가. v0.16: 연습 무리(조는 나방)만 지나친다(엄지 동작으로 잡는 과녁).
// (v0.14 규칙: A는 빛실에 끌려가는 나방, B는 모든 나방. mothsImmuneToShots가 false라 지금은 쓰지 않는다)
function shotsPassMoth(state, enemy) {
  if (enemy.practice) return true;
  if (enemy.kind !== 'moth' || !state.experiment || !EXPERIMENT.mothsImmuneToShots) return false;
  // A: 끌려가는 나방, 그리고 시작 나방 떼(첫 고리를 확실히 잡게 처음 25초)
  return state.experiment === 'graze' || Boolean(enemy.lured) || (enemy.shotImmuneUntil !== undefined && state.t < enemy.shotImmuneUntil);
}

export function nearestEnemy(state, x, y, range) {
  let best = null;
  let bestD = range * range;
  for (const enemy of state.grid.query(x, y, range, nearby)) {
    if (enemy.dead || enemy.airborne) continue;
    if (shotsPassMoth(state, enemy)) continue;
    const d = dist2(x, y, enemy.x, enemy.y);
    if (d < bestD) {
      bestD = d;
      best = enemy;
    }
  }
  const boss = state.boss;
  if (bossTargetable(boss)) {
    const d = dist2(x, y, boss.x, boss.y - 30);
    if (d - boss.radius * boss.radius < bestD) best = boss;
  }
  return best;
}

function fire(state, x, y, target, damage, from, angleOffset = 0, radius = 0) {
  const ty = target.y - bodyLift(target);
  const angle = Math.atan2(ty - (y - 6), target.x - x) + angleOffset;
  const speed = from === 'pio' ? PLAYER.shotSpeed : PLAYER.shotSpeed * 0.86;
  // 별가루 부채(빛탄 진화): 피오의 탄이 적 1마리를 꿰뚫는다.
  const pierce = from !== 'pio' ? 0 : isEvolved(state, 'split') ? EVOLVE.star.pierce : state.draft ? byLevel(KIT_SPLIT_PIERCE, state.cards.owned.split || 1) + fuseExtra(state, 'split', 'pierce', 0) + (metaAdd(state, 'pioExtra') >= 2 ? 1 : 0) : 0; // v0.28 진화한 탄환은 하나 더 꿰뚫는다
  // v0.21 빛탄 5단계는 굵은 탄(radius). 0이면 예전 크기(피오 5 · 주민 4). 피오 특기 멀리 쏘기(pioRange)는 사거리만큼 탄 수명도 늘린다
  // v0.40 멀리 있는 보스를 겨눈 탄은 보스까지 날아간다
  const life = from === 'pio' ? Math.max(PLAYER.shotLife * metaMult(state, 'pioRange'), (Math.hypot(target.x - x, ty - y) + 24) / speed) : PLAYER.shotLife;
  state.shots.push({ x, y: y - 6, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life, damage, from, r: radius || (from === 'pio' ? 5 : 4), pierce, hitId: 0 });
}

// 별 파편 4갈래(대각선). 피오의 명중 5번마다 한 번. v0.19 부싯돌(피해 장비)이 파편 피해도 올린다. 처치 원인 star
// v0.22 빛탄 진화라 빛탄(split)의 무기 배율(기본 낮춤·★·빛 머금기, items.weaponPower)을 받는다
function starShards(state, x, y) {
  const spec = EVOLVE.star;
  const damage = spec.damage * gearMult(state, 'damage') * weaponPower(state, 'split');
  for (let i = 0; i < spec.shards; i++) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    state.shots.push({ x, y, vx: Math.cos(angle) * spec.speed, vy: Math.sin(angle) * spec.speed, life: spec.life, damage, from: 'star', r: 3, pierce: 0, hitId: 0 });
  }
  emit(state, 'starShards', { x, y });
}

// 빛탄 갈래에 extra발을 더한다(피오 특기 부채살): 한 줄기면 ±0.08로 둘, 갈래가 있으면 같은 폭(맨 왼쪽~맨 오른쪽)에 n + extra발을 고르게 편다
const SPLIT_PAIR = Object.freeze([-0.08, 0.08]);
const SPLIT_TRIO = Object.freeze([-0.12, 0, 0.12]);
function splitFan(offsets, extra) {
  if (!extra) return offsets;
  if (offsets.length === 1) return extra > 1 ? SPLIT_TRIO : SPLIT_PAIR;
  const count = offsets.length + extra;
  const lo = offsets[0];
  const hi = offsets[offsets.length - 1];
  const out = [];
  for (let i = 0; i < count; i++) out.push(lo + ((hi - lo) * i) / (count - 1));
  return out;
}

export function updateFiring(state, dt) {
  const { player } = state;
  // 실험 판 자동 사격 스위치(v0.15 false: 사격 없음 → v0.16 true: 기본 판 그대로 + 탄막 폭주).
  if (state.experiment && (!EXPERIMENT.autoFire || EXPERIMENT.noFire.includes(state.experiment))) return; // v0.17 다올: 사격 없음
  if (state.stats.exp && overdriveOn(state)) state.stats.exp.overdriveTime = (state.stats.exp.overdriveTime || 0) + dt;
  // v0.27 빛기둥(빛탄 둘째 진화): 등대처럼 도는 빛줄기(evoForms.js). 부챗살은 접고 가장 가까운 적만 가는 빛탄(shots단계)으로 막는다
  const sweeping = isFormB(state, 'split');
  if (sweeping && !state.draft) sweepPillar(state, dt); // v0.36 줍는 판의 진화는 섬광포다(armory.js)
  player.fireCd -= dt;
  if (player.fireCd <= 0) {
    // v0.21 피오 특기 멀리 쏘기: 빛탄 사거리 × pioRange(meta 없으면 1)
    const reach = PLAYER.shotRange * metaMult(state, 'pioRange');
    aimWho(state, 'base');
    const target = state.experiment ? nearestEnemy(state, player.x, player.y, reach) : aimFoe(state, player.x, player.y, reach, null, AIM.far);
    if (target) {
      // v0.19 빛탄은 1단계로 시작한다(1 = 한 줄기, 2 = 3갈래, 3 = 5갈래). 옛 카드 값(0~2)도 같게 읽는다(owned 0이면 1단계).
      // v0.21 단계표는 PIO_WEAPONS.split(4단계 7갈래, 5단계 굵은 탄). 1~3단계 값은 예전 그대로다.
      const splitSpec = PIO_WEAPONS.split;
      const splitLevel = sweeping ? WEAPON_FORMS.split.shots : state.cards.owned.split || 1;
      // v0.21 피오 특기 부채살(pioExtra 1 이상): 모든 단계에서 빛탄 +1발(같은 부채 폭 안에 고르게 다시 편다)
      const offsets = splitFan(byLevel(splitSpec.spread, splitLevel), (metaAdd(state, 'pioExtra') >= 1 ? 1 : 0) + forgeMore(state, 'split')); // 대장간 ★3: 한 발 더
      // v0.19 부싯돌(피해 장비)·등잔 기름(재사용 장비)이 빛탄에도 붙는다(줄 주민 탄은 장비를 받지 않는다)
      // v0.22 무기 배율(기본 낮춤·대장간 ★·빛 머금기)도 쏘는 순간에 싣는다(줄 주민 탄은 무기가 아니라 받지 않는다)
      const damage = PLAYER.shotDamage * byLevel(splitSpec.damageScale, splitLevel) * (state.experiment ? EXPERIMENT.shotDamageScale : 1) * gearMult(state, 'damage') * weaponPower(state, 'split');
      const radius = byLevel(splitSpec.r, splitLevel) * fuseExtra(state, 'split', 'r', 1) * forgeSize(state, 'split');
      // v0.16 탄막 폭주: 발사 ×2, 양옆 두 발 더
      const surge = overdriveOn(state);
      for (const offset of offsets) fire(state, player.x, player.y, target, damage, 'pio', offset, radius);
      if (surge) for (const offset of OVERDRIVE.sideShots) fire(state, player.x, player.y, target, damage, 'pio', offset, radius);
      // v0.21 피오 특기 연사(pioCooldown): 대기 시간에 곱한다. v0.22 빛을 머금은 동안은 × INFUSION.cooldown(기본 연사 5발은 그대로)
      player.fireCd += (1 / (PLAYER.fireRate * (surge ? OVERDRIVE.fireMult : 1))) * gearMult(state, 'cooldown') * metaMult(state, 'pioCooldown') * weaponHaste(state) * forgePace(state, 'split');
      emit(state, 'shot', { x: player.x, y: player.y, from: 'pio' });
    } else {
      player.fireCd = 0.05;
    }
  }
  let fired = 0;
  // 스침 불꽃: 떼기 뒤 3초 동안 줄 주민은 쉰다(쏘지 않는다)
  if (villagersResting(state)) return;
  // v0.19 용감한 주민(구조대): 주민 발사 간격 −25% / −50%
  const brave = itemLevel(state, 'brave');
  const interval = LINE.villagerFireInterval * (brave ? byLevel(PIO_WEAPONS.braveInterval, brave) : 1);
  for (const villager of state.line) {
    if (villager.seal) continue; // v0.21 봉인 상자는 쏘지 않는다
    villager.fireCd -= dt;
    if (villager.fireCd > 0 || villager.joining) continue;
    if (fired >= LINE.villagerShotCapPerTick) break; // 한 틱 발사 상한(성능). 나머지는 다음 틱에 쏜다.
    const target = nearestEnemy(state, villager.x, villager.y, LINE.villagerRange);
    if (!target) {
      villager.fireCd = 0.1;
      continue;
    }
    fire(state, villager.x, villager.y, target, LINE.villagerDamage * (state.experiment ? EXPERIMENT.villagerDamageScale : 1), 'villager');
    villager.fireCd += interval / (overdriveOn(state) ? OVERDRIVE.villagerMult : 1);
    fired++;
  }
}

// 큰 적에게 주는 배수. 쫓아가는 탄은 모두 한 마리에게 박혀서, 그대로 두면 보스 앞에서만 다른 무기의 몇 배가 된다
function shotOnBig(state, shot) {
  if (shot.hops !== undefined) return WEAPON_FORMS.firefly.bossScale;
  return state.draft && shot.from === 'firefly' ? KIT_FIREFLY.boss : 1;
}

export function updateShots(state, dt) {
  const shots = state.shots;
  for (let i = shots.length - 1; i >= 0; i--) {
    const shot = shots[i];
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.life -= dt;
    let hit = false;
    const boss = state.boss;
    if (bossTargetable(boss) && dist2(shot.x, shot.y, boss.x, boss.y - 30) < (boss.radius + shot.r) ** 2) {
      damageBoss(state, shot.damage * shotOnBig(state, shot), shot.from === 'cannon' ? 'cannon' : 'shot', shot.cause || (SHOT_KILL_CAUSES.has(shot.from) ? shot.from : 'shot'));
      if (shot.burst) fireflyBurst(state, shot.x, shot.y); // 도깨비 반딧불
      hit = !hopFirefly(state, shot, null); // v0.27 튀는 반딧불은 보스를 맞힌 뒤에도 다른 적으로 튄다
    } else {
      const fromLine = shot.from === 'pio' || shot.from === 'villager';
      for (const enemy of state.grid.query(shot.x, shot.y, MAX_ENEMY_RADIUS + 30 + shot.r, nearby)) {
        if (enemy.dead || enemy.airborne || enemy.id === shot.hitId) continue;
        if (enemy.practice) continue; // 연습 무리는 어떤 탄도 맞지 않는다(등대 포 포함)
        if (fromLine && shotsPassMoth(state, enemy)) continue; // 실험: 피오·주민 탄은 (끌려간) 나방을 지나친다
        const r = enemy.radius + shot.r;
        if (dist2(shot.x, shot.y, enemy.x, enemy.y - bodyLift(enemy)) > r * r) continue;
        const speed = Math.hypot(shot.vx, shot.vy) || 1;
        // 처치 원인: 등대 포·반딧불·포탑·불새 탄·얼음 조각·별 파편·줄 주민 탄은 따로 센다(무기별 처치 몫)
        // v0.21 탄이 원인을 직접 들고 오면 그것을 쓴다(은하수 별 부스러기: 그림은 별 파편 from 'star', 원인은 milkyDust)
        const cause = shot.cause || (SHOT_KILL_CAUSES.has(shot.from) ? shot.from : 'shot');
        const killed = damageEnemy(state, enemy, enemy.midboss || enemy.radius >= 40 ? shot.damage * shotOnBig(state, shot) : shot.damage, cause, shot.vx / speed, shot.vy / speed);
        // v0.16 불씨 심지: 피오 곁에서 사격으로 쓰러진 적도 심지에 불씨를 떨군다(사격과 떼기가 서로 먹여 준다)
        if (killed && state.heat && shot.from !== 'cannon') heatFromKill(state, enemy);
        if (shot.from === 'cannon') splash(state, shot.x, shot.y);
        if (shot.burst) fireflyBurst(state, shot.x, shot.y); // v0.19 도깨비 반딧불: 맞힌 자리에서 펑
        if (shot.from === 'pio' && isEvolved(state, 'split')) {
          state.starCount = (state.starCount || 0) + 1;
          if (state.starCount % EVOLVE.star.every === 0) starShards(state, shot.x, shot.y);
        }
        if (hopFirefly(state, shot, enemy)) break; // v0.27 튀는 반딧불: 다음 적으로 꺾는다
        if (shot.pierce > 0) {
          // 꿰뚫고 계속 날아간다(같은 적을 두 번 맞히지 않게 기억).
          shot.pierce -= 1;
          shot.hitId = enemy.id;
          emit(state, 'shotHit', { x: shot.x, y: shot.y, from: shot.from });
          break;
        }
        hit = true;
        break;
      }
    }
    if (hit) {
      emit(state, 'shotHit', { x: shot.x, y: shot.y, from: shot.from });
      shots.splice(i, 1);
    } else if (shot.life <= 0) {
      shots.splice(i, 1);
    }
  }
}

function splash(state, x, y) {
  for (const enemy of state.grid.query(x, y, 40, nearby)) {
    if (enemy.dead || dist2(x, y, enemy.x, enemy.y) > 28 * 28) continue;
    damageEnemy(state, enemy, 20, 'cannon');
  }
}

// 꼬리 등불 카드: 꼬리 3명(5명)이 주변을 0.5초마다 태운다.
export function updateTailLantern(state, dt) {
  const level = state.cards.owned.tailLantern;
  if (!level || !state.line.length) return;
  state.tailTimer = (state.tailTimer || 0) - dt;
  if (state.tailTimer > 0) return;
  state.tailTimer = 0.5;
  const comet = state.cards.evolved.tailLantern;
  const count = Math.min(state.line.length, comet ? EVOLVE.comet.tail : level === 1 ? 3 : 5);
  const reach = comet ? EVOLVE.comet.radius : 40;
  for (let i = state.line.length - count; i < state.line.length; i++) {
    const villager = state.line[i];
    for (const enemy of state.grid.query(villager.x, villager.y, reach + MAX_ENEMY_RADIUS, nearby)) {
      if (enemy.dead) continue;
      const r = reach + enemy.radius;
      if (dist2(villager.x, villager.y, enemy.x, enemy.y) > r * r) continue;
      damageEnemy(state, enemy, 6, 'tail', 0, 0, 0);
    }
  }
  emit(state, 'tailPulse', { count });
}

// 불꼬리 혜성(꼬리 등불 진화): 꼬리를 덮치려는(예고·돌진 중) 꼬리물이를 0.25초마다 30씩 태운다.
export function updateComet(state, dt) {
  if (!state.cards.evolved.tailLantern || !state.line.length) return;
  state.cometTimer = (state.cometTimer || 0) - dt;
  if (state.cometTimer > 0) return;
  state.cometTimer = EVOLVE.comet.interval;
  const spec = EVOLVE.comet;
  const count = Math.min(state.line.length, spec.tail);
  const burned = new Set(); // 꼬리 여러 명 곁에 있어도 한 틱에 한 번만 태운다
  for (let i = state.line.length - count; i < state.line.length; i++) {
    const villager = state.line[i];
    for (const enemy of state.grid.query(villager.x, villager.y, spec.radius + MAX_ENEMY_RADIUS, nearby)) {
      if (enemy.dead || burned.has(enemy) || enemy.kind !== 'biter' || (enemy.state !== 'telegraph' && enemy.state !== 'dash')) continue;
      const r = spec.radius + enemy.radius;
      if (dist2(villager.x, villager.y, enemy.x, enemy.y) > r * r) continue;
      burned.add(enemy);
      damageEnemy(state, enemy, spec.damage, 'comet', 0, 0, 0);
      emit(state, 'cometBurn', { x: enemy.x, y: enemy.y });
    }
  }
}

// ── v0.19 등대 포(Core-A): 등대 아이템 cannon 1~3단계(state.cards.owned.cannon) ──
// 1단계 3초·2단계 2초마다 등대 300 안 적 하나에 40(빛갉이 먼저, 맞은 자리 둘레 20은 splash). 3단계는 포 2문(쌍둥이 포가 1초 엇박으로 쏜다).
// 도담(NPC)의 선물은 등대 포 +1단계, 금빛 선물 쌍둥이 포는 3단계다(lighthouse.js). 옛 gifts.cannon·goldGifts.cannon 플래그는 기록용이다.
import { ECONOMY } from './config.js';

const lighthouseCannonQuery = [];

export function updateCannon(state, dt) {
  const level = state.cards.owned.cannon || 0;
  if (!level) return;
  const lighthouse = state.lighthouse;
  lighthouse.cannonTimer -= dt;
  if (lighthouse.cannonTimer > 0) return;
  const spec = ECONOMY.cannon;
  lighthouse.cannonTimer = spec.interval[Math.min(spec.interval.length, level) - 1];
  fireLighthouseCannon(state, lighthouse.x, lighthouse.y - 60, false);
  // 쌍둥이 포는 큰 포가 쏜 뒤 1초에 쏜다(박자가 겹치지 않게)
  if (level >= 3) lighthouse.twinTimer = spec.twinOffset;
}

// 쌍둥이 포(3단계): 빛갉이 다음으로 꼬리물이를 먼저 노린다(옛 금빛 선물 쌍둥이 포의 성격)
export function updateTwinCannon(state, dt) {
  if ((state.cards.owned.cannon || 0) < 3) return;
  const lighthouse = state.lighthouse;
  lighthouse.twinTimer -= dt;
  if (lighthouse.twinTimer > 0) return;
  lighthouse.twinTimer = ECONOMY.cannon.interval[2];
  fireLighthouseCannon(state, lighthouse.x + 26, lighthouse.y - 52, true);
}

// 포탄 한 발. 목표 순서: 빛갉이(가까운 것) → (쌍둥이) 꼬리물이 → 가까운 적 → 다른 적이 없을 때만 보스.
function fireLighthouseCannon(state, ox, oy, twin) {
  const lighthouse = state.lighthouse;
  const spec = ECONOMY.cannon;
  const r2 = spec.range * spec.range;
  let target = null;
  let best = Infinity;
  for (const enemy of state.grid.query(lighthouse.x, lighthouse.y, spec.range, lighthouseCannonQuery)) {
    if (enemy.dead || enemy.practice) continue;
    const d2 = dist2(enemy.x, enemy.y, lighthouse.x, lighthouse.y);
    if (d2 > r2) continue;
    const rank = enemy.kind === 'gnawer' ? 0 : twin && enemy.kind === 'biter' ? 1 : 2;
    const score = rank * 1e7 + d2;
    if (score < best) {
      best = score;
      target = enemy;
    }
  }
  const boss = state.boss;
  if (!target && bossTargetable(boss) && dist2(boss.x, boss.y, lighthouse.x, lighthouse.y) < r2) target = boss;
  if (!target) return false;
  const ty = target.y - bodyLift(target);
  const angle = Math.atan2(ty - oy, target.x - ox);
  state.shots.push({ x: ox, y: oy, vx: Math.cos(angle) * spec.speed, vy: Math.sin(angle) * spec.speed, life: 1.1, damage: spec.damage, from: 'cannon', r: 7, pierce: 0, hitId: 0 });
  emit(state, 'cannon', { x: ox, y: oy, count: 1, twin, tx: target.x, ty, target: target.kind || null });
  return true;
}
