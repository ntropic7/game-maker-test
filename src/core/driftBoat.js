// v0.33 떠내려온 배: 갯마을에만 있는 판 중 사건(nightEvent.js가 부른다). 설계 docs/design/afterlight-v033-road-and-bosses.md §4
//   뱃고동이 울리면 맵 밖에 배가 나타나 갯골을 타고 들어오고, 물마루에 실려 섬 앞에 닿는다.
//   밀물 동안 물가를 따라 천천히 떠간다. 배 옆(EVENTS.boat.reach)에 있으면 탄 사람이 한 명씩 뛰어내려 줄에 선다.
//   물이 빠지면 그 자리에 얹힌다. 시간이 끝나면 남은 사람도 배에서 내린다(잃는 사람 없음).
// 밀물 20초는 섬에 갇혀 기다리는 시간이었다. 이 사건은 그 시간에 물가를 따라 걸으며 싸우게 한다.
// 탄 사람은 내릴 때까지 state.lost에 넣지 않는다: 갈매기 · 호루라기 · 물에 떠밀리는 규칙이 건드리지 않는다.
// 상태: event.boat = { x, y, dir(-1 | 1), route, leg(들어오는 길의 길이), gone(온 거리), speed, aground, near, hopIn, full, riders: [{ …주민, seat }] }
// 사건: boatHop { x, y, id, left }
import { EVENTS, TIDE } from './config.js';
import { dist2 } from './math.js';
import { announce, emit, lineMax, makeVillager, showRuleTip } from './run.js';
import { joinLost } from './line.js';
import { SHORE_FERRIES } from './shoreMap.js';
import { nearestLand } from './tideField.js';

const boatStand = { x: 0, y: 0 };

// 배가 올 때인가: 뱃고동이 막 울렸다(물이 들기까지 warn + wave초)
export const boatDue = state => Boolean(state.tide) && state.tide.phase === 'warn';

function boatRoute(points) {
  const route = [];
  let at = 0;
  points.forEach(([x, y], i) => {
    if (i) at += Math.hypot(x - points[i - 1][0], y - points[i - 1][1]);
    route.push({ x, y, at });
  });
  return route;
}
const boatLength = points => boatRoute(points)[points.length - 1].at;

// 물길 위의 한 자리(온 거리 → 좌표)
function boatPlace(boat) {
  const { route, gone } = boat;
  let i = 1;
  while (i < route.length - 1 && route[i].at < gone) i++;
  const a = route[i - 1];
  const b = route[i];
  const k = Math.min(1, Math.max(0, (gone - a.at) / Math.max(1e-6, b.at - a.at)));
  boat.x = a.x + (b.x - a.x) * k;
  boat.y = a.y + (b.y - a.y) * k;
  if (Math.abs(b.x - a.x) > 12) boat.dir = b.x > a.x ? 1 : -1; // 위아래로 갈 때는 보던 쪽을 그대로 본다
}

// 예고: 어느 모퉁이의 어느 쪽에서 올지 고르고 사람을 태운다. 지금 선 자리에서 가까운 모퉁이로 와서 찾아다니지 않게 한다
export function launchBoat(state, event) {
  const spec = EVENTS.boat;
  const { player, tide } = state;
  let ferry = SHORE_FERRIES[0];
  let best = Infinity;
  for (const item of SHORE_FERRIES) {
    const [x, y] = item.coast[Math.floor(item.coast.length / 2)];
    const d = dist2(x, y, player.x, player.y);
    if (d < best) { best = d; ferry = item; }
  }
  const back = state.rng.chance(0.5);
  const lead = back ? ferry.tail : ferry.head;
  const coast = back ? [...ferry.coast].reverse() : ferry.coast;
  const route = boatRoute([...lead, ...coast]);
  const leg = boatLength([...lead, coast[0]]);
  const riders = Array.from({ length: spec.villagers }, (_, seat) => Object.assign(makeVillager(state, 0, 0, { cluster: 'boat' }), { crowd: true, seat }));
  // 물이 빠지는 동안은 물 높이만큼 느려지므로 절반만 간다
  event.boat = { x: 0, y: 0, dir: 1, route, leg, gone: 0, speed: (route[route.length - 1].at - leg) / (TIDE.high + TIDE.ebb * 0.5), aground: false, near: false, hopIn: spec.first, full: false, riders };
  boatPlace(event.boat);
  event.startAt = state.t + tide.dur - tide.t + TIDE.wave;
  event.endAt = event.startAt + spec.duration;
  boatMark(event);
}
const boatMark = event => {
  const { boat } = event;
  event.x = boat.x;
  event.y = boat.y;
  event.markers = boat.riders.length ? [{ x: boat.x, y: boat.y, kind: 'boat' }] : [];
};

