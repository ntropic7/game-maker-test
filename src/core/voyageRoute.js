// v0.35 항해의 길: 구간(leg) → 갈림길(fork) → 구간 → 보스를 막 셋만큼 잇는다. 등대를 오가는 막(director.js) 대신 이 파일이 진행을 맡는다.
//   구간은 화면에 두는 배의 세기(threat)를 정해 두고 모자라면 저절로 채운다: 빨리 치우는 사람에게는 빨리 온다. 정해진 장면(beats)은 때가 되면 나온다.
//   갈림길에서는 가운데 바위섬의 왼쪽 · 오른쪽으로 배를 몰아 다음 바다를 고른다.
// state.voyage.route = { phase: 'leg'|'fork'|'boss'|'calm'|'end', act, step(막 안의 몇째 칸), leg, t, beat, groupAt, fryAt, done, total, fork }
import { VOYAGE, VOYAGE_CROWD, VOYAGE_FOES, VOYAGE_LEGS, VOYAGE_PRESS, VOYAGE_ROUTE } from './voyageTable.js';
import { voyNote, voyPeople, voySpawn } from './voyage.js';
import { voyBall, voySchool, voyShipIn } from './voyageFoes.js';
import { voyBossSpawn } from './voyageBoss.js';
import { midbossName } from './midboss.js';
import { emit } from './run.js';
import { queueEmber } from './embers.js';
import { spawnEnemy } from './enemies.js';
import { NIGHTS } from './config.js';
import { clamp } from './math.js';

const VR_COST = Object.freeze({ raft: 0.3, sloop: 1, powder: 0.5, galley: 3, flagship: 8, shark: 0.8, battery: 1, puffer: 0 });
const VR_CELLS = VOYAGE_ROUTE.reduce((sum, act) => sum + act.legs.length + 1, 0);

const vrLineAt = (table, t) => {
  if (t <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (t < table[i][0]) return table[i - 1][1] + ((table[i][1] - table[i - 1][1]) * (t - table[i - 1][0])) / (table[i][0] - table[i - 1][0]);
  }
  return table[table.length - 1][1];
};

export function setupRoute(state) {
  const { director, stats } = state;
  state.voyage.route = { phase: 'calm', act: 1, step: 0, leg: null, t: 0, beat: 0, groupAt: 0, fryAt: 0, cells: 0, until: 1.2, fork: null, taken: [], rock: 0, lane: 0 };
  Object.assign(director, { waves: [], actStarts: [null, 0, null, null], bossKilledAt: [null, null, null, null], actBossRef: null, shellOwners: [], beat: null, midboss: null, marks: [], quiet: true });
  Object.assign(state, { actBoss: null, infusion: null, act: 1, actAt: 0, actBreak: null, webs: [] });
  Object.assign(state.wave, { kind: null, mult: 1, current: 0 });
  Object.assign(stats, { midbossAt: null, midbossDefeatedAt: null, midbosses: [], elites: 0, stolen: 0, gnawersKilled: 0,
    shells: { closed: 0, broken: 0, cracked: 0 }, captives: { freed: 0, banked: 0, named: [] }, infusion: { count: 0, time: 0, kills: 0, mark: 0 } });
}

const vrAct = route => VOYAGE_ROUTE[route.act - 1];

export function voyThreat(state) {
  let sum = 0;
  for (const foe of state.enemies) if (!foe.dead && foe.voy) sum += (VR_COST[foe.kind] || 0) * (foe.cracked ? 0.35 : 1);
  return sum;
}
// 위에서 내려오는 것까지 세어, 아직 멀쩡한 배가 몇 척인가
const vrShips = state => state.enemies.reduce((n, foe) => n + (!foe.dead && !foe.cracked && VR_COST[foe.kind] >= 0.5 ? 1 : 0), 0);
const vrFryCount = state => state.enemies.reduce((n, foe) => n + (!foe.dead && !VOYAGE_FOES[foe.kind] && !foe.midboss ? 1 : 0), 0);

