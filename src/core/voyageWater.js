// v0.35 바다의 물과 하늘: 창이 멈춘 동안 흘러내리는 물건 · 소용돌이 · 폭풍 바다의 벼락 · 단계마다의 돌풍과 별똥별.
// 위험은 양쪽에 똑같이 걸린다: 소용돌이 · 벼락 · 별은 해적선에도 금을 낸다. 피하기만 하는 것이 아니라 적을 그리로 끌고 갈 수 있다.
// 돌풍과 별의 상태(state.stepRun)와 사건은 뭍의 밤(stepRules.js)과 같은 모양이라 그림(render/stepFx.js)과 소리를 함께 쓴다.
// 내 배를 미는 힘은 voyage.driftX · driftY에 적어 두고 다음 틱에 voyageHelm이 더한다.
// 사건: voyWhirlIn { x, y, id }(물살에 걸렸다) · voySpat { x, y, id, foe }(소용돌이가 뱉어냈다) · windWarn · windStart · windEnd · starFall · starHit
import { VOYAGE, VOYAGE_WATER, VOYAGE_FOES } from './voyageTable.js';
import { voyShip } from './voyageHull.js';
import { voyLight, voyShock } from './voyage.js';
import { voyLead } from './voyageFoes.js';
import { addHazard } from './enemies.js';
import { damageEnemy, killEnemy } from './damage.js';
import { hurtPlayer } from './player.js';
import { stepInfo } from './difficulty.js';
import { emit } from './run.js';
import { clamp } from './math.js';

// 물살 · 바람이 적을 옮긴다. 배의 셈 자리(hx, hy: voyageFoes.vfDrift)도 함께 옮겨야 다음 틱에 되돌아가지 않는다
function vwShift(foe, dx, dy) {
  foe.x += dx;
  foe.y += dy;
  if (foe.hx !== undefined) { foe.hx += dx; foe.hy += dy; }
}
const vwMovable = foe => !foe.dead && !foe.midboss && !foe.moored && !foe.bossPart && !foe.practice;

// 창은 멈춰도 물은 흐른다: 바위 · 뜬 사람 · 땅 물건 · 붙박인 적이 물과 함께 내려간다
function vwStill(state, dt) {
  const { voyage } = state;
  const slip = (VOYAGE.scroll + voyage.vy) * voyage.stream * dt;
  if (slip < 0.01) return;
  for (const rock of voyage.rocks) rock.y += slip;
  for (const p of voyage.people) if (p.state === 'float') p.y += slip;
  for (const item of state.pickups) if (!item.fly) item.y += slip;
  for (const foe of state.enemies) if (foe.moored && !foe.dead) vwShift(foe, 0, slip);
}

// ── 소용돌이 ── 빨려 들며 빙글 돈다. 거슬러 노를 저으면 빠져나온다
function vwWhirls(state, dt) {
  const { voyage, player } = state;
  const spec = VOYAGE_WATER.whirl;
  for (const pit of voyage.rocks) {
    if (pit.kind !== 'whirl' || pit.gone) continue;
    if (pit.y < voyage.cam.y - VOYAGE.ahead - 60) continue;
    // 내 배
    let dx = pit.x - player.x;
    let dy = (pit.y - player.y) / 0.8;
    let d = Math.hypot(dx, dy) || 1;
    if (d < pit.r && !(pit.quietUntil > state.t)) {
      const k = 1 - d / pit.r;
      const pull = spec.pull + spec.pullIn * k;
      const spin = spec.spin + spec.spinIn * k;
      voyage.driftX += (dx / d) * pull - (dy / d) * spin;
      voyage.driftY += ((dy / d) * pull + (dx / d) * spin) * 0.8;
      if (!pit.inside) emit(state, 'voyWhirlIn', { x: pit.x, y: pit.y, id: pit.id });
      pit.inside = true;
      if (d < spec.eye + voyShip(state).half * 0.3) {
        // 한가운데: 부딪히고 튕겨 나온다. 미는 쪽이 있으면 그쪽으로, 없으면 들어온 반대쪽으로
        const out = voyage.stick > 0.3 ? { x: voyage.stickX, y: voyage.stickY } : { x: -dx / d, y: -dy / d };
        voyage.pushX = out.x * spec.spit;
        voyage.pushY = out.y * spec.spit * 0.8;
        pit.quietUntil = state.t + 1;
        emit(state, 'voySpat', { x: pit.x, y: pit.y, id: pit.id, foe: false });
        if (state.t >= voyage.safeUntil && hurtPlayer(state, 'whirl')) voyage.safeUntil = Math.max(voyage.safeUntil, state.t + spec.safe);
      }
    } else pit.inside = false;
    // 해적선과 떼: 나보다 세게 끌린다. 한가운데에 닿은 배는 돛대가 부러져 금빛으로 빛난다
    for (const foe of state.enemies) {
      if (!vwMovable(foe) || foe.ghost) continue;
      dx = pit.x - foe.x;
      dy = (pit.y - foe.y) / 0.8;
      if (Math.abs(dx) > pit.r || Math.abs(dy) > pit.r) continue;
      d = Math.hypot(dx, dy) || 1;
      if (d > pit.r) continue;
      const k = 1 - d / pit.r;
      const heavy = foe.radius >= 50 ? 0.4 : foe.radius >= 40 ? 0.75 : 1;
      const pull = (spec.pull + spec.pullIn * k) * spec.foe * heavy * dt;
      const spin = (spec.spin + spec.spinIn * k) * spec.foe * heavy * dt;
      vwShift(foe, (dx / d) * pull - (dy / d) * spin, ((dy / d) * pull + (dx / d) * spin) * 0.8);
      const ship = VOYAGE_FOES[foe.kind];
      if (ship && ship.hull) {
        if (foe.turn !== undefined) foe.turn += (0.4 + 1.6 * k) * heavy * dt;
        if (!foe.cracked && d < spec.foeEye && foe.hull) {
          emit(state, 'voySpat', { x: pit.x, y: pit.y, id: pit.id, foe: true });
          damageEnemy(state, foe, foe.radius >= 50 ? foe.maxHp * 0.3 * dt : foe.hp, 'whirl', 0, 0, 0);
        }
      } else if (d < spec.fryEye) {
        killEnemy(state, foe, 'whirl');
        voyLight(state, foe.x, foe.y, 1);
      }
    }
  }
}

