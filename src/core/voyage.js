// v0.38 갯마을의 규칙(설계 docs/design/afterlight-v038-turtle.md). 돌거북이 등대를 업고 밤바다를 건넌다.
//   등대 불빛은 언제나 내 배가 있는 쪽을 비춘다 → 빛에 든 적은 느려지고 탄다 → 그래서 적이 오는 쪽에 내가 서야 등대가 산다.
//   바다에 떠 있는 사람은 가까이 가면 함지박째 줄에 매달리고, 거북에 닿으면 등대로 올라간다. 그 뒤는 과수원과 같다(lighthouse.js: 맡기기 · 폭발 · 대폭발).
//   올라간 사람만큼 거북이 자란다: 불빛이 굵어지고, 등대가 튼튼해지고, 장비를 하나 고른다.
// 배 몰기는 voyageHelm.js, 거북의 몸은 voyageHull.js, 적의 움직임은 voyageFoes.js, 바다와 갈림길은 voyageRoute.js, 보스는 voyageBoss.js.
import { SHIP_GEAR, VOYAGE, VOYAGE_BEAM, VOYAGE_FOES, VOYAGE_LEGS, VOYAGE_PRESS, VOYAGE_STAGES } from './voyageTable.js';
import { SHELL_X, SHELL_Y, shellPoint, shellPush } from './voyageHull.js';
import { emit, lineMax, makeVillager, newId } from './run.js';
import { beaconMax } from './beacon.js';
import { mothUnit, spawnEnemy, toughUnit } from './enemies.js';
import { damageEnemy } from './damage.js';
import { healPlayer } from './player.js';
import { metaMult } from './items.js';
import { canJoinNow, joinLost } from './line.js';
import { addPickup } from './loot.js';
import { queueEmber } from './embers.js';
import { clamp, damp, wrapAngle } from './math.js';

const VOY_CARD_HOLD = 1.7; // 거북이 자라는 모습을 본 다음 장비 창을 연다
const VOY_JOIN = 46; // 떠 있는 사람이 줄에 붙는 거리

export function setupVoyage(state) {
  if (!state.night.voyage || state.experiment === 'thread' || state.experiment === 'graze') return;
  const { home, rest } = VOYAGE;
  const { player, lighthouse } = state;
  player.x = home.x + rest.x;
  player.y = home.y + rest.y;
  Object.assign(lighthouse, { x: home.x, y: home.y, radius: VOYAGE.dock });
  state.trail = [{ x: player.x, y: player.y }];
  state.line = [];
  state.lost = [];
  const a = Math.atan2(rest.y, rest.x);
  state.voyage = {
    cam: { x: home.x + rest.x * VOYAGE.cam.x, y: home.y - 40 + rest.y * VOYAGE.cam.y, zoom: VOYAGE.zoom },
    view: { ...VOYAGE.view }, // 지금 보이는 화면의 반(voyageHelm.voyLook)
    flowX: 0, // 바다가 흘러오는 빠르기(초당). 거북이 갈림길에서 비켜 가면 옆으로도 흐른다
    flowY: VOYAGE.scroll,
    seaX: 0, // 흘러온 거리(그림: 물결)
    seaY: 0,
    trip: 0,
    turn: 0, // 뱃머리(0 = 북쪽)
    lean: 0,
    stick: 0,
    goX: 0,
    goY: 0,
    sails: 1,
    stage: 0,
    growAt: 0,
    // 등대 불빛: a 방향 · on 켜진 정도 · cover 가린 불가사리 수 · wind 돌풍에 가늘어진 몫 · spinAt 사람을 올려 한 바퀴 도는 때 · hotUntil 대폭발 뒤 뜨거운 때
    beam: { a, on: 0, cover: 0, wrap: 0, wind: 1, spinAt: -9, spinFrom: 0, hotUntil: 0, tickAt: 0, level: 0, hits: 0 },
    safeUntil: 0, // 이때까지는 다치지 않는다(보스를 쓰러뜨린 직후)
    rocks: [], // 섬 · 암초 · 난파선 · 소용돌이(바다와 함께 흘러간다)
    drops: [], // 하늘에서 떨어지는 것(벼락 · 별)
    parts: {}, // 거북에 단 장비 { id: 단 때 }(voyageParts.js)
    partAt: {},
    rockets: [],
    rocketLeft: 0,
    rocketAt: 0,
    bombs: [],
    shells: [], // 천자총통의 포탄
    flame: 0,
    flameOn: false,
    head: 0, // 거북 머리가 보는 쪽(좌우 -1~1)
    drumK: 0,
    drumUntil: 0,
    log: [], // 판 기록 [[때, 일]]
    lightK: VOYAGE.light,
    met: {}, // 처음 본 적
    boss: null,
    route: null,
  };
  if (state.draft) state.swarm = { light: 0, sea: true }; // 떼가 주는 빛은 과수원과 같은 셈이다(swarmRule.swarmPays): 1초에 쌓이는 만큼만 나온다
  lighthouse.maxHp = beaconMax(state);
  lighthouse.hp = lighthouse.maxHp;
}

