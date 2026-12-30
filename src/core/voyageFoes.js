// v0.35 바다의 적이 움직이고 쏘는 법. 창(voyage.cam)이 북쪽으로 가므로 모든 자리는 창과 함께 흐르고, 그 위에 저마다의 빠르기를 더한다.
// 배는 배답게 뱃머리를 돌리며 나아간다. 무기에 밀리는 것은 조금만 받는다(떼처럼 튕겨 나가면 배의 무게가 사라진다).
// enemies.steerEnemy가 SEA_STEER[enemy.voy]를 부른다(enemies.js는 이 파일을 읽지 않는다).
import { VOYAGE, VOYAGE_CROWD, VOYAGE_FOES } from './voyageTable.js';
import { SEA_STEER, addHazard, fieldSlow, spawnEnemy } from './enemies.js';
import { voyDeck } from './voyageHull.js';
import { voySpawn } from './voyage.js';
import { emit, newId } from './run.js';
import { clamp, damp, wrapAngle } from './math.js';

const vfSeen = (state, foe, padX = 236, padY = 470) => Math.abs(foe.x - state.voyage.cam.x) < padX && Math.abs(foe.y - state.voyage.cam.y) < padY;
const vfPace = state => (state.step >= 3 ? 1.12 : state.step === 2 ? 1.06 : 1);

// 창과 함께 흐르며 vx, vy로 간다. 바깥에서 민 만큼(무기)은 조금만, 충파 물결이 민 것(push)은 그대로 받는다
function vfDrift(state, foe, vx, vy, dt, take = 0.12) {
  if (foe.hx === undefined) { foe.hx = foe.x; foe.hy = foe.y; }
  foe.hx += (foe.x - foe.hx) * take;
  foe.hy += (foe.y - foe.hy) * take;
  foe.kvx = foe.kvy = 0;
  foe.hx += (vx + (foe.pushX || 0)) * dt;
  foe.hy += (vy + (foe.pushY || 0) + (foe.moored ? 0 : state.voyage.vy)) * dt;
  const back = Math.exp(-3.4 * dt);
  foe.pushX = (foe.pushX || 0) * back;
  foe.pushY = (foe.pushY || 0) * back;
  foe.x = foe.hx;
  foe.y = foe.hy;
}
// 뱃머리를 want로 돌리며 앞으로
function vfSail(state, foe, want, speed, dt) {
  const slow = fieldSlow(foe, state.t);
  const rate = VOYAGE_FOES[foe.kind].turn * dt * slow;
  foe.turn += clamp(wrapAngle(want - foe.turn), -rate, rate);
  foe.v = damp(foe.v ?? speed, speed * slow, 2.4, dt);
  vfDrift(state, foe, Math.sin(foe.turn) * foe.v, -Math.cos(foe.turn) * foe.v * 0.86, dt);
}
// 금이 간 배: 키를 잃고 빙글 돌며 흘러내린다
function vfAdrift(state, foe, dt) {
  if (!foe.cracked) return false;
  foe.spin = foe.spin ?? (foe.id % 2 ? 1 : -1) * 0.22;
  foe.turn += foe.spin * dt;
  foe.v = damp(foe.v || 0, 0, 1.6, dt);
  vfDrift(state, foe, Math.sin(foe.turn) * foe.v, -Math.cos(foe.turn) * foe.v * 0.86 + VOYAGE.drift, dt);
  return true;
}

// 적의 포탄: 붉게 달군 쇠공. 창과 함께 흐르므로 보이는 대로 피하면 된다
export function voyBall(state, x, y, angle, speed, extra = {}) {
  const shots = state.enemyShots;
  shots.push({ id: newId(state), x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed + state.voyage.vy, life: 5, r: 6, kind: 'ball', from: 'ship', sea: true, ...extra });
  if (shots.length > VOYAGE.shotCap) shots.splice(0, shots.length - VOYAGE.shotCap);
}
// 내가 있을 자리(leadSec초 뒤. 창과 함께 흐르는 빠르기로 셈한다)
export function voyLead(state, seconds, share = 0.5) {
  const { player } = state;
  return { x: player.x + player.vx * seconds * share, y: player.y + player.vy * seconds * share };
}