// 하늘에서 떨어진 것(벼락 · 별)이 둘레의 배와 떼를 친다. 내 하트는 addHazard의 둥근 자리가 따로 잰다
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
  const px = clamp(x, 30, VOYAGE.width - 30);
  addHazard(state, kind === 'storm' ? 'bolt' : 'skyStar', px, y, spec.r, warn);
  state.voyage.drops.push({ kind, x: px, y, at: state.t + warn });
  if (kind === 'star') emit(state, 'starFall', { x: px, y, r: spec.r, dur: warn });
}
// 지금 화면에 있는 해적선 하나(벼락이 노린다)
function vwSomeShip(state) {
  const { cam } = state.voyage;
  const seen = state.enemies.filter(foe => !foe.dead && !foe.cracked && foe.hull && !foe.midboss && !foe.ghost && Math.abs(foe.x - cam.x) < 230 && foe.y > cam.y - 420 && foe.y < cam.y + 330);
  return seen.length ? seen[state.rng.int(0, seen.length - 1)] : null;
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
    const at = voyLead(state, warn, i === 0 ? 0.5 : 0);
    const ship = i === 1 ? vwSomeShip(state) : null;
    if (ship) vwDrop(state, 'storm', ship.x, ship.y + voyage.vy * warn, warn);
    else if (i === 0) vwDrop(state, 'storm', at.x, at.y + voyage.vy * warn, warn);
    else vwDrop(state, 'storm', player.x + rng.range(-spec.spread, spec.spread), player.y + rng.range(-spec.spread, 60) + voyage.vy * warn, warn);
  }
}

// ── 돌풍 ── 좌우로 번갈아 분다. 내 배도 적도 밀린다(보스는 버틴다)
function vwWind(state, run, dt, storm) {
  const spec = VOYAGE_WATER.wind;
  const { voyage, rng } = state;
  const wind = run.wind;
  if (!wind) {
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
    emit(state, 'windEnd', {});
    return;
  }
  // 0.5초에 걸쳐 세지고 0.6초에 걸쳐 잦아든다
  wind.k = clamp((state.t - wind.from) / 0.5, 0, 1) * clamp((wind.until - state.t) / 0.6, 0, 1);
  const k = wind.k * (voyage.boss ? spec.boss : voyage.route.leg === 'reef' ? spec.reef : 1);
  voyage.driftX += wind.dx * spec.ship * k;
  voyage.driftY += wind.dy * spec.ship * k * 0.8;
  for (const foe of state.enemies) {
    if (!vwMovable(foe)) continue;
    const push = (foe.hull ? spec.foe : spec.fry) * k * dt;
    vwShift(foe, wind.dx * push, wind.dy * push * 0.8);
  }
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
      vwDrop(state, 'star', at.x + rng.range(-24, 24), at.y + rng.range(-20, 20) + voyage.vy * warn, warn);
      continue;
    }
    const a = rng.range(0, Math.PI * 2);
    const d = rng.range(spec.near, spec.far);
    vwDrop(state, 'star', player.x + Math.cos(a) * d, player.y + Math.sin(a) * d * 0.8 + voyage.vy * warn, warn);
  }
}

// 한 틱(적이 움직인 다음). 단계의 규칙: 2 바람 · 3 별똥별 · 4 깜깜한 밤(유령선 떼는 voyageRoute, 어둠은 그림) · 5 모두
export function updateWater(state, dt) {
  const { voyage } = state;
  voyage.driftX = 0;
  voyage.driftY = 0;
  vwStill(state, dt);
  if (state.phase === 'dawn') return;
  const run = state.stepRun ||= { next: 0, wind: null, stars: [] };
  const { id } = stepInfo(state);
  const storm = voyage.route.leg === 'storm';
  vwWhirls(state, dt);
  if (storm) vwStorm(state);
  if (storm || run.wind || id === 'wind' || id === 'moon') vwWind(state, run, dt, storm);
  if (id === 'star' || id === 'moon') vwStars(state);
  vwLand(state);
}
