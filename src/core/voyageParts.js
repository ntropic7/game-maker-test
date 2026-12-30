// v0.35 배에 다는 장비(갯마을 항해). 배가 커질 때와 막 보스를 잡은 뒤에 셋 가운데 하나를 고른다(창 · 뽑기는 embers.js와 lighthouse.js의 능력 창을 함께 쓴다).
// 고른 장비는 배의 모습에 보이고(voyage.parts → render/voyageShipArt.js) 저마다 혼자서 큰일을 한다: 숫자가 아니라 싸우는 법이 달라진다.
// 숫자는 voyageTable.js SHIP_GEAR, 이름과 글은 embers.js SHIP_PARTS.
// 상태: voyage.parts { id: 단 때 } · rockets[] 신기전 · bombs[] 비격진천뢰 · hook { id, t, x, y } 작살 · flame 용의 불(0~1) · drumK · drumUntil 북 · thornAt · plateAt 다음 막을 때
// 사건: voyPart { id } · voyCannon { x, y, dx, dy } · voyRocket { x, y } · voyRocketHit { x, y, r } · voyThorn { x, y, id } · voyFlame { on } · voyHook { x, y, id } · voyHooked { x, y, id }
//   · voyDrum { x, y, k } · voyBombs { x, y, n } · voyBombHit { x, y, r } · voyBlock { x, y }
import { SHIP_GEAR, VOYAGE, VOYAGE_FOES } from './voyageTable.js';
import { voyDeck, voyShip } from './voyageHull.js';
import { voyShock, voyUnit } from './voyage.js';
import { damageEnemy } from './damage.js';
import { healPlayer } from './player.js';
import { emit, newId } from './run.js';
import { clamp, damp, wrapAngle } from './math.js';

const vpAt = { x: 0, y: 0 };
const vpBow = (state, f = 1) => { const ship = voyShip(state); return voyDeck(vpAt, state.player.x, state.player.y, state.voyage.turn, 0, ship.bow * f); };
const vpSeen = (state, foe) => Math.abs(foe.x - state.voyage.cam.x) < 250 && foe.y > state.voyage.cam.y - 500 && foe.y < state.voyage.cam.y + 420;
const vpOpen = foe => !foe.dead && !foe.airborne && !foe.practice;

// 새로 고른 장비를 배에 단다(그 자리에서 듣는 것도 여기서)
function vpFit(state) {
  const { voyage, embers, player } = state;
  if (!embers) return;
  for (const id of embers.powers) {
    if (!SHIP_GEAR[id] || voyage.parts[id]) continue;
    voyage.parts[id] = state.t || 0.01;
    const spec = SHIP_GEAR[id];
    if (id === 'plates') {
      player.maxHearts += spec.hearts;
      healPlayer(state, spec.hearts);
    } else if (id === 'sails') voyage.sails = spec.speed;
    if (spec.first) voyage.partAt[id] = state.t + spec.first;
    emit(state, 'voyPart', { id, x: player.x, y: player.y });
  }
}
const vpReady = (state, id) => state.voyage.parts[id] && state.phase === 'playing' && state.t >= (state.voyage.partAt[id] || 0);

// ── 천자총통 ── 가장 큰 적을 겨눠 꿰뚫는 포탄 한 발
function vpCannon(state) {
  if (!vpReady(state, 'cannon')) return;
  const spec = SHIP_GEAR.cannon;
  const { voyage } = state;
  const from = vpBow(state, 0.8);
  const { x, y } = from;
  let best = null;
  let score = -Infinity;
  for (const foe of state.enemies) {
    if (!vpOpen(foe) || !vpSeen(state, foe)) continue;
    const d = Math.hypot(foe.x - x, foe.y - y);
    if (d > spec.reach) continue;
    const s = Math.log(foe.maxHp / voyUnit(state) + 1) * 90 - d * 0.35;
    if (s > score) { score = s; best = foe; }
  }
  if (!best) return;
  voyage.partAt.cannon = state.t + spec.every / (1 + vpDrum(state));
  const a = Math.atan2(best.y - y, best.x - x);
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  voyage.shells.push({ id: newId(state), x, y, vx: dx * spec.speed, vy: dy * spec.speed + voyage.vy, life: spec.life, r: spec.r, damage: spec.hit, bossK: spec.boss, big: true, pierce: 99, seen: [], splash: spec.splash, cause: 'cannonball', born: state.t });
  voyage.pushX -= dx * 70;
  voyage.pushY -= dy * 70;
  emit(state, 'voyCannon', { x, y, dx, dy });
}

