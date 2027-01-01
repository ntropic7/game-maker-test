// v0.39 바다의 밤: 단계마다 다른 것(오너 테스트 #15 "1단계 2단계 차이도 거의 없는것같고" · "단계별차이도 명확해야하고"). 숫자는 voyageTable.js VOYAGE_NIGHT.
//   2 폭풍우 · 큰 파도가 위에서 아래로 바다를 휩쓴다. 빈틈으로 들거나 거북 뒤에 숨는다. 청새치 떼가 줄지어 가로지른다
//   3 별똥별 · 떨어진 별이 물에 떠 있다. 주우면 터져 둘레의 적이 다치고, 물고기가 먹으면 별복어가 되어 별을 부른다
//   4 깜깜한 밤 · 물에 빠진 사람인 척하는 꼬마아귀가 떠 있다. 등대 불빛을 비추면 드러난다
//   5 붉은 달 · 막마다 앞 단계의 것이 차례로, 마지막 막에는 모두 온다
// 내 배는 파도에 밀리지 않는다(다치기만 한다). 물고기와 상어는 파도에 실려 간다.
// 상태: voyage.wave { id, y, go, holes[{ x, half }], hit } · voyage.waveAt · voyage.pods[{ angle, x, y, len, from, go, pass, goal, rest }] · stepRun.pieces(뭍의 별 조각과 같은 모양)
// 사건: voyWaveWarn { y, dur, holes } · voyWaveGo { y } · voyPodAim { x, y, angle, len, dur } · voyPodGo { x, y } · voyUnmask { x, y, id, lit } · starPick · starEat(stepRules.js와 같은 모양)
import { SEA_HOME, VOYAGE, VOYAGE_FOES, VOYAGE_NIGHT } from './voyageTable.js';
import { SEA_STEER, addHazard } from './enemies.js';
import { shellGap, voyHurt } from './voyageHull.js';
import { beamHits, beamShape, voyLatch, voyLight, voyShock, voySpawn } from './voyage.js';
import { SEA_SPILL, vfPace, vfSwim, vfMark, vfFace, voyLead } from './voyageFoes.js';
import { damageLighthouse } from './beacon.js';
import { hurtPlayer } from './player.js';
import { stepInfo } from './difficulty.js';
import { emit, newId, showRuleTip } from './run.js';
import { clamp, damp } from './math.js';

// 지금 밤의 규칙에 그것이 있나('wave' · 'star' · 'dark')
export function seaRule(state, rule) {
  const rules = VOYAGE_NIGHT.rules[stepInfo(state).id] || VOYAGE_NIGHT.rules.calm;
  const now = Array.isArray(rules[0]) ? rules[state.act - 1] || rules[0] : rules;
  return now.includes(rule);
}
const vnRow = (row, act) => row[Math.max(0, Math.min(row.length - 1, act - 1))];

