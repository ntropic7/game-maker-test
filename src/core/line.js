// 등불 행렬: 피오가 지나간 길(trail)을 따라 주민이 일정 간격으로 늘어선다.
// 합류는 피오가 스칠 때만, 떨어진 주민은 제한 시간 안에 되찾을 수 있고 지나면 근처에 다시 웅크린다(영구 손실 없음).
import { LINE, PLAYER, NAMED, EVOLVE, ECONOMY } from './config.js';
import { clamp, dist2 } from './math.js';
import { emit, lineMax, recoverTime } from './run.js';
import { settle, projectToLand } from './terrain.js';
import { GROWTH_COPY } from './growthCopy.js';
import { showRuleTip, announce } from './run.js';
import { expireNests } from './loot.js';
import { metaSay } from './meta.js';
import { itemChar } from './items.js';
import { webSlowAt } from './webs.js';

const TRAIL_STEP = 3;

export function recordTrail(state) {
  const { player, trail } = state;
  const last = trail[trail.length - 1];
  if (dist2(last.x, last.y, player.x, player.y) >= TRAIL_STEP * TRAIL_STEP) {
    trail.push({ x: player.x, y: player.y });
    // 필요한 길이(최대 행렬 × 간격)보다 넉넉히 남기고 오래된 점을 버린다.
    const keep = Math.ceil(((lineMax(state) + 2) * LINE.spacing + 60) / TRAIL_STEP);
    if (trail.length > keep) trail.splice(0, trail.length - keep);
  }
}

// 머리(피오)부터 길을 거슬러 각 주민 자리(slot)를 한 번에 계산한다.
export function lineSlots(state, count, spacing = LINE.spacing) {
  const slots = [];
  const { player, trail } = state;
  let prevX = player.x;
  let prevY = player.y;
  let walked = 0;
  let target = spacing;
  let index = trail.length - 1;
  while (slots.length < count) {
    if (index < 0) {
      // 길이 모자라면 마지막 점에 겹쳐 세운다(시작 직후).
      slots.push({ x: prevX, y: prevY });
      continue;
    }
    const point = trail[index];
    const segment = Math.sqrt(dist2(prevX, prevY, point.x, point.y));
    if (walked + segment >= target && segment > 0) {
      const t = (target - walked) / segment;
      const x = prevX + (point.x - prevX) * t;
      const y = prevY + (point.y - prevY) * t;
      slots.push({ x, y });
      // 같은 선분 안에서 다음 자리를 이어서 찾는다.
      walked = target;
      prevX = x;
      prevY = y;
      target += spacing;
      continue;
    }
    walked += segment;
    prevX = point.x;
    prevY = point.y;
    index--;
  }
  return slots;
}

export function updateLine(state, dt) {
  // 배다리가 닫힐 때 강 건너에 남은 줄 끝은 그 기슭에 떨어진다(terrain.setCrossingOpen이 표시, F5)
  if (state.pendingBridgeDrop !== undefined) {
    const index = state.pendingBridgeDrop;
    state.pendingBridgeDrop = undefined;
    if (index < state.line.length) dropFrom(state, index, 'bridge');
  }
  const slots = lineSlots(state, state.line.length);
  state.line.forEach((villager, i) => {
    const slot = slots[i];
    const dx = slot.x - villager.x;
    const dy = slot.y - villager.y;
    const distance = Math.hypot(dx, dy);
    // v0.21 거미줄 판 위의 주민은 느려진다(자리를 늦게 따라와 줄이 늘어진다, webs.js)
    const slow = webSlowAt(state, villager.x, villager.y);
    if (villager.joining) {
      // 합류 직후에는 달려와 자리를 잡는다(순간이동 없이).
      const step = Math.min(distance, 320 * dt * slow);
      const px = villager.x;
      const py = villager.y;
      if (distance > 0.01) {
        villager.x += (dx / distance) * step;
        villager.y += (dy / distance) * step;
      }
      if (state.terrain) settle(state, villager, px, py);
      if (distance < 6) villager.joining = false;
    } else {
      const k = 1 - Math.exp(-14 * dt * slow);
      const px = villager.x;
      const py = villager.y;
      villager.x += dx * k;
      villager.y += dy * k;
      if (state.terrain) settle(state, villager, px, py);
    }
    villager.moving = distance > 0.6;
    if (Math.abs(dx) > 0.3) villager.facing = dx > 0 ? 1 : -1;
  });
}