const vfPort = { x: 0, y: 0 };
// 지금 겨누고 있는 쪽배의 수
const vfAiming = state => state.enemies.reduce((n, foe) => n + (foe.kind === 'sloop' && foe.aimAt && !foe.dead ? 1 : 0), 0);
// 겨누기 → 쏘기. fn(foe)이 실제로 쏜다. 겨누는 동안(aimAt) 포문이 붉게 달아오른다
function vfGunnery(state, foe, spec, fn, ok = true) {
  if (foe.aimAt) {
    if (state.t < foe.aimAt) return;
    foe.aimAt = 0;
    fn();
    foe.fireAt = state.t + (spec.every / vfPace(state)) * state.rng.range(0.85, 1.15);
    return;
  }
  if (state.t < foe.fireAt || !ok || !vfSeen(state, foe)) return;
  if (foe.kind === 'sloop' && vfAiming(state) >= VOYAGE_CROWD.gunners[state.act - 1]) { foe.fireAt = state.t + 0.25; return; } // 차례를 기다린다
  foe.aimAt = state.t + spec.aim;
  foe.aimT = state.t;
  emit(state, 'voyAim', { x: foe.x, y: foe.y, id: foe.id, kind: foe.kind, dur: spec.aim });
}

// ── 쪽배 ── 내 둘레를 돌며 옆구리의 포를 쏜다. plan 'pass' = 줄지어 지나가며 쏜다
SEA_STEER.sloop = (state, foe, dt) => {
  if (vfAdrift(state, foe, dt)) return;
  const spec = VOYAGE_FOES.sloop;
  const { player, voyage } = state;
  const dx = player.x - foe.x;
  const dy = player.y - foe.y;
  const d = Math.hypot(dx, dy) || 1;
  const toMe = Math.atan2(dx, -dy);
  if (foe.plan === 'flee') {
    // 달아나는 배: 뱃머리를 북쪽에 둔 채 따라잡힌다
    foe.turn = damp(wrapAngle(foe.turn), Math.sin(state.t * 1.1 + foe.id) * 0.34, 3, dt);
    vfDrift(state, foe, Math.sin(foe.turn) * 74, clamp(-160 - (foe.y - voyage.cam.y), 0, 150), dt);
    if (state.t - foe.born > 8) foe.plan = 'round';
  } else if (foe.plan === 'pass') {
    vfSail(state, foe, foe.course, spec.speed * 0.72, dt);
    if (foe.y > player.y + 60) foe.plan = 'round';
  } else {
    const [near, far] = spec.keep;
    let want = toMe + foe.side * (d > far ? 0.4 : d < near ? 2.5 : 1.52);
    // 창 밖으로 돌지 않게 안쪽으로 튼다
    const rx = foe.x - voyage.cam.x;
    const ry = foe.y - voyage.cam.y;
    if (Math.abs(rx) > 205) { want = Math.atan2(-rx, -(-ry) * 0.4 + 40); foe.side = rx > 0 ? 1 : -1; } else if (ry > 330) want = Math.atan2(-rx * 0.4, 260);
    vfSail(state, foe, want, spec.speed * vfPace(state) * (d > far * 1.7 ? 1.3 : 1), dt);
  }
  vfGunnery(state, foe, spec.fire, () => {
    const at = voyLead(state, d / spec.fire.speed, 0.45);
    const side = Math.sin(wrapAngle(Math.atan2(at.x - foe.x, -(at.y - foe.y)) - foe.turn)) >= 0 ? 1 : -1;
    voyDeck(vfPort, foe.x, foe.y, foe.turn, 20 * side, 4);
    const angle = Math.atan2(at.y - vfPort.y, at.x - vfPort.x);
    const balls = VOYAGE_CROWD.volley[state.act - 1] + (state.step >= 4 ? 1 : 0);
    for (let i = 0; i < balls; i++) voyBall(state, vfPort.x, vfPort.y, angle + (i - (balls - 1) / 2) * 0.2, spec.fire.speed * vfPace(state));
    emit(state, 'voyFire', { x: vfPort.x, y: vfPort.y, a: angle, big: false });
  }, d < 440);
};

