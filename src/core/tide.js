// v0.33 물때: 갯마을의 규칙 하나(수치 config TIDE, 땅 높이 tideField.js, 자리 shoreMap.js). 설계 docs/design/afterlight-v033-road-and-bosses.md §4
//   썰물(low)   갯벌이 다 드러난다. 진주조개와 사람이 갯벌에 있다
//   예고(warn)  뱃고동이 울리고 갯골에 물이 찬다. 뭍으로 올라갈 시간이다
//   물마루(wave) 물이 섬 쪽으로 밀려든다. 물마루가 지나가는 자리의 벌레는 쓸려 가고, 나도 맞으면 하트를 잃고 뒤에 선 사람을 놓친다
//   밀물(high)  섬과 둑길만 마른 땅이다. 물속에서는 걸음이 느리고, 오래 있으면 줄 끝 사람이 떠내려간다. 물에 뜬 것은 뭍으로 밀려온다. 항아리 셋이 떠내려온다
//   빠짐(ebb)   물이 빠진다. 조개가 다시 입을 다문다
// 떼를 갯벌로 끌고 나갔다가 물이 들기 직전에 섬으로 올라오면 떼가 통째로 쓸려 간다: 이 마을에서 제일 센 무기는 바다다.
// 상태: state.tide = { phase, t, dur, level 0~1(물 높이), n(몇 번째 밀물), hit, soak, shells: [{ id, x, y, open }], jars: [{ id, x, y, tx, ty, rest(물가에 멎었다) }] }
// 사람: villager.wet(물에 떠 있다)
// 적: enemy.wet(물속에 있다) · enemy.wade(걸음 배율, enemies.fieldSlow가 읽는다)
// 사건: tidePhase { phase, dur, n } · tideHit { x, y } · tideBoss { x, y, id } · tideSweep { x, y, count } · tideHaul { count, pearls, coins } · shellOpen { id, x, y, drop } · jarOpen { id, x, y, drop } · 쓸려 간 벌레는 enemyKilled { cause: 'tide' }
import { ECONOMY, PLAYER, TIDE } from './config.js';
import { TAU, clamp, dist2 } from './math.js';
import { emit } from './run.js';
import { damageEnemy, killEnemy } from './damage.js';
import { dropFrom } from './line.js';
import { hurtPlayer } from './player.js';
import { addPickup } from './loot.js';
import { isleEdge, landEdge, tideHeight, towardLand, wetAt } from './tideField.js';
import { SHORE_ISLES } from './shoreMap.js';
import { stepInfo } from './difficulty.js';

const TD_NEXT = Object.freeze({ low: 'warn', warn: 'wave', wave: 'high', high: 'ebb', ebb: 'low' });
const TD_FLY = new Set(['owl', 'bat']); // 물에 닿지 않는다
const TD_SWIM = new Set(['wisp']); // 물에서 산다
const TD_WASH = 0.3; // 물마루가 도는 동안 줄을 살피는 간격(초): 한 틱에 한 명씩 떨어지면 소리와 알림이 쏟아진다
const tdSafe = enemy => TD_FLY.has(enemy.kind) || TD_SWIM.has(enemy.kind) || enemy.look === 'clam' || enemy.phase === 'air'; // 조개는 바닥을 꽉 문다
const tdDir = { x: 0, y: 0 };
const tdEase = k => k * k * (3 - 2 * k);

export function setupTide(state) {
  if (!state.night.shells) return;
  state.tide = {
    phase: 'low', t: 0, dur: TIDE.first, level: 0, n: 0, hit: false, caught: 0, soak: 0, washAt: 0,
    shells: state.night.shells.map((spot, i) => ({ id: i + 1, x: spot.x, y: spot.y, open: false })),
    jars: [],
  };
  state.stats.tide = { swept: 0, best: 0, pearls: 0, shells: 0, jars: 0, hits: 0 };
}

export function tideLevel(phase, k) {
  if (phase === 'warn') return TIDE.warnLevel * tdEase(k);
  if (phase === 'wave') return TIDE.warnLevel + (1 - TIDE.warnLevel) * k;
  if (phase === 'high') return 1;
  if (phase === 'ebb') return 1 - tdEase(k);
  return 0;
}

