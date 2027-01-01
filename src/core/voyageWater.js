// v0.38 바다의 물과 하늘(갯마을): 흘러오는 바다 · 소용돌이 · 폭풍 바다의 벼락 · 단계마다의 돌풍과 별똥별과 어둠.
// 좌표가 거북과 함께 가므로 물에 떠 있는 것(사람 · 물건 · 바위 · 해파리 · 지나온 물길)이 voyage.flowX · flowY만큼 흘러간다.
// 내 배는 무엇에도 끌려가지 않는다(오너 테스트 #14 "배가 제멋대로 움직여"). 소용돌이와 바람은 사람과 적만 움직인다.
// 돌풍과 별의 상태(state.stepRun)와 사건은 뭍의 밤(stepRules.js)과 같은 모양이라 그림(render/stepFx.js)과 소리를 함께 쓴다.
// 사건: voyWhirl { x, y, id }(누군가 한가운데로 빨려 들었다) · windWarn · windStart · windEnd · starFall · starHit
import { SEA_HOME, VOYAGE, VOYAGE_WATER } from './voyageTable.js';
import { shellGap, shellPush } from './voyageHull.js';
import { voyLight, voyShock } from './voyage.js';
import { voyLead } from './voyageFoes.js';
import { addHazard } from './enemies.js';
import { killEnemy } from './damage.js';
import { damageLighthouse } from './beacon.js';
import { hurtPlayer } from './player.js';
import { stepInfo } from './difficulty.js';
import { emit } from './run.js';
import { clamp } from './math.js';

// 무기 상자는 떠내려가 사라지지 않는다: 바다를 타고 와서 거북 곁(뒤쪽 옆)에 머문다
function vwMoor(box, dt) {
  const dx = SEA_HOME.x + (box.x < SEA_HOME.x ? -178 : 178) - box.x;
  const dy = SEA_HOME.y + 72 - box.y;
  const d = Math.hypot(dx, dy);
  if (d > 1) {
    const step = Math.min(d, VOYAGE.scroll * dt) / d;
    box.x += dx * step;
    box.y += dy * step;
  }
  shellPush(box, 16);
}

// 거북은 바위를 비켜 간다: 거북이 갈 길에 든 바위는 가까워질수록 옆으로 벌어진다(거북이 내 배를 따라 비스듬히 갈 때도 바위를 들이받지 않는다)
function vwSkirt(rock, dt) {
  const dx = rock.x - SEA_HOME.x;
  const dy = rock.y - SEA_HOME.y;
  const near = VOYAGE.shell.rx + rock.r + 26;
  if (Math.abs(dx) >= near || dy < -380 || dy > 130) return;
  const step = Math.min(near - Math.abs(dx), 150 * dt);
  rock.x += (dx < 0 ? -1 : 1) * step;
}

// ── 바다가 흘러온다 ──
function vwFlow(state, dt) {
  const { voyage } = state;
  const dx = voyage.flowX * dt;
  const dy = voyage.flowY * dt;
  voyage.seaX += dx;
  voyage.seaY += dy;
  voyage.trip += Math.hypot(dx, dy);
  for (const rock of voyage.rocks) { rock.x += dx; rock.y += dy; if (!rock.soft && !rock.fork) vwSkirt(rock, dt); }
  for (const villager of state.lost) {
    if (villager.seal) { vwMoor(villager, dt); continue; }
    if (!villager.afloat && villager.status !== 'dropped' && villager.status !== 'hiding') continue;
    villager.x += dx;
    villager.y += dy;
    shellPush(villager, 14); // 거북에 걸리면 등딱지를 따라 돌아 흘러간다
  }
  for (const item of state.pickups) {
    if (item.kind === 'mote') continue;
    item.x += dx;
    item.y += dy;
    shellPush(item, 16);
  }
  for (const foe of state.enemies) {
    if (!foe.moored || foe.dead) continue;
    foe.x += dx;
    foe.y += dy;
    if (shellGap(foe.x, foe.y) < foe.radius) shellPush(foe, foe.radius);
  }
  // 지나온 물길도 뒤로 흐른다: 배가 서 있어도 함지박 줄이 물살을 따라 뒤로 늘어진다
  const { trail } = state;
  for (let i = 0; i < trail.length; i++) { trail[i].x += dx; trail[i].y += dy; }
}