export const voyNote = (state, what) => { state.voyage.log.push([Math.round(state.t * 10) / 10, what]); };
export const voyUnit = state => toughUnit(state);

// 센 적 하나 띄우기: 체력은 "깨무는 벌레 몇 마리 몫"으로 정한다(과수원의 센 적과 같은 자)
export function voySpawn(state, kind, x, y, extra = {}) {
  const spec = VOYAGE_FOES[kind];
  const hp = spec.units * toughUnit(state) * VOYAGE_PRESS.tough[state.step - 1] * (extra.tough || 1);
  return spawnEnemy(state, kind, x, y, { hp, maxHp: hp, voy: kind, scripted: true, lightMul: extra.elite ? 1 : spec.light, soft: Boolean(spec.soft), born: state.t, phase: 'swim', ph: state.rng.range(0, 6.28), at: state.t, turn: 0, ...extra });
}

// ── 사람 ── 바다에 떠서 흘러온다. 줄 · 되찾기는 과수원의 규칙 그대로다(line.js). 떠 있는 사람은 state.lost에 산다
// 셋이 넘으면 한 무리(crowd)다: 화면 밖에 있으면 가장자리에서 몇 명인지 가리킨다
export function voyPeople(state, x, y, count, spread = 34) {
  const out = [];
  const crowd = count > 2 ? newId(state) : 0;
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + 0.7;
    const r = count === 1 ? 0 : spread * Math.sqrt((i + 0.35) / count);
    const villager = makeVillager(state, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8);
    villager.afloat = true;
    villager.crowd = crowd;
    villager.child = state.rng.chance(0.16);
    villager.bob = state.rng.range(0, 6.28);
    state.lost.push(villager);
    out.push(villager);
  }
  return out;
}

// 가까이 온 사람이 줄에 붙는다(sim의 tryJoin 자리)
export function voyJoin(state) {
  if (state.phase !== 'playing') return;
  const { player, voyage } = state;
  const reach = VOY_JOIN + (voyage.parts.net ? voyage.netReach || 0 : 0);
  for (let i = state.lost.length - 1; i >= 0; i--) {
    const villager = state.lost[i];
    if (!canJoinNow(villager) || villager.lured) continue;
    if (state.line.length >= lineMax(state) && !villager.seal) continue;
    if (Math.hypot(villager.x - player.x, villager.y - player.y) > reach) continue;
    joinLost(state, i);
  }
}

// 줄에 매달린 함지박은 등딱지를 넘지 않고 돌아 나간다
export function voyTow(state) {
  for (const villager of state.line) shellPush(villager, 9);
}