// ── 부르는 법 ──
const vrSide = state => (state.rng.chance(0.5) ? 1 : -1);
// 물길(암초 사이의 빈 길)의 가운데: 구간마다 천천히 굽이친다
export const vrLane = (state, y) => VOYAGE.width / 2 + Math.sin(y / 420 + state.voyage.route.lane) * 190 + Math.sin(y / 173) * 46;

// 옆이나 뒤에서 치고 들어오는 배. 북쪽에서만 오면 화면의 아래쪽 절반이 늘 비고, 뱃머리를 돌릴 일이 없다
// 들어오는 자리는 내 배에서 떨어뜨린다: 안 보이던 배에 옆구리를 받히면 피할 길이 없었다
const VR_CLEAR = 250;
function vrFlank(state, s, y) {
  const { player, voyage } = state;
  const x = s * (VOYAGE.view.w + 70);
  const mx = player.x - voyage.cam.x;
  const my = player.y - voyage.cam.y;
  const clear = Math.sqrt(Math.max(0, VR_CLEAR ** 2 - (x - mx) ** 2));
  if (Math.abs(y - my) < clear) y = my + (my > 0 ? -clear : clear);
  return voyShipIn(state, 'sloop', x, { y, side: s, turn: -s * (Math.PI / 2) });
}
function vrBehind(state, x) {
  const mx = state.player.x - state.voyage.cam.x;
  if (Math.abs(x - mx) < 130) x = mx + (mx > 0 ? -150 : 150);
  return voyShipIn(state, 'sloop', x, { y: VOYAGE.view.h + 66, turn: 0 });
}

const VR_CALLS = {
  sloop: state => {
    const roll = state.t < 16 ? 1 : state.rng.next() * VOYAGE_CROWD.ahead[state.act - 1]; // 떠난 지 얼마 안 되었을 때는 앞만 보게 한다
    if (roll < 0.36) return vrFlank(state, state.player.x < state.voyage.cam.x === roll < 0.29 ? 1 : -1, state.rng.range(-170, 200)); // 거의 언제나 넓은 쪽에서
    if (roll < 0.48) return vrBehind(state, vrSide(state) * state.rng.range(40, 190));
    return voyShipIn(state, 'sloop', vrSide(state) * state.rng.range(60, 200));
  },
  pair: state => {
    // 양옆에서 함께 조여 들거나, 북쪽에서 나란히 온다
    if (state.rng.chance(0.6 / VOYAGE_CROWD.ahead[state.act - 1])) { const y = state.rng.range(-90, 140); for (const s of [-1, 1]) vrFlank(state, s, y + s * 34); return; }
    for (const s of [-1, 1]) voyShipIn(state, 'sloop', s * state.rng.range(150, 215), { y: -VOYAGE.ahead + s * 26, side: -s });
  },
  pass: state => {
    // 쐐기로 내려오며 쏘고, 지나치면 돌아서 둘레를 돈다
    const x = state.rng.range(-90, 90);
    for (const m of [-1, 0, 1]) voyShipIn(state, 'sloop', x + m * 78, { y: -VOYAGE.ahead - Math.abs(m) * 74, side: m || vrSide(state), plan: 'pass', course: Math.PI, turn: Math.PI });
  },
  squad: state => { VR_CALLS.pass(state); vrBehind(state, vrSide(state) * 130); },
  powder: state => { const x = state.rng.range(-170, 170); for (let i = 0; i < 2; i++) voyShipIn(state, 'powder', x + (i ? 58 : -20), { y: -VOYAGE.ahead - i * 66 }); },
  shark: state => { const s = vrSide(state); for (let i = 0; i < 2; i++) voySpawn(state, 'shark', state.voyage.cam.x + s * 330, state.voyage.cam.y - 220 + i * 170, { side: i ? 1 : -1, phase: 'swim', turn: -s * 1.4, veiled: true, airborne: true }); },
  ghost: state => vrGhost(state, 'sloop', vrSide(state)),
  ghosts: state => { for (const s of [-1, 1]) vrGhost(state, 'sloop', s); vrGhost(state, 'sloop', vrSide(state), 90); },
};
// 유령선: 안개 속에서 스르르 나타난다. 다 나타나기 전에는 쏘지도 부딪치지도 않는다. 가까이에서 갑자기 나오는 만큼 선체는 약하다(금이 빨리 간다)
function vrGhost(state, kind, s, dy = 0) {
  const { cam } = state.voyage;
  const x = cam.x + s * state.rng.range(120, 205);
  const y = cam.y + dy - state.rng.range(120, 330);
  const ghost = voySpawn(state, kind, x, y, { side: -s, skin: 'ghost', ghost: true, airborne: true, showAt: state.t + 1.3, turn: Math.PI + s * 0.5, tough: 0.75, people: kind === 'sloop' ? 1 : 5 });
  emit(state, 'voyGhost', { x, y, id: ghost.id });
  return ghost;
}
function vrShowGhosts(state) {
  for (const foe of state.enemies) {
    if (!foe.ghost || foe.dead || state.t < foe.showAt) continue;
    foe.ghost = false;
    foe.airborne = false;
    foe.seenAt = state.t;
    foe.fireAt = state.t + 1.1;
  }
}

