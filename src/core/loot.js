// v0.19 처치 보상과 상자 떨구기(땅에 물건을 놓기만 한다). damage.js가 부르므로 damage.js를 import하지 않는다(순환 방지).
// 줍기·효과는 pickups.js. 설계: afterlight-v019-stage1.md §5.
// 땅 물건 state.pickups = [{ id, kind: 'mote'|'heal'|'magnet'|'bomb'|'pouch'|'chest'|'goldChest', x, y, value, born, fly?, merged? }]
import { ECONOMY, META } from './config.js';
import { MOTE_VALUES, itemsOn, itemChar } from './items.js';
import { emit, newId, addLight, showTip, announce, makeVillager } from './run.js';
import { clamp, dist2 } from './math.js';
import { blocked, projectToLand } from './terrain.js';
import { metaTakeSeal, metaSealLog, metaIsLegend, metaNoteSealLost, metaSay } from './meta.js';
import { GROWTH_COPY } from './growthCopy.js';

// 땅 위 자리 맞추기: 맵 안으로, 나루면 물 밖 기슭으로(주울 수 없는 자리에 떨어지지 않게)
function lootGroundSpot(state, x, y, edge = 16) {
  let gx = clamp(x, edge, state.world.width - edge);
  let gy = clamp(y, edge + 8, state.world.height - edge);
  if (state.terrain && blocked(state, gx, gy)) {
    const land = projectToLand(state, gx, gy, 'person', gy);
    gx = land.x;
    gy = land.y;
  }
  return { x: gx, y: gy };
}

// 땅 물건 하나 놓기(자리는 그대로 쓴다)
export function addPickup(state, kind, x, y, value = 0) {
  const pickup = { id: newId(state), kind, x, y, value, born: state.t };
  state.pickups.push(pickup);
  return pickup;
}

// 빛 방울 하나. 동시 상한을 넘으면 새 방울 값을 가장 가까운 방울에 더한다(합쳐진 방울은 값이 커서 크게 그린다).
function placeMotePickup(state, x, y, value) {
  const spot = lootGroundSpot(state, x, y);
  let count = 0;
  let nearest = null;
  let best = Infinity;
  for (const pickup of state.pickups) {
    if (pickup.kind !== 'mote') continue;
    count++;
    const d = dist2(pickup.x, pickup.y, spot.x, spot.y);
    if (d < best) {
      best = d;
      nearest = pickup;
    }
  }
  if (count >= ECONOMY.motes.cap && nearest) {
    nearest.value += value;
    nearest.merged = (nearest.merged || 1) + 1;
    return nearest;
  }
  return addPickup(state, 'mote', spot.x, spot.y, value);
}

// 처치 보상(빛 방울)의 단 하나의 길. damage.killEnemy가 부른다(cause가 dissolve가 아닐 때).
// 중간 보스(왕밤송이 enemy.midboss) 50 · 우두머리(enemy.elite) 20은 여러 방울로 흩고, 그 밖은 MOTE_VALUES[종류] 한 방울.
// 보스 격파로 흩어진 적(dissolved)·달아난 부엉이(escaped)·보스·연습 무리, 옛 실험(thread·graze) 판은 떨구지 않는다.
export function dropLoot(state, enemy, cause) {
  if (!itemsOn(state) || cause === 'dissolve' || enemy.dissolved || enemy.escaped || enemy.practice || enemy.kind === 'boss') return;
  const value = enemy.midboss || enemy.kind === 'kingBurr' ? MOTE_VALUES.midboss : enemy.elite ? MOTE_VALUES.elite : (MOTE_VALUES[enemy.kind] ?? 1);
  if (enemy.midboss || enemy.elite) scatterMotes(state, enemy.x, enemy.y, value);
  else placeMotePickup(state, enemy.x, enemy.y, value);
}

