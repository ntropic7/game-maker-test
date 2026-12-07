// 판 중 사건(v0.12): 시각은 밤 진행표의 event(v0.19 과수원 200초 예고 → 210초 시작 → 242초 끝, 나루 130·140·172).
// 판마다 하나이고, 튜토리얼이 있는 첫 판에는 없다.
// - market(반딧불 장날, 진행자 랑): 먼 구역에 주민 8명이 춤추는 고리가 열리고 나방이 그리로 몰린다.
//   주민을 데려가면 나방 떼가 따라오므로, 등대까지 끌고 가 금빛으로 터뜨리는 장면이 저절로 생긴다.
// - grandkids(보리의 손주들): 네 구역 끝에 아이가 한 명씩 숨어 있다. 아이는 2명 몫이고, 넷을 한 번에 맡기면 금빛이 확정이다.
// 실패 벌칙은 없다. 남은 주민은 그대로 남고, 남은 아이는 스스로 등대로 걸어간다.
import { EVENTS } from './config.js';
import { clamp, dist2 } from './math.js';
import { emit, makeVillager, announce, showRuleTip, goldThresholds } from './run.js';
import { say } from './line.js';
import { routeTarget, settle, setCrossingOpen } from './terrain.js';

export function setupNightEvent(state) {
  const id = state.options.event;
  if (!id || !EVENTS[id] || (state.night.events && !state.night.events.includes(id))) {
    state.event = null;
    return;
  }
  const spec = EVENTS[id];
  const WORLD = state.world;
  const times = state.night.timeline.event || EVENTS; // v0.19: 밤마다 사건 시각이 다르다(과수원 3:20·3:30·4:02)
  state.event = {
    id,
    name: spec.name,
    stage: 'scheduled',
    announceAt: times.announceAt,
    startAt: times.startAt,
    endAt: times.endAt,
    host: spec.host,
    x: WORLD.lighthouse.x,
    y: WORLD.lighthouse.y,
    r: 0,
    markers: [],
    kidsTotal: id === 'grandkids' ? spec.count : 0,
    kidsFound: 0,
    kidsHome: 0,
    golds: 0,
    bestK: 0,
    success: false,
    spots: [],
  };
}

export function updateNightEvent(state, dt) {
  const event = state.event;
  if (!event) return;
  if (event.stage === 'scheduled' && state.t >= event.announceAt && !state.boss) announceEvent(state, event);
  else if (event.stage === 'announce' && state.t >= event.startAt) startEvent(state, event);
  else if (event.stage === 'active') {
    if (event.id === 'market') updateMarket(state, event, dt);
    refreshMarkers(state, event);
    if (state.t >= event.endAt) endEvent(state, event);
  }
  updateHoming(state, event, dt);
}

// 피오에게서 가장 먼 구역의 먼 지점(장날 자리).
function farthestZone(state) {
  const ZONES = state.night.zones;
  let best = ZONES[0];
  let bestD = -1;
  for (const zone of ZONES) {
    const d = dist2(zone.far.x, zone.far.y, state.player.x, state.player.y);
    if (d > bestD) {
      bestD = d;
      best = zone;
    }
  }
  return best;
}

