// v0.38 바닷길: 바다(leg) → 갈림길(fork) → 바다 → 보스를 막 셋만큼 잇는다. 과수원의 막 · 떼 · 사건표(director.js) 자리를 이 파일이 맡는다.
//   떼는 한쪽에서 몰려오고(front) 그쪽이 자꾸 바뀐다: 물결이 먼저 일고 1.6초 뒤에 온다. 그래서 등대 불빛을 그리로 돌려 두어야 한다.
//   가끔 사방에서 한꺼번에 떠오른다(siege): 불빛 하나로는 모자라니 사람을 올려 터뜨릴 때다.
//   갈림길에서는 거북이 내 배가 있는 쪽으로 따라온다.
// state.voyage.route = { phase: 'leg'|'fork'|'boss'|'calm'|'end', act, step(막 안의 몇째 칸), leg, t, beat, groupAt, fryAt, fronts[], frontAt, next, cells, taken, fork }
// 사건: voyLeg { id, name, act } · voyFront { a, x, y, dur } · voyFork { x, y, of } · voyTurn { side, id }
import { SEA_HOME, VOYAGE, VOYAGE_FOES, VOYAGE_FRY, VOYAGE_LEGS, VOYAGE_PRESS, VOYAGE_ROUTE } from './voyageTable.js';
import { voyNote, voyPeople, voySpawn } from './voyage.js';
import { voyEdge, voyEnter, voyLure, voyRing, voySchool } from './voyageFoes.js';
import { voyBossSpawn } from './voyageBoss.js';
import { SWARM, swarmAt } from './swarmRule.js';
import { mothRate } from './director.js';
import { addPickup } from './loot.js';
import { midbossName } from './midboss.js';
import { infusionHud } from './infusion.js';
import { kitAura } from './kitDraft.js';
import { emit, newId } from './run.js';
import { queueEmber } from './embers.js';
import { clamp, damp, wrapAngle } from './math.js';

const VR_CELLS = VOYAGE_ROUTE.reduce((sum, act) => sum + act.legs.length + 1, 0);
// 주인공마다 떼의 수와 센 적의 세기에 곱하는 몫. 다올의 빛실은 피오의 활보다 넓게 못 쓸고, 도담의 등불은 혼자서도 등대를 지킨다
const VR_WHO = Object.freeze({ weaver: Object.freeze([0.8, 0.78]), builder: Object.freeze([1.1, 1.6]) });
const vrWho = (state, i = 0) => (VR_WHO[state.experiment] ? VR_WHO[state.experiment][i] : 1);
const VR_PASS = 104; // 갈림길에서 바다가 옆으로 흐르는 빠르기

export function setupRoute(state) {
  const { director, stats } = state;
  state.voyage.route = { phase: 'calm', act: 1, step: 0, leg: null, t: 0, beat: 0, groupAt: 0, fryAt: 0, fronts: [], frontAt: 0, next: null, cells: 0, until: 0.6, then: null, fork: null, taken: [], rock: 0 };
  Object.assign(director, { waves: [], actStarts: [null, 0, null, null], bossKilledAt: [null, null, null, null], actBossRef: null, shellOwners: [], beat: null, midboss: null, marks: [], quiet: true });
  Object.assign(state, { actBoss: null, infusion: null, act: 1, actAt: 0, actBreak: null, webs: [] });
  Object.assign(state.wave, { kind: null, mult: 1, current: 0 });
  Object.assign(stats, { midbossAt: null, midbossDefeatedAt: null, midbosses: [], elites: 0, stolen: 0, gnawersKilled: 0,
    shells: { closed: 0, broken: 0, cracked: 0 }, captives: { freed: 0, banked: 0, named: [] }, infusion: { count: 0, time: 0, kills: 0, mark: 0 } });
}

const vrAct = route => VOYAGE_ROUTE[route.act - 1];