function sail(state, boat, dt) {
  const { tide } = state;
  if (boat.aground || !tide) return;
  let speed = 0;
  if (boat.gone < boat.leg) {
    // 들어오는 길: 물이 다 차는 순간에 물가에 닿도록 맞춘다
    const left = tide.phase === 'warn' ? tide.dur - tide.t + TIDE.wave : tide.phase === 'wave' ? tide.dur - tide.t : 0;
    speed = (boat.leg - boat.gone) / Math.max(dt, left);
  } else if (tide.phase === 'high') speed = boat.speed;
  else if (tide.phase === 'ebb') speed = boat.speed * tide.level;
  else boat.aground = true;
  if (!(speed > 0)) return;
  boat.gone = Math.min(boat.route[boat.route.length - 1].at, boat.gone + speed * dt);
  boatPlace(boat);
}

// 옆에 있으면 한 명씩 뛰어내린다
function letOff(state, event, dt) {
  const spec = EVENTS.boat;
  const { boat } = event;
  const { player } = state;
  boat.near = boat.riders.length > 0 && dist2(boat.x, boat.y, player.x, player.y) <= spec.reach * spec.reach;
  if (!boat.near) {
    boat.hopIn = Math.max(boat.hopIn, spec.first);
    return;
  }
  if (state.line.length >= lineMax(state)) {
    if (!boat.full) announce(state, null, '줄이 가득 찼습니다. 등대에 먼저 다녀오세요!', 2.8);
    boat.full = true;
    return;
  }
  boat.hopIn -= dt;
  if (boat.hopIn > 0) return;
  boat.hopIn = spec.hop;
  const villager = boat.riders.pop();
  villager.x = boat.x + (player.x > boat.x ? 22 : -22);
  villager.y = boat.y - 6;
  villager.leapAt = state.t; // 그림: 배에서 뛰어내리는 포물선
  state.lost.push(villager);
  joinLost(state, state.lost.length - 1);
  emit(state, 'boatHop', { x: villager.x, y: villager.y, id: villager.id, left: boat.riders.length });
}

export function startBoat(state) {
  showRuleTip(state, 'boat.near', '배를 따라가면 한 명씩 내립니다', 3.2);
}

// 예고부터 끝난 뒤까지 부른다(물이 빠지면 얹혀서 그대로 남는다)
export function updateBoat(state, event, dt) {
  if (!event.boat) return;
  sail(state, event.boat, dt);
  if (event.stage === 'active') letOff(state, event, dt);
  else event.boat.near = false;
  if (event.stage !== 'done') boatMark(event);
}

// 시간이 끝났다: 남은 사람은 배에서 내려 길 잃은 주민이 된다
export function emptyBoat(state, event) {
  const { boat } = event;
  if (!boat) return;
  boat.near = false;
  nearestLand(boat.x, boat.y, 6, boatStand);
  const d = Math.hypot(boatStand.x - boat.x, boatStand.y - boat.y) || 1;
  boat.riders.forEach((villager, i) => {
    const side = (i - (boat.riders.length - 1) / 2) * 20;
    villager.x = boat.x + ((boatStand.x - boat.x) / d) * 40 - ((boatStand.y - boat.y) / d) * side;
    villager.y = boat.y + ((boatStand.y - boat.y) / d) * 40 + ((boatStand.x - boat.x) / d) * side;
    state.lost.push(villager);
  });
  boat.riders = [];
}

// 봇: 배에 사람이 남았으면 배 옆의 마른 땅 한 점, 아니면 null
export function boatSide(state, out = {}) {
  const { event } = state;
  if (!event || event.id !== 'boat' || !event.boat || !event.boat.riders.length || event.stage !== 'active' || state.line.length >= lineMax(state)) return null;
  return nearestLand(event.boat.x, event.boat.y, 22, out);
}