// ── 큰 배 ── 옆을 보이며 화면을 가로지르고, 뱃전 아래로 포탄을 나란히 떨군다. 배 밑이 위험하다
SEA_STEER.galley = (state, foe, dt) => {
  if (vfAdrift(state, foe, dt)) return;
  const spec = VOYAGE_FOES.galley;
  const { voyage, player } = state;
  const rx = foe.x - voyage.cam.x;
  const ry = foe.y - voyage.cam.y;
  if (Math.abs(rx) > 150 && Math.sign(rx) === foe.side) foe.side = -foe.side;
  // 물 위로 쓸려 내려온다. 내 배 높이를 지나치면 북쪽으로 다시 치고 오른다
  if (ry > -60) foe.climb = true;
  else if (ry < -300) foe.climb = false;
  const want = ry < -330 ? foe.side * 2.5 : foe.climb ? foe.side * 0.62 : foe.side * (Math.PI / 2 + 0.3);
  vfSail(state, foe, want, spec.speed * (ry < -330 ? 1.7 : 1), dt);
  vfGunnery(state, foe, spec.fire, () => {
    const down = player.y > foe.y ? 1 : -1;
    const broad = Math.sign(Math.cos(foe.turn - Math.PI / 2)) || 1; // 아래를 향한 뱃전
    const balls = spec.fire.balls + VOYAGE_CROWD.broad[state.act - 1] + (state.step >= 3 ? 1 : 0);
    for (let i = 0; i < balls; i++) {
      voyDeck(vfPort, foe.x, foe.y, foe.turn, 34 * broad * down, (i - (balls - 1) / 2) * 34);
      voyBall(state, vfPort.x, vfPort.y, down * Math.PI / 2 + (i - (balls - 1) / 2) * -0.07 * down, spec.fire.speed * vfPace(state), { r: 7 });
    }
    foe.salvo = (foe.salvo || 0) + 1;
    if (foe.salvo % 2) foe.fireAt = 0;
    emit(state, 'voyFire', { x: foe.x, y: foe.y + 24 * down, a: down * Math.PI / 2, big: true });
  }, Math.abs(player.x - foe.x) < 200);
  if (foe.fireAt === 0) foe.fireAt = state.t + 0.05;
};

// ── 기함 ── 위쪽에 버티고 서서 부채꼴과 나란한 줄을 번갈아 쏜다
SEA_STEER.flagship = (state, foe, dt) => {
  if (vfAdrift(state, foe, dt)) return;
  const spec = VOYAGE_FOES.flagship;
  const { voyage, player } = state;
  const rx = foe.x - voyage.cam.x;
  const ry = foe.y - voyage.cam.y;
  if (Math.abs(rx) > 108 && Math.sign(rx) === foe.side) foe.side = -foe.side;
  const rate = spec.turn * dt;
  const want = Math.PI - foe.side * 0.62; // 뱃머리를 내 쪽으로 비스듬히
  foe.turn += clamp(wrapAngle(want - foe.turn), -rate, rate);
  const slow = fieldSlow(foe, state.t);
  foe.v = damp(foe.v || 0, foe.side * 58 * slow, 1.6, dt);
  vfDrift(state, foe, foe.v, clamp(-250 - ry, -90, 90) * 0.9, dt, 0.04);
  vfGunnery(state, foe, spec.fire, () => {
    foe.salvo = (foe.salvo || 0) + 1;
    const speed = spec.fire.speed * vfPace(state);
    if (foe.salvo % 3 === 0) {
      // 나란한 줄: 빈칸 하나로 빠져나간다
      const hole = clamp(Math.round((player.x - foe.x) / 52) + state.rng.int(-1, 1), -3, 3);
      for (let i = -4; i <= 4; i++) if (i !== hole) voyBall(state, foe.x + i * 52, foe.y + 40, Math.PI / 2, speed * 0.86, { r: 7 });
    } else {
      const a = Math.atan2(player.y - foe.y, player.x - foe.x);
      const n = spec.fire.balls + (state.step >= 3 ? 2 : 0);
      for (let i = 0; i < n; i++) voyBall(state, foe.x + Math.cos(a) * 40, foe.y + Math.sin(a) * 34, a + (i - (n - 1) / 2) * 0.21, speed, { r: 7 });
    }
    emit(state, 'voyFire', { x: foe.x, y: foe.y + 40, a: Math.PI / 2, big: true });
  });
};

// ── 뗏목 ── 흘러내려 온다. 처음부터 들이받아 부술 수 있다
SEA_STEER.raft = (state, foe, dt) => {
  foe.turn += (foe.spin || 0) * dt;
  vfDrift(state, foe, Math.sin(state.t * 1.1 + foe.id) * 8, foe.speed, dt);
};