export function voyThreat(state) {
  let sum = 0;
  for (const foe of state.enemies) if (!foe.dead && !foe.bossPart && foe.voy && VOYAGE_FOES[foe.voy]) sum += VOYAGE_FOES[foe.voy].cost || 0;
  return sum;
}
export const voyFryCount = state => state.enemies.reduce((n, foe) => n + (!foe.dead && foe.voy === 'fry' ? 1 : 0), 0);

// ── 몰려오는 쪽 ──
// 지금 쪽에서 많이 벗어난 쪽을 고른다: 불빛을 크게 돌려야 한다
function vrPickFront(state, from) {
  const { rng } = state;
  if (from === undefined) return rng.chance(0.5) ? rng.range(-0.5, 0.2) : Math.PI + rng.range(-0.2, 0.5);
  return wrapAngle(from + rng.sign() * rng.range(1.7, 2.9));
}
function vrFronts(state, spec, dt) {
  const { route } = state.voyage;
  if (!route.next && state.t >= route.frontAt - VOYAGE_FRY.warn) {
    route.next = [];
    for (let i = 0; i < spec.fronts; i++) route.next.push(vrPickFront(state, i ? route.next[i - 1] : route.fronts[0]));
    for (const a of route.next) emit(state, 'voyFront', { a, ...voyEdge(state, a, 0), dur: VOYAGE_FRY.warn });
  }
  if (state.t < route.frontAt) return;
  route.fronts = route.next;
  route.next = null;
  route.frontAt = state.t + spec.turn * state.rng.range(0.85, 1.15);
  route.fryAt = Math.min(route.fryAt, route.t + 0.05); // 쪽이 바뀌면 바로 한 덩이
  route.rush = 2; // 새 쪽에서 처음 두 덩이는 꼭 그쪽에서 온다
}
const vrFrontAngle = (state, spread = VOYAGE_FRY.spread) => {
  const { fronts } = state.voyage.route;
  const a = fronts.length ? fronts[state.rng.int(0, fronts.length - 1)] : state.rng.range(0, Math.PI * 2);
  return a + state.rng.range(-spread, spread);
};

// ── 작은 물고기 ── 화면에 모자란 만큼 한 덩이씩 채운다
const VR_SHAPES = Object.freeze(['ball', 'vee', 'snake', 'ball', 'line']);
function vrFry(state, want) {
  const { route } = state.voyage;
  const { rng } = state;
  if (route.t < route.fryAt) return;
  route.fryAt = route.t + rng.range(...VOYAGE_FRY.every);
  const room = want - vrFryNear(state);
  if (room < 3) return;
  const pack = swarmAt(VOYAGE_FRY.pack, state.t);
  const n = Math.max(4, Math.round(Math.min(pack * rng.range(0.8, 1.2), room + pack * 0.35)));
  const rush = route.rush > 0;
  if (rush) route.rush -= 1;
  const a = rush || route.phase === 'boss' || rng.chance(VOYAGE_FRY.gather) ? vrFrontAngle(state) : rng.range(0, Math.PI * 2);
  voySchool(state, { n, a, shape: VR_SHAPES[rng.int(0, VR_SHAPES.length - 1)], aim: !rush && rng.chance(VOYAGE_FRY.mine) ? 'me' : 'home' });
}
// 화면 안의 물고기를 센다. 아직 화면 밖에서 오는 것은 조금만 친다: 화면이 비지 않아야 한다
function vrFryNear(state) {
  const { cam } = state.voyage;
  let n = 0;
  for (const foe of state.enemies) if (!foe.dead && foe.voy === 'fry') n += Math.abs(foe.x - cam.x) < VOYAGE.view.w + 10 && Math.abs(foe.y - cam.y) < VOYAGE.view.h ? 1 : VOYAGE_FRY.far;
  return n;
}