export function updateTide(state, dt) {
  const { tide } = state;
  if (!tide || !(dt > 0)) return;
  // 마지막 보스가 쓰러지면 바다가 잔잔해진다: 물이 빠진 채로 누리를 데려간다
  const calm = Boolean(state.boss && state.boss.state === 'dead');
  if (calm && tide.phase !== 'low' && tide.phase !== 'ebb') enterPhase(state, tide, 'ebb');
  if (!calm || tide.phase !== 'low') tide.t += dt;
  let first = false;
  if (tide.t >= tide.dur) {
    enterPhase(state, tide, TD_NEXT[tide.phase]);
    first = true;
  }
  tide.level = tideLevel(tide.phase, clamp(tide.t / tide.dur, 0, 1));
  if (tide.phase === 'wave') sweep(state, tide, first);
  wadeAll(state, tide);
  if (state.phase !== 'playing') return;
  washLine(state, tide, dt);
  floatPeople(state, tide, dt);
  floatPickups(state, tide, dt);
  touchShells(state, tide);
  driftJars(state, tide, dt);
}

function enterPhase(state, tide, phase) {
  tide.phase = phase;
  tide.t = 0;
  tide.dur = TIDE[phase];
  if (phase === 'warn') {
    tide.n += 1;
    tide.hit = false;
    tide.washAt = 0;
    tide.caught = 0;
  }
  // 물마루가 섬에 닿았다: 한 번에 많이 쓸어 보냈으면 진주가 남는다
  if (phase === 'high' && tide.caught) {
    let pearls = 0;
    for (const [need, gain] of TIDE.haul) if (tide.caught >= need) pearls = gain;
    state.stats.tide.pearls += pearls;
    state.stats.tide.best = Math.max(state.stats.tide.best, tide.caught);
    if (pearls) emit(state, 'tideHaul', { count: tide.caught, pearls, coins: pearls * TIDE.pearl });
  }
  if (phase === 'wave') tide.jars.length = 0;
  if (phase === 'high' && state.phase === 'playing') bringJars(state, tide);
  if (phase === 'low') {
    for (const shell of tide.shells) shell.open = false;
    strandBoss(state);
  }
  emit(state, 'tidePhase', { phase, dur: tide.dur, n: tide.n });
}

// 물이 다 빠지면 바다에서 온 보스(왕문어 · 이무기)는 갯벌에 얹혀 잠깐 힘을 못 쓴다. 왕집게는 거꾸로 물마루에 휘청인다(sweep)
function strandBoss(state) {
  const mb = state.director.midboss;
  if (mb && !mb.dead && mb.sea && !mb.airborne) {
    mb.shellStaggerUntil = state.t + TIDE.boss;
    emit(state, 'tideBoss', { x: mb.x, y: mb.y, id: mb.id });
  }
  const { boss } = state;
  if (boss && boss.sea && boss.state !== 'dead' && boss.state !== 'enter') boss.stranded = state.t + 4; // 잠겨 있으면 솟아오른 다음(boss.js)
}

// 물마루가 지나가는 띠. 물마루가 생기는 순간에는 그때까지 잠긴 바닥이 모두 든다
function sweep(state, tide, first) {
  const from = first ? -1 : tide.level - TIDE.band;
  const caught = (x, y) => {
    const h = tideHeight(x, y);
    return h < tide.level && h > from;
  };
  let count = 0;
  let sx = 0;
  let sy = 0;
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.practice || enemy.sweptN === tide.n || tdSafe(enemy) || !caught(enemy.x, enemy.y)) continue;
    enemy.sweptN = tide.n;
    if (enemy.midboss) {
      if (!enemy.airborne && !enemy.sea) {
        enemy.shellStaggerUntil = state.t + TIDE.boss;
        emit(state, 'tideBoss', { x: enemy.x, y: enemy.y, id: enemy.id });
      }
      continue;
    }
    // 물에 밀려 뭍 쪽으로 넘어진다(그림이 읽는 방향)
    towardLand(enemy.x, enemy.y, tdDir);
    if (enemy.elite || enemy.guest) {
      enemy.stun = Math.max(enemy.stun, TIDE.eliteStun);
      damageEnemy(state, enemy, enemy.maxHp * TIDE.elite, 'tide', tdDir.x, tdDir.y, 14);
      continue;
    }
    enemy.hitX = tdDir.x;
    enemy.hitY = tdDir.y;
    killEnemy(state, enemy, 'tide');
    count += 1;
    sx += enemy.x;
    sy += enemy.y;
  }
  if (count) {
    state.stats.tide.swept += count;
    tide.caught += count;
    emit(state, 'tideSweep', { x: sx / count, y: sy / count, count });
  }
  if (state.phase !== 'playing') return;
  const { player } = state;
  if (!tide.hit && caught(player.x, player.y) && hurtPlayer(state, 'tide')) {
    tide.hit = true;
    state.stats.tide.hits += 1;
    emit(state, 'tideHit', { x: player.x, y: player.y });
  }
  if (tide.t < tide.washAt) return;
  tide.washAt = tide.t + TD_WASH;
  const index = state.line.findIndex(villager => villager.named !== 'nuri' && !villager.joining && tideHeight(villager.x, villager.y) < tide.level - TIDE.shallow);
  if (index >= 0) dropFrom(state, index, 'tide');
}

