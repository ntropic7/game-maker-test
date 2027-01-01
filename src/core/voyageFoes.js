// v0.38 갯마을의 적(설계 docs/design/afterlight-v038-turtle.md). 바다의 것들은 불빛에 홀려 등대로 몰려든다: 열에 여덟은 나를 지나쳐 등대로 간다.
// 등딱지에 닿으면 저마다의 법으로 등대를 해친다. 빨간 예고가 있는 것(상어 · 복어 · 해파리 · 문어 · 아귀)만 나를 노린다.
// enemies.SEA_STEER에 이름(enemy.voy)으로 꽂는다. 체력은 voyage.voySpawn, 부르는 때는 voyageRoute.js.
// enemy.turn = 헤엄치는 쪽(0 = 북쪽, 시계 방향). 사건: voyLatch · voyKnock { x, y, kind } · voyCling { x, y, id } · voySharkAim { x, y, tx, ty, dur } · voySharkBite { x, y }
//   · voyPuff { x, y, r, dur } · voyBurst { x, y, r } · voyZap { x, y, r } · voySpit { x, y } · voyInk { x, y } · voySwallow { x, y, id } · voyFreed { x, y, n } · voyRise { x, y, id }
import { VOYAGE, VOYAGE_BEAM, VOYAGE_FOES, VOYAGE_FRY, VOYAGE_PRESS, VOYAGE_WATER } from './voyageTable.js';
import { SEA_STEER, actSpeedScale, addHazard, fieldSlow, spawnEnemy } from './enemies.js';
import { SHELL_X, SHELL_Y, shellAngle, shellGap, shellPoint, voyHurt } from './voyageHull.js';
import { voyLatch, voyPeople, voyShock, voySpawn } from './voyage.js';
import { damageLighthouse } from './beacon.js';
import { killEnemy } from './damage.js';
import { flareStep } from './flare.js';
import { hurtPlayer } from './player.js';
import { dropFrom } from './line.js';
import { emit, newId } from './run.js';
import { deepScale } from './difficulty.js';
import { clamp, damp, wrapAngle } from './math.js';

const FRY_GNAW = 0.2; // 작은 물고기 한 마리가 1초에 깎는 등대 체력(모두 합쳐 VOYAGE.latchCap까지)
const vfAt = { x: 0, y: 0 };
// 적의 빠르기에 곱하는 몫: 단계 · 돌풍 · 불빛 · 무기가 깐 장판
export function vfPace(state, foe, big = true) {
  const gust = state.stepRun && state.stepRun.wind && state.stepRun.wind.on ? 1 + (VOYAGE_WATER.wind.foe - 1) * state.stepRun.wind.k : 1;
  const lit = foe.litUntil > state.t ? (big ? VOYAGE_BEAM.big : VOYAGE_BEAM.slow) : 1;
  return VOYAGE_PRESS.pace[state.step - 1] * gust * lit * fieldSlow(foe, state.t);
}

// (tx, ty)로 헤엄친다. 몸을 돌리는 데 시간이 걸린다(rate = 1초에 도는 각도). weave = 좌우로 굽이치는 폭
export function vfSwim(state, foe, tx, ty, speed, dt, rate = 5, weave = 0, beat = 5) {
  const dx = tx - foe.x;
  const dy = ty - foe.y;
  const d = Math.hypot(dx, dy) || 1;
  const want = Math.atan2(dx, -dy) + (weave ? Math.sin(state.t * beat + foe.ph) * weave : 0);
  const off = wrapAngle(want - foe.turn);
  foe.turn = wrapAngle(foe.turn + clamp(off, -rate * dt, rate * dt));
  const v = Math.min(speed * dt, d);
  foe.x += Math.sin(foe.turn) * v;
  foe.y -= Math.cos(foe.turn) * v;
  foe.facing = Math.sin(foe.turn) > 0 ? 1 : -1;
  return d;
}
export const vfFace = (foe, x, y) => Math.atan2(x - foe.x, -(y - foe.y));
// 등딱지에서 이 적이 갈 자리
export const vfMark = (foe, pad = 0) => shellPoint(vfAt, foe.mark ?? (foe.mark = Math.atan2((foe.y - SHELL_Y) / VOYAGE.shell.ry, (foe.x - SHELL_X) / VOYAGE.shell.rx)), pad);

// ── 떠오르는 것 ── 물 밑에서 스르르 올라온다. 다 올라오기 전에는 맞지도 해치지도 않는다
function vfRising(state, foe) {
  if (!foe.riseAt) return false;
  if (state.t < foe.riseAt) return true;
  foe.riseAt = 0;
  foe.airborne = false;
  emit(state, 'voyRise', { x: foe.x, y: foe.y, id: foe.id });
  return false;
}