// ── 등대 불빛 ──
export const beamLevel = state => state.voyage.stage;
// 지금 불빛의 모양(그림과 판정이 함께 읽는다)
export function beamShape(state) {
  const { beam, parts, stage } = state.voyage;
  const hot = state.t < beam.hotUntil;
  const dim = Math.max(0.3, 1 - 0.24 * beam.cover - 0.2 * beam.wrap) * beam.wind;
  const lens = parts.lens ? SHIP_GEAR.lens.half : 1;
  return { a: beam.a, on: beam.on, dim, hot, from: VOYAGE_BEAM.from, reach: VOYAGE_BEAM.reach[stage] * (hot ? 1.12 : 1), half: VOYAGE_BEAM.half[stage] * lens * (0.55 + 0.45 * dim) * (hot ? VOYAGE_BEAM.flare.half : 1),
    tan: VOYAGE_BEAM.tan[stage] * (parts.lens ? 1 + (lens - 1) * 0.7 : 1) * (0.55 + 0.45 * dim), burn: dim * (hot ? VOYAGE_BEAM.flare.burn : 1) * (parts.lens ? SHIP_GEAR.lens.burn : 1) };
}
// (x, y)가 불빛 안인가. back = 뒷거울의 빛
export function beamHits(shape, x, y, pad = 0, back = 0) {
  const dx = x - VOYAGE.home.x;
  const dy = y - VOYAGE.home.y;
  const cos = back ? -Math.cos(shape.a) : Math.cos(shape.a);
  const sin = back ? -Math.sin(shape.a) : Math.sin(shape.a);
  const u = dx * cos + dy * sin;
  if (u < shape.from - pad || u > shape.reach * (back || 1) + pad) return false;
  return Math.abs(dy * cos - dx * sin) < shape.half + Math.max(0, u) * shape.tan + pad;
}

function voyAimBeam(state, dt) {
  const { voyage, player } = state;
  const { beam } = voyage;
  const { home } = VOYAGE;
  const dx = player.x - home.x;
  const dy = player.y - home.y;
  const spin = clamp((state.t - beam.spinAt) / VOYAGE_BEAM.spin, 0, 1);
  if (spin < 1) { // 사람을 올리면 등대가 한 바퀴 바다를 쓸고 제자리로 돌아온다
    const e = spin < 0.5 ? 2 * spin * spin : 1 - (2 - 2 * spin) ** 2 / 2;
    beam.a = wrapAngle(beam.spinFrom + e * Math.PI * 2);
    return;
  }
  if (Math.hypot(dx, dy) < 30) return;
  const off = wrapAngle(Math.atan2(dy, dx) - beam.a);
  beam.a = wrapAngle(beam.a + clamp(off * Math.min(1, VOYAGE_BEAM.ease * dt), -VOYAGE_BEAM.turn * dt, VOYAGE_BEAM.turn * dt));
}

function voyBurnBeam(state) {
  const { voyage } = state;
  const { beam } = voyage;
  if (state.t < beam.tickAt || beam.on < 0.5 || state.phase !== 'playing') return;
  beam.tickAt = state.t + VOYAGE_BEAM.tick;
  const shape = beamShape(state);
  const mirror = voyage.parts.mirror ? SHIP_GEAR.mirror : null;
  const grown = VOYAGE_BEAM.tick * shape.burn * metaMult(state, 'damage'); // 훈련 「힘」은 등대 불빛에도 든다
  const fry = VOYAGE_BEAM.burn[voyage.stage] * mothUnit(state) * grown;
  const tough = VOYAGE_BEAM.tough[voyage.stage] * toughUnit(state) * grown;
  let hits = 0;
  for (const foe of state.enemies) {
    if (foe.dead || foe.airborne || foe.practice) continue;
    const pad = foe.midboss ? foe.radius * 0.5 : foe.radius * 0.7;
    let k = beamHits(shape, foe.x, foe.y, pad) ? 1 : 0;
    if (!k && mirror && beamHits(shape, foe.x, foe.y, pad, mirror.reach)) k = mirror.burn;
    if (!k) continue;
    foe.litUntil = state.t + VOYAGE_BEAM.tick * 1.6;
    if (!foe.litAt || state.t - foe.litAt > 1.2) emit(state, 'beamCatch', { x: foe.x, y: foe.y, id: foe.id, kind: foe.kind });
    foe.litAt = state.t;
    if (foe.phase === 'aim') foe.glare = (foe.glare || 0) + VOYAGE_BEAM.tick;
    hits += 1;
    const soft = foe.kind === 'moth' && !foe.elite;
    damageEnemy(state, foe, (soft ? fry : tough * (foe.midboss ? VOYAGE_BEAM.boss * 3 : 1)) * k, 'beam', 0, 0, 0);
  }
  beam.hits = hits;
  // 등대로 날아오던 먹물은 빛 속에서 말라 버린다
  const shots = state.enemyShots;
  for (let i = shots.length - 1; i >= 0; i--) {
    const shot = shots[i];
    if (shot.kind !== 'ink' || !beamHits(shape, shot.x, shot.y, shot.r * 0.4)) continue;
    shot.heat = (shot.heat || 0) + VOYAGE_BEAM.tick;
    if (shot.heat < 0.2) continue;
    shots.splice(i, 1);
    emit(state, 'voyDry', { x: shot.x, y: shot.y });
  }
}