export function tryJoin(state) {
  const { player } = state;
  const reach = LINE.joinRadius + PLAYER.radius;
  for (let i = state.lost.length - 1; i >= 0; i--) {
    const villager = state.lost[i];
    if (!canJoinNow(villager)) continue;
    // 줄이 꽉 차면 주민은 못 붙는다. v0.21 봉인 상자는 사람이 아니라 꽉 찬 줄에도 꼬리에 선다(득템을 못 줍는 일이 없게)
    if (state.line.length >= lineMax(state) && !villager.seal) continue;
    if (dist2(villager.x, villager.y, player.x, player.y) > reach * reach) continue;
    joinLost(state, i);
  }
}

// 지금 줄에 붙을 수 있는 길 잃은 주민인가(숨은 주민은 되찾을 수 있을 때만, 등대로 가는 손주는 아님).
export function canJoinNow(villager) {
  if (villager.status === 'hiding' && !villager.canRejoin) return false;
  return villager.status !== 'homing';
}

// state.lost[i]를 줄에 붙인다(스칠 때, 빛실 고리로 감쌀 때 같은 길).
export function joinLost(state, i) {
  const villager = state.lost[i];
  state.lost.splice(i, 1);
  // v0.21 D6 부엉이 둥지에서 되찾았다(loot.nestDrop): 둥지 표시를 지우고 되찾기로 센다
  const fromNest = Boolean(villager.nest);
  if (fromNest) {
    villager.nest = undefined;
    state.stats.nestRescued = (state.stats.nestRescued || 0) + 1;
    emit(state, 'nestRescue', { seal: villager.seal || null, id: villager.id, x: villager.x, y: villager.y });
    if (villager.seal) metaSay(state, GROWTH_COPY.seal.by, 'nestRescue', GROWTH_COPY.nest.rescue.seal, 2, 'gold');
  }
  if (villager.seal) {
    joinSeal(state, villager, fromNest);
    return;
  }
  const recovered = villager.status === 'dropped' || villager.status === 'hiding' || fromNest;
  villager.status = 'line';
  villager.joining = true;
  villager.joinedAt = state.t;
  villager.dancing = false;
  villager.netUntil = undefined;
  if (villager.kid && !villager.found && state.event) {
    // 손주를 찾을 때마다 차임이 한 음씩 오른다.
    villager.found = true;
    state.event.kidsFound += 1;
    emit(state, 'kidFound', { index: state.event.kidsFound, x: villager.x, y: villager.y });
  }
  villager.fireCd = state.rng.range(0.15, 0.6);
  state.line.push(villager);
  // 가장 긴 행렬은 사람 수로 센다(v0.21 봉인 상자는 빼고: 기록·도전 과제 "긴 꼬리"가 상자로 부풀지 않게)
  state.stats.maxLine = Math.max(state.stats.maxLine, linePeople(state));
  if (state.stats.firstJoinAt === null) state.stats.firstJoinAt = state.t;
  if (recovered) {
    state.stats.recovered += 1;
    emit(state, 'villagerRecovered', { x: villager.x, y: villager.y, id: villager.id, count: state.line.length });
  } else {
    emit(state, 'villagerJoined', { x: villager.x, y: villager.y, id: villager.id, named: villager.named, count: state.line.length });
  }
  if (villager.named && !recovered) {
    const info = NAMED.find(item => item.id === villager.named);
    if (info) say(state, villager.named, info.joinBy?.[itemChar(state)] || info.lines[1]);
  }
}

// 줄에 선 사람 수(봉인 상자 제외). 봉인 상자가 없으면 줄 길이와 같다.
function linePeople(state) {
  let count = 0;
  for (const member of state.line) if (!member.seal) count++;
  return count;
}

// v0.21 봉인 상자가 줄 꼬리에 선다(loot.dropSeal). 사람이 아니라 합류·되찾기 기록(firstJoinAt·recovered·maxLine)에는 넣지 않는다.
// 사건 sealJoin {weapon, legend, x, y, id}. 안내: 프로필에서 처음이면 규칙 한 줄(seal.rule "등대에 맡겨야 내 거야!"), 그 뒤에는 주인공 줄(seal.by[char].join).
// 둥지에서 되찾은 것(fromNest)은 되찾은 한마디가 이미 떴으니 덮지 않는다.
function joinSeal(state, box, fromNest = false) {
  box.status = 'line';
  box.joining = true;
  box.joinedAt = state.t;
  box.canRejoin = false;
  state.line.push(box);
  emit(state, 'sealJoin', { weapon: box.seal, legend: Boolean(box.legend), x: box.x, y: box.y, id: box.id });
  if (fromNest) return;
  const copy = GROWTH_COPY.seal;
  if (!showRuleTip(state, 'sealRule', copy.rule, 2.6, null, 'gold')) metaSay(state, copy.by, 'join', copy.join, 2.2, 'gold');
}