// ── 큰 파도 ──
// 거북 뒤는 파도가 닿지 않는다: 등대 옆에서 가장 넓고 아래로 갈수록 좁아진다
export const waveLee = y => (y < SEA_HOME.y - 16 ? 0 : VOYAGE_NIGHT.wave.lee * (1 - Math.max(0, y - SEA_HOME.y) / VOYAGE_NIGHT.wave.leeLong));
export const waveSafe = (wave, x, y, pad = 0) => Math.abs(x - SEA_HOME.x) < waveLee(y) - pad || wave.holes.some(hole => Math.abs(x - hole.x) < hole.half - pad);
function vnWaveHoles(state) {
  const { rng, player } = state;
  const spec = VOYAGE_NIGHT.wave;
  const half = vnRow(spec.hole, state.act);
  const side = Math.abs(player.x - SEA_HOME.x) > 150 ? Math.sign(player.x - SEA_HOME.x) : rng.sign();
  // 하나는 내 배가 갈 수 있는 데에, 나머지는 넓은 바다 여기저기에. 거북 위에는 나지 않는다
  let near = player.x + rng.sign() * rng.range(...spec.near);
  if (Math.abs(near - SEA_HOME.x) < spec.off) near = SEA_HOME.x + side * rng.range(spec.off, spec.off + 70);
  const holes = [{ x: near, half }];
  for (const s of [-1, 1]) for (let x = near + s * rng.range(...spec.apart); Math.abs(x - SEA_HOME.x) < VOYAGE.room.side + 260; x += s * rng.range(...spec.apart)) if (Math.abs(x - SEA_HOME.x) > spec.off) holes.push({ x, half });
  return holes;
}
function vnWaves(state, dt) {
  const { voyage, rng, player } = state;
  const spec = VOYAGE_NIGHT.wave;
  const { wave } = voyage;
  if (!wave) {
    if (!seaRule(state, 'wave')) { voyage.waveAt = 0; return; }
    if (!voyage.waveAt) voyage.waveAt = state.t + (state.act > 1 && stepInfo(state).id !== 'moon' ? spec.gap[0] : spec.first);
    if (state.t < voyage.waveAt || state.phase !== 'playing') return;
    if (voyage.route.phase === 'fork' || voyage.route.phase === 'end') { voyage.waveAt = state.t + 1; return; }
    const y = Math.min(voyage.cam.y - voyage.view.h, SEA_HOME.y - 420) - 46;
    voyage.wave = { id: newId(state), y, go: state.t + spec.warn, holes: vnWaveHoles(state), hit: false, on: false };
    emit(state, 'voyWaveWarn', { y, dur: spec.warn, holes: voyage.wave.holes });
    showRuleTip(state, 'bigWave', '하얀 물길로 피하거나 거북 뒤에 숨으세요', 3.2); // 처음 한 번만
    return;
  }
  if (state.t < wave.go) { wave.y = Math.min(voyage.cam.y - voyage.view.h, SEA_HOME.y - 420) - 46; return; }
  if (!wave.on) { wave.on = true; emit(state, 'voyWaveGo', { x: player.x, y: wave.y }); }
  const step = vnRow(spec.speed, state.act) * dt;
  wave.y += step;
  // 파도에 실려 가는 것들
  for (const foe of state.enemies) {
    if (foe.dead || foe.airborne || foe.midboss || foe.bossPart || foe.moored || foe.pod || foe.grip !== undefined || foe.cling || foe.phase === 'climb' || foe.phase === 'knock' || foe.phase === 'ram' || foe.phase === 'dash') continue;
    if (Math.abs(foe.y - wave.y) > spec.thick + 8 || waveSafe(wave, foe.x, foe.y)) continue;
    if (foe.surf !== wave.id) { foe.surf = wave.id; foe.surfed = 0; }
    if (foe.surfed > spec.carry) continue;
    foe.surfed += step;
    foe.y += step * 0.96;
  }
  if (!wave.hit && Math.abs(player.y - wave.y) < spec.thick + VOYAGE.boat.r * 0.5 && !waveSafe(wave, player.x, player.y, 5)) wave.hit = hurtPlayer(state, 'bigWave');
  if (wave.y < Math.max(voyage.cam.y + voyage.view.h, SEA_HOME.y + VOYAGE.room.down) + 70) return;
  voyage.wave = null;
  voyage.waveAt = state.t + rng.range(...(voyage.boss ? spec.bossGap : spec.gap));
}