// 빛 total을 여러 방울(한 방울 약 5)로 나눠 (x, y) 둘레에 흩는다(중간 보스·우두머리). 난수를 쓰지 않는다(황금각 배치).
// 밖에서 따로 부르지 않는다: 처치 보상은 dropLoot 한 길뿐이다(겹쳐 떨구지 않게).
function scatterMotes(state, x, y, total) {
  if (!(total > 0)) return;
  const spec = ECONOMY.motes;
  const count = Math.max(1, Math.min(10, Math.round(total / spec.piece)));
  const base = Math.floor(total / count);
  const extra = total - base * count;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996;
    const r = count === 1 ? 0 : spec.spread * (0.45 + 0.55 * ((i % 3) / 2));
    placeMotePickup(state, x + Math.cos(angle) * r, y + Math.sin(angle) * r, base + (i < extra ? 1 : 0));
  }
}

// 등불 상자(우두머리) · 금빛 상자(gold = true, 중간 보스). Core-C가 우두머리·중간 보스를 쓰러뜨리면 부른다.
// 안내(문장: afterlight-v019-new-copy.md §8): 상자는 판당 1회, 금빛 상자는 매번.
export function dropChest(state, x, y, gold = false) {
  const spot = lootGroundSpot(state, x, y, ECONOMY.chest.edge);
  const chest = addPickup(state, gold ? 'goldChest' : 'chest', spot.x, spot.y, 0);
  chest.gold = Boolean(gold);
  emit(state, 'chestDropped', { id: chest.id, x: spot.x, y: spot.y, gold: Boolean(gold) });
  // 안내 색(hud.hintTone): 상자는 주우러 가라는 길 안내(info), 금빛 상자는 금빛(gold)
  if (gold) announce(state, null, '금빛 상자가 떨어졌어!', 2.4, 'gold');
  else showTip(state, '상자가 떨어졌어!', 2.4, 'chestDrop', null, 'info');
  return chest;
}

// ── v0.21 봉인 상자(Core-M, 설계 §2.4) ──
// 봉인 상자는 주민 모양 객체(seal: 무기 id, legend, named null)다: 길 잃은 주민처럼 state.lost에 놓이고, 피오가 닿으면 줄 꼬리에 서고
// (line.joinLost), 등대 원에 들어가면 주민보다 먼저 맡겨진다(lighthouse.bankSeals). 새벽이 오면 땅·줄의 봉인은 모두 맡긴 것으로 친다
// (meta.metaBankAllSeals). 사람 수(구조 목표·맡긴 주민·엽전)에는 들지 않는다.
// 맞아서 줄이 끊기면 그 자리에 남고(덤불로 가지 않는다, line.dropFrom), 도둑 부엉이가 가장 먼저 노린다(enemies.owlTarget).
// 사건: sealDrop {weapon, legend, x, y, id} · sealJoin · sealBanked · sealLost. 안내 글은 작가의 GROWTH_COPY.seal(주인공 줄 by[char] 먼저)

// 무기 weaponId의 봉인 상자를 (x, y) 둘레 땅에 놓는다. 보스가 떨군 전설 봉인은 누리가 챙기라고 말한다(byBoss).
export function dropSeal(state, x, y, weaponId, byBoss = false) {
  if (!weaponId) return null;
  const spot = sealDropSpot(state, x, y);
  const legend = metaIsLegend(weaponId);
  const box = makeVillager(state, spot.x, spot.y, { variant: 0 });
  box.seal = weaponId;
  box.legend = legend;
  state.lost.push(box);
  metaSealLog(state).dropped.push(weaponId);
  emit(state, 'sealDrop', { weapon: weaponId, legend, x: spot.x, y: spot.y, id: box.id, fromX: x, fromY: y });
  const copy = GROWTH_COPY.seal;
  const nuri = byBoss ? copy.nuri?.legendDrop?.[itemChar(state)] : null;
  if (nuri) announce(state, 'nuri', nuri, 3, 'gold');
  else if (legend) announce(state, null, copy.dropLegend, 2.6, 'gold');
  else metaSay(state, copy.by, 'drop', copy.drop, 2.6, 'gold');
  return box;
}