const VR_BEATS = {
  // 판을 여는 배: 붙잡은 사람을 싣고 달아나다 따라잡힌다. 몇 발이면 금이 가서, 첫 들이받기가 떠난 지 몇 초 만에 나온다
  prey: state => voyShipIn(state, 'sloop', state.rng.range(-46, 46), { y: -VOYAGE.ahead + 96, side: vrSide(state), plan: 'flee', turn: 0, tough: 0.42, people: 3, fireAt: state.t + 6 }),
  rafts: (state, n) => { const x = state.rng.range(-60, 60); const lean = vrSide(state) * 34; for (let i = 0; i < n; i++) voyShipIn(state, 'raft', x + lean * i, { y: -VOYAGE.ahead - i * 62, spin: (i % 2 ? 1 : -1) * 0.12, turn: Math.PI + lean * 0.006 }); },
  cargo: (state, item) => voyShipIn(state, 'raft', state.rng.range(-150, 150), { cargo: item, spin: 0.16, onDeath: vrDropCargo }),
  wreck: (state, item) => {
    const x = state.voyage.cam.x + state.rng.range(-140, 140);
    voySpawn(state, 'raft', x, state.voyage.cam.y - VOYAGE.ahead, { cargo: item, wreck: true, size: 1.9, tough: 9, radius: 36, speed: 0, moored: true, spin: 0, turn: state.rng.range(0.6, 2.4), onDeath: vrDropCargo, people: 3 });
  },
  galley: state => voyShipIn(state, 'galley', vrSide(state) * 190, { y: -VOYAGE.ahead - 40 }),
  ghostgalley: state => { const g = vrGhost(state, 'galley', vrSide(state)); g.showAt = state.t + 1.9; },
  flagship: state => { const f = voyShipIn(state, 'flagship', 0, { y: -VOYAGE.ahead - 60, elite: true, side: vrSide(state) }); emit(state, 'eliteSpawn', { kind: 'flagship', x: f.x, y: f.y, id: f.id, hp: f.hp, aura: null }); },
  swim: (state, n) => { const { cam } = state.voyage; voyPeople(state, cam.x + state.rng.range(-170, 170), cam.y - VOYAGE.ahead, n, 'float', 22 + n * 6); },
  battery: state => {
    const { cam, rocks } = state.voyage;
    const y = cam.y - VOYAGE.ahead - 40;
    const lane = vrLane(state, y);
    const s = lane > VOYAGE.width / 2 ? -1 : 1;
    const x = Math.max(70, Math.min(VOYAGE.width - 70, lane + s * 205));
    rocks.push({ id: state.nextId += 1, kind: 'fort', x, y, r: 52, seed: state.rng.int(0, 99) });
    voySpawn(state, 'battery', x, y - 6, { moored: true });
  },
  mines: (state, n) => {
    const { cam } = state.voyage;
    const x0 = state.rng.range(-40, 40);
    for (let i = 0; i < n; i++) voySpawn(state, 'puffer', cam.x + x0 + (i - (n - 1) / 2) * 76, cam.y - VOYAGE.ahead - Math.sin(i * 1.9) * 60 - 40, { moored: true });
  },
  jellies: (state, n) => {
    const { cam } = state.voyage;
    const gap = state.rng.range(-130, 130); // 빠져나갈 틈
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 5);
      const x = -260 + (i % 5) * 130 + (row % 2) * 62;
      if (Math.abs(x - gap) < 58) continue;
      spawnEnemy(state, 'wisp', cam.x + x, cam.y - VOYAGE.ahead - row * 150, { voy: 'jelly', look: 'jelly', sting: 'jelly', ph: i * 1.3, born: state.t, moored: true, scripted: true });
    }
  },
  whirl: state => {
    const { cam, rocks } = state.voyage;
    rocks.push({ id: state.nextId += 1, kind: 'whirl', soft: true, x: cam.x + state.rng.range(-130, 130), y: cam.y - VOYAGE.ahead - 90, r: 168, seed: state.rng.int(0, 99) });
  },
  // 폭풍 바다의 큰 물결: 화면을 가로막는 물마루 하나. 낮은 곳(빈칸)으로 넘어간다
  wave: state => {
    const { cam } = state.voyage;
    const y = cam.y - VOYAGE.ahead;
    const hole = Math.max(cam.x - 180, Math.min(cam.x + 180, state.player.x + vrSide(state) * state.rng.range(70, 190)));
    for (let x = cam.x - VOYAGE.view.w - 90; x <= cam.x + VOYAGE.view.w + 90; x += 46) if (Math.abs(x - hole) > 66) voyBall(state, x, y, Math.PI / 2, 150, { r: 13, kind: 'surge', life: 9 });
    emit(state, 'voySurge', { x: hole, y, hole });
  },
};
function vrDropCargo(state, raft) {
  if (raft.dissolved) return;
  state.pickups.push({ id: state.nextId += 1, kind: raft.cargo, x: raft.x, y: raft.y, value: raft.cargo === 'heal' ? 1 : raft.cargo === 'pouch' ? 12 : 0, born: state.t, ...(raft.cargo === 'chest' ? { gold: false, el: null } : null) });
}