function announceEvent(state, event) {
  const WORLD = state.world;
  const ZONES = state.night.zones;
  event.stage = 'announce';
  if (event.id === 'market') {
    const zone = farthestZone(state);
    event.zone = zone.id;
    // 북쪽 끝(월드 y=120)은 휴대폰 화면에서 상단 HUD(약 0~175px) 아래로 숨는다: 고리 중심은 y 300 이상.
    event.x = clamp(zone.far.x, 110, WORLD.width - 110);
    event.y = clamp(zone.far.y, 300, WORLD.height - 110);
    event.markers = [{ x: event.x, y: event.y, kind: 'market' }];
    // 분위기만이 아니라 할 일을 말한다(검토 회의 P0-3): 장날은 나방이 몰려 적 수는 저절로 차고, 사람 수만 알면 된다.
    announce(state, 'rang', `장날이다! ${goldThresholds(state).n}명 모아 등대로 가자!`, 3.4);
  } else if (event.id === 'fogBridge') {
    const pontoon = state.terrain && state.terrain.crossings.find(item => item.id === EVENTS.fogBridge.crossing);
    event.x = pontoon ? pontoon.cx : state.lighthouse.x;
    event.y = pontoon ? pontoon.y + pontoon.h / 2 : state.lighthouse.y;
    event.markers = [{ x: event.x, y: event.y, kind: 'bridge' }];
    announce(state, 'neoul', '안개에 배다리가 풀렸구먼! 돌다리로 건너.', 3.4);
  } else {
    // 네 구역 끝에 한 명씩(맵 가장자리에서 조금 안쪽)
    event.spots = state.night.kidSpots
      ? state.night.kidSpots.map((spot, i) => ({ x: spot.x, y: spot.y, zone: `kid${i}` }))
      : ZONES.map(zone => ({ x: clamp(zone.far.x, 60, WORLD.width - 60), y: clamp(zone.far.y, 200, WORLD.height - 60), zone: zone.id }));
    event.x = event.spots[0].x;
    event.y = event.spots[0].y;
    event.markers = event.spots.map(spot => ({ x: spot.x, y: spot.y, kind: 'kid' }));
    if (state.line.some(villager => villager.named === 'bori')) say(state, 'bori', '얘들아, 어디 있니?', 2.6);
    announce(state, 'bori', '손주 넷이 안 보여! 한꺼번에 데려와 다오', 3.4);
  }
  emit(state, 'eventAnnounce', { id: event.id, host: event.host, x: event.x, y: event.y });
}

function startEvent(state, event) {
  event.stage = 'active';
  if (event.id === 'market') {
    const spec = EVENTS.market;
    event.r = spec.ringR;
    const total = spec.villagers + 1;
    for (let i = 0; i < total; i++) {
      const angle = (i / total) * Math.PI * 2;
      const villager = makeVillager(state, event.x + Math.cos(angle) * 46, event.y + Math.sin(angle) * 46, { cluster: 'market', named: i === 0 ? 'rang' : null });
      villager.dancing = true;
      villager.danceAngle = angle;
      villager.danceR = 46;
      state.lost.push(villager);
    }
    showRuleTip(state, 'market', '나방도 몰고 와, 크게 터뜨리자!', 2.4, 'rang');
  } else if (event.id === 'fogBridge') {
    setCrossingOpen(state, EVENTS.fogBridge.crossing, false);
  } else {
    event.spots.forEach((spot, index) => {
      const kid = makeVillager(state, spot.x, spot.y, { cluster: 'kids', variant: index % 4 });
      kid.kid = true;
      kid.kidIndex = index;
      state.lost.push(kid);
    });
    showRuleTip(state, 'grandkids', '손주는 두 사람 몫이란다.', 2.4, 'bori');
  }
  emit(state, 'eventStart', { id: event.id, x: event.x, y: event.y, r: event.r });
}

// 장날: 고리 안 주민이 원을 그리며 춤춘다(합류하면 멈춘다).
function updateMarket(state, event, dt) {
  const speed = EVENTS.market.danceSpeed;
  for (const villager of state.lost) {
    if (!villager.dancing) continue;
    villager.danceAngle += speed * dt;
    const x = event.x + Math.cos(villager.danceAngle) * villager.danceR;
    const y = event.y + Math.sin(villager.danceAngle) * villager.danceR;
    villager.facing = x > villager.x ? 1 : -1;
    villager.x = x;
    villager.y = y;
  }
}