export function say(state, named, text, duration = 1.6, at = null) {
  // 말풍선은 동시에 2개까지만 남긴다(텍스트 과밀 방지). at이 있으면 그 자리(예: 등대 위)에 띄운다.
  state.bubbles = state.bubbles.filter(bubble => bubble.named !== named);
  state.bubbles.push({ named, text, until: state.t + duration, x: at ? at.x : null, y: at ? at.y : null });
  if (state.bubbles.length > 2) state.bubbles.shift();
  emit(state, 'bubble', { named, text });
}

// index번째 주민부터 꼬리까지 떨어뜨린다(매듭 카드면 그 한 명만).
export function dropFrom(state, index, cause) {
  if (index < 0 || index >= state.line.length) return 0;
  const knot = state.cards.owned.knot > 0;
  const removed = knot ? state.line.splice(index, 1) : state.line.splice(index);
  const time = recoverTime(state);
  const net = state.cards.evolved.knot;
  if (net && removed.length) {
    // 은실 그물: 떨어진 자리에 그물이 펼쳐져 덮친 적을 묶는다.
    const at = removed[0];
    state.nets.push({ x: at.x, y: at.y, r: EVOLVE.net.radius, until: state.t + EVOLVE.net.hold });
    emit(state, 'netCast', { x: at.x, y: at.y, r: EVOLVE.net.radius });
  }
  for (const villager of removed) {
    villager.status = 'dropped';
    villager.timer = time;
    villager.timerMax = time;
    villager.joining = false;
    villager.netUntil = net ? state.t + EVOLVE.net.rejoinAfter : undefined;
    // 넘어지듯 바깥으로 조금 밀려난다(나루에서는 물에 빠지지 않게 기슭으로).
    const angle = state.rng.range(0, Math.PI * 2);
    villager.x = clamp(villager.x + Math.cos(angle) * 10, 20, state.world.width - 20);
    villager.y = clamp(villager.y + Math.sin(angle) * 10, 20, state.world.height - 20);
    if (state.terrain) {
      const land = projectToLand(state, villager.x, villager.y, 'person', villager.y);
      villager.x = land.x;
      villager.y = land.y;
    }
    // v0.21 봉인 상자는 되찾기 시간 없이 그 자리에 남는다(덤불로 걸어가지 않는다, 다시 닿으면 줄에 선다). 그물로 혼자 돌아오지도 않는다.
    if (villager.seal) {
      villager.status = 'lost';
      villager.netUntil = undefined;
      villager.canRejoin = false;
    }
    state.lost.push(villager);
  }
  // 떨어진 사람 수(봉인 상자는 빼고 센다). 사건 count는 줄에서 빠진 수 그대로, 봉인 상자가 섞였으면 seals로 알린다.
  const seals = removed.reduce((sum, villager) => sum + (villager.seal ? 1 : 0), 0);
  state.stats.drops += removed.length - seals;
  state.lastDropAt = state.t;
  state.stats.dropLog.push({ t: round(state.t), count: removed.length - seals, cause });
  const head = removed[0];
  emit(state, 'villagerDropped', { x: head.x, y: head.y, count: removed.length, cause, remaining: state.line.length, ...(seals ? { seals } : {}) });
  if (seals) announce(state, null, GROWTH_COPY.seal.fell, 2.2, 'info');
  return removed.length;
}