export function updateBeam(state, dt) {
  const { beam } = state.voyage;
  beam.level = state.voyage.stage;
  beam.on = damp(beam.on, state.phase === 'fallen' || state.t < 0.35 ? 0 : 1, 3.2, dt);
  beam.cover = 0;
  for (const foe of state.enemies) if (!foe.dead && foe.cling) beam.cover += 1;
  voyAimBeam(state, dt);
  voyBurnBeam(state);
}

// ── 등딱지에 붙은 것 ── 붙은 자리를 지키고 갉는다. 얼마가 붙든 1초에 latchCap까지만 깎인다
const vgAt = { x: 0, y: 0 };
export function voyLatch(state, foe, dps) {
  if (foe.grip === undefined) {
    foe.grip = Math.atan2((foe.y - SHELL_Y) / VOYAGE.shell.ry, (foe.x - SHELL_X) / VOYAGE.shell.rx);
    foe.gripAt = state.t;
    emit(state, 'voyLatch', { x: foe.x, y: foe.y, id: foe.id, kind: foe.kind });
  }
  state.voyage.gnaw = (state.voyage.gnaw || 0) + dps;
  shellPoint(vgAt, foe.grip, foe.radius * 0.35);
  return vgAt;
}

// ── 빛 ── 쓰러진 적의 빛은 등대로 돌아간다(pickups.js가 자리를 묻는다)

export function voyLight(state, x, y, total) {
  const n = Math.max(1, Math.min(8, Math.round(total / 3)));
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996;
    const r = n === 1 ? 0 : 10 + 16 * Math.sqrt(i / n);
    addPickup(state, 'mote', x + Math.cos(a) * r, y + Math.sin(a) * r, Math.max(1, Math.round(total / n)));
  }
}

// 둘레를 한 번에 때린다(포탄 · 폭탄 · 벼락). units = 깨무는 벌레 한 마리의 체력을 1로 셈. 작은 물고기는 언제나 한 방이다. 돌려주는 값 = 쓰러뜨린 수
export function voyShock(state, x, y, r, units, push = 0, cause = 'shock', skip = null) {
  let kills = 0;
  const tough = units * toughUnit(state);
  const fry = mothUnit(state) * 2.2;
  for (const foe of state.enemies) {
    if (foe.dead || foe.airborne || foe.practice || foe === skip) continue;
    const dx = foe.x - x;
    const dy = foe.y - y;
    const d = Math.hypot(dx, dy);
    if (d > r + foe.radius * 0.7) continue;
    const fall = 1 - 0.4 * clamp(d / r, 0, 1);
    if (damageEnemy(state, foe, foe.kind === 'moth' && !foe.elite ? fry : tough * fall, cause, 0, 0, 0)) { kills += 1; continue; }
    if (push && !foe.midboss && !foe.moored && !foe.bossPart && d > 1) {
      foe.kvx += (dx / d) * push * fall;
      foe.kvy += (dy / d) * push * fall;
    }
  }
  return kills;
}

// ── 거북이 자란다 ──
function voyGrow(state) {
  const { voyage, player, lighthouse } = state;
  const next = VOYAGE_STAGES[voyage.stage + 1];
  if (!next || state.stats.banked < next.need || state.phase !== 'playing' || lighthouse.pending) return;
  voyage.stage += 1;
  voyage.growAt = state.t;
  healPlayer(state, next.heal);
  voyNote(state, next.id);
  emit(state, 'turtleGrow', { stage: voyage.stage, id: next.id, name: next.name, x: lighthouse.x, y: lighthouse.y });
  state.cards.openIn = VOY_CARD_HOLD;
  queueEmber(state, 'turtle');
}