// ── 신기전 ── 고물에서 솟아 부채처럼 퍼졌다가 저마다 적을 찾아간다
function vpRockets(state, dt) {
  const { voyage, player } = state;
  const spec = SHIP_GEAR.rockets;
  if (vpReady(state, 'rockets') && state.enemies.some(foe => vpOpen(foe) && vpSeen(state, foe))) {
    voyage.partAt.rockets = state.t + spec.every / (1 + vpDrum(state));
    voyage.rocketLeft = spec.n;
    voyage.rocketAt = state.t;
  }
  while (voyage.rocketLeft > 0 && state.t >= voyage.rocketAt) {
    const i = spec.n - voyage.rocketLeft;
    voyage.rocketLeft -= 1;
    voyage.rocketAt += spec.gap;
    voyDeck(vpAt, player.x, player.y, voyage.turn, (i % 4) * 5 - 8, -voyShip(state).back * 0.3);
    voyage.rockets.push({ id: newId(state), x: vpAt.x, y: vpAt.y - 14, a: -Math.PI / 2 + voyage.turn + (((i * 5) % spec.n) / (spec.n - 1) - 0.5) * 2.1, v: spec.speed * 0.7, t: 0, target: null, i });
    emit(state, 'voyRocket', { x: vpAt.x, y: vpAt.y - 14, i });
  }
  const list = voyage.rockets;
  let write = 0;
  for (let i = 0; i < list.length; i++) {
    const shot = list[i];
    shot.t += dt;
    let foe = shot.target;
    if (shot.t > 0.22 && (!foe || !vpOpen(foe))) foe = shot.target = vpRocketTarget(state, shot);
    if (foe) {
      const off = wrapAngle(Math.atan2(foe.y - shot.y, foe.x - shot.x) - shot.a);
      const turn = spec.turn * (1 + shot.t * 1.6) * dt;
      shot.a += clamp(off, -turn, turn);
    }
    shot.v = damp(shot.v, spec.speed * 1.25, 3, dt);
    shot.x += Math.cos(shot.a) * shot.v * dt;
    shot.y += (Math.sin(shot.a) * shot.v + voyage.vy) * dt;
    if (foe && Math.hypot(foe.x - shot.x, foe.y - shot.y) < foe.radius + 12) {
      const { x, y } = shot;
      emit(state, 'voyRocketHit', { x, y, r: spec.r });
      if (foe.midboss) damageEnemy(state, foe, spec.hit * spec.boss * voyUnit(state), 'rocket', Math.cos(shot.a), Math.sin(shot.a), 0);
      else voyShock(state, x, y, spec.r, spec.hit, 30, 'rocket');
      continue;
    }
    if (shot.t > spec.life) { emit(state, 'voyRocketHit', { x: shot.x, y: shot.y, r: spec.r * 0.6 }); continue; }
    list[write++] = shot;
  }
  list.length = write;
}
function vpRocketTarget(state, shot) {
  const near = [];
  for (const foe of state.enemies) if (vpOpen(foe) && vpSeen(state, foe)) near.push(foe);
  if (!near.length) return null;
  // 배와 보스를 먼저, 같은 적에게 몰리지 않게 순번으로 나눈다
  near.sort((a, b) => (b.hull || b.midboss ? 1 : 0) - (a.hull || a.midboss ? 1 : 0) || Math.hypot(a.x - shot.x, a.y - shot.y) - Math.hypot(b.x - shot.x, b.y - shot.y));
  return near[shot.i % Math.min(near.length, 7)];
}

