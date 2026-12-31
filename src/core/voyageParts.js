// v0.38 거북에 다는 장비(갯마을). 거북이 자랄 때와 막 보스를 잡은 뒤에 셋 가운데 하나를 고른다(창 · 뽑기는 embers.js와 lighthouse.js의 능력 창을 함께 쓴다).
// 고른 장비는 거북의 모습에 보이고(voyage.parts → render/turtleArt.js) 저마다 등대를 지키는 법을 하나씩 바꾼다.
// 숫자는 voyageTable.js SHIP_GEAR, 이름과 글은 embers.js SHIP_PARTS. 불빛을 바꾸는 둘(mirror · lens)은 voyage.beamShape가, 구명줄(net)은 voyage.voyJoin이 읽는다.
// 상태: voyage.parts { id: 단 때 } · partAt { id: 다음 때 } · shells[] 포탄 · rockets[] 신기전 · bombs[] 비격진천뢰 · flame(0~1) · flameA 불의 방향 · drumK · drumUntil 북
// 사건: voyPart { id } · voyCannon { x, y, dx, dy } · voyShellHit { x, y } · voyRocket { x, y } · voyRocketHit { x, y, r } · voyThorn { x, y, n } · voyFlame { on }
//   · voyDrum { x, y, k } · voyBombs { x, y, n } · voyBombHit { x, y, r }
import { SEA_HOME, SHIP_GEAR, VOYAGE } from './voyageTable.js';
import { SHELL_X, SHELL_Y, shellGap } from './voyageHull.js';
import { voyShock, voyUnit } from './voyage.js';
import { mothUnit } from './enemies.js';
import { damageEnemy } from './damage.js';
import { healPlayer } from './player.js';
import { emit, newId } from './run.js';
import { clamp, damp, wrapAngle } from './math.js';

const vpOpen = foe => !foe.dead && !foe.airborne && !foe.practice;
const vpSeen = (state, foe) => Math.abs(foe.x - state.voyage.cam.x) < VOYAGE.view.w + 20 && Math.abs(foe.y - state.voyage.cam.y) < VOYAGE.view.h + 10;
// 장비가 때리는 피해: 작은 물고기는 한 방, 나머지는 units만큼
const vpHit = (state, foe, units, boss = 1) => (foe.kind === 'moth' && !foe.elite ? mothUnit(state) * 2.2 : units * voyUnit(state) * (foe.midboss ? boss : 1));

// 새로 고른 장비를 거북에 단다(그 자리에서 듣는 것도 여기서)
function vpFit(state) {
  const { voyage, embers, player } = state;
  if (!embers) return;
  for (const id of embers.powers) {
    if (!SHIP_GEAR[id] || voyage.parts[id]) continue;
    voyage.parts[id] = state.t || 0.01;
    const spec = SHIP_GEAR[id];
    if (id === 'sails') {
      voyage.sails = spec.speed;
      player.maxHearts += spec.hearts;
      healPlayer(state, spec.hearts);
    } else if (id === 'net') voyage.netReach = spec.reach;
    if (spec.first) voyage.partAt[id] = state.t + spec.first;
    emit(state, 'voyPart', { id, x: SEA_HOME.x, y: SEA_HOME.y });
  }
}
const vpReady = (state, id) => state.voyage.parts[id] && state.phase === 'playing' && state.t >= (state.voyage.partAt[id] || 0);
// 북이 울리는 동안 거북의 장비도 함께 빨라진다
export const vpDrum = state => (state.voyage.drumUntil > state.t ? state.voyage.drumK : 0);