// 봉인 상자가 떨어질 자리(§5.1): 등대에서 META.seal.minFromLighthouse 안이면 등대 → 떨어진 자리 방향으로 그 거리까지 튀어 나간다
// (등대 바로 곁에서 쓰러뜨린 보스의 상자를 줍자마자 맡겨 지켜 갈 길이 없지 않게). 그다음 맵 안·땅 위로 맞춘다. 사건 sealDrop의 fromX·fromY가 처음 자리.
function sealDropSpot(state, x, y) {
  const min = META.seal.minFromLighthouse || 0;
  const lh = state.lighthouse;
  const dx = x - lh.x;
  const dy = y - lh.y;
  const d = Math.hypot(dx, dy);
  if (min > 0 && d < min) {
    // 등대 한가운데에서 쓰러졌으면 아래쪽(정해진 방향)으로 튄다: 난수를 쓰지 않아 같은 판이 같게 흘러간다
    const ux = d > 1e-6 ? dx / d : 0;
    const uy = d > 1e-6 ? dy / d : 1;
    x = lh.x + ux * min;
    y = lh.y + uy * min;
  }
  return lootGroundSpot(state, x, y, ECONOMY.chest.edge);
}

// 우두머리·중간 보스 처치 뒤(enemies.settleEnemyDeaths의 한 길, 흩어지거나 달아난 적은 오지 않는다).
// 중간 보스(enemy.midboss: 왕밤송이든 왕거미든)는 그 캐릭터의 못 찾은 봉인을 앞 순서부터 꼭 떨구고, 다 찾았으면 봉인 대신 엽전(stats.sealCash)을 센다.
// 우두머리는 eliteChance로 떨군다(떨굴 봉인이 있을 때만 난수를 쓴다). 성장 없는 판(state.meta 없음)은 중간 보스 수만 센다(엽전 계산용).
export function sealOnKill(state, enemy) {
  if (enemy.midboss) state.stats.midbossKills = (state.stats.midbossKills || 0) + 1;
  if (!state.meta || !itemsOn(state)) return null;
  const x = enemy.x + META.seal.offset; // 같은 자리에 떨어지는 상자와 겹치지 않게 옆으로
  if (enemy.midboss) {
    const id = metaTakeSeal(state);
    if (id) return dropSeal(state, x, enemy.y, id);
    state.stats.sealCash = (state.stats.sealCash || 0) + 1;
    emit(state, 'sealCash', { x: enemy.x, y: enemy.y, amount: META.shards.sealCash });
    announce(state, null, GROWTH_COPY.seal.allFound.split('{n}').join(String(META.shards.sealCash)), 2.6, 'gold');
    return null;
  }
  if (enemy.elite && state.meta.sealQueue.length && state.rng.chance(META.seal.eliteChance)) return dropSeal(state, x, enemy.y, metaTakeSeal(state));
  return null;
}

// 보스 격파(boss.defeatBoss): 아직 못 찾은 전설 봉인을 그 자리에 떨군다. 이미 찾았거나 풀었으면 아무것도 없다.
export function dropBossSeal(state, boss) {
  if (!state.meta || !itemsOn(state)) return null;
  const id = metaTakeSeal(state, true);
  return id ? dropSeal(state, boss.x, boss.y + 40, id, true) : null;
}