// ── 용머리 ── 앞의 부채꼴이 탄다
function vpDragon(state, dt) {
  const { voyage } = state;
  if (!voyage.parts.dragon) return;
  const spec = SHIP_GEAR.dragon;
  const { x, y } = vpBow(state, 0.95);
  const aim = voyage.turn - Math.PI / 2;
  const inFire = (foe, wide) => {
    const dx = foe.x - x;
    const dy = (foe.y - y) / 0.86;
    const d = Math.hypot(dx, dy);
    if (d - foe.radius > spec.reach * wide) return false;
    if (d < foe.radius) return true;
    return Math.abs(wrapAngle(Math.atan2(dy, dx) - aim)) < spec.half * wide + Math.asin(Math.min(1, foe.radius / Math.max(d, 1)));
  };
  let hot = false;
  if (state.phase === 'playing') for (const foe of state.enemies) if (vpOpen(foe) && inFire(foe, 1.12)) { hot = true; break; }
  if (hot !== voyage.flameOn && (hot || state.t > (voyage.flameHold || 0))) {
    voyage.flameOn = hot;
    emit(state, 'voyFlame', { on: hot });
  }
  if (hot) voyage.flameHold = state.t + 0.35;
  voyage.flame = damp(voyage.flame, voyage.flameOn ? 1 : 0, voyage.flameOn ? 9 : 6, dt);
  voyage.flameTick = (voyage.flameTick || 0) - dt * (1 + vpDrum(state));
  if (!voyage.flameOn || voyage.flameTick > 0) return;
  voyage.flameTick = spec.tick;
  for (const foe of state.enemies) if (vpOpen(foe) && inFire(foe, 1)) damageEnemy(state, foe, spec.hit * (foe.midboss ? spec.boss : 1) * voyUnit(state), 'dragonfire', 0, -1, 0);
}

// ── 작살 ── 멀쩡한 배 하나를 걸어 끌어온다. 끌려온 배는 금이 간다
function vpHarpoon(state, dt) {
  const { voyage, player } = state;
  if (!voyage.parts.harpoon) return;
  const spec = SHIP_GEAR.harpoon;
  const { hook } = voyage;
  if (hook) {
    const foe = state.enemies.find(enemy => enemy.id === hook.id);
    hook.t += dt;
    if (!foe || foe.dead || foe.cracked || hook.t > spec.pull + 0.3) { voyage.hook = null; return; }
    hook.x = foe.x;
    hook.y = foe.y;
    const fly = clamp(hook.t / 0.16, 0, 1);
    if (fly < 1) return;
    if (!hook.hit) {
      hook.hit = true;
      emit(state, 'voyHooked', { x: foe.x, y: foe.y, id: foe.id });
    }
    const dx = player.x - foe.x;
    const dy = player.y - foe.y;
    const d = Math.hypot(dx, dy) || 1;
    const heavy = foe.radius >= 50 ? 0.16 : foe.radius >= 40 ? 0.5 : 1;
    const go = Math.min(Math.max(0, d - spec.near - foe.radius), 620 * heavy * dt);
    foe.x += (dx / d) * go;
    foe.y += (dy / d) * go;
    if (foe.hx !== undefined) { foe.hx = foe.x; foe.hy = foe.y; }
    if (hook.t >= spec.pull) {
      damageEnemy(state, foe, foe.maxHp * (foe.radius >= 50 ? spec.big * 0.5 : foe.radius >= 40 ? spec.big : spec.hit), 'harpoon', dx / d, dy / d, 0);
      voyage.hook = null;
    }
    return;
  }
  if (!vpReady(state, 'harpoon') || voyage.lunge) return;
  let best = null;
  let near = spec.reach;
  for (const foe of state.enemies) {
    if (!vpOpen(foe) || !foe.hull || foe.midboss || foe.bossPart || foe.moored || !vpSeen(state, foe)) continue;
    const d = Math.hypot(foe.x - player.x, foe.y - player.y);
    if (d < near) { near = d; best = foe; }
  }
  if (!best) return;
  voyage.partAt.harpoon = state.t + spec.every / (1 + vpDrum(state));
  voyage.hook = { id: best.id, t: 0, x: best.x, y: best.y, hit: false };
  emit(state, 'voyHook', { x: player.x, y: player.y, id: best.id, tx: best.x, ty: best.y });
}

// ── 북 ── 배를 부술 때마다 잠깐 모든 무기가 빨라진다(items.gearMult 'cooldown' → emberMult.js가 읽는다)
export const vpDrum = state => (state.voyage.drumUntil > state.t ? state.voyage.drumK : 0);