// ── 천자총통 ── 거북의 어깨에서 가장 큰 적을 겨눠 꿰뚫는 포탄 한 발
function vpCannon(state, dt) {
  const { voyage } = state;
  const spec = SHIP_GEAR.cannon;
  if (vpReady(state, 'cannon')) {
    let best = null;
    let score = -Infinity;
    for (const foe of state.enemies) {
      if (!vpOpen(foe) || !vpSeen(state, foe)) continue;
      const d = Math.hypot(foe.x - SEA_HOME.x, foe.y - SEA_HOME.y);
      if (d > spec.reach) continue;
      const s = Math.log(foe.maxHp / voyUnit(state) + 1) * 90 - d * 0.35;
      if (s > score) { score = s; best = foe; }
    }
    if (best) {
      voyage.partAt.cannon = state.t + spec.every / (1 + vpDrum(state));
      const side = best.x < SEA_HOME.x ? -1 : 1;
      const x = SEA_HOME.x + side * 58;
      const y = SEA_HOME.y - 44;
      const a = Math.atan2(best.y - y, best.x - x);
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      voyage.shells.push({ id: newId(state), x: x + dx * 22, y: y + dy * 22, vx: dx * spec.speed, vy: dy * spec.speed, life: spec.life, r: spec.r, seen: [], born: state.t });
      voyage.kick = { side, at: state.t };
      emit(state, 'voyCannon', { x: x + dx * 22, y: y + dy * 22, dx, dy, side });
    }
  }
  const list = voyage.shells;
  let write = 0;
  for (let i = 0; i < list.length; i++) {
    const shell = list[i];
    shell.x += shell.vx * dt;
    shell.y += shell.vy * dt;
    shell.life -= dt;
    if (shell.life <= 0) continue;
    for (const foe of state.enemies) {
      if (!vpOpen(foe) || shell.seen.includes(foe.id) || Math.hypot(foe.x - shell.x, foe.y - shell.y) > foe.radius + shell.r) continue;
      shell.seen.push(foe.id);
      damageEnemy(state, foe, vpHit(state, foe, spec.hit, spec.boss), 'cannonball', shell.vx / spec.speed, shell.vy / spec.speed, 120);
      emit(state, 'voyShellHit', { x: foe.x, y: foe.y, id: foe.id });
    }
    list[write++] = shell;
  }
  list.length = write;
}

// ── 신기전 ── 등딱지 뒤의 화차에서 솟아 부채처럼 퍼졌다가 저마다 적을 찾아간다
function vpRockets(state, dt) {
  const { voyage } = state;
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
    const x = SEA_HOME.x + (i % 4) * 7 - 10;
    const y = SEA_HOME.y + 34;
    voyage.rockets.push({ id: newId(state), x, y, a: -Math.PI / 2 + (((i * 5) % spec.n) / (spec.n - 1) - 0.5) * 2.6, v: spec.speed * 0.7, t: 0, target: null, i });
    emit(state, 'voyRocket', { x, y, i });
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
    shot.y += Math.sin(shot.a) * shot.v * dt;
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
  // 등대에 가까운 것과 큰 것을 먼저, 같은 적에게 몰리지 않게 순번으로 나눈다
  const rank = foe => Math.hypot(foe.x - SEA_HOME.x, foe.y - SEA_HOME.y) - (foe.midboss ? 400 : foe.voy !== 'fry' ? 130 : 0);
  near.sort((a, b) => rank(a) - rank(b));
  return near[shot.i % Math.min(near.length, 9)];
}

// ── 철갑 가시 ── 등딱지에 붙거나 들이받는 적을 찌른다
function vpThorns(state) {
  if (!vpReady(state, 'thorns')) return;
  const spec = SHIP_GEAR.thorns;
  const near = state.enemies.filter(foe => vpOpen(foe) && !foe.midboss && !foe.cling && shellGap(foe.x, foe.y) < spec.reach + foe.radius * 0.5);
  if (!near.length) return;
  state.voyage.partAt.thorns = state.t + spec.every / (1 + vpDrum(state));
  for (const foe of near) {
    const d = Math.hypot(foe.x - SHELL_X, foe.y - SHELL_Y) || 1;
    damageEnemy(state, foe, vpHit(state, foe, spec.hit), 'thorns', (foe.x - SHELL_X) / d, (foe.y - SHELL_Y) / d, 0);
  }
  emit(state, 'voyThorn', { x: SHELL_X, y: SHELL_Y, n: near.length });
}