// ── 작은 물고기 떼 ──
SEA_STEER.fry = (state, foe, dt) => {
  if (foe.flare && flareStep(state, foe, dt)) return;
  if (vfRising(state, foe)) return;
  if (foe.grip !== undefined) {
    // 붙어서 갉는다: 등대를 보고 파닥인다
    const at = voyLatch(state, foe, FRY_GNAW * voyHurt(state));
    foe.x = damp(foe.x, at.x, 12, dt);
    foe.y = damp(foe.y, at.y, 12, dt);
    foe.turn = vfFace(foe, SHELL_X, SHELL_Y) + Math.sin(state.t * 13 + foe.ph) * 0.3;
    return;
  }
  const speed = foe.speed * vfPace(state, foe, false);
  if (foe.aim === 'me') {
    vfSwim(state, foe, state.player.x, state.player.y, speed * 0.96, dt, 3.4, 0.35);
    return;
  }
  // 불빛에 홀린 것은 등대 둘레를 맴돌다 달려든다
  if (foe.orbit && !foe.orbitEnd && shellGap(foe.x, foe.y) < foe.orbit + 26) foe.orbitEnd = state.t + foe.orbitFor;
  if (foe.orbitEnd > state.t) {
    const a = shellAngle(foe.x, foe.y) + foe.dir * 0.5;
    shellPoint(vfAt, a, foe.orbit + Math.sin(state.t * 2 + foe.ph) * 9);
    vfSwim(state, foe, vfAt.x, vfAt.y, speed * 1.25, dt, 5, 0.18);
    foe.mark = a;
    return;
  }
  const to = vfMark(foe, -6);
  vfSwim(state, foe, to.x, to.y, speed, dt, 4.2, 0.4);
  if (shellGap(foe.x, foe.y) < foe.radius * 0.4) voyLatch(state, foe, 0);
};

// ── 돌게 ── 등딱지로 기어올라 등대 밑동을 두드린다
SEA_STEER.crab = (state, foe, dt) => {
  if (vfRising(state, foe)) return;
  const spec = VOYAGE_FOES.crab;
  const pace = vfPace(state, foe);
  const { home } = VOYAGE;
  if (foe.phase === 'swim') {
    const to = vfMark(foe, 0);
    vfSwim(state, foe, to.x, to.y, foe.speed * pace, dt, 4, 0.25, 3);
    if (shellGap(foe.x, foe.y) < 4) { foe.phase = 'climb'; foe.at = state.t; foe.soft = true; emit(state, 'voyLatch', { x: foe.x, y: foe.y, id: foe.id, kind: 'crab' }); }
    return;
  }
  const dx = foe.x - home.x;
  const dy = foe.y - home.y;
  const d = Math.hypot(dx, dy) || 1;
  foe.turn = vfFace(foe, home.x, home.y);
  if (d > 34) {
    const step = Math.min(d - 33, 30 * pace * dt);
    foe.x -= (dx / d) * step;
    foe.y -= (dy / d) * step;
    foe.knockAt = state.t + 0.5;
    return;
  }
  foe.phase = 'knock';
  if (state.t < foe.knockAt) return;
  foe.knockAt = state.t + spec.every / pace;
  damageLighthouse(state, spec.bite * voyHurt(state), 'crab');
  emit(state, 'voyKnock', { x: foe.x, y: foe.y, id: foe.id, kind: 'crab' });
};

// ── 불가사리 ── 등대를 타고 올라 등불을 가린다. 뜨거워서 오래는 못 버틴다
SEA_STEER.star = (state, foe, dt) => {
  if (vfRising(state, foe)) return;
  const spec = VOYAGE_FOES.star;
  const { home } = VOYAGE;
  if (foe.phase === 'swim') {
    const to = vfMark(foe, 0);
    vfSwim(state, foe, to.x, to.y, foe.speed * vfPace(state, foe), dt, 5, 0.3, 3);
    if (shellGap(foe.x, foe.y) < 4) { foe.phase = 'climb'; foe.at = state.t; foe.fromX = foe.x; foe.fromY = foe.y; foe.side = foe.x < home.x ? -1 : 1; }
    return;
  }
  if (foe.phase === 'climb') {
    const k = clamp((state.t - foe.at) / 1.3, 0, 1);
    const g = Math.min(1, k * 2);
    foe.x = foe.fromX + (home.x + foe.side * 12 - foe.fromX) * g;
    foe.y = foe.fromY + (home.y + 3 - foe.fromY) * g;
    foe.z = Math.max(0, k * 2 - 1) * 96;
    if (k < 1) return;
    foe.phase = 'cling';
    foe.cling = state.t;
    emit(state, 'voyCling', { x: home.x, y: home.y, id: foe.id });
    return;
  }
  if (state.t - foe.cling > spec.cling) killEnemy(state, foe, 'beam');
};

