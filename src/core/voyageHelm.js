// v0.38 배 몰기(갯마을). player.updatePlayer가 부른다. 그래서 이 파일은 player.js를 읽지 않는다.
// 배는 엄지가 미는 쪽으로, 미는 만큼만 간다. 바람 · 물살 · 부딪침 · 자동으로 내닫는 것은 하나도 없다
// (오너 테스트 #14 "배가 제멋대로 움직여 … 알아서 박으러가서 조정이 안되는데?"). 거북과 바위에는 막혀 미끄러질 뿐이고, 떠내려오던 바위가 배에 닿으면 바위가 비켜 간다.
// 좌표는 거북과 함께 가므로(voyageTable.js VOYAGE) 엄지를 떼면 배는 화면의 그 자리에 선다.
import { VOYAGE, VOYAGE_BOSS } from './voyageTable.js';
import { gearMult } from './items.js';
import { shellPush } from './voyageHull.js';
import { clamp, damp, wrapAngle } from './math.js';

export const boatSpeed = state => VOYAGE.boat.speed * gearMult(state, 'speed') * state.voyage.sails;

// 새벽: 판은 끝났고 엄지는 쉰다. 배가 등대 앞자리로 와서 선다(거북은 비켜 돈다)
export function voyDock(state, dt) {
  const { voyage, player } = state;
  const { home, berth, boat } = VOYAGE;
  const x = home.x + berth.x;
  const y = home.y + berth.y;
  const above = player.y < home.y + 60;
  const tx = above ? home.x + (player.x < home.x ? -140 : 140) : x; // 위쪽에 있었으면 옆으로 돌아 내려온다
  const ty = above ? home.y + 90 : y;
  player.vx = player.vy = 0;
  player.x = damp(player.x, tx, 3.4, dt);
  player.y = damp(player.y, ty, 3.4, dt);
  shellPush(player, boat.r);
  voyage.turn = wrapAngle(voyage.turn + wrapAngle(berth.turn - voyage.turn) * Math.min(1, dt * 2.6));
  voyage.lean = damp(voyage.lean, 0, 3, dt);
  voyage.stick = 0;
  voyage.goX = voyage.goY = 0;
  player.facing = 1;
}

export function voyageMove(state, dt, input) {
  const { voyage, player } = state;
  const { boat, room, home, cam } = VOYAGE;
  const size = Math.hypot(input.x, input.y);
  const push = Math.min(1, size);
  const ux = size > 1e-6 ? input.x / size : 0;
  const uy = size > 1e-6 ? input.y / size : 0;
  const speed = boatSpeed(state) * push;
  voyage.stick = push;
  const sharp = push > 0 ? (player.vx * ux + player.vy * uy < 0 ? boat.sharp * 1.4 : boat.sharp) : boat.stop;
  player.vx = damp(player.vx, ux * speed, sharp, dt);
  player.vy = damp(player.vy, uy * speed, sharp, dt);
  const fromX = player.x;
  const fromY = player.y;
  player.x = clamp(player.x + player.vx * dt, home.x - room.side, home.x + room.side);
  player.y = clamp(player.y + player.vy * dt, home.y - room.up, home.y + room.down);
  // 막힌 곳: 바위는 둥글게, 거북은 등딱지 모양대로 비켜 미끄러진다.
  // 배가 물러나는 것은 엄지로 다가간 만큼뿐이다. 바위가 떠내려와 닿은 몫은 바위가 옆으로 비킨다(서 있는 배는 밀리지 않는다)
  for (const rock of voyage.rocks) {
    if (rock.soft || rock.gone) continue;
    const dx = player.x - rock.x;
    const dy = player.y - rock.y;
    const near = rock.r + boat.r * 0.8;
    const d = Math.hypot(dx, dy);
    if (d >= near) continue;
    const nx = d > 1e-6 ? dx / d : 1;
    const ny = d > 1e-6 ? dy / d : 0;
    const back = Math.min(near - d, Math.max(0, (fromX - player.x) * nx + (fromY - player.y) * ny));
    const rest = near - d - back;
    player.x += nx * back;
    player.y += ny * back;
    rock.x -= nx * rest + (rock.x < player.x ? 1 : -1) * rest * 0.8;
    rock.y -= ny * rest;
  }
  shellPush(player, boat.r);
  if (dt > 0) { // 막혔으면 막힌 만큼 느려진다(뱃머리와 물살 그림이 실제로 간 쪽을 본다)
    voyage.goX = (player.x - fromX) / dt;
    voyage.goY = (player.y - fromY) / dt;
  }

  // 뱃머리: 배가 물을 가르는 쪽. 서 있으면 바다가 흘러오는 쪽(북쪽)을 본다
  const wx = voyage.goX - voyage.flowX * 0.55;
  const wy = voyage.goY - voyage.flowY * 0.55;
  const aim = Math.atan2(wx, -wy);
  voyage.turn = wrapAngle(voyage.turn + clamp(wrapAngle(aim - voyage.turn), -1, 1) * Math.min(1, boat.turn * dt));
  voyage.lean = damp(voyage.lean, clamp(wrapAngle(aim - voyage.turn) * 1.4, -1, 1), 6, dt);
  if (Math.abs(player.vx) > 24) player.facing = player.vx > 0 ? 1 : -1;

  // 창: 등대와 배 사이. 등대가 언제나 화면 안에 있다
  const tx = home.x + (player.x - home.x) * cam.x;
  const ty = Math.max(player.y - cam.low, home.y - 40 + (player.y - home.y) * (voyage.boss ? cam.bossY : cam.y) + (voyage.boss ? VOYAGE_BOSS[voyage.boss.kind].cam ?? cam.boss : 0));
  voyage.cam.x = damp(voyage.cam.x, tx, cam.rate, dt);
  voyage.cam.y = damp(voyage.cam.y, ty, voyage.boss ? 2.4 : cam.rate, dt);

  player.moving = false; // 배에 타고 있다(걷는 자세를 쓰지 않는다)
  player.inv = Math.max(0, player.inv - dt);
  player.hurt = Math.max(0, player.hurt - dt);
}