// ── 용머리 ── 거북이 고개를 돌려 가까운 적에게 불을 뿜는다
export function turtleMouth(state, out) { // 거북 입의 자리(그림도 이 자리에서 불을 뿜는다)
  out.x = SEA_HOME.x + state.voyage.head * 34;
  out.y = SEA_HOME.y - 148 + Math.abs(state.voyage.head) * 10;
  return out;
}
const vpAt = { x: 0, y: 0 };
function vpDragon(state, dt) {
  const { voyage } = state;
  if (!voyage.parts.dragon) return;
  const spec = SHIP_GEAR.dragon;
  const { x, y } = turtleMouth(state, vpAt);
  if (voyage.flameA === undefined) voyage.flameA = -Math.PI / 2;
  let best = null;
  let near = Infinity;
  if (state.phase === 'playing') for (const foe of state.enemies) {
    if (!vpOpen(foe)) continue;
    const d = Math.hypot(foe.x - x, foe.y - y) - foe.radius;
    if (d < spec.reach && d < near) { near = d; best = foe; }
  }
  if (best) voyage.flameA += clamp(wrapAngle(Math.atan2(best.y - y, best.x - x) - voyage.flameA), -spec.turn * dt, spec.turn * dt);
  const hot = Boolean(best);
  if (hot !== voyage.flameOn && (hot || state.t > (voyage.flameHold || 0))) {
    voyage.flameOn = hot;
    emit(state, 'voyFlame', { on: hot });
  }
  if (hot) voyage.flameHold = state.t + 0.35;
  voyage.flame = damp(voyage.flame, voyage.flameOn ? 1 : 0, voyage.flameOn ? 9 : 6, dt);
  voyage.flameTick = (voyage.flameTick || 0) - dt * (1 + vpDrum(state));
  if (!voyage.flameOn || voyage.flameTick > 0) return;
  voyage.flameTick = spec.tick;
  for (const foe of state.enemies) {
    if (!vpOpen(foe)) continue;
    const dx = foe.x - x;
    const dy = foe.y - y;
    const d = Math.hypot(dx, dy);
    if (d - foe.radius > spec.reach) continue;
    if (d > foe.radius && Math.abs(wrapAngle(Math.atan2(dy, dx) - voyage.flameA)) > spec.half + Math.asin(Math.min(1, foe.radius / d))) continue;
    damageEnemy(state, foe, foe.kind === 'moth' && !foe.elite ? mothUnit(state) * 0.7 : vpHit(state, foe, spec.hit, spec.boss), 'dragonfire', 0, 0, 0);
  }
}

// ── 비격진천뢰 ── 등대에서 튀어 나가 떨어진 자리에서 터진다
function vpBombs(state) {
  const { bombs } = state.voyage;
  const spec = SHIP_GEAR.bombs;
  for (let i = bombs.length - 1; i >= 0; i--) {
    const bomb = bombs[i];
    const k = clamp((state.t - bomb.at) / spec.fuse, 0, 1);
    bomb.x = bomb.sx + (bomb.tx - bomb.sx) * k;
    bomb.y = bomb.sy + (bomb.ty - bomb.sy) * k;
    bomb.z = 40 * (1 - k) + Math.sin(k * Math.PI) * 70;
    if (k < 1) continue;
    bombs.splice(i, 1);
    emit(state, 'voyBombHit', { x: bomb.x, y: bomb.y, r: spec.r });
    voyShock(state, bomb.x, bomb.y, spec.r, spec.hit, 130, 'thunderbomb');
  }
}

// 충전된 등대에 사람을 올려 터뜨린 순간(voyageStep이 부른다): 북이 울리고 폭탄이 날아간다
export function partsOnBank(state) {
  const { voyage, rng } = state;
  if (voyage.parts.drum) {
    const spec = SHIP_GEAR.drum;
    voyage.drumK = spec.rate;
    voyage.drumUntil = state.t + spec.time;
    emit(state, 'voyDrum', { x: SEA_HOME.x, y: SEA_HOME.y, k: spec.rate });
  }
  if (!voyage.parts.bombs) return;
  const spec = SHIP_GEAR.bombs;
  const near = state.enemies.filter(foe => vpOpen(foe) && Math.hypot(foe.x - SEA_HOME.x, foe.y - SEA_HOME.y) < spec.reach).sort((a, b) => (b.voy !== 'fry' ? 1 : 0) - (a.voy !== 'fry' ? 1 : 0) || a.id - b.id);
  const spin = rng.range(0, Math.PI * 2);
  for (let i = 0; i < spec.n; i++) {
    const mark = near[i];
    const a = spin + (i / spec.n) * Math.PI * 2;
    const d = rng.range(spec.out[0], spec.out[1]);
    voyage.bombs.push({ id: newId(state), at: state.t + i * 0.05, sx: SEA_HOME.x, sy: SEA_HOME.y - 60, x: SEA_HOME.x, y: SEA_HOME.y - 60, z: 40, tx: mark ? mark.x : SEA_HOME.x + Math.cos(a) * d, ty: mark ? mark.y : SEA_HOME.y + Math.sin(a) * d * 1.1 });
  }
  emit(state, 'voyBombs', { x: SEA_HOME.x, y: SEA_HOME.y, n: spec.n });
}

export function updateParts(state, dt) {
  vpFit(state);
  vpCannon(state, dt);
  vpRockets(state, dt);
  vpThorns(state);
  vpDragon(state, dt);
  vpBombs(state);
}