// 겨누다 물러난다: 많이 맞았거나 등대 불빛에 눈이 부셨다
function vfFlinch(state, foe) {
  const light = foe.glare >= VOYAGE_BEAM.glare;
  foe.phase = 'swim';
  foe.at = state.t;
  foe.glare = 0;
  foe.side = -(foe.side || 1);
  emit(state, 'voyFlinch', { x: foe.x, y: foe.y, id: foe.id, light });
}

// ── 상어 ── 둘레를 돌다 빨간 길을 보이고 곧게 달려든다. 겨누는 동안 많이 맞거나 불빛을 쬐면 물러난다
SEA_STEER.shark = (state, foe, dt) => {
  if (vfRising(state, foe)) return;
  const spec = VOYAGE_FOES.shark;
  const { aim, home: aimHome, speed, time, rest, near } = spec.charge;
  const { player } = state;
  const { home } = VOYAGE;
  const pace = vfPace(state, foe);
  if (foe.phase === 'swim') {
    // 등대에서 near쯤 떨어진 원을 따라 돈다. 배가 멀리 나가 있으면 셋에 둘은 배를 쫓아가 그 둘레를 돈다
    if (foe.hunt === undefined || (foe.hunt && seaFar(state) < 0.1)) foe.hunt = seaFar(state) > 0.3 && state.rng.chance(0.66);
    const mid = foe.hunt ? player : home;
    const a = Math.atan2(foe.y - mid.y, foe.x - mid.x) + (foe.side || 1) * 0.7;
    vfSwim(state, foe, mid.x + Math.cos(a) * near * 0.72, mid.y + Math.sin(a) * near * 0.95, foe.speed * pace * (foe.hunt ? 1.5 : 1), dt, 3.6, 0.18, 3);
    if (state.t < foe.at + rest / pace || Math.abs(foe.x - state.voyage.cam.x) > state.voyage.view.w + 6 || Math.abs(foe.y - state.voyage.cam.y) > state.voyage.view.h - 30) return;
    foe.goal = !foe.hunt && state.rng.chance(0.5) ? 'home' : 'me';
    foe.hunt = undefined;
    const tx = foe.goal === 'home' ? SHELL_X : player.x + player.vx * 0.4;
    const ty = foe.goal === 'home' ? SHELL_Y : player.y + player.vy * 0.4;
    foe.aim = Math.atan2(ty - foe.y, tx - foe.x);
    foe.len = Math.min(speed * time, Math.hypot(tx - foe.x, ty - foe.y) + (foe.goal === 'home' ? -VOYAGE.shell.ry * 0.7 : 130));
    foe.phase = 'aim';
    foe.at = state.t;
    foe.aimFor = foe.goal === 'home' ? aimHome : aim;
    foe.glare = 0;
    foe.aimHp = foe.hp;
    emit(state, 'voySharkAim', { x: foe.x, y: foe.y, tx: foe.x + Math.cos(foe.aim) * foe.len, ty: foe.y + Math.sin(foe.aim) * foe.len, dur: foe.aimFor, id: foe.id, home: foe.goal === 'home' });
    return;
  }
  if (foe.phase === 'aim') {
    const want = foe.aim + Math.PI / 2;
    foe.turn = wrapAngle(foe.turn + clamp(wrapAngle(want - foe.turn), -7 * dt, 7 * dt));
    if (foe.aimHp - foe.hp > foe.maxHp * 0.4 || foe.glare >= VOYAGE_BEAM.glare) { vfFlinch(state, foe); return; }
    if (state.t - foe.at < foe.aimFor) return;
    foe.phase = 'dash';
    foe.at = state.t;
    foe.gone = 0;
    foe.cut = false;
    emit(state, 'voySharkDash', { x: foe.x, y: foe.y, id: foe.id });
    return;
  }
  const step = Math.min(speed * dt, foe.len - foe.gone);
  foe.x += Math.cos(foe.aim) * step;
  foe.y += Math.sin(foe.aim) * step;
  foe.gone += step;
  foe.turn = foe.aim + Math.PI / 2;
  if (!foe.cut && state.line.length) { // 달려드는 길에 줄이 걸리면 거기부터 사람이 떨어진다
    const index = state.line.findIndex(v => Math.hypot(v.x - foe.x, v.y - foe.y) < foe.radius + 8);
    if (index >= 0) { foe.cut = true; dropFrom(state, index, 'shark'); }
  }
  if (foe.gone < foe.len - 1) return;
  if (foe.goal === 'home' && shellGap(foe.x, foe.y) < 40) {
    damageLighthouse(state, spec.bite * voyHurt(state), 'shark');
    emit(state, 'voySharkBite', { x: foe.x, y: foe.y, id: foe.id });
    const d = Math.hypot(foe.x - SHELL_X, foe.y - SHELL_Y) || 1;
    foe.kvx = ((foe.x - SHELL_X) / d) * 300;
    foe.kvy = ((foe.y - SHELL_Y) / d) * 300;
  }
  foe.phase = 'swim';
  foe.at = state.t;
  foe.side = -(foe.side || 1);
};