// 뒤로 떠내려간 것은 거둔다(보상 없음)
function voySweep(state) {
  const { home, lost } = VOYAGE;
  const gone = (x, y, pad = 0) => y > home.y + lost.down + pad || y < home.y - lost.up - pad || Math.abs(x - home.x) > lost.x + pad;
  for (const foe of state.enemies) {
    if (foe.dead || foe.midboss || foe.bossPart) continue;
    if (gone(foe.x, foe.y, foe.radius)) { foe.dead = true; foe.dissolved = true; }
  }
  const { rocks } = state.voyage;
  for (let i = rocks.length - 1; i >= 0; i--) if (gone(rocks[i].x, rocks[i].y, rocks[i].r + 60)) rocks.splice(i, 1);
  for (let i = state.lost.length - 1; i >= 0; i--) {
    const villager = state.lost[i];
    if (!gone(villager.x, villager.y)) continue;
    state.lost.splice(i, 1);
    state.voyage.swept = (state.voyage.swept || 0) + 1;
  }
  const { pickups } = state;
  for (let i = pickups.length - 1; i >= 0; i--) if (pickups[i].kind !== 'mote' && gone(pickups[i].x, pickups[i].y)) pickups.splice(i, 1);
}

// 주먹밥 · 상자는 가까이 가면 배로 끌려온다
function voyPullItems(state, dt) {
  const { player } = state;
  const reach = VOYAGE.motes.item;
  for (const item of state.pickups) {
    if (item.kind === 'mote' || state.t - item.born < 0.5) continue;
    const dx = player.x - item.x;
    const dy = player.y - item.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > reach) continue;
    const step = Math.min(d, (90 + 260 * (1 - d / reach)) * dt);
    item.x += (dx / d) * step;
    item.y += (dy / d) * step;
  }
}

// 한 틱(적이 움직인 다음, 무기가 쏘기 전)
export function updateVoyage(state, dt) {
  const { voyage, player } = state;
  voyage.head = damp(voyage.head, clamp((player.x - VOYAGE.home.x) / 170, -1, 1), 1.8, dt); // 거북은 내 배를 눈으로 좇는다
  updateBeam(state, dt);
  voyGrow(state);
  voyPullItems(state, dt);
  voySweep(state);
}

// 줄이 등대에 오르기 시작하면 불빛이 한 바퀴 돈다(voyageStep이 사건을 보고 부른다)
export function voySpin(state, gold = false) {
  const { beam } = state.voyage;
  if (state.t - beam.spinAt > VOYAGE_BEAM.spin) {
    beam.spinAt = state.t;
    beam.spinFrom = beam.a;
  }
  if (gold) beam.hotUntil = state.t + VOYAGE_BEAM.flare.time;
}

// ── 화면 · 요약이 읽는 것 ──
export function voyageHud(state) {
  const { voyage } = state;
  if (!voyage) return null;
  const now = VOYAGE_STAGES[voyage.stage];
  const next = VOYAGE_STAGES[voyage.stage + 1] || null;
  return { stage: voyage.stage, name: now.name, saved: state.stats.banked, need: next ? next.need : null, from: now.need, next: next ? next.name : null, parts: Object.keys(voyage.parts), phase: voyage.route.phase, cells: voyRouteCells(state) };
}
// 바닷길에서 지나온 칸(바다 하나 · 보스 하나가 한 칸). 바다 안에서는 지난 시간만큼 조금씩 는다
function voyRouteCells(state) {
  const { route, boss } = state.voyage;
  if (route.phase === 'leg') return route.cells + Math.min(1, route.t / VOYAGE_LEGS[route.leg].dur) * 0.98;
  if (route.phase === 'boss') return route.cells + (boss && !boss.dead ? 0.5 * (1 - boss.hp / boss.maxHp) : 0.5) + 0.2;
  return route.cells;
}
export function voyageSummary(state) {
  const { voyage } = state;
  if (!voyage) return null;
  const { route, boss } = voyage;
  const at = route.phase === 'boss' && boss ? boss.kind : route.leg || route.taken[route.taken.length - 1] || null; // 어디까지 갔나: 바다 이름 · 싸우던 보스
  return { stage: voyage.stage, ship: VOYAGE_STAGES[voyage.stage].name, at, saved: state.stats.banked, swept: voyage.swept || 0, cuts: voyage.cuts || 0, bites: voyage.bites || 0, parts: Object.keys(voyage.parts), cells: route.cells, taken: [...route.taken], log: voyage.log.map(row => [...row]) };
}
