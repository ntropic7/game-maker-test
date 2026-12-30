// v0.34 갯마을의 떼가 나오는 길(수치 config SHORE_MOBS, 나오는 때 shoreTable.js). 움직임은 shoreMobs.js. director.js가 부른다(그래서 director를 import하지 않는다)
//   물 위(배에 탔을 때)  날치 떼가 한 무리씩 온다. 해파리 밭이 둘레에 솟는다
//   갯벌(걸을 때)        눈앞의 갯벌에 구멍이 끓고 돌게가 쏟아져 나온다. 게 행렬이 줄마다 반대쪽으로 지나간다
// 상태: state.schools(shoreMobs.js) · state.holes = [{ x, y, at(거품이 끓기 시작한 때), next, left, goal }] · state.marches = [{ x, y, dir, next, left }]
// 사건: crabHole { x, y, n, dur } · crabPop { x, y, id } · schoolCome { x, y, n, a } · bloom { x, y, n, dur }
import { ENEMIES, EVENTS, SHORE_MOBS, SHORE_SEA_LOOK } from './config.js';
import { TAU, clamp, dist2 } from './math.js';
import { emit, eventActive, newId, showRuleTip } from './run.js';
import { actSpeedScale, spawnAround, spawnElite, spawnEnemy } from './enemies.js';
import { deepScale } from './difficulty.js';
import { atSea } from './sail.js';
import { tideHeight } from './tideField.js';

const packAct = state => Math.min(3, state.act || 1) - 1;
const flooded = state => Boolean(state.tide) && state.tide.level > 0.35; // 구멍이 물에 잠기는 높이

// 나방 몫(director.mothCarry)이 한 무리만큼 차면 내보낸다
export function shoreSwarm(state, director) {
  const sea = atSea(state);
  // 장날이 서는 동안 걸어 다니면 돌게가 장터로 몰려간다(과수원과 같다)
  if (!sea && eventActive(state, 'market')) {
    let swarm = 0;
    for (const enemy of state.enemies) if (enemy.goal === 'market' && !enemy.dead) swarm += 1;
    while (director.mothCarry >= 1) {
      director.mothCarry -= 1;
      spawnAround(state, 'moth', 480, 560, swarm < EVENTS.market.swarmCap ? { goal: 'market' } : undefined);
      swarm += 1;
    }
    return;
  }
  const size = (sea ? SHORE_MOBS.fish : SHORE_MOBS.hole).size[packAct(state)];
  if (director.mothCarry < size) return;
  director.mothCarry -= size;
  if (sea || !openHole(state, size)) spawnSchool(state, size);
}

// 물 위의 한 자리: 내 둘레 min~max. ahead면 가는 쪽 앞을 먼저 본다(마주 달려오게)
function seaSpot(state, min, max, ahead = false, deep = 0.72) {
  const { player, rng, world } = state;
  const way = ahead && player.moving ? Math.atan2(player.vy, player.vx) : null;
  for (let i = 0; i < 26; i++) {
    const a = way !== null && i < 12 ? way + rng.range(-1.1, 1.1) : rng.range(0, TAU);
    const r = rng.range(min, max);
    const x = player.x + Math.cos(a) * r;
    const y = player.y + Math.sin(a) * r;
    if (x > 30 && x < world.width - 30 && y > 40 && y < world.height - 30 && tideHeight(x, y) < deep) return { x, y };
  }
  return null;
}

// 떼에서 i번째의 자리 [앞뒤, 옆]: 앞이 뾰족한 물방울꼴
function schoolSlot(i) {
  const { gap } = SHORE_MOBS.fish;
  const r = gap * 0.62 * Math.sqrt(i);
  const a = i * 2.39996;
  return [Math.cos(a) * r * 1.35 - i * 1.1, Math.sin(a) * r * 0.85];
}
function makeSchool(state, x, y) {
  const school = { id: newId(state), x, y, a: Math.atan2(state.player.y - y, state.player.x - x), phase: 'cruise', t: 0, left: 0, side: state.rng.chance(0.5) ? 1 : -1, speed: ENEMIES.moth.speed * deepScale(state, 'enemySpeed') * actSpeedScale(state) };
  (state.schools ||= []).push(school);
  return school;
}
export function addFish(state, school, i, extra = null) {
  const slot = schoolSlot(i);
  const c = Math.cos(school.a);
  const s = Math.sin(school.a);
  const fish = spawnEnemy(state, 'moth', school.x + c * slot[0] - s * slot[1], school.y + s * slot[0] + c * slot[1], { look: SHORE_SEA_LOOK.moth, school, slot, swim: 'swim', air: 0, lag: (i % 5) * 0.02 + SHORE_MOBS.fish.lag * 0.2, heading: school.a, ...extra });
  if (fish) school.left += 1;
  return fish;
}
export function spawnSchool(state, count, at = null) {
  const { from } = SHORE_MOBS.fish;
  const spot = at || seaSpot(state, from[0], from[1], true);
  if (!spot) return null;
  const school = makeSchool(state, spot.x, spot.y);
  if (at && at.a !== undefined) school.a = at.a;
  for (let i = 0; i < count; i++) addFish(state, school, i);
  emit(state, 'schoolCome', { x: spot.x, y: spot.y, n: count, a: school.a });
  if (atSea(state)) showRuleTip(state, 'sail.ram', '빠르게 몰면 날치를 들이받아 잡습니다', 3);
  return school;
}