// ── 복어 ── 떠내려오다 등대나 내 배 가까이에서 부풀어 터진다. 적도 함께 다친다
function vfBoom(state, foe) {
  const { boom, bite } = VOYAGE_FOES.puffer;
  const { player } = state;
  foe.dead = true;
  foe.dissolved = true;
  emit(state, 'voyBurst', { x: foe.x, y: foe.y, r: boom.r });
  if (shellGap(foe.x, foe.y) < boom.r * 0.7) damageLighthouse(state, bite * voyHurt(state), 'puffer');
  if (Math.hypot(player.x - foe.x, player.y - foe.y) < boom.r + 6) hurtPlayer(state, 'puffer');
  voyShock(state, foe.x, foe.y, boom.r, boom.hurt, 140, 'puffer', foe);
}
SEA_STEER.puffer = (state, foe, dt) => {
  const { boom } = VOYAGE_FOES.puffer;
  if (foe.phase === 'fuse') {
    if (state.t - foe.at >= boom.fuse) vfBoom(state, foe);
    return;
  }
  if (foe.guard) foe.turn = Math.sin(state.t * 0.9 + foe.ph) * 0.4; // 먼바다를 지키는 것은 그 자리에 떠 있는다
  else {
    const to = vfMark(foe, 10);
    vfSwim(state, foe, to.x, to.y, foe.speed * vfPace(state, foe), dt, 2, 0.4, 2);
  }
  if (shellGap(foe.x, foe.y) > 24 && Math.hypot(state.player.x - foe.x, state.player.y - foe.y) > 58) return;
  foe.phase = 'fuse';
  foe.at = state.t;
  emit(state, 'voyPuff', { x: foe.x, y: foe.y, r: boom.r, dur: boom.fuse, id: foe.id });
};

// ── 해파리 ── 바다에 떠서 흘러온다. 빨간 고리가 다 차면 번쩍인다
SEA_STEER.jelly = (state, foe) => {
  const { zap } = VOYAGE_FOES.jelly;
  const beat = (state.t + foe.ph * 0.5) % zap.every;
  foe.turn = Math.sin(state.t * 0.8 + foe.ph) * 0.25;
  foe.warn = beat > zap.every - zap.warn ? (beat - (zap.every - zap.warn)) / zap.warn : 0;
  if (foe.warn > 0) { foe.zapped = false; return; }
  if (beat < 0.16 && !foe.zapped && foe.y > state.voyage.cam.y - state.voyage.view.h - 20) {
    foe.zapped = true;
    foe.zapAt = state.t;
    emit(state, 'voyZap', { x: foe.x, y: foe.y, r: zap.r, id: foe.id });
    if (Math.hypot(state.player.x - foe.x, state.player.y - foe.y) < zap.r + 6) hurtPlayer(state, 'jelly');
  }
};