// ── 화약선 ── 느리게 내 쪽으로 흘러온다. 쏘면 터져서 둘레의 배에 금을 낸다
SEA_STEER.powder = (state, foe, dt) => {
  const want = Math.atan2(clamp(state.player.x - foe.x, -160, 160), 190) ;
  foe.turn += clamp(wrapAngle(Math.PI - want - foe.turn), -dt, dt);
  vfDrift(state, foe, clamp(state.player.x - foe.x, -22, 22), foe.speed, dt);
};

// ── 상어 ── 둘레를 돌다가, 붉은 길을 보이고 곧게 달려든다
SEA_STEER.shark = (state, foe, dt) => {
  const spec = VOYAGE_FOES.shark.charge;
  const { player } = state;
  foe.t = (foe.t || 0) + dt;
  const dx = player.x - foe.x;
  const dy = player.y - foe.y;
  const d = Math.hypot(dx, dy) || 1;
  if (!foe.phase || foe.phase === 'swim' || typeof foe.phase === 'number') {
    if (typeof foe.phase === 'number') foe.phase = 'swim';
    const want = Math.atan2(dx, -dy) + foe.side * (d > 260 ? 0.3 : 1.45);
    foe.turn += clamp(wrapAngle(want - foe.turn), -2.8 * dt, 2.8 * dt);
    vfDrift(state, foe, Math.sin(foe.turn) * 128, -Math.cos(foe.turn) * 110, dt);
    if (foe.t > spec.rest + (foe.id % 5) * 0.24 && d < spec.near && vfSeen(state, foe)) {
      foe.phase = 'aim';
      foe.t = 0;
      const at = voyLead(state, spec.aim * 0.6, 0.6);
      const a = Math.atan2(at.y - foe.y, at.x - foe.x);
      foe.ax = Math.cos(a);
      foe.ay = Math.sin(a);
      emit(state, 'voyAim', { x: foe.x, y: foe.y, id: foe.id, kind: 'shark', dur: spec.aim });
    }
  } else if (foe.phase === 'aim') {
    foe.turn += clamp(wrapAngle(Math.atan2(foe.ax, -foe.ay) - foe.turn), -7 * dt, 7 * dt);
    vfDrift(state, foe, -foe.ax * 18, -foe.ay * 18, dt);
    if (foe.t >= spec.aim) { foe.phase = 'dash'; foe.t = 0; emit(state, 'voyDash', { x: foe.x, y: foe.y, id: foe.id }); }
  } else {
    vfDrift(state, foe, foe.ax * spec.speed, foe.ay * spec.speed, dt, 0);
    if (foe.t >= spec.time) { foe.phase = 'swim'; foe.t = 0; foe.side = -foe.side; }
  }
};

// ── 복어 ── 바다에 붙박여 떠 있다. 닿으면 터지고, 쏘면 둘레를 함께 터뜨린다
SEA_STEER.puffer = (state, foe, dt) => {
  foe.moored = true;
  vfDrift(state, foe, Math.sin(state.t * 0.9 + foe.id) * 9, Math.cos(state.t * 0.7 + foe.id) * 5, dt);
};

// ── 암초 포대 ── 바위 위의 포. 내가 갈 자리에 붉은 원을 그리고 포탄을 떨군다
SEA_STEER.battery = (state, foe, dt) => {
  foe.moored = true;
  foe.pushX = foe.pushY = 0;
  vfDrift(state, foe, 0, 0, dt, 0);
  const spec = VOYAGE_FOES.battery.fire;
  const { player } = state;
  const d = Math.hypot(player.x - foe.x, player.y - foe.y);
  foe.look2 = Math.atan2(player.x - foe.x, -(player.y - foe.y));
  if (state.t < foe.fireAt || !vfSeen(state, foe, 250, 500) || d > 620) return;
  foe.fireAt = state.t + (spec.every / vfPace(state)) * state.rng.range(0.9, 1.15);
  const shots = state.step >= 3 ? 2 : 1;
  for (let i = 0; i < shots; i++) {
    const at = voyLead(state, spec.aim, i ? 0.1 : 0.55);
    addHazard(state, 'mortar', at.x + (i ? state.rng.range(-70, 70) : 0), at.y + state.voyage.vy * spec.aim, spec.r, spec.aim, { owner: foe.id, fromX: foe.x, fromY: foe.y - 30 });
  }
  emit(state, 'voyFire', { x: foe.x, y: foe.y - 26, a: -Math.PI / 2, big: true, mortar: true });
};