// 사람을 태우고 불이 찬 등대로 다가가면 불빛을 본 물고기가 거북 둘레에서 떠오른다
function vrHome(state) {
  const { route } = state.voyage;
  const { player, lighthouse, t } = state;
  const { home: lure } = VOYAGE_FRY;
  const n = state.line.reduce((sum, member) => sum + (member.seal ? 0 : 1), 0);
  if (t < (route.lureAt || 0) || n < lure.line || lighthouse.charge < lure.charge || lighthouse.pending) return;
  const dx = SEA_HOME.x - player.x;
  const dy = SEA_HOME.y - player.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d < lure.near[0] || d > lure.near[1] || (player.vx * dx + player.vy * dy) / d < VOYAGE.boat.speed * lure.toward) return;
  route.lureAt = t + lure.every;
  const grow = lure.grow[0] + (lure.grow[1] - lure.grow[0]) * Math.min(1, t / 440);
  voyLure(state, Math.round(Math.min(lure.max, (lure.base + lure.per * n) * grow) * vrWho(state)), Math.atan2(-dy, -dx));
}

// ── 센 적을 부르는 법 ── cost만큼 자리가 비면 저절로 부른다
const vrLand = state => { // 게는 가까운 바위에서 뛰어내린다
  const near = state.voyage.rocks.filter(rock => rock.kind === 'rock' && !rock.gone && Math.abs(rock.y - SEA_HOME.y) < 330 && Math.abs(rock.x - SEA_HOME.x) < 340);
  return near.length ? near[state.rng.int(0, near.length - 1)] : null;
};
const VR_CALLS = {
  crabs: (state, n = 2) => {
    for (let i = 0; i < n; i++) {
      const rock = vrLand(state);
      if (rock) { voySpawn(state, 'crab', rock.x, rock.y, { riseAt: state.t + 0.3 + i * 0.25, airborne: true }); continue; }
      voyEnter(state, 'crab', vrFrontAngle(state, 0.4), { shift: (i - (n - 1) / 2) * 46 });
    }
  },
  stars: (state, n = 2) => { const a = state.rng.range(0, Math.PI * 2); for (let i = 0; i < n; i++) voyEnter(state, 'star', a, { shift: (i - (n - 1) / 2) * 52, rise: { r: 250, t: 0.9 + i * 0.15 } }); },
  shark: state => voyEnter(state, 'shark', state.rng.range(0, Math.PI * 2)),
  sharks: state => { const a = state.rng.range(0, Math.PI * 2); for (const s of [0, 1]) voyEnter(state, 'shark', a + s * Math.PI, { side: s ? 1 : -1, at: state.t + s * 0.6 }); },
  octos: state => { const a = state.rng.range(0, Math.PI * 2); for (const s of [0, 1]) voyEnter(state, 'octo', a + s * 2.4, { rise: { r: 262, t: 1.1 }, side: s ? 1 : -1 }); },
  eels: (state, n = 3) => { const a = vrFrontAngle(state, 0.3); for (let i = 0; i < n; i++) voyEnter(state, 'eel', a, { shift: (i - (n - 1) / 2) * 58, out: 80 + i * 26 }); },
  puffers: (state, n = 3) => { for (let i = 0; i < n; i++) voySpawn(state, 'puffer', SEA_HOME.x + state.rng.sign() * state.rng.range(20, 235), SEA_HOME.y - VOYAGE.ahead + 30 - i * 44); },
  hermit: state => voyEnter(state, 'hermit', vrFrontAngle(state, 0.5)),
};

// 우두머리: 쓰러뜨리면 속성이 든 상자를 떨군다
function vrElite(state, kind, extra = {}) {
  const spec = VOYAGE_FOES[kind];
  const foe = voyEnter(state, kind, vrFrontAngle(state, 0.6), { elite: true, aura: state.draft ? kitAura(state) : null, ...extra });
  if (!foe) return;
  if (kind !== 'angler') { foe.radius = spec.radius * 1.55; foe.big = 1.55; }
  emit(state, 'eliteSpawn', { kind, x: foe.x, y: foe.y, id: foe.id, hp: foe.hp, aura: foe.aura });
}

