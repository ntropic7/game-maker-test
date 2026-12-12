// 판 중 사건(v0.12): 시각은 밤 진행표의 event(v0.19 과수원 200초 예고 → 210초 시작 → 242초 끝, 나루 130·140·172).
// 판마다 하나이고, 튜토리얼이 있는 첫 판에는 없다.
// - market(반딧불 장날, 진행자 랑): 먼 구역에 주민 8명이 춤추는 고리가 열리고 나방이 그리로 몰린다.
//   주민을 데려가면 나방 떼가 따라오므로, 등대까지 끌고 가 금빛으로 터뜨리는 장면이 저절로 생긴다.
// - grandkids(보리의 손주들): 네 구역 끝에 아이가 한 명씩 숨어 있다. 아이는 2명 몫이고, 넷을 한 번에 맡기면 금빛이 확정이다.
// 실패 벌칙은 없다. 남은 주민은 그대로 남고, 남은 아이는 스스로 등대로 걸어간다.
// v0.26(설계 docs/design/afterlight-v026-story-flare.md §5): 사건마다 할 일 · 진행 · 남은 시간 · 보상이 사건 칸에 보인다(questFor).
// 장날은 장터 사람 모두, 손주 찾기는 손주 넷 모두를 시간 안에 등대로 데려오면(몇 번에 나눠도 된다) 성공이고, 등대 앞에 금빛 상자가 떨어진다.
// 손주 넷을 한 번에 맡기면 금빛 귀환이 되는 것(kidsAll)은 덤으로 그대로 둔다.
import { EVENTS } from './config.js';
import { clamp, dist2 } from './math.js';
import { emit, makeVillager, announce, showRuleTip } from './run.js';
import { dropChest } from './loot.js';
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
    // v0.26: 사건마다 길이(duration)가 있으면 시작 + 길이(장날 40초 · 손주 45초), 없으면 진행표 그대로(나루 풀린 배다리)
    endAt: spec.duration ? times.startAt + spec.duration : times.endAt,
    kidsBanked: 0, // v0.26 사건 중에 등대로 데려온 손주(사건 칸 진행 · 성공 판정)
    crowdTotal: id === 'market' ? spec.villagers + 1 : 0, // v0.26 장터 사람(랑 포함)
    crowdHome: 0,
    rewarded: false,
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
    // v0.26: 끝나는 순간 등대가 빨아들이는 중인 맡기기(끝나기 전에 시작)가 있으면 그 정산까지 기다린다(1초 안). 성공 · 시간 종료가 뒤섞이지 않게
    const pending = state.lighthouse && state.lighthouse.pending;
    if (state.t >= event.endAt && !(pending && pending.startedAt <= event.endAt)) endEvent(state, event);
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
    announce(state, 'rang', '장날이야! 장터 사람들을 등대로 데려와 줘!', 3.4);
  } else if (event.id === 'fogBridge') {
    const pontoon = state.terrain && state.terrain.crossings.find(item => item.id === EVENTS.fogBridge.crossing);
    event.x = pontoon ? pontoon.cx : state.lighthouse.x;
    event.y = pontoon ? pontoon.y + pontoon.h / 2 : state.lighthouse.y;
    event.markers = [{ x: event.x, y: event.y, kind: 'bridge' }];
    announce(state, 'neoul', '안개 때문에 배다리가 풀렸어. 돌다리로 건너와!', 3.4);
  } else {
    // 네 구역 끝에 한 명씩(맵 가장자리에서 조금 안쪽)
    event.spots = state.night.kidSpots
      ? state.night.kidSpots.map((spot, i) => ({ x: spot.x, y: spot.y, zone: `kid${i}` }))
      : ZONES.map(zone => ({ x: clamp(zone.far.x, 60, WORLD.width - 60), y: clamp(zone.far.y, 200, WORLD.height - 60), zone: zone.id }));
    event.x = event.spots[0].x;
    event.y = event.spots[0].y;
    event.markers = event.spots.map(spot => ({ x: spot.x, y: spot.y, kind: 'kid' }));
    if (state.line.some(villager => villager.named === 'bori')) say(state, 'bori', '얘들아, 어디 있니?', 2.6);
    announce(state, 'bori', '손주 넷이 과수원에 숨었어. 찾아서 데려와 주렴.', 3.4);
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
      villager.crowd = true; // v0.26 장터 사람 표시(부엉이에게 채였다 둥지에서 되찾아도 남는다): 사건 칸 진행 · 성공
      villager.danceAngle = angle;
      villager.danceR = 46;
      state.lost.push(villager);
    }
    showRuleTip(state, 'market', '나방도 같이 끌고 가면 크게 터져요', 2.4);
  } else if (event.id === 'fogBridge') {
    setCrossingOpen(state, EVENTS.fogBridge.crossing, false);
  } else {
    event.spots.forEach((spot, index) => {
      const kid = makeVillager(state, spot.x, spot.y, { cluster: 'kids', variant: index % 4 });
      kid.kid = true;
      kid.kidIndex = index;
      state.lost.push(kid);
    });
    // v0.26: "1명이 2명 몫" 줄은 뺐다. 할 일 · 남은 시간 · 보상은 사건 칸(questFor)이 늘 보여 준다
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
    if (!event.success) announce(state, null, '시간 종료. 남은 장터 사람은 그 자리에 있어요.', 2.8);
  } else {
    // 남은 아이는 스스로 등대로 걸어간다(잃는 사람은 없다).
    for (const villager of state.lost) {
      if (villager.kid) villager.status = 'homing';
    }
    if (!event.success) announce(state, null, '시간 종료. 남은 손주는 혼자 돌아가요.', 2.8);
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
export function noteEventBank(state, { kids, charged, tier, k, eventId, crowd = 0 }) {
  const event = state.event;
  if (!event) return false;
  // 사건 진행 중에 들어간 맡기기면(정산이 끝난 뒤라도) 사건 기록에 센다.
  if (eventId === event.id) {
    event.bestK = Math.max(event.bestK, k);
    if (tier === 'gold' || tier === 'dazzling') {
      event.golds += 1;
      // 나루 풀린 배다리는 옛 규칙 그대로(사건 중 금빛 귀환이면 성공)
      if (event.id === 'fogBridge') event.success = true;
    }
    // v0.26 사건 성공: 장터 사람 모두 · 손주 넷 모두를 시간 안에 등대로(몇 번에 나눠도 된다). 끝난 뒤 여유(graceAfter) 맡기기는 세지 않는다
    if (event.stage !== 'active') {
      // 성공 판정 없음
    } else if (event.id === 'market' && crowd > 0) {
      event.crowdHome += crowd;
      if (event.crowdHome >= event.crowdTotal) winEvent(state, event);
    } else if (event.id === 'grandkids' && kids > 0) {
      event.kidsBanked += kids;
      if (event.kidsBanked >= event.kidsTotal) winEvent(state, event);
    }
  }
  if (event.id !== 'grandkids' || !kids) return false;
  event.kidsHome += kids;
  return charged && kids >= event.kidsTotal;
}

// v0.26 사건 성공: 등대 앞에 금빛 상자 + 알림 한 줄 + 진행자 말풍선(설계 v026 §5.2). 한 번만.
function winEvent(state, event) {
  if (event.success) return;
  event.success = true;
  const spec = EVENTS[event.id];
  if (!event.rewarded && spec && spec.reward === 'goldChest') {
    event.rewarded = true;
    const drop = EVENTS.rewardDrop;
    dropChest(state, state.lighthouse.x + drop.dx, state.lighthouse.y + drop.dy, true);
  }
  const lh = state.lighthouse;
  if (event.id === 'grandkids') {
    announce(state, null, '손주 4명 모두 찾음! 금빛 상자 획득', 3, 'gold');
    say(state, 'bori', '고맙다, 얘야.', 2.4, { x: lh.x, y: lh.y - 70 });
  } else if (event.id === 'market') {
    announce(state, null, `장터 사람 ${event.crowdTotal}명 모두 구함! 금빛 상자 획득`, 3, 'gold');
    say(state, 'rang', '고마워! 덕분에 장 잘 마쳤어.', 2.4, { x: lh.x, y: lh.y - 70 });
  }
  emit(state, 'eventWin', { id: event.id, x: lh.x, y: lh.y });
}

// v0.26 사건 칸(UI): 진행 중인 사건 하나 → { id, title, done, total, left, dur, reward, tone } | null
export function questFor(state) {
  const event = state.event;
  if (!event || event.stage !== 'active' || event.success) return null;
  const left = Math.max(0, event.endAt - state.t);
  const dur = Math.max(1, event.endAt - event.startAt);
  if (event.id === 'grandkids') return { id: 'grandkids', title: '손주 찾기', done: Math.min(event.kidsBanked, event.kidsTotal), total: event.kidsTotal, left, dur, reward: '모두 데려오면 금빛 상자', tone: 'gold' };
  if (event.id === 'market') return { id: 'market', title: '장터 사람 구하기', done: Math.min(event.crowdHome, event.crowdTotal), total: event.crowdTotal, left, dur, reward: '모두 데려오면 금빛 상자', tone: 'gold' };
  return null;
}