// ── 작은 떼 ── 줄지어 헤엄쳐 온다. 배에 깔리면 빛이 된다. lane = 떼가 가는 길(창에서 본 빠르기)
SEA_STEER.school = (state, foe, dt) => {
  const slow = fieldSlow(foe, state.t);
  const wave = Math.cos(state.t * foe.beat + foe.ph) * foe.sway * foe.beat;
  const home = clamp((state.player.x - foe.x) * 0.5, -foe.home, foe.home);
  const vx = (foe.vx0 + home - foe.dirY * wave) * slow;
  const vy = (foe.vy0 + foe.dirX * wave) * slow;
  foe.turn = Math.atan2(vx, -vy);
  foe.facing = vx >= 0 ? 1 : -1;
  vfDrift(state, foe, vx, vy, dt, 0.5);
};
// 새끼 문어: 움찔움찔 물을 뿜으며 다가온다
SEA_STEER.octo = (state, foe, dt) => {
  const beat = (state.t * 0.9 + foe.ph) % 1;
  const push = beat < 0.35 ? 190 : 24;
  const dx = state.player.x - foe.x;
  const dy = state.player.y - foe.y;
  const d = Math.hypot(dx, dy) || 1;
  const slow = fieldSlow(foe, state.t);
  foe.facing = dx > 0 ? 1 : -1;
  vfDrift(state, foe, (dx / d) * push * slow, (dy / d) * push * slow, dt, 0.5);
};
// 해파리: 붙박여 떠다닌다. 닿으면 감전된다
SEA_STEER.jelly = (state, foe, dt) => {
  foe.moored = true;
  vfDrift(state, foe, Math.sin(state.t * 0.5 + foe.ph) * 12, Math.cos(state.t * 0.42 + foe.ph) * 9, dt, 0.3);
};

// ── 떼 부르기 ── shape: vee 쐐기 · line 가로줄 · snake 뱀 · ring 고리 · wall 두 줄
export function voySchool(state, { n = 9, shape = 'vee', x = 0, y = -VOYAGE.ahead, from = 0, speed = 96, look = 'fish', tough = 1, home = 46 } = {}) {
  const { cam } = state.voyage;
  const dirX = Math.sin(from); // from = 가는 방향(0 = 아래로, + = 오른쪽 아래로)
  const dirY = Math.cos(from);
  const out = [];
  for (let i = 0; i < n; i++) {
    let ox = 0;
    let oy = 0;
    const m = i - (n - 1) / 2;
    if (shape === 'vee') { ox = m * 25; oy = -Math.abs(m) * 21; }
    else if (shape === 'line') { ox = m * 27; oy = (i % 2) * -13; }
    else if (shape === 'snake') { oy = -i * 25; }
    else if (shape === 'ring') { const a = (i / n) * Math.PI * 2; ox = Math.cos(a) * 54; oy = Math.sin(a) * 42 - 50; }
    else { ox = (Math.floor(i / 2) - n / 4) * 30; oy = (i % 2) * -30; }
    const rx = ox * dirY + oy * dirX;
    const ry = -ox * dirX + oy * dirY;
    const fish = spawnEnemy(state, 'moth', cam.x + x + rx, cam.y + y + ry, {
      voy: 'school', look, scripted: true, veiled: true, airborne: true, vx0: dirX * speed, vy0: dirY * speed, dirX, dirY, home, born: state.t,
      sway: shape === 'snake' ? 46 : 9, beat: shape === 'snake' ? 2.4 : 3, ph: shape === 'snake' ? i * -0.42 : i * 0.7,
    });
    if (!fish) break;
    fish.hp *= tough;
    fish.maxHp *= tough;
    out.push(fish);
  }
  return out;
}

// 배 띄우기: 위에서 들어온다. side = 도는 쪽
export function voyShipIn(state, kind, x, { y = -VOYAGE.ahead, side = x < 0 ? 1 : -1, ...extra } = {}) {
  const { cam } = state.voyage;
  return voySpawn(state, kind, cam.x + x, cam.y + y, { side, veiled: true, airborne: true, ...extra });
}
