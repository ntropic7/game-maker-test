// 지형(v0.13 안개 나루): 강(물)과 건널 곳(돌다리·배다리). 과수원처럼 지형이 없는 밤에서는 모든 함수가 아무것도 하지 않는다.
// 규칙 하나: 물에는 아무도 못 들어간다(나방은 날아서 넘는다). 돌다리는 모두 건너고, 배다리는 사람(피오·주민)만 건넌다.
// 땅 적(꼬리물이·재덩이)은 목표가 강 건너편이면 돌다리 입구를 거쳐 간다(길찾기 없이 경유점 하나).
import { emit } from './run.js';

const PERSON = 'person';
const GROUND = 'ground';

export function setupTerrain(state) {
  const def = state.night.terrain;
  if (!def) {
    state.terrain = null;
    return;
  }
  const water = def.water.map(rect => ({ ...rect }));
  const crossings = def.crossings.map(item => ({ ...item, open: true, cx: item.x + item.w / 2 }));
  // 강 띠의 위·아래 경계(기슭). 강이 하나뿐이라는 가정(나루).
  const top = Math.min(...water.map(rect => rect.y));
  const bottom = Math.max(...water.map(rect => rect.y + rect.h));
  state.terrain = {
    water,
    crossings,
    top,
    bottom,
    stallTime: def.stallTime ?? 0.8,
    ground: crossings.find(item => item.ground) || crossings[0],
  };
}

function inRect(rect, x, y, pad = 0) {
  return x >= rect.x - pad && x <= rect.x + rect.w + pad && y >= rect.y - pad && y <= rect.y + rect.h + pad;
}

// 이 종류(사람/땅 적)가 지금 서 있을 수 있는 건널 곳 위인가
function onCrossing(terrain, x, y, kind) {
  for (const crossing of terrain.crossings) {
    if (!inRect(crossing, x, y)) continue;
    if (kind === GROUND ? crossing.ground && crossing.open : crossing.open) return crossing;
  }
  return null;
}

// (x, y)가 이 종류에게 막힌 물인가
export function blocked(state, x, y, kind = PERSON) {
  const terrain = state.terrain;
  if (!terrain) return false;
  for (const rect of terrain.water) {
    if (inRect(rect, x, y) && !onCrossing(terrain, x, y, kind)) return true;
  }
  return false;
}

// 이동 결과를 지형에 맞춘다: 물에 들어가면 축마다 되돌려 기슭을 따라 미끄러진다. 반환: 막혔는지.
export function settle(state, entity, prevX, prevY, kind = PERSON) {
  if (!state.terrain || !blocked(state, entity.x, entity.y, kind)) return false;
  const nx = entity.x;
  const ny = entity.y;
  if (!blocked(state, nx, prevY, kind)) {
    entity.y = prevY;
  } else if (!blocked(state, prevX, ny, kind)) {
    entity.x = prevX;
  } else {
    entity.x = prevX;
    entity.y = prevY;
    // 이미 물속이었다면(넉백·닫힌 배다리 등) 가까운 기슭으로 올린다.
    if (blocked(state, entity.x, entity.y, kind)) {
      const land = projectToLand(state, entity.x, entity.y, kind);
      entity.x = land.x;
      entity.y = land.y;
    }
  }
  return true;
}

// 물속 좌표를 가까운 기슭(또는 preferY 쪽 기슭)으로 옮긴다. 생성·떨어짐·숨기 목표점에 쓴다.
export function projectToLand(state, x, y, kind = PERSON, preferY = null) {
  const terrain = state.terrain;
  if (!terrain || !blocked(state, x, y, kind)) return { x, y };
  const toTop = Math.abs(y - terrain.top);
  const toBottom = Math.abs(terrain.bottom - y);
  let north = toTop <= toBottom;
  if (preferY !== null) north = preferY < (terrain.top + terrain.bottom) / 2;
  return { x, y: north ? terrain.top - 12 : terrain.bottom + 12 };
}

// 강의 어느 쪽인가: 'north' | 'south' | 'river'(강 띠 안, 다리 위 포함)
export function sideOf(state, y) {
  const terrain = state.terrain;
  if (!terrain) return 'south';
  if (y < terrain.top) return 'north';
  if (y > terrain.bottom) return 'south';
  return 'river';
}