// 깜깜한 밤과 붉은 달 뜬 밤에는 어느 바다에서나 유령선이 섞인다([부르는 법, 무게, 세기, 처음 나오는 때])
const VR_NIGHT = Object.freeze([['ghost', 3, 1.2, 6], ['ghosts', 1.5, 3, 26]]);

// 작은 떼: 모자라면 한 떼씩. 구간마다 모양이 다르다
const VR_SCHOOLS = Object.freeze(['vee', 'snake', 'line', 'wall', 'ring']);
function vrFry(state, legId) {
  const { rng } = state;
  const glow = legId === 'glow';
  const n = 8 + state.act * 2 + rng.int(0, 3);
  const tough = vrLineAt(VOYAGE_CROWD.fryHp, state.t);
  const across = rng.chance(0.42);
  if (across) {
    const s = vrSide(state);
    voySchool(state, { n, tough, shape: rng.chance(0.5) ? 'vee' : 'snake', x: -s * 350, y: rng.range(-380, 90), from: s * 1.15, speed: 128, home: 20 });
  } else voySchool(state, { n, tough, shape: VR_SCHOOLS[rng.int(0, VR_SCHOOLS.length - 1)], x: rng.range(-170, 170), from: rng.range(-0.25, 0.25), speed: glow ? 118 : 92 });
  if (state.act >= 2 && rng.chance(0.3)) for (let i = 0; i < 3; i++) {
    const { cam } = state.voyage;
    spawnEnemy(state, 'spider', cam.x + rng.range(-220, 220), cam.y - VOYAGE.ahead - i * 40, { voy: 'octo', look: 'octo', ph: rng.next(), born: state.t, scripted: true, veiled: true, airborne: true });
  }
}