const vrSide = (state, near, far) => SEA_HOME.x + state.rng.sign() * state.rng.range(near, far);
const VR_BEATS = {
  ...Object.fromEntries(Object.entries(VR_CALLS).map(([id, call]) => [id, (state, arg) => call(state, arg)])),
  elite: (state, kind) => vrElite(state, kind, { tough: 5 }),
  angler: state => vrElite(state, 'angler', { rise: { r: 252, t: 1.4 } }),
  ring: (state, n) => voyRing(state, Math.round(n * VOYAGE_FRY.step[state.step - 1] * vrWho(state))),
  // 떠내려온 사람. near = 판을 열 때 내 배 바로 옆
  swim: (state, n, near) => {
    if (near) { voyPeople(state, SEA_HOME.x + 172, SEA_HOME.y + 62, n, 30); return; }
    voyPeople(state, vrSide(state, 138, 240), SEA_HOME.y - VOYAGE.ahead + 20, n, 20 + n * 5);
  },
  cargo: (state, item) => { const box = addPickup(state, item, vrSide(state, 130, 235), SEA_HOME.y - VOYAGE.ahead + 20, item === 'heal' ? 1 : item === 'pouch' ? 12 : 0); box.afloat = true; if (item === 'chest') box.el = null; },
  // 뒤집힌 배에 여럿이 매달려 온다
  wreck: (state, n) => {
    const x = vrSide(state, 170, 232);
    const y = SEA_HOME.y - VOYAGE.ahead - 20;
    state.voyage.rocks.push({ id: newId(state), kind: 'wreck', soft: true, x, y, r: 44, seed: state.rng.int(0, 99), turn: state.rng.range(-0.7, 0.7) });
    voyPeople(state, x, y - 4, n, 44);
  },
  // 해파리 밭: 빈틈이 하나 있다. 가운데는 거북이 헤치고 간다
  jellies: (state, n) => {
    const gap = vrSide(state, 130, 240);
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 4);
      const x = SEA_HOME.x + [-226, -132, 132, 226][i % 4] + (row % 2 ? 40 : 0) * (i % 4 < 2 ? 1 : -1);
      if (Math.abs(x - gap) < 50) continue;
      voySpawn(state, 'jelly', x, SEA_HOME.y - VOYAGE.ahead - row * 128, { moored: true });
    }
  },
  whirl: state => { const x = vrSide(state, 165, 250); state.voyage.rocks.push({ id: newId(state), kind: 'whirl', soft: true, x, y: SEA_HOME.y - VOYAGE.ahead - 60, r: 170, seed: state.rng.int(0, 99) }); },
};

// 암초: 양옆에 늘어선다. 가운데 물길은 언제나 넓다
function vrRocks(state, dt) {
  const { route, rocks } = state.voyage;
  const { rng } = state;
  route.rock -= state.voyage.flowY * dt;
  if (route.rock > 0) return;
  route.rock += 96;
  const y = SEA_HOME.y - VOYAGE.ahead - 70;
  for (const s of [-1, 1]) {
    if (rng.chance(0.72)) rocks.push({ id: newId(state), kind: 'rock', x: SEA_HOME.x + s * rng.range(246, 330), y: y + rng.range(-30, 30), r: rng.range(30, 48), seed: rng.int(0, 99) });
    if (rng.chance(0.4)) rocks.push({ id: newId(state), kind: 'rock', x: SEA_HOME.x + s * rng.range(400, 470), y: y + rng.range(-30, 30), r: rng.range(40, 66), seed: rng.int(0, 99) });
  }
  if (rng.chance(0.24)) rocks.push({ id: newId(state), kind: 'rock', small: true, soft: true, breakable: true, light: 4, x: vrSide(state, 130, 215), y: y + 40, r: rng.range(16, 21), seed: rng.int(0, 99) });
}

