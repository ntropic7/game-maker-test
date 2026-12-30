// v0.33 물때: 갯마을의 규칙 하나(수치 config TIDE, 땅 높이 tideField.js, 자리 shoreMap.js). 설계 docs/design/afterlight-v034-boat-village.md
//   밀물(high)  섬만 마른 땅이다. 배를 몰고 다닌다(sail.js). 물에 뜬 사람과 항아리가 떠내려온다. 막은 밀물로 시작한다
//   빠짐(ebb)   물이 빠진다. 배가 갯벌에 얹히면 내려 걷는다. 못 나간 날치는 갯벌에 남는다
//   썰물(low)   갯벌이 다 드러난다. 진주조개와 사람이 갯벌에 있다
//   예고(warn)  뱃고동이 울리고 갯골에 물이 찬다
//   물마루(wave) 물이 섬 쪽으로 밀려든다. 물마루가 지나가는 자리의 벌레는 쓸려 가고, 나는 배에 올라 물마루를 탄다
// 돌아서는 때는 시간표가 정한다(shoreTable.js SHORE_TURNS). 막 보스는 제 물때를 붙잡고, 반쯤 다치면 물이 번갈아 드나든다(tideWant).
// 상태: state.tide = { phase, t, dur(붙잡혀 있으면 Infinity), level 0~1(물 높이), n(몇 번째 밀물), rode(이번 물마루를 탔다), soak, fight: { id, at } | null(반쯤 다친 보스),
//                    shells: [{ id, x, y, open }], jars: [{ id, x, y, vx, vy }] }
// 사람: villager.wet(물에 떠 있다)
// 적: enemy.wet(물속에 있다) · enemy.wade(걸음 배율, enemies.fieldSlow가 읽는다)
// 사건: tidePhase { phase, dur, n } · tideRide { x, y }(물마루를 탔다) · tideBoss { x, y, id } · tideSweep { x, y, count } · tideHaul { count, pearls, coins } · shellOpen { id, x, y, drop } · jarOpen { id, x, y, drop } · 쓸려 간 벌레는 enemyKilled { cause: 'tide' }
import { ECONOMY, PLAYER, SAIL, TIDE } from './config.js';
import { TAU, clamp, dist2 } from './math.js';
import { emit } from './run.js';
import { damageEnemy, killEnemy } from './damage.js';
import { dropFrom } from './line.js';
import { addPickup } from './loot.js';
import { landEdge, tideHeight, towardLand, wetAt } from './tideField.js';
import { SHORE_TURNS } from './shoreTable.js';
import { stepInfo } from './difficulty.js';
import { atSea } from './sail.js';
import { castAway } from './sailRam.js';

const TD_NEXT = Object.freeze({ low: 'warn', warn: 'wave', wave: 'high', high: 'ebb', ebb: 'low' });
const TD_FLY = new Set(['owl', 'bat']); // 물에 닿지 않는다
const TD_SWIM = new Set(['wisp', 'spider', 'boar', 'fish']); // 헤엄친다: 해파리 · 주꾸미 · 갯가재 · 날치
const TD_WASH = 0.3; // 물마루가 도는 동안 줄을 살피는 간격(초): 한 틱에 한 명씩 떨어지면 소리와 알림이 쏟아진다
const tdSwims = enemy => TD_SWIM.has(enemy.kind) || TD_SWIM.has(enemy.look);
const tdSafe = enemy => TD_FLY.has(enemy.kind) || tdSwims(enemy) || enemy.look === 'clam' || enemy.phase === 'air'; // 조개는 바닥을 꽉 문다
const tdDir = { x: 0, y: 0 };
// 물이 다 차도 젖지 않을 자리에 서 있는가. 갯벌에 서 있으면 곧 배에 오르므로 그 사이 뒤에 선 사람을 물살에 놓치지 않는다
const tdDry = state => !atSea(state) && tideHeight(state.player.x, state.player.y) >= 1 - TIDE.shallow;
const tdEase = k => k * k * (3 - 2 * k);

export function setupTide(state) {
  if (!state.night.shells) return;
  state.tide = {
    phase: 'high', t: 0, dur: SHORE_TURNS[1][0], level: 1, n: 1, rode: true, caught: 0, soak: 0, washAt: 0, fight: null,
    shells: state.night.shells.map((spot, i) => ({ id: i + 1, x: spot.x, y: spot.y, open: false })),
    jars: [],
  };
  state.stats.tide = { swept: 0, best: 0, pearls: 0, shells: 0, jars: 0 };
}

