// v0.19 처치 보상과 상자 떨구기(땅에 물건을 놓기만 한다). damage.js가 부르므로 damage.js를 import하지 않는다(순환 방지).
// 줍기·효과는 pickups.js. 설계: afterlight-v019-stage1.md §5.
// 땅 물건 state.pickups = [{ id, kind: 'mote'|'heal'|'magnet'|'bomb'|'pouch'|'chest'|'goldChest', x, y, value, born, fly?, merged? }]
import { ECONOMY } from './config.js';
import { MOTE_VALUES, itemsOn } from './items.js';
import { emit, newId, addLight, showTip, announce } from './run.js';
import { clamp, dist2 } from './math.js';
import { blocked, projectToLand } from './terrain.js';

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