// 게 구멍: 갯벌 눈앞에서 거품이 끓는다. 뭍에 서 있으면 뭍에서도 솟는다. 물이 찬 동안은 마른 땅에만 연다(자리가 없으면 false)
function openHole(state, count) {
  const { player, rng, world } = state;
  const { near, warn } = SHORE_MOBS.hole;
  for (let i = 0; i < 14; i++) {
    const a = rng.range(0, TAU);
    const r = rng.range(near[0], near[1]);
    const x = player.x + Math.cos(a) * r;
    const y = player.y + Math.sin(a) * r;
    if (!(x > 30 && x < world.width - 30 && y > 50 && y < world.height - 40)) continue;
    if (flooded(state) && tideHeight(x, y) < state.tide.level) continue;
    if ((state.holes || []).some(hole => dist2(hole.x, hole.y, x, y) < 90 * 90)) continue;
    (state.holes ||= []).push({ id: newId(state), x, y, at: state.t, next: state.t + warn, left: count, n: count });
    emit(state, 'crabHole', { x, y, n: count, dur: warn });
    return true;
  }
  return false;
}

// 떼 물결의 시작(director.startWave). 물때가 어긋나 있으면(보스가 물을 오래 붙잡았다) 그 물에 맞는 떼로 바꾼다. 사건 상세를 돌려준다
export function startShoreWave(state, wave) {
  const { player } = state;
  const flood = flooded(state);
  const kind = wave.kind === 'march' && flood ? 'school' : wave.kind !== 'march' && !flood ? 'march' : wave.kind;
  if (kind === 'march') return { ...march(state, wave.lanes || 5), kind };
  let count = 0;
  if (kind === 'school' || kind === 'storm') count += schoolWave(state, wave.packs || 3, wave.each || 10);
  if (kind === 'bloom' || kind === 'storm') count += bloom(state, wave.count || 14);
  // 밀물에 섬에 올라가 있으면 섬에서도 구멍이 열린다: 날치는 뭍에 못 오르므로 섬이 쉬는 자리가 되지 않게
  if (!atSea(state)) {
    const size = SHORE_MOBS.hole.size[packAct(state)];
    for (let i = 0; i < 3; i++) if (openHole(state, size)) count += size;
  }
  return { x: player.x, y: player.y, count, kind };
}

// 날치 떼 여럿이 한쪽에서 나란히 온다
function schoolWave(state, packs, each) {
  const spot = seaSpot(state, SHORE_MOBS.fish.from[0] - 40, SHORE_MOBS.fish.from[1] - 30, true);
  if (!spot) return 0;
  const { player } = state;
  const a = Math.atan2(player.y - spot.y, player.x - spot.x);
  let count = 0;
  for (let i = 0; i < packs; i++) {
    const wide = (i - (packs - 1) / 2) * 150;
    const back = Math.abs(i - (packs - 1) / 2) * 90;
    const x = clamp(spot.x - Math.sin(a) * wide - Math.cos(a) * back, 30, state.world.width - 30);
    const y = clamp(spot.y + Math.cos(a) * wide - Math.sin(a) * back, 40, state.world.height - 30);
    if (tideHeight(x, y) > 0.86) continue;
    const school = spawnSchool(state, each, { x, y, a });
    if (school) { school.side = 0; count += each; }
  }
  return count;
}