function vrStartLeg(state, id) {
  const { route } = state.voyage;
  const spec = VOYAGE_LEGS[id];
  Object.assign(route, { phase: 'leg', leg: id, t: 0, beat: 0, groupAt: 1.5, fryAt: 0.6, fork: null, rock: 0, fronts: [], next: null, frontAt: state.t + VOYAGE_FRY.warn });
  route.taken.push(id);
  state.voyage.stormAt = 0;
  voyNote(state, id);
  emit(state, 'voyLeg', { id, name: spec.name, act: route.act, x: state.player.x, y: state.player.y });
}

// 빈자리(room)에 맞는 무리 하나를 부른다
function vrCallGroup(state, spec, room) {
  const { route } = state.voyage;
  const fits = spec.groups.filter(([, , cost, from]) => route.t >= from && cost <= room + 0.5);
  if (!fits.length) return;
  let roll = state.rng.next() * fits.reduce((sum, item) => sum + item[1], 0);
  VR_CALLS[(fits.find(item => (roll -= item[1]) < 0) || fits[0])[0]](state);
}

function vrStepLeg(state, dt) {
  const { route } = state.voyage;
  const spec = VOYAGE_LEGS[route.leg];
  const { rng } = state;
  route.t += dt;
  const ending = route.t >= spec.dur;
  if (route.leg === 'reef' && !ending) vrRocks(state, dt);
  while (route.beat < spec.beats.length && route.t >= spec.beats[route.beat][0]) {
    const [, what, arg, more] = spec.beats[route.beat++];
    VR_BEATS[what](state, arg, more);
  }
  if (!ending) {
    vrFronts(state, spec, dt);
    vrFry(state, swarmAt(spec.fry, route.t) * VOYAGE_FRY.step[state.step - 1] * vrWho(state));
    if (route.t < route.groupAt) return;
    const room = swarmAt(spec.threat, route.t) * VOYAGE_PRESS.acts[route.act - 1] * VOYAGE_PRESS.threat[state.step - 1] * vrWho(state, 1) - voyThreat(state);
    if (room > 0.45) {
      vrCallGroup(state, spec, room);
      route.groupAt = route.t + rng.range(0.6, 1.3);
    } else route.groupAt = route.t + 0.4;
    return;
  }
  // 끝: 남은 것을 치울 틈을 주고 다음 칸으로
  if (voyThreat(state) + voyFryCount(state) * 0.12 < 1.6 || route.t > spec.dur + 6) vrNext(state);
}

function vrNext(state) {
  const { route } = state.voyage;
  route.cells += 1;
  route.step += 1;
  const act = vrAct(route);
  route.leg = null;
  route.fronts = [];
  if (route.step < act.legs.length) vrOpen(state);
  else { route.phase = 'calm'; route.until = state.t + VOYAGE_PRESS.calm; route.then = 'boss'; emit(state, route.act === 3 ? 'bossWarning' : 'midbossWarning', { kind: act.boss, boss: act.boss, name: midbossName(act.boss), at: state.t + VOYAGE_PRESS.calm }); }
}
function vrOpen(state) {
  const { route, rocks } = state.voyage;
  const cell = vrAct(route).legs[route.step];
  if (typeof cell === 'string') { route.phase = 'calm'; route.until = state.t + (state.t < 1 ? 0 : 1.4); route.then = cell; return; }
  // 갈림길: 이미 지난 바다는 다른 것으로 바꾼다
  const of = cell.map(id => (route.taken.includes(id) ? (id === 'reef' ? 'graves' : 'glow') : id));
  if (state.rng.chance(0.5)) of.reverse();
  const { x } = SEA_HOME;
  const y = SEA_HOME.y - VOYAGE.ahead - 230;
  Object.assign(route, { phase: 'fork', t: 0, fork: { x, y, of, side: -1, turned: 0 } });
  voyPeople(state, vrSide(state, 140, 230), SEA_HOME.y - VOYAGE.ahead + 60, 4, 34);
  // seed % 5 = 봉우리의 짜임(render/voyageSea.js seaPeaks): 낮은 바위에서 시작해 솔이 선 섬, 두 뿔, 바위산으로 이어진다
  for (const [dx, dy, r, seed] of [[4, 104, 32, 1], [-14, 52, 47, 4], [10, -22, 66, 2], [-12, -104, 62, 3], [12, -184, 72, 0]]) rocks.push({ id: newId(state), kind: 'rock', fork: true, x: x + dx, y: y + dy, r, seed });
  emit(state, 'voyFork', { x, y, of: [...of] });
}
// 바위섬이 다가오면 거북이 내 배가 있는 쪽으로 비켜 간다. 바다가 옆으로 흐르므로 섬 · 사람 · 물건이 모두 함께 옮겨 간다
function vrStepFork(state) {
  const { route, flowY, flowX } = state.voyage;
  const { fork } = route;
  fork.x += flowX * (1 / 60);
  fork.y += flowY * (1 / 60);
  if (fork.side < 0) {
    fork.lean = state.player.x < SEA_HOME.x ? 0 : 1;
    if (fork.y < SEA_HOME.y - 385) return;
    fork.side = fork.lean;
    emit(state, 'voyTurn', { x: state.player.x, y: state.player.y, side: fork.side, id: fork.of[fork.side] });
    return;
  }
  if (fork.y > SEA_HOME.y + 60) vrStartLeg(state, fork.of[fork.side]);
}