// 암초: 물길 바깥에 놓는다. 언제나 지나갈 길이 있다
function vrRocks(state) {
  const { route, rocks, cam } = state.voyage;
  const { rng } = state;
  while (route.rock > cam.y - VOYAGE.ahead - 120) {
    route.rock -= 104;
    const y = route.rock;
    const lane = vrLane(state, y);
    for (const s of [-1, 1]) {
      const x = lane + s * rng.range(158, 210);
      if (x > 20 && x < VOYAGE.width - 20 && rng.chance(0.78)) rocks.push({ id: state.nextId += 1, kind: 'rock', x, y: y + rng.range(-34, 34), r: rng.range(34, 54), seed: rng.int(0, 99) });
      const far = lane + s * rng.range(300, 420);
      if (far > 0 && far < VOYAGE.width) rocks.push({ id: state.nextId += 1, kind: 'rock', x: far, y: y + rng.range(-30, 30), r: rng.range(40, 66), seed: rng.int(0, 99) });
    }
    if (rng.chance(0.3)) rocks.push({ id: state.nextId += 1, kind: 'rock', small: true, breakable: true, light: 4, x: lane + rng.range(-70, 70), y: y + 40, r: rng.range(17, 23), seed: rng.int(0, 99) });
  }
}

function vrStartLeg(state, id) {
  const { route } = state.voyage;
  const spec = VOYAGE_LEGS[id];
  Object.assign(route, { phase: 'leg', leg: id, t: 0, beat: 0, groupAt: 1.5, fryAt: 2, fork: null, rock: state.voyage.cam.y - VOYAGE.ahead, lane: state.rng.range(0, 6) });
  route.taken.push(id);
  state.voyage.stormAt = 0;
  voyNote(state, id);
  emit(state, 'voyLeg', { id, name: spec.name, act: route.act, x: state.player.x, y: state.player.y });
}

// 빈자리(room)에 맞는 무리 하나를 부른다
function vrCallGroup(state, spec, room) {
  const { route } = state.voyage;
  const fits = (state.step >= 4 ? [...spec.groups, ...VR_NIGHT] : spec.groups).filter(([, , cost, from]) => route.t >= from && cost <= room + 0.6);
  let roll = state.rng.next() * fits.reduce((sum, item) => sum + item[1], 0);
  const pick = fits.find(item => (roll -= item[1]) < 0) || fits[0];
  if (pick) VR_CALLS[pick[0]](state);
}

function vrStepLeg(state, dt) {
  const { route } = state.voyage;
  const spec = VOYAGE_LEGS[route.leg];
  const { rng } = state;
  route.t += dt;
  const ending = route.t >= spec.dur;
  if (route.leg === 'reef' && !ending) vrRocks(state);
  while (route.beat < spec.beats.length && route.t >= spec.beats[route.beat][0]) {
    const [, what, arg] = spec.beats[route.beat++];
    VR_BEATS[what](state, arg);
  }
  if (!ending) {
    const act = route.act - 1;
    const press = VOYAGE_PRESS.acts[act] * VOYAGE_PRESS.steps[state.step - 1] * VOYAGE_CROWD.ships[act];
    if (route.t >= route.groupAt) {
      const room = vrLineAt(spec.threat, route.t) * press - voyThreat(state);
      if (room > 0.55) {
        vrCallGroup(state, spec, room);
        if (room > VOYAGE_CROWD.twice) vrCallGroup(state, spec, room - 2);
        route.groupAt = route.t + VOYAGE_CROWD.every[act] * rng.range(0.7, 1.3);
      } else route.groupAt = route.t + 0.4;
    } else if (route.groupAt - route.t > 0.3 && vrShips(state) < VOYAGE_CROWD.few) route.groupAt = route.t + 0.3;
    if (route.t >= route.fryAt) {
      const want = vrLineAt(spec.fry, route.t) * VOYAGE_CROWD.fry[act];
      if (vrFryCount(state) < want) vrFry(state, route.leg);
      route.fryAt = route.t + rng.range(...VOYAGE_CROWD.fryEvery);
    }
    return;
  }
  // 끝: 남은 배를 치울 틈을 주고 다음 칸으로
  if (voyThreat(state) < 1.2 || route.t > spec.dur + 7) vrNext(state);
}