// 지금 있어야 할 물때 { phase: 'high' | 'low', left(돌아서기까지 초. 붙잡혀 있으면 Infinity) }
export function tideWant(state) {
  const { tide } = state;
  const mb = state.director && state.director.midboss;
  const boss = mb && !mb.dead ? mb : state.boss;
  // 마지막 보스가 쓰러지면 바다가 잔잔해진다: 물이 그대로 멈추고, 누리를 데려간다
  if (boss && boss === state.boss && boss.state === 'dead') return { phase: tide.phase === 'low' || tide.phase === 'ebb' ? 'low' : 'high', left: Infinity };
  if (boss) {
    const home = boss.sea ? 'high' : 'low';
    if (boss.hp > boss.maxHp * 0.5) return { phase: home, left: Infinity };
    // 반쯤 다친 순간부터 제 물때가 아닌 쪽 → 제 물때 → … 로 번갈아 든다
    if (!tide.fight || tide.fight.id !== boss.id) tide.fight = { id: boss.id, at: state.t };
    const away = home === 'high' ? 'low' : 'high';
    const lap = TIDE.fight.high + TIDE.fight.low;
    const at = (state.t - tide.fight.at) % lap;
    return at < TIDE.fight[away] ? { phase: away, left: TIDE.fight[away] - at } : { phase: home, left: lap - at };
  }
  const turns = SHORE_TURNS[state.act || 1] || SHORE_TURNS[3];
  const at = state.t - (state.actAt || 0);
  let i = 0;
  while (i < turns.length && at >= turns[i]) i += 1;
  return { phase: i % 2 ? 'low' : 'high', left: i < turns.length ? turns[i] - at : Infinity };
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
  tide.t += dt;
  // 밀물과 썰물은 시간표가 돌아서라고 할 때까지 머문다. 그 사이의 셋(빠짐 · 예고 · 물마루)은 제 길이대로 흐른다
  let turn = tide.t >= tide.dur;
  if (tide.phase === 'high' || tide.phase === 'low') {
    const want = tideWant(state);
    turn = want.phase !== tide.phase;
    tide.dur = tide.t + (turn ? 0 : want.left);
  }
  if (turn) enterPhase(state, tide, TD_NEXT[tide.phase]);
  const first = turn;
  tide.level = tideLevel(tide.phase, clamp(tide.t / tide.dur, 0, 1));
  if (tide.phase === 'wave') sweep(state, tide, first);
  wadeAll(state, tide);
  if (state.phase !== 'playing') return;
  washLine(state, tide, dt);
  floatPeople(state, tide, dt);
  touchShells(state, tide);
  driftJars(state, tide, dt);
}

function enterPhase(state, tide, phase) {
  tide.phase = phase;
  tide.t = 0;
  tide.dur = TIDE[phase] ?? tideWant(state).left;
  if (phase === 'warn') {
    tide.n += 1;
    tide.rode = false;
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
  if (phase === 'high' && state.phase === 'playing') {
    bringJars(state, tide);
    castAway(state, SAIL.castaway.groups);
  }
  // 조개는 물에 잠겨 있던 동안 다시 입을 다물었다(다 빠진 뒤에 닫으면 물이 빠지는 동안 연 조개를 한 번 더 열 수 있다)
  if (phase === 'ebb') for (const shell of tide.shells) shell.open = false;
  if (phase === 'low') strandBoss(state);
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
    if (enemy.dead || enemy.practice || enemy.sweptN === tide.n || tdSafe(enemy)) continue;
    if (enemy.midboss) {
      // 막 보스는 물마루를 뛰어넘어도 밀려드는 물에 내려앉으면 휘청인다(뛰는 때에 따라 틈이 생기고 말고 하지 않게)
      if (enemy.airborne || enemy.sea || tideHeight(enemy.x, enemy.y) >= tide.level) continue;
      enemy.sweptN = tide.n;
      enemy.shellStaggerUntil = state.t + TIDE.boss;
      emit(state, 'tideBoss', { x: enemy.x, y: enemy.y, id: enemy.id });
      continue;
    }
    if (!caught(enemy.x, enemy.y)) continue;
    enemy.sweptN = tide.n;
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
  // 물마루가 나를 배에 태워 밀어 준다: 한동안 더 빠르다
  if (!tide.rode && caught(player.x, player.y)) {
    tide.rode = true;
    state.sail.surf = SAIL.surf;
    emit(state, 'tideRide', { x: player.x, y: player.y });
  }
  if (tide.t < tide.washAt || !tdDry(state)) return;
  tide.washAt = tide.t + TD_WASH;
  const index = state.line.findIndex(villager => villager.named !== 'nuri' && !villager.joining && tideHeight(villager.x, villager.y) < tide.level - TIDE.shallow);
  if (index >= 0) dropFrom(state, index, 'tide');
}

function wadeAll(state, tide) {
  const deep = tide.level > TIDE.warnLevel;
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    enemy.wet = deep && tideHeight(enemy.x, enemy.y) < tide.level - TIDE.shallow;
    enemy.wade = !enemy.wet || enemy.midboss || TD_FLY.has(enemy.kind) ? 1 : tdSwims(enemy) ? TIDE.swim : TIDE.mob;
  }
}