export function updateLost(state, dt) {
  expireNests(state); // v0.21 D6: 시간이 다 된 부엉이 둥지 것은 사라진다(둥지가 없으면 아무것도 하지 않는다)
  if (state.cards.owned.whistle > 0 && state.phase === 'playing') whistlePull(state, dt);
  const rejoin = [];
  for (const villager of state.lost) {
    if (villager.status === 'dropped') {
      villager.timer -= dt;
      if (villager.netUntil !== undefined && state.t >= villager.netUntil && state.phase === 'playing') {
        // 은실 그물: 6초 뒤 스스로 실을 타고 줄 끝으로 돌아온다.
        // 줄이 꽉 찼으면 자리가 날 때까지 그 자리에서 기다린다(시간은 0에서 멈춘다, 잃는 사람 없음).
        if (state.line.length + rejoin.length < lineMax(state)) rejoin.push(villager);
        else villager.timer = Math.max(villager.timer, 0);
        continue;
      }
      if (villager.timer <= 0 && villager.netUntil === undefined) {
        // 시간이 지나면 피오에게서 먼 쪽 근처 덤불로 걸어가 다시 웅크린다.
        const away = Math.atan2(villager.y - state.player.y, villager.x - state.player.x) + state.rng.range(-0.6, 0.6);
        villager.status = 'hiding';
        villager.canRejoin = true;
        villager.tx = clamp(villager.x + Math.cos(away) * state.rng.range(60, 95), 30, state.world.width - 30);
        villager.ty = clamp(villager.y + Math.sin(away) * state.rng.range(60, 95), 30, state.world.height - 30);
        if (state.terrain) {
          // 숨을 곳이 물이면 지금 서 있는 기슭의 물가로
          const spot = projectToLand(state, villager.tx, villager.ty, 'person', villager.y);
          villager.tx = spot.x;
          villager.ty = spot.y;
        }
        emit(state, 'villagerHiding', { x: villager.x, y: villager.y, id: villager.id });
      }
    } else if (villager.status === 'hiding') {
      const dx = villager.tx - villager.x;
      const dy = villager.ty - villager.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 3) {
        villager.status = 'lost';
        villager.canRejoin = false;
      } else {
        const step = Math.min(distance, LINE.hideWalkSpeed * dt);
        const px = villager.x;
        const py = villager.y;
        villager.x += (dx / distance) * step;
        villager.y += (dy / distance) * step;
        villager.facing = dx > 0 ? 1 : -1;
        if (state.terrain && settle(state, villager, px, py)) {
          // 물에 막히면 그 자리에 웅크린다
          villager.tx = villager.x;
          villager.ty = villager.y;
        }
      }
    }
  }
  // 순회가 끝난 뒤 줄에 되붙인다(순회 중 배열을 자르지 않게).
  for (const villager of rejoin) rejoinByNet(state, villager);
}

// v0.19 호루라기(구조대 1·2단계): 피오 150/250 안의 길 잃은 주민이 스스로 걸어온다(속도 60). 닿으면 tryJoin이 평소처럼 붙인다.
// 떨어진(dropped)·숨으러 가는(hiding)·집에 가는 손주(homing)·춤추는 장날 주민·붙잡힌 주민은 그대로 둔다.
function whistlePull(state, dt) {
  const spec = ECONOMY.whistle;
  const level = Math.min(spec.radius.length, state.cards.owned.whistle);
  const radius = spec.radius[level - 1];
  const { player } = state;
  const stop = LINE.joinRadius + PLAYER.radius - 4;
  for (const villager of state.lost) {
    villager.whistled = false;
    // v0.21 봉인 상자는 걸어오지 않는다(피오가 가서 데려와야 한다)
    if (villager.status !== 'lost' || villager.dancing || villager.carried || villager.caged || villager.seal) continue;
    const dx = player.x - villager.x;
    const dy = player.y - villager.y;
    const distance = Math.hypot(dx, dy);
    if (distance > radius || distance <= stop) continue;
    const step = Math.min(distance - stop, spec.speed * dt);
    const px = villager.x;
    const py = villager.y;
    villager.x += (dx / distance) * step;
    villager.y += (dy / distance) * step;
    villager.facing = dx > 0 ? 1 : -1;
    villager.whistled = true; // 렌더: 걷는 모습
    if (state.terrain) settle(state, villager, px, py);
  }
}

function rejoinByNet(state, villager) {
  const index = state.lost.indexOf(villager);
  if (index < 0) return;
  state.lost.splice(index, 1);
  villager.status = 'line';
  villager.joining = true;
  villager.netUntil = undefined;
  villager.joinedAt = state.t;
  state.line.push(villager);
  state.stats.recovered += 1;
  emit(state, 'netRejoin', { x: villager.x, y: villager.y, id: villager.id });
  emit(state, 'villagerRecovered', { x: villager.x, y: villager.y, id: villager.id, count: state.line.length });
}

export function resetDropTimers(state) {
  for (const villager of state.lost) {
    if (villager.status === 'dropped') villager.timer = villager.timerMax || recoverTime(state);
  }
}

const round = value => Math.round(value * 10) / 10;