// ── 청새치 ── 한 떼가 빨간 길을 보이고 줄지어 뛰어 지나간다. 길에 등대가 걸리면 등대를 들이받는다
function vnPodLane(state, pod, warn) {
  const { voyage, rng, player } = state;
  const spec = VOYAGE_FOES.marlin.lane;
  const { cam, view } = voyage;
  pod.goal = pod.goal === 'me' || rng.chance(1 - spec.me) ? 'home' : 'me';
  const at = pod.goal === 'home' ? { x: SEA_HOME.x + rng.range(-46, 46), y: SEA_HOME.y + VOYAGE.shell.dy + rng.range(-30, 30) } : voyLead(state, warn, 0.6);
  const a = pod.angle = pod.pass ? pod.angle + Math.PI + rng.range(-0.7, 0.7) : rng.range(0, Math.PI * 2);
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  // 창 끝에서 창 끝까지
  const out = (sx, sy) => Math.min(((sx > 0 ? cam.x + view.w : cam.x - view.w) - at.x) / (Math.abs(sx) < 1e-6 ? 1e-6 : sx), ((sy > 0 ? cam.y + view.h : cam.y - view.h) - at.y) / (Math.abs(sy) < 1e-6 ? 1e-6 : sy));
  const back = clamp(out(-dx, -dy), 120, 900) + 70;
  const ahead = clamp(out(dx, dy), 120, 900) + 90;
  Object.assign(pod, { x: at.x - dx * back, y: at.y - dy * back, len: back + ahead, from: state.t, go: state.t + warn, rest: 0 });
  emit(state, 'voyPodAim', { x: pod.x, y: pod.y, angle: a, len: pod.len, dur: warn, home: pod.goal === 'home' });
}
export function callMarlins(state, more = 0) {
  const spec = VOYAGE_FOES.marlin.lane;
  const n = vnRow(spec.n, state.act) + more;
  const pod = { id: newId(state), pass: 0, angle: 0, goal: state.rng.chance(0.5) ? 'me' : 'home' };
  vnPodLane(state, pod, spec.warn);
  (state.voyage.pods ||= []).push(pod);
  for (let i = 0; i < n; i++) voySpawn(state, 'marlin', pod.x, pod.y, { pod, row: i, airborne: true, phase: 'wait', turn: pod.angle + Math.PI / 2 });
}
SEA_STEER.marlin = (state, foe, dt) => {
  const spec = VOYAGE_FOES.marlin;
  const { lane } = spec;
  const { pod } = foe;
  const side = ((foe.row % 3) - 1) * lane.side;
  const dx = Math.cos(pod.angle);
  const dy = Math.sin(pod.angle);
  foe.turn = pod.angle + Math.PI / 2;
  if (foe.phase === 'wait') {
    foe.x = pod.x - dy * side;
    foe.y = pod.y + dx * side;
    foe.airborne = true;
    if (pod.rest || state.t < pod.go + foe.row * lane.gap) return;
    Object.assign(foe, { phase: 'dash', airborne: false, gone: 0, dive: false });
    if (!foe.row) emit(state, 'voyPodGo', { x: foe.x, y: foe.y });
    return;
  }
  const step = foe.speed * vfPace(state, foe) * dt;
  foe.gone += step;
  foe.x = pod.x + dx * foe.gone - dy * side;
  foe.y = pod.y + dy * foe.gone + dx * side;
  foe.z = foe.dive ? 0 : Math.abs(Math.sin((foe.gone / lane.leap + foe.row * 0.37) * Math.PI)) * 24;
  foe.facing = dx > 0 ? 1 : -1;
  if (!foe.dive && shellGap(foe.x, foe.y) < 2) { // 들이받고 거북 밑으로 잠긴다
    foe.dive = foe.airborne = true;
    damageLighthouse(state, spec.bite * voyHurt(state), 'marlin');
    emit(state, 'voyKnock', { x: foe.x, y: foe.y, id: foe.id, kind: 'marlin' });
  }
  if (foe.gone < pod.len) return;
  foe.phase = 'wait';
  foe.airborne = true;
  foe.z = 0;
  pod.rest = pod.rest || state.t + lane.rest;
};
// 다 지나간 떼는 숨을 고르고 다시 온다. 정한 만큼 지나갔으면 떠난다
function vnPods(state) {
  const { voyage } = state;
  if (!voyage.pods || !voyage.pods.length) return;
  const { lane } = VOYAGE_FOES.marlin;
  voyage.pods = voyage.pods.filter(pod => {
    const fish = state.enemies.filter(foe => foe.pod === pod && !foe.dead);
    if (!fish.length) return false;
    if (!pod.rest || state.t < pod.rest || fish.some(foe => foe.phase !== 'wait')) return true;
    pod.pass += 1;
    if (pod.pass >= lane.passes || state.phase !== 'playing') {
      for (const foe of fish) foe.dead = foe.dissolved = true;
      return false;
    }
    vnPodLane(state, pod, lane.again);
    fish.forEach((foe, i) => { foe.row = i; });
    return true;
  });
}