function vrNext(state) {
  const { route } = state.voyage;
  route.cells += 1;
  route.step += 1;
  const act = vrAct(route);
  route.leg = null;
  if (route.step < act.legs.length) vrOpen(state);
  else { route.phase = 'calm'; route.until = state.t + VOYAGE_PRESS.calm; route.then = 'boss'; emit(state, route.act === 3 ? 'bossWarning' : 'midbossWarning', { kind: act.boss, boss: act.boss, name: midbossName(act.boss), at: state.t + VOYAGE_PRESS.calm }); }
}
function vrOpen(state) {
  const { route, cam, rocks } = state.voyage;
  const cell = vrAct(route).legs[route.step];
  if (typeof cell === 'string') { route.phase = 'calm'; route.until = state.t + 1.4; route.then = cell; return; }
  // 갈림길: 이미 지난 바다는 다른 것으로 바꾼다
  const of = cell.map(id => (route.taken.includes(id) ? (id === 'reef' ? 'graves' : 'glow') : id));
  if (state.rng.chance(0.5)) of.reverse();
  const y = cam.y - VOYAGE.ahead - 230;
  const x = VOYAGE.width / 2;
  route.phase = 'fork';
  route.t = 0;
  route.fork = { x, y, of, side: 0 };
  // 가는 길에 떠내려온 것들: 바람을 타고 지나며 줍고 부순다
  VR_BEATS.rafts(state, 3);
  voyPeople(state, cam.x + state.rng.range(-120, 120), cam.y - VOYAGE.ahead + 130, 4, 'float', 40);
  // seed % 5 = 봉우리의 짜임(render/voyageSea.js seaPeaks): 낮은 바위에서 시작해 솔이 선 섬, 두 뿔, 바위산으로 이어진다
  for (const [dx, dy, r, seed] of [[4, 104, 32, 1], [-14, 52, 47, 4], [10, -22, 66, 2], [-12, -104, 62, 3], [12, -184, 72, 0]]) rocks.push({ id: state.nextId += 1, kind: 'rock', fork: true, x: x + dx, y: y + dy, r, seed });
  emit(state, 'voyFork', { x, y, of: [...of] });
}
function vrStepFork(state) {
  const { route } = state.voyage;
  const { fork } = route;
  const { player } = state;
  fork.side = player.x < fork.x ? 0 : 1;
  if (player.y > fork.y + 70) return;
  emit(state, 'voyTurn', { x: player.x, y: player.y, side: fork.side, id: fork.of[fork.side] });
  vrStartLeg(state, fork.of[fork.side]);
}