function wadeAll(state, tide) {
  const deep = tide.level > TIDE.warnLevel;
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    enemy.wet = deep && tideHeight(enemy.x, enemy.y) < tide.level - TIDE.shallow;
    enemy.wade = !enemy.wet || enemy.midboss || TD_FLY.has(enemy.kind) ? 1 : TD_SWIM.has(enemy.kind) ? TIDE.swim : TIDE.mob;
  }
}

// 물속에 오래 서 있으면 줄 끝 사람부터 떠내려간다(다시 닿으면 돌아온다)
function washLine(state, tide, dt) {
  const tail = state.line[state.line.length - 1];
  if (!tail || tail.named === 'nuri' || state.cards.gifts.song || !wetAt(state, tail.x, tail.y)) {
    tide.soak = 0;
    return;
  }
  tide.soak += dt;
  if (tide.soak < TIDE.hold) return;
  tide.soak -= TIDE.drift;
  dropFrom(state, state.line.length - 1, 'tide');
}

// 갯벌에서 기다리는 사람은 물이 들면 나무토막을 잡고 떠 있다(잃지 않는다). 물에 떨어진 사람은 가까운 뭍으로 밀려온다
function floatPeople(state, tide, dt) {
  const deep = tide.level > TIDE.warnLevel;
  for (const villager of state.lost) {
    villager.wet = deep && !villager.carried && !villager.caged && tideHeight(villager.x, villager.y) < tide.level;
    if (!villager.wet) { villager.adrift = false; continue; }
    if (villager.status === 'dropped') villager.adrift = true;
    if (!villager.adrift) continue;
    if (villager.status === 'hiding') { villager.status = 'lost'; villager.canRejoin = false; }
    towardLand(villager.x, villager.y, tdDir);
    villager.x += tdDir.x * TIDE.float * 0.5 * dt;
    villager.y += tdDir.y * TIDE.float * 0.5 * dt;
  }
}

// 물에 뜬 빛 방울과 물건은 가까운 뭍으로 밀려온다: 바다가 잡은 몫도 내 것이다
function floatPickups(state, tide, dt) {
  if (tide.level <= TIDE.warnLevel) return;
  for (const pickup of state.pickups) {
    if (pickup.fly || tideHeight(pickup.x, pickup.y) >= Math.min(1, tide.level)) continue;
    towardLand(pickup.x, pickup.y, tdDir);
    pickup.x += tdDir.x * TIDE.float * dt;
    pickup.y += tdDir.y * TIDE.float * dt;
  }
}

function touchShells(state, tide) {
  const { player } = state;
  const reach = (TIDE.shellR + PLAYER.radius) ** 2;
  for (const shell of tide.shells) {
    if (shell.open || dist2(shell.x, shell.y, player.x, player.y) > reach || wetAt(state, shell.x, shell.y)) continue;
    shell.open = true;
    state.stats.tide.shells += 1;
    emit(state, 'shellOpen', { id: shell.id, x: shell.x, y: shell.y, ...seaLoot(state, TIDE.drops, shell) });
  }
}