// 화면 가장자리 마커: 장날은 고리 하나, 손주들은 아직 줄에 없는 아이마다.
function refreshMarkers(state, event) {
  if (event.id !== 'grandkids') return;
  event.markers = state.lost.filter(villager => villager.kid && villager.status !== 'homing').map(villager => ({ x: villager.x, y: villager.y, kind: 'kid' }));
}

function endEvent(state, event) {
  event.stage = 'done';
  event.r = 0;
  event.markers = [];
  if (event.id === 'fogBridge') {
    setCrossingOpen(state, EVENTS.fogBridge.crossing, true);
    event.success = event.golds > 0;
  } else if (event.id === 'market') {
    // 남은 주민은 그 자리에 남아 평범한 길 잃은 주민이 된다.
    for (const villager of state.lost) {
      if (!villager.dancing) continue;
      villager.dancing = false;
      villager.cluster = 'market-left';
    }
    event.success = event.golds > 0;
  } else {
    // 남은 아이는 스스로 등대로 걸어간다(잃는 사람은 없다).
    for (const villager of state.lost) {
      if (villager.kid) villager.status = 'homing';
    }
  }
  emit(state, 'eventEnd', { id: event.id, success: event.success });
}

function updateHoming(state, event, dt) {
  if (event.id !== 'grandkids' || event.stage !== 'done') return;
  const lighthouse = state.lighthouse;
  const speed = EVENTS.grandkids.homeSpeed;
  for (let i = state.lost.length - 1; i >= 0; i--) {
    const kid = state.lost[i];
    if (kid.status !== 'homing') continue;
    if (Math.hypot(lighthouse.x - kid.x, lighthouse.y - kid.y) < lighthouse.radius * 0.6) {
      state.lost.splice(i, 1);
      event.kidsHome += 1;
      emit(state, 'kidHome', { x: kid.x, y: kid.y });
      continue;
    }
    // 나루: 강 건너면 다리를 거쳐 등대로 간다.
    const goal = routeTarget(state, kid, lighthouse.x, lighthouse.y);
    const dx = goal.x - kid.x;
    const dy = goal.y - kid.y;
    const d = Math.hypot(dx, dy) || 1;
    const px = kid.x;
    const py = kid.y;
    kid.x += (dx / d) * speed * dt;
    kid.y += (dy / d) * speed * dt;
    kid.facing = dx > 0 ? 1 : -1;
    if (state.terrain) settle(state, kid, px, py);
  }
}

// 맡기기를 시작할 때 이 맡기기가 사건 맡기기인지 정한다. 진행 중이면 사건 맡기기다.
// 끝난 뒤 8초 안이면, 사건 주민(장날 고리 주민)을 데려왔거나 주민이 없는 사건(풀린 배다리)일 때만 사건 맡기기로 센다.
export function bankEventId(state, villagers) {
  const event = state.event;
  if (!event) return null;
  if (event.stage === 'active') return event.id;
  if (event.stage !== 'done' || state.t > event.endAt + EVENTS.graceAfter) return null;
  if (event.id === 'market') return villagers.some(villager => villager.cluster === 'market' || villager.cluster === 'market-left' || villager.named === 'rang') ? 'market' : null;
  if (event.id === 'fogBridge') return 'fogBridge';
  return null;
}

// 등대가 맡기기를 정산할 때 부른다. 반환값: 손주 넷을 한 번에 맡겼는지.
export function noteEventBank(state, { kids, charged, tier, k, eventId }) {
  const event = state.event;
  if (!event) return false;
  // 사건 진행 중에 들어간 맡기기면(정산이 끝난 뒤라도) 사건 기록에 센다.
  if (eventId === event.id) {
    event.bestK = Math.max(event.bestK, k);
    if (tier === 'gold' || tier === 'dazzling') {
      event.golds += 1;
      if (event.id !== 'grandkids') event.success = true;
    }
  }
  if (event.id !== 'grandkids' || !kids) return false;
  event.kidsHome += kids;
  const all = charged && kids >= event.kidsTotal;
  if (all) event.success = true;
  return all;
}