// ── 문어 ── 멀찍이 돌며 먹물을 뱉는다. 셋에 둘은 등대로, 하나는 나에게. 등대로 가는 먹물은 불빛에 닿으면 마른다
export function voyInk(state, x, y, tx, ty, speed, home, off = 0) {
  const a = Math.atan2(ty - y, tx - x) + off;
  state.enemyShots.push({ id: newId(state), x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 6, r: 8, kind: home ? 'ink' : 'inkball', from: 'octo', sea: true, home });
  if (state.enemyShots.length > VOYAGE.shotCap) state.enemyShots.splice(0, state.enemyShots.length - VOYAGE.shotCap);
}
SEA_STEER.octo = (state, foe, dt) => {
  if (vfRising(state, foe)) return;
  const spec = VOYAGE_FOES.octo;
  const { home } = VOYAGE;
  const pace = vfPace(state, foe);
  const d = Math.hypot(foe.x - home.x, foe.y - home.y);
  if (foe.phase === 'aim') {
    foe.turn = vfFace(foe, home.x, home.y);
    if (foe.glare >= VOYAGE_BEAM.glare) { vfFlinch(state, foe); foe.fireAt = state.t + spec.spit.every / pace; return; }
    if (state.t - foe.at < spec.spit.aim) return;
    foe.phase = 'swim';
    foe.at = state.t;
    foe.fireAt = state.t + spec.spit.every / pace;
    const atMe = foe.goal === 'me';
    const { player } = state;
    // 둘째 막부터 나에게 뱉는 먹물은 세 갈래다
    for (const off of atMe && state.act > 1 ? spec.spit.fan : [0]) voyInk(state, foe.x, foe.y, atMe ? player.x + player.vx * 0.5 : home.x, atMe ? player.y + player.vy * 0.5 : home.y - 10, spec.spit.speed * pace, !atMe, off);
    emit(state, 'voySpit', { x: foe.x, y: foe.y, id: foe.id });
    return;
  }
  const keep = (spec.keep[0] + spec.keep[1]) / 2;
  const a = Math.atan2(foe.y - home.y, foe.x - home.x) + (foe.side || 1) * 0.4;
  vfSwim(state, foe, home.x + Math.cos(a) * keep * 0.82, home.y + Math.sin(a) * keep * 1.12, foe.speed * pace, dt, 3, 0.2, 3);
  if (state.t < foe.fireAt || d > spec.keep[1] + 60) return;
  foe.phase = 'aim';
  foe.at = state.t;
  foe.glare = 0;
  foe.goal = state.rng.chance(0.55) ? 'home' : 'me';
};

// ── 바다뱀 ── 크게 굽이치며 빠르게 와서 등딱지를 문다
SEA_STEER.eel = (state, foe, dt) => {
  if (vfRising(state, foe)) return;
  const spec = VOYAGE_FOES.eel;
  const pace = vfPace(state, foe);
  if (foe.grip !== undefined) {
    const at = voyLatch(state, foe, 0);
    foe.x = damp(foe.x, at.x, 9, dt);
    foe.y = damp(foe.y, at.y, 9, dt);
    foe.turn = vfFace(foe, SHELL_X, SHELL_Y) + Math.sin(state.t * 6 + foe.ph) * 0.2;
    if (state.t < foe.knockAt) return;
    foe.knockAt = state.t + spec.every / pace;
    damageLighthouse(state, spec.bite * voyHurt(state), 'eel');
    emit(state, 'voyKnock', { x: foe.x, y: foe.y, id: foe.id, kind: 'eel' });
    return;
  }
  const to = vfMark(foe, -4);
  vfSwim(state, foe, to.x, to.y, foe.speed * pace, dt, 6, 0.95, 3.4);
  if (shellGap(foe.x, foe.y) < 6) { voyLatch(state, foe, 0); foe.knockAt = state.t + 0.7; foe.soft = true; }
};

// ── 소라게 ── 느리고 단단하다. 등딱지에 닿으면 물러섰다가 들이받는다
SEA_STEER.hermit = (state, foe, dt) => {
  if (vfRising(state, foe)) return;
  const spec = VOYAGE_FOES.hermit;
  const pace = vfPace(state, foe);
  const to = vfMark(foe, 0);
  if (foe.phase === 'ram') {
    const k = (state.t - foe.at) / (spec.every / pace);
    const back = k < 0.62 ? Math.sin((k / 0.62) * Math.PI * 0.5) * 26 : 26 * (1 - ((k - 0.62) / 0.38) ** 2) - 6 * ((k - 0.62) / 0.38);
    const nx = Math.cos(foe.mark);
    const ny = Math.sin(foe.mark);
    foe.x = to.x + nx * (foe.radius * 0.72 + back);
    foe.y = to.y + ny * (foe.radius * 0.72 + back);
    foe.turn = vfFace(foe, SHELL_X, SHELL_Y);
    foe.push = k;
    if (k < 1) return;
    foe.at = state.t;
    damageLighthouse(state, spec.bite * voyHurt(state), 'hermit');
    emit(state, 'voyKnock', { x: to.x, y: to.y, id: foe.id, kind: 'hermit' });
    return;
  }
  vfSwim(state, foe, to.x, to.y, foe.speed * pace, dt, 2.4, 0.12, 2);
  if (shellGap(foe.x, foe.y) < foe.radius * 0.75) { foe.phase = 'ram'; foe.at = state.t; foe.mark = Math.atan2((foe.y - SHELL_Y) / VOYAGE.shell.ry, (foe.x - SHELL_X) / VOYAGE.shell.rx); }
};