// ── 떨어진 별 ── 물에 떠서 흘러간다. 주우면 터지고, 물고기가 먹으면 별복어가 된다
export function dropStarPiece(state, x, y) {
  const spec = VOYAGE_NIGHT.piece;
  const pieces = (state.stepRun.pieces ||= []);
  if (pieces.length >= spec.max) pieces.shift();
  pieces.push({ x, y, at: state.t, until: state.t + spec.life });
}
function vnPieces(state, dt) {
  const pieces = state.stepRun && state.stepRun.pieces;
  if (!pieces || !pieces.length) return;
  const spec = VOYAGE_NIGHT.piece;
  const { player, voyage } = state;
  for (let i = pieces.length - 1; i >= 0; i--) {
    const piece = pieces[i];
    piece.x += voyage.flowX * dt;
    piece.y += voyage.flowY * dt;
    if (state.t >= piece.until) { pieces.splice(i, 1); continue; }
    if (state.phase === 'playing' && Math.hypot(player.x - piece.x, player.y - piece.y) < spec.reach) {
      pieces.splice(i, 1);
      const kills = voyShock(state, piece.x, piece.y, spec.r, spec.hit, 190, 'skyStar');
      voyLight(state, piece.x, piece.y, spec.light);
      state.stats.starPicks = (state.stats.starPicks || 0) + 1;
      emit(state, 'starPick', { x: piece.x, y: piece.y, r: spec.r, kills });
      continue;
    }
    if (state.t < piece.at + spec.arm) continue;
    let eater = null;
    let best = spec.pull;
    let novas = 0;
    for (const foe of state.enemies) {
      if (foe.dead) continue;
      if (foe.kind === 'nova') novas += 1;
      if (foe.voy !== 'fry' || foe.airborne || foe.elite || foe.grip !== undefined) continue;
      const d = Math.hypot(foe.x - piece.x, foe.y - piece.y);
      if (d < best) { best = d; eater = foe; }
    }
    if (!eater || novas >= vnRow(spec.novas, state.act)) continue;
    if (best > spec.eat) { // 가장 가까운 물고기 하나가 별로 곧장 헤엄친다
      const go = Math.min(best, eater.speed * 2.1 * dt) / best;
      eater.x += (piece.x - eater.x) * go;
      eater.y += (piece.y - eater.y) * go;
      eater.turn = vfFace(eater, piece.x, piece.y);
      continue;
    }
    pieces.splice(i, 1);
    eater.dead = eater.dissolved = true;
    const nova = voySpawn(state, 'nova', piece.x, piece.y, { born: state.t, callAt: state.t + 1.8 });
    emit(state, 'starEat', { x: piece.x, y: piece.y, id: nova ? nova.id : null });
  }
}
// 별복어: 느리게 등대로 가며 별을 부른다. 등대에 닿으면 크게 터진다
SEA_STEER.nova = (state, foe, dt) => {
  const spec = VOYAGE_FOES.nova;
  if (foe.phase === 'fuse') {
    if (state.t - foe.at < spec.boom.fuse) return;
    foe.dead = foe.dissolved = true;
    emit(state, 'voyBurst', { x: foe.x, y: foe.y, r: spec.boom.r });
    if (shellGap(foe.x, foe.y) < spec.boom.r * 0.7) damageLighthouse(state, spec.bite * voyHurt(state), 'nova');
    if (Math.hypot(state.player.x - foe.x, state.player.y - foe.y) < spec.boom.r + 6) hurtPlayer(state, 'nova');
    return;
  }
  const to = vfMark(foe, 10);
  vfSwim(state, foe, to.x, to.y, foe.speed * vfPace(state, foe), dt, 2, 0.3, 2);
  if (shellGap(foe.x, foe.y) < 26) {
    foe.phase = 'fuse';
    foe.at = state.t;
    emit(state, 'voyPuff', { x: foe.x, y: foe.y, r: spec.boom.r, dur: spec.boom.fuse, id: foe.id });
    return;
  }
  if (state.t < foe.callAt || state.phase !== 'playing') return;
  foe.callAt = state.t + spec.call.every;
  foe.calledAt = state.t;
  const at = voyLead(state, spec.call.warn, 0.5);
  addHazard(state, 'skyStar', at.x, at.y, spec.call.r, spec.call.warn);
  emit(state, 'starFall', { x: at.x, y: at.y, r: spec.call.r, dur: spec.call.warn });
};