// 부서지는 작은 바위: 배가 스치면 깨져 빛이 나온다
function vwRocks(state) {
  const { rocks } = state.voyage;
  const { player } = state;
  for (let i = rocks.length - 1; i >= 0; i--) {
    const rock = rocks[i];
    if (!rock.breakable || Math.hypot(player.x - rock.x, player.y - rock.y) > rock.r + VOYAGE.boat.r) continue;
    rocks.splice(i, 1);
    voyLight(state, rock.x, rock.y, rock.light);
    emit(state, 'voyCrumble', { x: rock.x, y: rock.y, r: rock.r });
  }
}

// ── 소용돌이 ── 떠 있는 사람과 적을 빨아들인다. 내 배는 끌려가지 않지만 한가운데에 들면 다친다
const vwAt = { x: 0, y: 0, d: 0 };
function vwSuck(pit, x, y, k, dt) {
  const spec = VOYAGE_WATER.whirl;
  const dx = pit.x - x;
  const dy = (pit.y - y) / 0.8;
  const d = Math.hypot(dx, dy) || 1;
  vwAt.d = d;
  if (d > pit.r) return null;
  const near = 1 - d / pit.r;
  const pull = (spec.pull + spec.pullIn * near) * k * dt;
  const spin = (spec.spin + spec.spinIn * near) * k * dt;
  vwAt.x = (dx / d) * pull - (dy / d) * spin;
  vwAt.y = ((dy / d) * pull + (dx / d) * spin) * 0.8;
  return vwAt;
}
function vwWhirls(state, dt) {
  const { voyage, player } = state;
  const spec = VOYAGE_WATER.whirl;
  for (const pit of voyage.rocks) {
    if (pit.kind !== 'whirl' || pit.y < voyage.cam.y - voyage.view.h - 200) continue;
    if (Math.hypot(pit.x - player.x, (pit.y - player.y) / 0.8) < spec.eye + 10) hurtPlayer(state, 'whirl');
    for (const villager of state.lost) {
      if (villager.seal) continue;
      const go = vwSuck(pit, villager.x, villager.y, spec.person, dt);
      if (!go || vwAt.d < spec.eye * 0.8) continue;
      villager.x += go.x;
      villager.y += go.y;
    }
    for (const foe of state.enemies) {
      if (foe.dead || foe.midboss || foe.moored || foe.bossPart || foe.airborne || foe.grip !== undefined || foe.cling) continue;
      const go = vwSuck(pit, foe.x, foe.y, spec.foe * (foe.radius > 28 ? 0.4 : 1), dt);
      if (!go) continue;
      foe.x += go.x;
      foe.y += go.y;
      if (foe.kind !== 'moth' || foe.elite || vwAt.d > spec.kill) continue;
      killEnemy(state, foe, 'whirl');
      if (state.t - (pit.gulpAt || -9) > 0.5) { pit.gulpAt = state.t; emit(state, 'voyWhirl', { x: pit.x, y: pit.y, id: pit.id }); }
    }
  }
}

// 하늘에서 떨어진 것(벼락 · 별)이 둘레의 적을 친다. 내 하트는 addHazard의 둥근 자리가 따로 잰다
function vwLand(state) {
  const { drops } = state.voyage;
  for (let i = drops.length - 1; i >= 0; i--) {
    const drop = drops[i];
    if (state.t < drop.at) continue;
    drops.splice(i, 1);
    const spec = VOYAGE_WATER[drop.kind];
    const kills = voyShock(state, drop.x, drop.y, spec.hitR, spec.hit, 170, drop.kind === 'storm' ? 'seaBolt' : 'skyStar');
    if (drop.kind === 'star') {
      voyLight(state, drop.x, drop.y, spec.light);
      emit(state, 'starHit', { x: drop.x, y: drop.y, r: spec.r, kills });
    }
  }
}
function vwDrop(state, kind, x, y, warn) {
  const spec = VOYAGE_WATER[kind];
  const at = { x: clamp(x, SEA_HOME.x - VOYAGE.room.side - 20, SEA_HOME.x + VOYAGE.room.side + 20), y };
  shellPush(at, spec.r * 0.5); // 거북 위에는 떨어지지 않는다
  addHazard(state, kind === 'storm' ? 'bolt' : 'skyStar', at.x, at.y, spec.r, warn);
  state.voyage.drops.push({ kind, x: at.x, y: at.y, at: state.t + warn });
  if (kind === 'star') emit(state, 'starFall', { x: at.x, y: at.y, r: spec.r, dur: warn });
}