// 조개와 항아리에 든 것 하나. 진주는 그 자리에서 내 것이 되고(판이 끝날 때 엽전), 나머지는 그 앞에 떨어진다
function seaLoot(state, drops, at) {
  let roll = state.rng.next();
  let kind = drops[0][0];
  for (const [id, chance] of drops) {
    roll -= chance;
    if (roll < 0) {
      kind = id;
      break;
    }
  }
  if (kind === 'heal' && !stepInfo(state).healMin && !state.rng.chance(TIDE.moonHeal)) kind = 'pearl'; // 5단계: 등대가 못 주는 하트가 갯벌에서 드물게 나온다
  if (kind === 'pearl') state.stats.tide.pearls += 1;
  else addPickup(state, kind, at.x, clamp(at.y + ECONOMY.pickups.dropOffset, 30, state.world.height - 16), kind === 'heal' ? ECONOMY.pickups.heal : kind === 'pouch' ? ECONOMY.pickups.pouchLight : 0);
  return { drop: kind, coins: kind === 'pearl' ? TIDE.pearl : 0 };
}

// 물이 다 찼다: 내가 있는 섬의 세 쪽 물 위에 항아리가 하나씩 떠 있다가 밀려온다
function bringJars(state, tide) {
  const { player, rng } = state;
  const { count, from } = TIDE.jars;
  let isle = SHORE_ISLES[0];
  for (const item of SHORE_ISLES) if (isleEdge(item, player.x, player.y) < isleEdge(isle, player.x, player.y)) isle = item;
  const base = rng.range(0, TAU);
  tide.jars.length = 0;
  // 세 쪽에 하나씩. 둑길 위나 맵 밖이면 조금씩 돌려 가며 다시 고른다
  for (let tries = 0; tries < 40 && tide.jars.length < count; tries++) {
    const a = base + (tide.jars.length * TAU) / count + tries * 0.37 + rng.range(-0.3, 0.3);
    const far = rng.range(from[0], from[1]);
    let r = Math.min(isle.rx, isle.ry);
    while (r < 700 && isleEdge(isle, isle.x + Math.cos(a) * r, isle.y + Math.sin(a) * r) < far) r += 8;
    const x = isle.x + Math.cos(a) * r;
    const y = isle.y + Math.sin(a) * r;
    if (landEdge(x, y) < far * 0.6 || x < 24 || y < 40 || x > state.world.width - 24 || y > state.world.height - 24) continue;
    if (tide.jars.some(jar => dist2(jar.x, jar.y, x, y) < 130 * 130)) continue;
    tide.jars.push({ id: tide.n * 10 + tide.jars.length, x, y, tx: isle.x, ty: isle.y, rest: false }); // 그 섬 쪽으로 밀려가다 물가에서 멎는다
  }
}

function driftJars(state, tide, dt) {
  const { player } = state;
  const reach = (TIDE.jars.r + PLAYER.radius) ** 2;
  for (let i = tide.jars.length - 1; i >= 0; i--) {
    const jar = tide.jars[i];
    if (!jar.rest) {
      const dx = jar.tx - jar.x;
      const dy = jar.ty - jar.y;
      const d = Math.hypot(dx, dy);
      if (d < 1 || landEdge(jar.x, jar.y) <= 9 || tide.phase === 'low') jar.rest = true;
      else {
        jar.x += (dx / d) * TIDE.jars.speed * dt;
        jar.y += (dy / d) * TIDE.jars.speed * dt;
      }
    }
    if (dist2(jar.x, jar.y, player.x, player.y) > reach) continue;
    tide.jars.splice(i, 1);
    state.stats.tide.jars += 1;
    emit(state, 'jarOpen', { id: jar.id, x: jar.x, y: jar.y, ...seaLoot(state, TIDE.jars.drops, jar) });
  }
}

// 화면이 읽는 물때: left = 이 때가 끝날 때까지(초), k = 0~1
export function tideHud(state) {
  const { tide } = state;
  if (!tide) return null;
  return { phase: tide.phase, left: Math.max(0, tide.dur - tide.t), k: clamp(tide.t / tide.dur, 0, 1), n: tide.n, wet: wetAt(state, state.player.x, state.player.y), pearls: state.stats.tide.pearls };
}