// 목표가 강 건너편이면 건널 곳을 거치는 중간 목표를 돌려준다. crossing을 주면 그곳으로, 아니면 가장 가까운 열린 곳으로.
// 땅 적은 돌다리(ground)만 쓴다.
export function routeTarget(state, entity, tx, ty, kind = PERSON, crossing = null) {
  const terrain = state.terrain;
  if (!terrain) return { x: tx, y: ty, crossing: null };
  const from = sideOf(state, entity.y);
  const to = sideOf(state, ty);
  if (from === to || to === 'river') return { x: tx, y: ty, crossing: null };
  let pass = crossing;
  if (!pass || !pass.open || (kind === GROUND && !pass.ground)) {
    if (kind === GROUND) pass = terrain.ground;
    else {
      // 사람: 열린 곳 가운데 (지금 위치→입구→목표) 거리가 가장 짧은 곳
      let best = null;
      let bestD = Infinity;
      for (const item of terrain.crossings) {
        if (!item.open) continue;
        const d = Math.hypot(item.cx - entity.x, (from === 'north' ? item.y : item.y + item.h) - entity.y) + Math.hypot(tx - item.cx, ty - (to === 'north' ? item.y : item.y + item.h));
        if (d < bestD) { bestD = d; best = item; }
      }
      pass = best || terrain.ground;
    }
  }
  if (from === 'river') {
    // 다리 위: 목표 쪽 출구로
    return { x: pass.cx, y: to === 'north' ? pass.y - 18 : pass.y + pass.h + 18, crossing: pass };
  }
  const entryY = from === 'north' ? pass.y - 6 : pass.y + pass.h + 6;
  // 입구에 거의 닿았으면 다리 위로 올라선다(다리 가운데 선을 따라 건넌다).
  if (Math.abs(entity.x - pass.cx) < pass.w * 0.32 && Math.abs(entity.y - entryY) < 30) {
    return { x: pass.cx, y: to === 'north' ? pass.y - 18 : pass.y + pass.h + 18, crossing: pass };
  }
  return { x: pass.cx, y: entryY, crossing: pass };
}

// 땅 적의 목표를 정한다. 사람이 배다리로 건너간 직후처럼 강 건너편을 바로 쫓으려 하면,
// 배다리 앞에서 잠깐(0.8초) 서성인 뒤 돌다리로 돌아간다(규칙을 눈으로 보여 주는 연출, enemyStalled).
export function groundTarget(state, enemy, tx, ty, quiet = false) {
  const terrain = state.terrain;
  if (!terrain) return { x: tx, y: ty, stalled: false };
  const from = sideOf(state, enemy.y);
  const to = sideOf(state, ty);
  if (from !== to && from !== 'river' && to !== 'river') {
    const pontoon = terrain.crossings.find(item => !item.ground);
    const bankY = from === 'north' ? terrain.top : terrain.bottom;
    const atPontoon = pontoon && Math.abs(enemy.x - pontoon.cx) < 110 && Math.abs(enemy.y - bankY) < 90;
    // 우회를 시작할 때뿐 아니라, 우회 중에 배다리 기슭에 들어설 때도(6초에 한 번) 머뭇거린다(규칙을 눈으로 보여 주는 연출)
    const again = enemy.routing && atPontoon && (enemy.stalledAt === undefined || state.t - enemy.stalledAt > 6);
    if (!enemy.routing || again) {
      enemy.routing = true;
      if (atPontoon) {
        enemy.stalledAt = state.t;
        enemy.stallT = terrain.stallTime;
        // 나방 떼가 한꺼번에 서성이면 사건이 쏟아지므로 나방은 조용히 멈춘다.
        state.stats.stalls = (state.stats.stalls || 0) + 1;
        if (!quiet) emit(state, 'enemyStalled', { x: enemy.x, y: enemy.y, kind: enemy.kind });
      }
    }
  } else {
    enemy.routing = false;
  }
  if (enemy.stallT > 0) return { x: enemy.x, y: enemy.y, stalled: true };
  const target = routeTarget(state, enemy, tx, ty, GROUND);
  return { x: target.x, y: target.y, stalled: false };
}

// 건널 곳을 열고 닫는다(나루 사건 "풀린 배다리"). 닫힐 때 그 위에 있던 사람은 가까운 기슭으로 옮긴다.
export function setCrossingOpen(state, id, open) {
  const terrain = state.terrain;
  if (!terrain) return;
  const crossing = terrain.crossings.find(item => item.id === id);
  if (!crossing || crossing.open === open) return;
  crossing.open = open;
  if (!open) {
    for (const person of [state.player, ...state.line, ...state.lost]) {
      if (!inRect(crossing, person.x, person.y)) continue;
      const land = projectToLand(state, person.x, person.y, PERSON, state.player.y);
      person.x = land.x;
      person.y = land.y;
    }
    // 줄 꼬리가 아직 강 건너에 있으면 거기서 떨어진다(돌다리로 돌아가 되찾을 수 있다, F5)
    const mySide = sideOf(state, state.player.y);
    const index = state.line.findIndex(villager => sideOf(state, villager.y) !== mySide);
    if (index >= 0) state.pendingBridgeDrop = index;
  }
  emit(state, open ? 'crossingOpened' : 'crossingClosed', { id, x: crossing.cx, y: crossing.y + crossing.h / 2 });
}

export const TERRAIN_PERSON = PERSON;
export const TERRAIN_GROUND = GROUND;
