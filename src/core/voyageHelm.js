// v0.35 배 몰기와 바다 창: 화면(창)이 북쪽으로 흐르고, 엄지는 그 안에서 배를 민다. 손을 떼면 배는 화면의 그 자리에 머문다.
// player.updatePlayer가 부른다. 그래서 이 파일은 player.js를 읽지 않는다(들이받기 · 하트 · 사람은 voyage.js).
// state.voyage = {
//   cam {x, y}, vy(창이 이 틱에 가는 빠르기, 음수 = 북쪽), pace(0 = 보스 앞에서 멈춤), flow(그림: 물이 흘러온 거리),
//   stage(배 단계), turn(뱃머리, 0 = 북쪽), lunge{ id, until, fx, fy } | null, safeUntil, galeUntil, …  나머지는 voyage.js }
import { VOYAGE } from './voyageTable.js';
import { gearMult } from './items.js';
import { voyShip } from './voyageHull.js';
import { clamp, damp, wrapAngle } from './math.js';

export function voyageOn(state) {
  return Boolean(state.voyage);
}

// 창 가운데에서 배가 갈 수 있는 끝(세계 좌표)
function voyRoom(state) {
  const { cam } = state.voyage;
  const { room } = VOYAGE;
  return { left: Math.max(34, cam.x - room.side), right: Math.min(VOYAGE.width - 34, cam.x + room.side), top: cam.y - room.up, bottom: cam.y + room.down };
}

export function voyageMove(state, dt, input) {
  const voyage = state.voyage;
  const player = state.player;
  const ship = voyShip(state);
  const { steer, ram } = VOYAGE;
  // 창이 먼저 간다: 멈췄다 갈 때도 부드럽게
  const want = -VOYAGE.scroll * voyage.pace * (state.phase === 'dawn' ? 0.6 : 1);
  voyage.vy = damp(voyage.vy, want, 1.6, dt);
  voyage.cam.y += voyage.vy * dt;
  voyage.flow += (VOYAGE.scroll + voyage.vy) * voyage.stream * dt; // 창이 멈춘 동안에도(보스) 물은 같은 빠르기로 흐른다
  voyage.trip += -voyage.vy * dt;

  const magnitude = Math.min(1, Math.hypot(input.x, input.y));
  const ux = magnitude > 0 ? input.x / Math.max(1e-6, Math.hypot(input.x, input.y)) : 0;
  const uy = magnitude > 0 ? input.y / Math.max(1e-6, Math.hypot(input.x, input.y)) : 0;
  voyage.stick = magnitude;
  voyage.stickX = ux;
  voyage.stickY = uy;
  const lunge = voyage.lunge;
  if (lunge) {
    // 충파: 겨눈 배로 내닫는다. 방향은 매 틱 다시 겨눈다(그 배도 흘러가고 있다)
    player.vx = damp(player.vx, lunge.fx * ram.speed, 26, dt);
    player.vy = damp(player.vy, lunge.fy * ram.speed, 26, dt);
  } else {
    const gale = voyage.galeUntil > state.t ? ram.galeSpeed : 1;
    const k = ship.speed * gearMult(state, 'speed') * gale * (voyage.slowUntil > state.t ? voyage.slow : 1) * voyage.sails;
    const sharp = magnitude > 0 ? steer.sharp : steer.sharp * 0.8;
    player.vx = damp(player.vx, ux * magnitude * steer.side * k, sharp, dt);
    player.vy = damp(player.vy, uy * magnitude * (uy < 0 ? steer.up : steer.down) * k, sharp, dt);
  }
  player.x += (player.vx + voyage.pushX + voyage.driftX) * dt;
  player.y += (player.vy + voyage.vy + voyage.pushY + voyage.driftY) * dt;
  const back = Math.exp(-4.2 * dt);
  voyage.pushX *= back;
  voyage.pushY *= back;
  const room = voyRoom(state);
  player.x = clamp(player.x, room.left, room.right);
  player.y = clamp(player.y, room.top, room.bottom);
  // 창은 좌우로만 배를 따라간다(바다가 화면보다 넓다). 갈림길에서는 양쪽 물길이 함께 보이게 바위섬에 맞춘다
  const half = VOYAGE.view.w;
  const { route } = voyage;
  const mid = route && route.fork ? route.fork.x : player.x;
  voyage.cam.x = damp(voyage.cam.x, clamp(mid, half, VOYAGE.width - half), route && route.fork ? 1.9 : 3.4, dt);

  // 뱃머리: 늘 북쪽을 보고 가는 배라 좌우로 기울 뿐 뒤로는 돌지 않는다
  const ahead = lunge ? Math.max(120, -player.vy) : 175 - Math.min(0, player.vy) * 0.35 - Math.max(0, player.vy) * 0.2;
  const aim = clamp(Math.atan2(player.vx, ahead), -steer.turn, steer.turn);
  voyage.turn += clamp(wrapAngle(aim - voyage.turn), -1, 1) * Math.min(1, (lunge ? 16 : steer.turnRate) * dt);
  voyage.lean = damp(voyage.lean, clamp(player.vx / steer.side, -1, 1), 6, dt);

  player.moving = false; // 갑판에 서 있다(걷는 자세를 쓰지 않는다)
  if (Math.abs(player.vx) > 24) player.facing = player.vx > 0 ? 1 : -1;
  player.inv = Math.max(0, player.inv - dt);
  player.hurt = Math.max(0, player.hurt - dt);
}