// 나는 섬에 올랐는데 줄 끝이 물속에 있으면 끝 사람부터 떠내려간다(다시 닿으면 돌아온다)
function washLine(state, tide, dt) {
  const tail = state.line[state.line.length - 1];
  if (!tail || tail.named === 'nuri' || !tdDry(state) || !wetAt(state, tail.x, tail.y)) {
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

// 물이 다 찼다: 내 둘레의 물 위에 항아리가 띄엄띄엄 떠서 천천히 흘러간다
function bringJars(state, tide) {
  const { player, rng, world } = state;
  const { count, from, speed } = TIDE.jars;
  const base = rng.range(0, TAU);
  tide.jars.length = 0;
  for (let tries = 0; tries < 60 && tide.jars.length < count; tries++) {
    const a = base + (tide.jars.length * TAU) / count + tries * 0.37 + rng.range(-0.3, 0.3);
    const r = rng.range(from[0], from[1]);
    const x = player.x + Math.cos(a) * r;
    const y = player.y + Math.sin(a) * r;
    if (x < 60 || y < 90 || x > world.width - 60 || y > world.height - 60 || landEdge(x, y) < 46) continue;
    if (tide.jars.some(jar => dist2(jar.x, jar.y, x, y) < 150 * 150)) continue;
    const way = rng.range(0, TAU);
    tide.jars.push({ id: tide.n * 10 + tide.jars.length, x, y, vx: Math.cos(way) * speed, vy: Math.sin(way) * speed });
  }
}

function driftJars(state, tide, dt) {
  const { player } = state;
  const reach = ((atSea(state) ? SAIL.scoop * 0.8 : TIDE.jars.r) + PLAYER.radius) ** 2;
  for (let i = tide.jars.length - 1; i >= 0; i--) {
    const jar = tide.jars[i];
    // 물가 앞에서는 멎는다. 물이 빠지면 그 자리에 얹힌다
    if (tide.level > 0.6 && landEdge(jar.x + jar.vx * 2, jar.y + jar.vy * 2) > 24) {
      jar.x += jar.vx * dt;
      jar.y += jar.vy * dt;
    }
    if (dist2(jar.x, jar.y, player.x, player.y) > reach) continue;
    tide.jars.splice(i, 1);
    state.stats.tide.jars += 1;
    emit(state, 'jarOpen', { id: jar.id, x: jar.x, y: jar.y, ...seaLoot(state, TIDE.jars.drops, jar) });
  }
}

// 화면이 읽는 물때: left = 이 때가 끝날 때까지(초. 보스가 붙잡고 있으면 null), k = 0~1
export function tideHud(state) {
  const { tide } = state;
  if (!tide) return null;
  return { phase: tide.phase, left: Number.isFinite(tide.dur) ? Math.max(0, tide.dur - tide.t) : null, k: Number.isFinite(tide.dur) ? clamp(tide.t / tide.dur, 0, 1) : 0, n: tide.n, wet: wetAt(state, state.player.x, state.player.y), pearls: state.stats.tide.pearls };
}