// ── 꼬마아귀 ── 물에 빠진 사람인 척 떠 있다. 불빛이 닿거나 가까이 가면 드러난다
function vnUnmask(state, foe, lit) {
  const { player } = state;
  const { snap } = VOYAGE_FOES.lurker;
  Object.assign(foe, { phase: lit ? 'daze' : 'snap', at: state.t, airborne: false, moored: false, fake: false });
  emit(state, 'voyUnmask', { x: foe.x, y: foe.y, id: foe.id, lit });
  if (lit) return;
  foe.biteX = player.x + player.vx * 0.3;
  foe.biteY = player.y + player.vy * 0.3;
  foe.turn = vfFace(foe, foe.biteX, foe.biteY);
  foe.facing = foe.biteX > foe.x ? 1 : -1;
  addHazard(state, 'chomp', foe.biteX, foe.biteY, snap.r, snap.warn);
}
export function callLurkers(state, x, y, n) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + 0.4;
    const r = n === 1 ? 0 : 26 + 16 * i;
    const foe = voySpawn(state, 'lurker', x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, { airborne: true, moored: true, fake: true, phase: 'fake', child: state.rng.chance(0.2), bob: state.rng.range(0, 6.28), seen: 0 });
    if (foe) list.push(foe);
  }
  return list;
}
SEA_STEER.lurker = (state, foe, dt) => {
  const spec = VOYAGE_FOES.lurker;
  const { snap } = spec;
  if (foe.phase === 'fake') {
    if (shellGap(foe.x, foe.y) < 30) { vnUnmask(state, foe, true); return; }
    if (Math.hypot(state.player.x - foe.x, state.player.y - foe.y) < snap.near) { vnUnmask(state, foe, false); return; }
    foe.seen = beamHits(beamShape(state), foe.x, foe.y, 4) && state.voyage.beam.on > 0.5 ? foe.seen + dt : Math.max(0, foe.seen - dt);
    if (foe.seen > snap.light) vnUnmask(state, foe, true);
    return;
  }
  if (foe.phase === 'snap') { if (state.t - foe.at > snap.warn + 0.25) foe.phase = 'swim'; return; }
  if (foe.phase === 'daze') { if (state.t - foe.at > snap.daze) foe.phase = 'swim'; return; } // 불빛에 들킨 것은 눈이 부셔 잠깐 멈춘다
  if (foe.grip !== undefined) {
    const at = voyLatch(state, foe, 0);
    foe.x = damp(foe.x, at.x, 9, dt);
    foe.y = damp(foe.y, at.y, 9, dt);
    foe.turn = vfFace(foe, SEA_HOME.x, SEA_HOME.y);
    if (state.t < foe.knockAt) return;
    foe.knockAt = state.t + spec.every / vfPace(state, foe);
    foe.snapAt = state.t;
    damageLighthouse(state, spec.bite * voyHurt(state), 'lurker');
    emit(state, 'voyKnock', { x: foe.x, y: foe.y, id: foe.id, kind: 'lurker' });
    return;
  }
  const to = vfMark(foe, -2);
  vfSwim(state, foe, to.x, to.y, foe.speed * vfPace(state, foe), dt, 4, 0.3, 3);
  if (shellGap(foe.x, foe.y) < 8) { voyLatch(state, foe, 0); foe.knockAt = state.t + 0.8; foe.soft = true; }
};

// 등대에 닿기 전에 잡으면 그 자리에서 터져 둘레의 적이 다친다
SEA_SPILL.nova = (state, foe) => {
  const { boom } = VOYAGE_FOES.nova;
  emit(state, 'voyBurst', { x: foe.x, y: foe.y, r: boom.r, good: true });
  voyShock(state, foe.x, foe.y, boom.r, boom.hurt, 150, 'skyStar', foe);
};

// 한 틱(바다가 흐른 다음). 별똥별과 어둠이 떨어지고 새는 것은 voyageWater.js
export function updateNight(state, dt) {
  vnWaves(state, dt);
  vnPods(state);
  vnPieces(state, dt);
}