// ── 비격진천뢰 ── 부순 자리에서 폭탄이 튀어 나가 굴러가다 터진다
function vpBombs(state) {
  const { bombs } = state.voyage;
  const spec = SHIP_GEAR.bombs;
  for (let i = bombs.length - 1; i >= 0; i--) {
    const bomb = bombs[i];
    const k = clamp((state.t - bomb.at) / spec.fuse, 0, 1);
    bomb.x = bomb.sx + (bomb.tx - bomb.sx) * k;
    bomb.y = bomb.sy + (bomb.ty - bomb.sy) * k + state.voyage.vy * (state.t - bomb.at);
    bomb.z = Math.sin(k * Math.PI) * 46;
    if (k < 1) continue;
    bombs.splice(i, 1);
    emit(state, 'voyBombHit', { x: bomb.x, y: bomb.y, r: spec.r });
    voyShock(state, bomb.x, bomb.y, spec.r, spec.hit, 130, 'thunderbomb');
  }
}

// 배를 부순 순간(voyage.voySmashShip · voyageBoss가 부른다)
export function partsOnRam(state, foe, x, y) {
  const { voyage, rng } = state;
  if (voyage.parts.drum) {
    const spec = SHIP_GEAR.drum;
    voyage.drumK = Math.min(spec.max, spec.base + spec.per * Math.max(0, voyage.chain - 1));
    voyage.drumUntil = state.t + spec.time;
    voyage.guns = Math.min(voyage.guns, 0.6);
    emit(state, 'voyDrum', { x: state.player.x, y: state.player.y, k: voyage.drumK });
  }
  if (voyage.parts.bombs) {
    const spec = SHIP_GEAR.bombs;
    const near = state.enemies.filter(e => vpOpen(e) && Math.hypot(e.x - x, e.y - y) < spec.reach).sort((a, b) => (b.hull || b.midboss ? 1 : 0) - (a.hull || a.midboss ? 1 : 0) || a.id - b.id);
    const spin = rng.range(0, Math.PI * 2);
    for (let i = 0; i < spec.n; i++) {
      const mark = near[i];
      const a = spin + (i / spec.n) * Math.PI * 2;
      const d = rng.range(spec.out[0], spec.out[1]);
      voyage.bombs.push({ id: newId(state), at: state.t + i * 0.05, sx: x, sy: y, x, y, z: 0, tx: mark ? mark.x : x + Math.cos(a) * d, ty: mark ? mark.y : y + Math.sin(a) * d * 0.8 });
    }
    emit(state, 'voyBombs', { x, y, n: spec.n });
  }
}

// ── 철갑 가시 ── 멀쩡한 배에 부딪칠 때 voyage.voyBumpShip이 묻는다: 막아 냈으면 true
export function partsThorn(state, foe) {
  const { voyage } = state;
  if (!voyage.parts.thorns || state.t < (voyage.thornAt || 0)) return false;
  const spec = SHIP_GEAR.thorns;
  voyage.thornAt = state.t + spec.every;
  emit(state, 'voyThorn', { x: (foe.x + state.player.x) / 2, y: (foe.y + state.player.y) / 2, id: foe.id });
  if (foe.maxHp) damageEnemy(state, foe, foe.maxHp * (foe.radius >= 50 ? 0.25 : spec.hit), 'thorns', 0, -1, 0);
  return true;
}

// ── 방패판 ── 배에 닿기 직전의 포탄 한 발을 튕긴다
function vpPlates(state) {
  const { voyage, player } = state;
  if (!voyage.parts.plates || state.t < (voyage.plateAt || 0)) return;
  const spec = SHIP_GEAR.plates;
  const ship = voyShip(state);
  const shots = state.enemyShots;
  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i];
    if (shot.kind === 'surge') continue;
    const dx = shot.x - player.x;
    const dy = (shot.y - player.y) / 0.8;
    if (Math.hypot(dx, dy) > ship.bow * 0.8 + spec.reach) continue;
    shots.splice(i, 1);
    voyage.plateAt = state.t + spec.every;
    emit(state, 'voyBlock', { x: shot.x, y: shot.y, a: Math.atan2(dy, dx) });
    return;
  }
}

// 한 틱(배가 움직이고 부순 다음)
export function updateParts(state, dt) {
  vpFit(state);
  vpCannon(state);
  vpRockets(state, dt);
  vpDragon(state, dt);
  vpHarpoon(state, dt);
  vpBombs(state);
  vpPlates(state);
  if (state.voyage.parts.drum) state.voyage.gunRate = 1 + vpDrum(state);
}