// 싸우는 동안에도 떼는 온다. 위쪽은 보스의 자리라 아래와 양옆에서만 온다
function vrBossFry(state) {
  const { route } = state.voyage;
  if (state.t >= route.frontAt) {
    route.fronts = [state.rng.range(-0.1, 0.45) * Math.PI, state.rng.range(0.55, 1.1) * Math.PI];
    route.frontAt = state.t + 9;
  }
  vrFry(state, VOYAGE_FRY.boss[route.act - 1] * VOYAGE_FRY.step[state.step - 1] * vrWho(state));
}
function vrStartBoss(state) {
  const { route } = state.voyage;
  const { boss } = vrAct(route);
  route.phase = 'boss';
  route.t = 0;
  route.fryAt = 0;
  route.frontAt = 0;
  // 남은 떼는 달아난다. 보스가 솟을 자리에 떠 있던 것과 날아오던 탄도 걷어 낸다
  for (const foe of state.enemies) if (!foe.dead && foe.voy && foe.grip === undefined && !foe.elite) { foe.dead = true; foe.dissolved = true; }
  state.enemyShots.length = 0;
  state.hazards.length = 0;
  voyBossSpawn(state, boss);
}
function vrStepBoss(state) {
  const { route } = state.voyage;
  const { director } = state;
  const owner = director.actBossRef;
  const ab = state.actBoss;
  if (ab && owner && !owner.downed) { // downed = 쓰러진 뒤처리(voyageBoss.settleVoyBoss)까지 끝났다. 다올의 실은 이 차례보다 먼저 보스를 쓰러뜨릴 수 있다
    if (owner.dead) return;
    if (owner.state !== 'enter') vrBossFry(state);
    if (!ab.enraged && state.t >= ab.enrageAt) {
      ab.enraged = true;
      owner.enraged = true;
      emit(state, 'bossEnrage', { kind: ab.kind, id: ab.id });
    }
    return;
  }
  director.bossKilledAt[route.act] = Math.round(state.t * 10) / 10;
  state.actBoss = null;
  director.actBossRef = null;
  route.cells += 1;
  state.voyage.boss = null;
  if (route.act >= VOYAGE_ROUTE.length) { route.phase = 'end'; route.until = state.t + 3.4; state.stats.bossDefeatedAt = state.t; return; }
  const from = vrAct(route).boss;
  route.act += 1;
  route.step = 0;
  state.act = route.act;
  state.actAt = state.t;
  director.actStarts[route.act] = state.t;
  queueEmber(state, from);
  emit(state, 'actChange', { act: route.act, name: null, banner: null });
  route.phase = 'calm';
  route.until = state.t + 4;
  route.then = 'cell';
}