// 보스가 솟기 직전: 물이 부풀어 배를 아래로 밀어낸다. 배가 보스의 몸 위에 얹힌 채 등장 장면을 보지 않게
function vrMakeRoom(state) {
  const { voyage, player } = state;
  voyage.pushY = Math.max(voyage.pushY, clamp((voyage.cam.y + 150 - player.y) * 4, 0, 520));
}
function vrStartBoss(state) {
  const { route } = state.voyage;
  const { boss } = vrAct(route);
  route.phase = 'boss';
  route.t = 0;
  // 남은 떼와 배는 달아난다. 보스가 솟을 자리에 떠 있던 것(복어 · 해파리)과 날아오던 탄도 걷어 낸다
  const { cam } = state.voyage;
  for (const foe of state.enemies) if (!foe.dead && foe.voy && !foe.cracked && (!foe.moored || foe.y < cam.y + 130)) { foe.dead = true; foe.dissolved = true; }
  state.enemyShots.length = 0;
  state.hazards.length = 0;
  voyBossSpawn(state, boss);
}
function vrStepBoss(state) {
  const { route } = state.voyage;
  const { director } = state;
  const owner = director.actBossRef;
  const ab = state.actBoss;
  if (ab && owner && !owner.dead) {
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
  state.enemyShots.length = 0;
  state.hazards.length = 0;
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
  route.until = state.t + 3.4;
  route.then = 'cell';
}

export function updateRoute(state, dt) {
  const { route } = state.voyage;
  const voyage = state.voyage;
  if (state.phase !== 'playing') return;
  if (route.leg === 'fog' || voyage.fogged) vrShowGhosts(state);
  voyage.fogged = state.enemies.some(foe => foe.ghost);
  // 보스 앞에서는 창이 멈춘다(물은 그대로 흐른다). 마지막 보스는 달리면서 싸운다
  const hold = route.phase === 'boss' && route.act < 3;
  const run = route.phase === 'fork' || (route.phase === 'calm' && route.cells > 0 && route.then !== 'boss');
  voyage.pace = hold ? 0 : run ? VOYAGE.run : 1;
  if (route.phase === 'leg') vrStepLeg(state, dt);
  else if (route.phase === 'fork') { route.t += dt; vrStepFork(state); }
  else if (route.phase === 'boss') { route.t += dt; vrStepBoss(state); }
  else if (route.phase === 'calm') {
    if (route.then === 'boss' && route.until - state.t < 1.5) vrMakeRoom(state);
    if (state.t < route.until) return;
    if (route.then === 'boss') vrStartBoss(state);
    else if (route.then === 'cell' || !route.then) vrOpen(state);
    else vrStartLeg(state, route.then);
    if (route.phase !== 'calm') route.then = null;
  }
}

// 새벽을 열 때인가(sim이 묻는다): 이무기를 쓰러뜨리고 잠깐 뒤
export const voyageOver = state => Boolean(state.voyage) && state.voyage.route.phase === 'end' && state.t >= state.voyage.route.until;

// 위쪽 막대: 막마다 한 칸, 그 막의 구간이 지난 만큼 찬다
export function seaHud(state) {
  const { route } = state.voyage;
  const { director } = state;
  const mb = director.midboss;
  const act = vrAct(route);
  const per = 1 / act.legs.length;
  let k = Math.min(1, route.step * per);
  if (route.phase === 'leg') k += Math.min(1, route.t / VOYAGE_LEGS[route.leg].dur) * per;
  if (route.phase === 'boss' || route.phase === 'end') k = 1;
  const elites = state.enemies.filter(foe => !foe.dead && foe.elite && !foe.cracked).map(foe => ({ id: foe.id, kind: foe.kind, hp: Math.max(0, Math.min(1, (foe.hp - foe.hull) / (foe.maxHp - foe.hull))) }));
  const boss = mb && !mb.dead ? { name: mb.name, hp: Math.max(0, Math.min(1, mb.hp / mb.maxHp)), phase2: Boolean(mb.phase2), kind: mb.kind } : null;
  const ab = state.actBoss;
  const owner = director.actBossRef;
  return {
    midboss: boss, elites, wave: null, threats: { gnawers: 0, owls: 0 }, bossDue: state.night.timeline.bossArrive, marks: [],
    act: { n: route.act, name: route.leg ? VOYAGE_LEGS[route.leg].name : null, t: Math.max(0, state.t - state.actAt) }, actBreak: null,
    actBoss: ab && owner ? { kind: ab.kind, look: owner.look || 1, hp: Math.max(0, Math.round(owner.hp)), maxHp: Math.round(owner.maxHp), shell: null, cagesLeft: 0, enraged: Boolean(ab.enraged) } : null,
    night: { id: state.night.id, name: state.night.name, act: route.act, acts: VOYAGE_ROUTE.length, actProgress: k, bossAlive: route.phase === 'boss' }, infusion: null,
  };
}
export const voyRouteShare = state => Math.min(1, state.voyage.route.cells / VR_CELLS);
export const isVoyageNight = id => Boolean(NIGHTS[id] && NIGHTS[id].voyage);