// ── 초롱아귀(우두머리) ── 가짜 등불로 떠 있는 사람을 꾀어 삼킨다. 쓰러뜨리면 삼킨 사람이 모두 떠오른다
SEA_STEER.angler = (state, foe, dt) => {
  if (vfRising(state, foe)) return;
  const spec = VOYAGE_FOES.angler;
  const { player } = state;
  const pace = vfPace(state, foe);
  const bx = foe.x + Math.sin(foe.turn) * foe.radius * 1.3;
  const by = foe.y - Math.cos(foe.turn) * foe.radius * 1.3;
  foe.lureX = bx;
  foe.lureY = by;
  for (let i = state.lost.length - 1; i >= 0; i--) {
    const villager = state.lost[i];
    if (!villager.afloat || villager.seal) continue;
    const dx = bx - villager.x;
    const dy = by - villager.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > spec.lure) continue;
    if (d < 20) {
      state.lost.splice(i, 1);
      foe.belly = (foe.belly || 0) + 1;
      foe.gulpAt = state.t;
      emit(state, 'voySwallow', { x: villager.x, y: villager.y, id: foe.id });
      continue;
    }
    const step = 58 * dt;
    villager.x += (dx / d) * step;
    villager.y += (dy / d) * step;
    villager.hexed = state.t + 0.3;
  }
  if (foe.phase === 'bite') { // 빨간 원이 차면 문다
    if (state.t - foe.at >= 0.9) { foe.phase = 'swim'; foe.at = state.t; }
    return;
  }
  const to = vfMark(foe, 0);
  const gap = shellGap(foe.x, foe.y);
  if (Math.hypot(player.x - foe.x, player.y - foe.y) < 128 && state.t - foe.at > 2.6 / pace) {
    foe.phase = 'bite';
    foe.at = state.t;
    foe.biteX = player.x + player.vx * 0.3;
    foe.biteY = player.y + player.vy * 0.3;
    foe.turn = vfFace(foe, foe.biteX, foe.biteY);
    addHazard(state, 'chomp', foe.biteX, foe.biteY, 50, 0.85);
    emit(state, 'voyChomp', { x: foe.x, y: foe.y, id: foe.id });
    return;
  }
  if (gap > foe.radius * 0.8) { vfSwim(state, foe, to.x, to.y, foe.speed * pace, dt, 1.8, 0.1, 1.4); foe.knockAt = state.t + 0.8; return; }
  foe.turn = damp(foe.turn, foe.turn + wrapAngle(vfFace(foe, SHELL_X, SHELL_Y) - foe.turn), 5, dt);
  if (state.t < foe.knockAt) return;
  foe.knockAt = state.t + spec.every / pace;
  foe.snapAt = state.t;
  damageLighthouse(state, spec.bite * voyHurt(state), 'angler');
  emit(state, 'voyKnock', { x: to.x, y: to.y, id: foe.id, kind: 'angler' });
};

// 쓰러진 것이 남기는 것을 다른 파일이 꽂는 자리(voyageNight.js 별복어)
export const SEA_SPILL = {};

// 한 틱의 끝에 부른다: 갉힌 몫을 등대에서 깎고, 쓰러진 것이 남기는 것을 놓는다
export function settleFoes(state, dt) {
  const { voyage } = state;
  if (voyage.gnaw) {
    damageLighthouse(state, Math.min(voyage.gnaw, VOYAGE.latchCap * voyHurt(state)) * dt, 'gnaw');
    voyage.gnaw = 0;
  }
  // 등대로 날아온 먹물
  const shots = state.enemyShots;
  for (let i = shots.length - 1; i >= 0; i--) {
    const shot = shots[i];
    if (shot.kind !== 'ink' || Math.hypot(shot.x - VOYAGE.home.x, shot.y - (VOYAGE.home.y - 8)) > 30) continue;
    shots.splice(i, 1);
    damageLighthouse(state, VOYAGE_FOES.octo.spit.bite * voyHurt(state), 'ink');
    emit(state, 'voyInk', { x: shot.x, y: shot.y });
  }
  for (const foe of state.enemies) {
    if (!foe.dead || foe.spilled || foe.dissolved) continue;
    foe.spilled = true;
    if (SEA_SPILL[foe.kind]) SEA_SPILL[foe.kind](state, foe);
    else if (foe.kind === 'angler') {
      const n = (foe.belly || 0) + VOYAGE_FOES.angler.belly;
      voyPeople(state, foe.x, foe.y, n, 46);
      emit(state, 'voyFreed', { x: foe.x, y: foe.y, n });
    } else if (foe.kind === 'puffer') { // 멀리서 잡으면 그 자리에서 터져 둘레의 적이 다친다
      const { boom } = VOYAGE_FOES.puffer;
      emit(state, 'voyBurst', { x: foe.x, y: foe.y, r: boom.r, good: true });
      voyShock(state, foe.x, foe.y, boom.r, boom.hurt, 140, 'puffer', foe);
    } else if (foe.kind === 'jelly') {
      emit(state, 'voyPop', { x: foe.x, y: foe.y, r: 74 });
      voyShock(state, foe.x, foe.y, 74, 0.35, 60, 'jellypop', foe);
    }
  }
}