function vwStorm(state) {
  const { voyage, rng, player } = state;
  const spec = VOYAGE_WATER.storm;
  if (!voyage.stormAt) voyage.stormAt = state.t + spec.first;
  if (state.t < voyage.stormAt || state.phase !== 'playing') return;
  voyage.stormAt = state.t + rng.range(spec.gap[0], spec.gap[1]);
  const n = spec.n + (state.step >= 3 ? 1 : 0) + (state.step >= 5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const warn = spec.warn + i * spec.apart;
    const at = i ? { x: player.x + rng.range(-spec.spread, spec.spread), y: player.y + rng.range(-spec.spread, spec.spread * 0.7) } : voyLead(state, warn, 0.5);
    vwDrop(state, 'storm', at.x, at.y, warn);
  }
}

// ── 돌풍 ── 내 배는 밀리지 않는다. 적이 바람을 타고 빨라지고(voyageFoes.vfPace) 등대 불빛이 가늘어진다
function vwWind(state, run, storm) {
  const spec = VOYAGE_WATER.wind;
  const { voyage, rng } = state;
  const { wind } = run;
  if (!wind) {
    voyage.beam.wind = 1;
    if (!run.next) run.next = state.t + (storm ? spec.stormFirst : spec.first);
    if (state.t < run.next || state.phase !== 'playing') return;
    const side = run.side = -(run.side || (rng.chance(0.5) ? 1 : -1));
    const a = (side > 0 ? 0 : Math.PI) + rng.range(-0.34, 0.34);
    run.wind = { dx: Math.cos(a), dy: Math.sin(a), from: state.t + spec.warn, until: state.t + spec.warn + spec.dur, k: 0, on: false };
    emit(state, 'windWarn', { dx: run.wind.dx, dy: run.wind.dy, dur: spec.warn });
    return;
  }
  if (state.t < wind.from) return;
  if (!wind.on) {
    wind.on = true;
    emit(state, 'windStart', { dx: wind.dx, dy: wind.dy, dur: spec.dur });
  }
  if (state.t >= wind.until) {
    const gap = storm ? spec.stormGap : spec.gap;
    run.wind = null;
    run.next = state.t + rng.range(gap[0], gap[1]);
    voyage.beam.wind = 1;
    emit(state, 'windEnd', {});
    return;
  }
  // 0.5초에 걸쳐 세지고 0.6초에 걸쳐 잦아든다
  wind.k = clamp((state.t - wind.from) / 0.5, 0, 1) * clamp((wind.until - state.t) / 0.6, 0, 1);
  voyage.beam.wind = 1 - (1 - spec.beam) * wind.k;
}

// ── 별똥별 ── 하나는 내 배에, 나머지는 둘레에
function vwStars(state) {
  const { voyage, rng, player } = state;
  const spec = VOYAGE_WATER.star;
  if (!voyage.starAt) voyage.starAt = state.t + spec.first;
  if (state.t < voyage.starAt || state.phase !== 'playing') return;
  voyage.starAt = state.t + rng.range(spec.gap[0], spec.gap[1]);
  const n = voyage.boss ? 1 : spec.n[state.act - 1] || 2;
  for (let i = 0; i < n; i++) {
    const warn = spec.warn + i * 0.18;
    if (i === 0) {
      const at = voyLead(state, warn, 0.4);
      vwDrop(state, 'star', at.x + rng.range(-24, 24), at.y + rng.range(-20, 20), warn);
      continue;
    }
    const a = rng.range(0, Math.PI * 2);
    const d = rng.range(spec.near, spec.far);
    vwDrop(state, 'star', player.x + Math.cos(a) * d, player.y + Math.sin(a) * d * 0.8, warn);
  }
}

// ── 꺼져 가는 밤 ── 등대가 저절로 어두워진다. 반까지만 준다(그 아래는 적만 끌 수 있다)
function vwDim(state, dt) {
  const { lighthouse } = state;
  if (state.phase !== 'playing' || lighthouse.hp <= lighthouse.maxHp * 0.5) return;
  damageLighthouse(state, VOYAGE_WATER.dim.leak * dt, 'dim');
}

// 한 틱(적이 움직인 다음). 단계의 규칙: 2 돌풍 · 3 별똥별 · 4 꺼져 가는 밤 · 5 모두
export function updateWater(state, dt) {
  const { voyage } = state;
  vwFlow(state, dt);
  if (state.phase === 'dawn') return;
  const run = state.stepRun ||= { next: 0, wind: null, stars: [] };
  const { id } = stepInfo(state);
  const storm = voyage.route.leg === 'storm';
  vwRocks(state);
  vwWhirls(state, dt);
  if (storm) vwStorm(state);
  if (storm || run.wind || id === 'wind' || id === 'moon') vwWind(state, run, storm);
  if (id === 'star' || id === 'moon') vwStars(state);
  if (id === 'dim' || id === 'moon') vwDim(state, dt);
  vwLand(state);
}