export function updateRoute(state, dt) {
  const { voyage } = state;
  const { route } = voyage;
  // 바다가 흘러오는 빠르기. 싸움이 없는 물길은 바람을 타고 빨리 지난다. 갈림길에서는 옆으로도 흐른다(왼쪽으로 가면 바다가 오른쪽으로)
  const swift = route.phase === 'fork' || (route.phase === 'calm' && route.cells > 0 && route.then !== 'boss');
  const bend = route.phase === 'fork' && route.fork.side >= 0 && Math.abs(route.fork.x - SEA_HOME.x) < 236 ? (route.fork.side ? -1 : 1) : 0;
  voyage.flowY = damp(voyage.flowY, VOYAGE.scroll * (swift ? 1.75 : 1), 1.6, dt);
  voyage.flowX = damp(voyage.flowX, bend * VR_PASS, 2.6, dt);
  if (state.phase !== 'playing') return;
  if (state.swarm) state.swarm.light = Math.min(SWARM.lightBank, state.swarm.light + mothRate(state) * SWARM.light * dt); // 물고기가 주는 빛은 과수원의 떼와 같은 셈이다
  vrHome(state);
  if (route.phase === 'leg') vrStepLeg(state, dt);
  else if (route.phase === 'fork') { route.t += dt; vrStepFork(state); }
  else if (route.phase === 'boss') { route.t += dt; vrStepBoss(state); }
  else if (route.phase === 'calm') {
    if (state.t < route.until) return;
    const { then } = route;
    route.then = null;
    if (then === 'boss') vrStartBoss(state);
    else if (then === 'cell' || !then) vrOpen(state);
    else vrStartLeg(state, then);
  }
}

// 새벽을 열 때인가(voyageStep이 묻는다): 이무기를 쓰러뜨리고 잠깐 뒤
export const voyageOver = state => Boolean(state.voyage) && state.voyage.route.phase === 'end' && state.t >= state.voyage.route.until;

// 위쪽 막대: 막마다 한 칸, 그 막의 바다를 지난 만큼 찬다
export function seaHud(state) {
  const { route } = state.voyage;
  const { director } = state;
  const mb = director.midboss;
  const act = vrAct(route);
  const per = 1 / act.legs.length;
  let k = Math.min(1, route.step * per);
  if (route.phase === 'leg') k += Math.min(1, route.t / VOYAGE_LEGS[route.leg].dur) * per;
  if (route.phase === 'boss' || route.phase === 'end') k = 1;
  const boss = mb && !mb.dead ? { name: mb.name, hp: clamp(mb.hp / mb.maxHp, 0, 1), phase2: Boolean(mb.phase2), kind: mb.kind } : null;
  const ab = state.actBoss;
  const owner = director.actBossRef;
  const elites = [];
  for (const foe of state.enemies) if (!foe.dead && foe.elite) elites.push({ id: foe.id, kind: foe.kind, hp: clamp(foe.hp / foe.maxHp, 0, 1) });
  return {
    midboss: boss, elites, wave: null,
    threats: { gnawers: 0, owls: 0 }, bossDue: state.night.timeline.bossArrive, marks: [],
    act: { n: route.act, name: route.leg ? VOYAGE_LEGS[route.leg].name : null, t: Math.max(0, state.t - state.actAt) }, actBreak: null,
    actBoss: ab && owner ? { kind: ab.kind, look: owner.look || 1, hp: Math.max(0, Math.round(owner.hp)), maxHp: Math.round(owner.maxHp), shell: null, cagesLeft: 0, enraged: Boolean(ab.enraged) } : null,
    night: { id: state.night.id, name: state.night.name, act: route.act, acts: VOYAGE_ROUTE.length, actProgress: k, bossAlive: route.phase === 'boss' }, infusion: infusionHud(state),
  };
}