// ── 부르는 법 ──
// 배가 거북에게서 얼마나 멀리 나가 있나: 0(곁) ~ 1(바다 끝)
export const seaFar = ({ player }) => clamp((Math.hypot(player.x - VOYAGE.home.x, player.y - VOYAGE.home.y) - 300) / 420, 0, 1);
// 등대에서 본 각도 a(0 = 동쪽, 시계 방향) 쪽의 화면 바로 밖 한 자리. 배가 반대쪽 멀리 있으면 그쪽 화면 끝은 등대 코앞이고 배가 있는 쪽 끝은 한참 멀다:
// 그래서 등대에서 VF_NEAR보다 가깝지도 VF_FAR보다 멀지도 않게 둔다. 그 자리가 화면 안이면 물 밑에서 떠오른다(rise)
const VF_NEAR = Object.freeze({ w: 236, h: 440 });
const VF_FAR = Object.freeze({ w: 420, h: 660 });
export function voyEdge(state, a, out = 64) {
  const { cam, view } = state.voyage;
  const { home } = VOYAGE;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const w = clamp((cam.x - home.x) * Math.sign(cos) + view.w, VF_NEAR.w, VF_FAR.w) + out;
  const h = clamp((cam.y - home.y) * Math.sign(sin) + view.h, VF_NEAR.h, VF_FAR.h) + out;
  const r = Math.min(w / Math.max(1e-6, Math.abs(cos)), h / Math.max(1e-6, Math.abs(sin)));
  const at = { x: home.x + cos * r, y: home.y + sin * r, rise: false };
  at.rise = Math.abs(at.x - cam.x) < view.w - 10 && Math.abs(at.y - cam.y) < view.h - 10;
  return at;
}
const vfFryOne = (state, x, y, a, extra) => spawnEnemy(state, 'moth', x, y, {
  voy: 'fry', look: 'fish', speed: VOYAGE_FRY.speed * deepScale(state, 'enemySpeed') * actSpeedScale(state), aim: 'home', mark: a, ph: state.rng.range(0, 6.28), turn: Math.atan2(VOYAGE.home.x - x, -(VOYAGE.home.y - y)), born: state.t, ...extra,
});

// 작은 물고기 한 떼. a = 오는 쪽(등대에서 본 각도), aim 'home' | 'me'
//   ball 둥글게 · vee 쐐기 · snake 굽은 줄 · line 가로 줄
export function voySchool(state, { n = 9, a = 0, shape = 'ball', aim = 'home', out = 64 } = {}) {
  const at = voyEdge(state, a, out);
  if (aim === 'me' && seaFar(state) > 0.3) { // 멀리 나간 배를 쫓는 떼는 배 둘레에서 떠오른다
    at.x = state.player.x + Math.cos(a) * 270;
    at.y = state.player.y + Math.sin(a) * 300;
    at.rise = true;
  }
  const up = at.rise ? { riseAt: state.t + 0.9, airborne: true } : null;
  const fx = Math.cos(a);
  const fy = Math.sin(a);
  const list = [];
  const { orbit } = VOYAGE_FRY;
  const ring = aim === 'home' && state.rng.chance(orbit.share) ? { orbit: state.rng.range(...orbit.pad), orbitFor: state.rng.range(...orbit.time), dir: state.rng.sign() } : null; // 한 떼는 같은 쪽으로 돈다
  for (let i = 0; i < n; i++) {
    let along = 0; // 뒤로
    let side = 0; // 옆으로
    if (shape === 'vee') { const row = Math.ceil(i / 2); along = row * 17; side = (i % 2 ? 1 : -1) * row * 15; }
    else if (shape === 'snake') { along = i * 15; side = Math.sin(i * 0.62) * 34; }
    else if (shape === 'line') { const row = i % 2; along = row * 20; side = (i - (n - 1) / 2) * 13; }
    else { const r = 17 * Math.sqrt(i); const t = i * 2.39996; along = r + Math.cos(t) * r; side = Math.sin(t) * r; }
    const fish = vfFryOne(state, at.x + fx * along - fy * side, at.y + fy * along + fx * side, a + clamp(side / 95, -0.95, 0.95) + state.rng.range(-0.16, 0.16), ring ? { aim, ...up, ...ring, orbit: ring.orbit + (i % 3) * 13 } : { aim, ...up });
    if (fish) list.push(fish);
  }
  if (list.length) emit(state, 'voySchool', { x: at.x, y: at.y, n: list.length, shape, a });
  return list;
}