// 해파리 밭: 내가 갈 쪽 둘레에 apart 간격으로 솟는다. 발밑에는 솟지 않는다
function bloom(state, count) {
  const { player, rng, world } = state;
  const { reach, apart, rise, life } = SHORE_MOBS.jelly.bloom;
  const cx = clamp(player.x + player.vx * 0.9, 120, world.width - 120);
  const cy = clamp(player.y + player.vy * 0.9, 140, world.height - 140);
  const spots = [];
  for (let tries = 0; tries < 220 && spots.length < count; tries++) {
    const a = rng.range(0, TAU);
    const r = Math.sqrt(rng.range(0.04, 1)) * reach;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (x < 50 || y < 70 || x > world.width - 50 || y > world.height - 50 || tideHeight(x, y) > 0.8) continue;
    if (dist2(x, y, player.x, player.y) < 130 * 130 || spots.some(spot => dist2(spot.x, spot.y, x, y) < apart * apart)) continue;
    spots.push({ x, y });
  }
  for (const spot of spots) spawnEnemy(state, 'wisp', spot.x, spot.y, { mine: true, phase: 'rise', airborne: true });
  emit(state, 'bloom', { x: cx, y: cy, n: spots.length, dur: rise + life });
  return spots.length;
}

// 게 행렬: 줄마다 화면 옆에서 나와 반대쪽으로 지나간다
function march(state, lanes) {
  const { player, world } = state;
  const spec = SHORE_MOBS.march;
  const flip = state.rng.chance(0.5) ? 1 : -1;
  state.marches = [];
  for (let i = 0; i < lanes; i++) {
    const y = player.y + (i - (lanes - 1) / 2) * spec.apart;
    if (y < 50 || y > world.height - 40) continue;
    const dir = (i % 2 ? -1 : 1) * flip;
    state.marches.push({ x: clamp(player.x - dir * spec.from, -30, world.width + 30), y, dir, next: state.t + state.rng.range(0, 0.7), left: spec.packs });
  }
  return { x: player.x, y: player.y, count: state.marches.length * spec.packs * spec.pack, lanes: state.marches.map(lane => ({ y: lane.y, dir: lane.dir })) };
}

// 대장: 물 위의 대장은 제 떼를 이끄는 큰 날치다
export function shoreChief(state, kind, aura) {
  const spot = kind === 'moth' && atSea(state) ? seaSpot(state, 420, 500, true) : null;
  if (!spot) return spawnElite(state, kind, 430, 500, aura);
  const school = makeSchool(state, spot.x, spot.y);
  const chief = spawnElite(state, kind, 430, 500, aura, { x: spot.x, y: spot.y, look: SHORE_SEA_LOOK.moth, school, slot: [22, 0], swim: 'swim', air: 0, lag: 0, heading: school.a });
  school.speed *= 0.92;
  for (let i = 1; i <= 7; i++) addFish(state, school, i + 1);
  return chief;
}

// 틱마다: 끓던 구멍에서 게가 나오고, 행렬이 이어진다
export function updateShorePacks(state) {
  const { holes, marches, schools } = state;
  if (holes && holes.length) {
    const spec = SHORE_MOBS.hole;
    const wet = flooded(state);
    for (const hole of holes) {
      if (wet && tideHeight(hole.x, hole.y) < state.tide.level) hole.left = 0; // 물에 잠긴 구멍은 막힌다
      while (hole.left > 0 && state.t >= hole.next) {
        hole.next += spec.every;
        hole.left -= 1;
        const a = Math.atan2(state.player.y - hole.y, state.player.x - hole.x) + state.rng.range(-1.2, 1.2);
        const crab = spawnEnemy(state, 'moth', hole.x + Math.cos(a) * 12, hole.y + Math.sin(a) * 9, { hatchAt: state.t, hatchUntil: state.t + spec.hatch, hopX: Math.cos(a) * 60, hopY: Math.sin(a) * 45 });
        if (crab) emit(state, 'crabPop', { x: crab.x, y: crab.y, id: crab.id });
      }
    }
    state.holes = holes.filter(hole => hole.left > 0 || state.t < hole.next + 0.6);
  }
  if (marches && marches.length) {
    const spec = SHORE_MOBS.march;
    for (const lane of marches) {
      if (state.t < lane.next || lane.left <= 0) continue;
      lane.left -= 1;
      lane.next = state.t + (spec.pack * spec.step + spec.gap) / spec.speed;
      for (let i = 0; i < spec.pack; i++) spawnEnemy(state, 'moth', lane.x - lane.dir * i * spec.step, lane.y + state.rng.range(-9, 9), { streamUntil: state.t + spec.cross, streamVx: lane.dir * spec.speed, streamVy: 0, wave: 'march' });
    }
    if (marches.every(lane => lane.left <= 0)) state.marches = [];
  }
  if (schools && schools.length) state.schools = schools.filter(school => school.left > 0 || state.enemies.some(enemy => enemy.school === school && !enemy.dead && enemy.swim !== 'flop'));
}