// ── v0.21 D6 부엉이 둥지(Core-M, 설계 §5·§10.2) ──
// 부엉이가 가장자리 밖으로 나간 순간(enemies.owlEscape) 나르던 봉인 상자·주민은 사라지지 않고, 그 가장자리 안쪽 둥지 자리에
// state.lost 객체로 내려앉는다(nest: { t, life }). life초 안에 닿으면 줄에 서고(line.joinLost → nestRescue), 지나면 사라진다(nestGone).
// 잃음은 사라질 때 센다: 주민은 stats.stolen(도둑 잡이 과제·요약 stolen), 봉인은 sealLost. 둥지 것은 다른 부엉이가 다시 노리지 않는다.
// 사건: nestDrop {x, y, seal, id, life} · nestRescue {seal, id, x, y} · nestGone {seal, id, x, y}(seal은 봉인 무기 id 또는 null)
export function nestDrop(state, owl, villager) {
  const spec = META.nest;
  const spot = lootGroundSpot(state, owl.x, owl.y, spec.inset);
  villager.status = 'lost';
  villager.nest = { t: state.t, life: spec.life };
  villager.cluster = null;
  villager.canRejoin = false;
  villager.joining = false;
  villager.dancing = false;
  villager.x = spot.x;
  villager.y = spot.y;
  villager.tx = spot.x;
  villager.ty = spot.y;
  // 렌더 보간(interp.js)이 매달려 있던 가장자리 밖 자리에서 끌어오지 않게
  villager.px = spot.x;
  villager.py = spot.y;
  state.lost.push(villager);
  state.stats.nested = (state.stats.nested || 0) + 1;
  const seal = villager.seal || null;
  emit(state, 'nestDrop', { x: spot.x, y: spot.y, seal, id: villager.id, life: spec.life });
  // 안내 색: 봉인은 금빛(되찾을 보물), 주민은 위험(작가 GROWTH_COPY.nest)
  if (seal) metaSay(state, GROWTH_COPY.seal.by, 'nestDrop', GROWTH_COPY.nest.drop.seal, 2.6, 'gold');
  else announce(state, null, GROWTH_COPY.nest.drop.villager, 2.6, 'danger');
  return villager;
}

// 매 틱(line.updateLost): 시간이 다 된 둥지 것을 지운다. 봉인이면 sealLost(이 판에서 잃음), 주민이면 stats.stolen.
// "부엉이가 주민을 채 갔어…" 안내는 이제 여기서 뜬다(예전 owlEscape 자리).
export function expireNests(state) {
  const lost = state.lost;
  for (let i = lost.length - 1; i >= 0; i--) {
    const item = lost[i];
    if (!item.nest || state.t < item.nest.t + item.nest.life) continue;
    lost.splice(i, 1);
    item.status = 'stolen';
    const seal = item.seal || null;
    emit(state, 'nestGone', { seal, id: item.id, x: item.x, y: item.y });
    if (seal) {
      metaNoteSealLost(state, item);
      metaSay(state, GROWTH_COPY.seal.by, 'lost', GROWTH_COPY.nest.gone.seal, 2.6, 'danger');
    } else {
      state.stats.stolen = (state.stats.stolen || 0) + 1;
      announce(state, null, GROWTH_COPY.nest.gone.villager, 2.6, 'danger');
    }
  }
}

// 등대 흡입: 폭발 반경 안 빛 방울은 모두 등대로 빨려 들어가 바로 빛이 된다(lighthouse.burst가 부른다).
// 사건 moteSuck {x, y, amount, radius, points: [{x, y, value}](연출용, 최대 40)}.
export function suckMotes(state, x, y, radius) {
  const pickups = state.pickups;
  const r2 = radius * radius;
  let total = 0;
  const points = [];
  let write = 0;
  for (let read = 0; read < pickups.length; read++) {
    const pickup = pickups[read];
    if (pickup.kind === 'mote' && dist2(pickup.x, pickup.y, x, y) <= r2) {
      total += pickup.value;
      if (points.length < 40) points.push({ x: pickup.x, y: pickup.y, value: pickup.value });
      continue;
    }
    pickups[write++] = pickup;
  }
  pickups.length = write;
  if (total <= 0) return 0;
  state.stats.motes += total;
  emit(state, 'moteSuck', { x, y, amount: total, radius, points });
  addLight(state, total, 'suck');
  return total;
}