// 사방에서 떠올라 한꺼번에 조여 온다. gap = 비어 있는 쪽의 폭(라디안)
export function voyRing(state, n, { rise = 1.1, rx = 214, ry = 318, gap = 0 } = {}) {
  const { home } = VOYAGE;
  const hole = state.rng.range(0, Math.PI * 2);
  const list = [];
  const rows = Math.max(1, Math.round(n / 26));
  for (let i = 0; i < n; i++) {
    const row = i % rows;
    const a = (i / n) * Math.PI * 2;
    if (gap && Math.abs(wrapAngle(a - hole)) < gap / 2) continue;
    const fish = vfFryOne(state, home.x + Math.cos(a) * (rx + row * 24), home.y - 12 + Math.sin(a) * (ry + row * 24), a, { riseAt: state.t + rise + row * 0.12, airborne: true, siege: true });
    if (fish) { fish.speed *= 0.86; list.push(fish); }
  }
  emit(state, 'voySiege', { x: home.x, y: home.y, n: list.length, rx, ry, dur: rise });
  return list;
}

// 등대로 돌아오는 배를 따라 거북 둘레에서 떠오르는 물고기. 배가 오는 쪽(a)은 비워 둔다
export function voyLure(state, n, a) {
  const { rise, ring, hole } = VOYAGE_FRY.home;
  const open = hole[0] + (hole[1] - hole[0]) * Math.min(1, state.t / VOYAGE_PRESS.easeFor);
  let born = 0;
  for (let i = 0; i < n; i++) {
    const at = a + open + ((i * 0.618) % 1) * (Math.PI - open) * 2;
    const pad = ring[0] + (ring[1] - ring[0]) * ((i * 0.381) % 1);
    const fish = vfFryOne(state, SHELL_X + Math.cos(at) * (VOYAGE.shell.rx + pad), SHELL_Y + Math.sin(at) * (VOYAGE.shell.ry + pad), at, { riseAt: state.t + rise + ((i * 0.27) % 1) * 0.3, airborne: true, siege: true });
    if (fish) born += 1;
  }
  if (born) emit(state, 'voyLure', { x: VOYAGE.home.x, y: VOYAGE.home.y, n: born, dur: rise });
}

// 센 적 하나가 a 쪽에서 들어온다. rise = 화면 안에서 떠오른다(등대에서 rise.r만큼 떨어진 자리)
export function voyEnter(state, kind, a, { out = 70, shift = 0, rise = null, ...extra } = {}) {
  const edge = voyEdge(state, a, out);
  let x = edge.x - Math.sin(a) * shift;
  let y = edge.y + Math.cos(a) * shift;
  if (edge.rise && !rise) Object.assign(extra, { riseAt: state.t + 1.1, airborne: true });
  if (rise) {
    x = VOYAGE.home.x + Math.cos(a) * rise.r - Math.sin(a) * shift;
    y = VOYAGE.home.y + Math.sin(a) * rise.r * 1.2 + Math.cos(a) * shift;
    Object.assign(extra, { riseAt: state.t + (rise.t || 1), airborne: true });
  }
  return voySpawn(state, kind, x, y, { turn: Math.atan2(VOYAGE.home.x - x, -(VOYAGE.home.y - y)), side: state.rng.chance(0.5) ? 1 : -1, fireAt: state.t + 1.6 + state.rng.range(0, 1), knockAt: 0, ...extra });
}

// 내가 있을 자리(leadSec초 뒤)
export function voyLead(state, seconds, share = 0.5) {
  const { player } = state;
  return { x: player.x + player.vx * seconds * share, y: player.y + player.vy * seconds * share };
}
// 보스가 쏘는 탄(voyageBoss.js)
export function voyBall(state, x, y, angle, speed, extra = {}) {
  const shots = state.enemyShots;
  shots.push({ id: newId(state), x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 5, r: 6, kind: 'ball', from: 'boss', sea: true, ...extra });
  if (shots.length > VOYAGE.shotCap) shots.splice(0, shots.length - VOYAGE.shotCap);
}
