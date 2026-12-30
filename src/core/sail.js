// v0.34 배를 모는 갯마을(수치 config SAIL). 설계 docs/design/afterlight-v034-boat-village.md §2
//   물에 들어서면 조각배에 오르고, 뭍이나 갯벌에 닿으면 내려 걷는다. 단추는 없다: 엄지가 가리키는 쪽으로 간다.
//   배는 미끄러진다. 빠르게 몰면 뱃머리로 벌레를 들이받는다(sailRam.js). 줄에 선 사람은 모두 배에 앉는다: 여섯이 넘으면 배가 뒤에 하나 더 달린다.
//   등대 섬 물가에 배를 대면 탄 사람이 등대로 뛰어내린다(homeEdge). 배에 탄 동안은 꼬리를 물려도 물살에도 사람을 놓치지 않는다.
// 상태: state.sail = { on, at(오르내린 때), dir(-1 | 1), v(빠르기), surf(물마루를 탄 몫), combo · comboAt(이어서 들이받아 잡은 수 · 마지막으로 잡은 때), moor: { x, y, dir } | null(세워 둔 배), from: { x, y } | null(배가 미끄러져 온 자리), hailAt }
//   배가 없는 밤에는 state.sail이 없다. 사람: villager.aboard(앉았다) · hopK(배로 뛰는 중 0~1) · hopT(뛰기 시작한 뒤 초. 없으면 이제 뛴다)
// player.js · line.js · enemies.js · lighthouse.js가 부르므로 이 파일은 그 넷을 import하지 않는다(순환 금지)
import { GIFTS, SAIL } from './config.js';
import { clamp, damp } from './math.js';
import { emit } from './run.js';
import { gearMult } from './items.js';
import { SHORE_ISLES } from './shoreMap.js';
import { isleEdge, tideHeight, wetAt } from './tideField.js';
import { webSlowAt } from './webs.js';

// 여섯 자리(발밑, 배 가운데가 0,0). 뱃머리 쪽은 주인공 자리로 비운다
export const SAIL_SEATS = Object.freeze([[-41, -21], [-20, -20], [1, -20], [-50, -11], [-29, -9], [-8, -8]].map(Object.freeze));
export const SAIL_HERO = Object.freeze([37, -19]);
const SAIL_AGROUND = 0.05; // 물 높이에서 이만큼 얕아지면 뱃머리가 닿는다
const SAIL_LAND = 0.12; // 메뚜기가 내려앉는 순간으로 치는 시간(초)
const SAIL_NEAR = 420; // 이보다 가까이 세워 둔 배는 발밑으로 미끄러져 온다
const sailEase = k => k * k * (3 - 2 * k);

// 판은 배에 탄 채로 시작한다
export function setupSail(state) {
  if (!state.tide) return;
  state.sail = { on: true, at: -1, dir: 1, v: 0, surf: 0, combo: 0, comboAt: 0, moor: null, from: null, hailAt: 0 };
  state.player.vx = 70;
  state.player.vy = -60;
}

export const atSea = state => Boolean(state.sail && state.sail.on);
// 이보다 빠르면 작은 벌레를 들이받아 잡는다
export const ramSpeed = state => SAIL.ram * SAIL.steps[(state.step || 1) - 1];

function climbAboard(state, sail, player) {
  sail.on = true;
  sail.at = state.t;
  sail.from = sail.moor && Math.hypot(sail.moor.x - player.x, sail.moor.y - player.y) < SAIL_NEAR ? { x: sail.moor.x, y: sail.moor.y } : null;
  sail.moor = null;
  for (const villager of state.line) villager.hopT = undefined;
  emit(state, 'boatHop', { x: player.x, y: player.y });
}
function stepAshore(state, sail, player) {
  sail.on = false;
  sail.at = state.t;
  const v = Math.hypot(player.vx, player.vy) || 1;
  sail.moor = { x: player.x - (player.vx / v) * 26, y: player.y - (player.vy / v) * 20, dir: sail.dir };
  player.vx *= 0.45;
  player.vy *= 0.45;
  state.trail = [{ x: player.x, y: player.y }];
  for (const villager of state.line) {
    villager.hopT = undefined;
    villager.aboard = false;
    villager.joining = true;
  }
  emit(state, 'boatHop', { x: player.x, y: player.y });
}

// 배를 모는 한 틱. 배 위면 true(걷기 셈을 건너뛴다)
export function sailMove(state, dt, input) {
  const { sail, player, tide } = state;
  if (!sail || !tide) return false;
  if (!sail.on) {
    if (!wetAt(state, player.x, player.y) || state.phase !== 'playing') return false;
    climbAboard(state, sail, player);
  } else if (tideHeight(player.x, player.y) > tide.level - SAIL_AGROUND) {
    stepAshore(state, sail, player);
    return false;
  }
  const mag = Math.min(1, Math.hypot(input.x, input.y));
  sail.surf = Math.max(0, sail.surf - dt * 120);
  const song = state.cards.gifts.song ? GIFTS.song.sail : 1; // 너울의 뱃노래
  const top = (SAIL.speed * song * gearMult(state, 'speed') + sail.surf) * webSlowAt(state, player.x, player.y); // 물에 뜬 먹물에 들어서면 느려진다
  // 바람 부는 밤: 돌풍이 배를 민다. 바람을 등지면 더 빠르고 맞받으면 느리다
  const wind = state.stepRun && state.stepRun.wind;
  const gust = wind && wind.on ? wind.k * SAIL.gust : 0;
  const turning = player.vx * input.x + player.vy * input.y < 0;
  const k = mag > 0.05 ? (turning ? SAIL.turn : SAIL.pull) : SAIL.glide;
  player.vx = damp(player.vx, input.x * top + (gust ? wind.dx * gust : 0), k, dt);
  player.vy = damp(player.vy, input.y * top + (gust ? wind.dy * gust : 0), k, dt);
  const x = player.x + player.vx * dt;
  const y = player.y + player.vy * dt;
  player.x = clamp(x, 40, state.world.width - 40);
  player.y = clamp(y, 60, state.world.height - 30);
  if (player.x !== x) player.vx *= -0.3;
  if (player.y !== y) player.vy *= -0.3;
  sail.v = Math.hypot(player.vx, player.vy);
  if (Math.abs(player.vx) > 24) sail.dir = player.vx > 0 ? 1 : -1;
  player.moving = sail.v > 12;
  player.facing = sail.dir;
  player.inv = Math.max(0, player.inv - dt);
  player.hurt = Math.max(0, player.hurt - dt);
  return true;
}

// 배와 뒤에 달린 배의 자리: 뱃길을 거슬러 tow 간격으로 따라온다
export function sailHulls(state) {
  const { sail, player, trail, line } = state;
  const hulls = [{ x: player.x, y: player.y, dir: sail.dir }];
  const need = Math.ceil(line.length / SAIL.seats) - 1;
  let index = trail.length - 1;
  let px = player.x;
  let py = player.y;
  let walked = 0;
  for (let n = 1; n <= need; n++) {
    const want = SAIL.tow * n;
    while (index >= 0 && walked < want) {
      walked += Math.hypot(trail[index].x - px, trail[index].y - py);
      px = trail[index].x;
      py = trail[index].y;
      index -= 1;
    }
    const last = hulls[n - 1];
    // 길이 모자라면(막 떠난 때) 앞 배 뒤에 붙는다
    if (walked < want * 0.6) { px = last.x - last.dir * SAIL.tow * 0.9; py = last.y + 16; }
    hulls.push({ x: px, y: py, dir: Math.abs(last.x - px) > 8 ? (last.x > px ? 1 : -1) : last.dir });
  }
  return hulls;
}

// 줄에 선 사람을 배에 앉힌다. 막 탄 사람은 서 있던 자리에서 뛰어온다(멀수록 오래).
// 뛰는 시간은 판의 시계(state.t)가 아니라 dt로 센다: 새벽이 오면 판의 시계가 멈춰 뛰던 사람이 공중에 매달렸다
export function seatLine(state, dt) {
  const { line } = state;
  const hulls = sailHulls(state);
  line.forEach((villager, i) => {
    const hull = hulls[Math.floor(i / SAIL.seats)];
    const [sx, sy] = SAIL_SEATS[i % SAIL.seats];
    const x = hull.x + sx * hull.dir;
    const y = hull.y + sy;
    if (villager.hopT === undefined || villager.joining) {
      villager.hopT = 0;
      villager.joining = false;
      villager.seatX = villager.x;
      villager.seatY = villager.y;
      villager.hopFor = 0.36 + Math.min(0.5, Math.hypot(x - villager.x, y - villager.y) / 420);
    } else villager.hopT += dt;
    const k = clamp(villager.hopT / villager.hopFor, 0, 1);
    const e = sailEase(k);
    villager.x = villager.seatX + (x - villager.seatX) * e;
    villager.y = villager.seatY + (y - villager.seatY) * e;
    villager.hopK = k;
    villager.aboard = k >= 1;
    villager.moving = false;
    villager.facing = (i % 2 === 0) !== (hull.dir < 0) ? 1 : -1;
  });
}

// 이 적은 지금 닿아도 아프지 않은가: 빠른 배는 작은 벌레를 튕겨 낸다. 빨갛게 예고하고 오는 것은 배가 빨라도 아프다
// (갯가재 돌진 · 짱뚱어 덮치기 · 길을 보이고 날아드는 박쥐 · 빨간 원으로 막 내려앉은 메뚜기, 그리고 보스): 빨간 자리는 언제나 피해야 할 자리다
export function sailSafe(state, enemy) {
  if (!atSea(state) || state.sail.v <= ramSpeed(state) * 0.8 || enemy.midboss) return false;
  if (enemy.kind === 'bat' || enemy.phase === 'charge' || enemy.state === 'dash') return false;
  return !(enemy.kind === 'hopper' && enemy.phase === 'sit' && enemy.t < SAIL_LAND);
}

// 등대 앞까지 남은 거리(0보다 작으면 다 왔다). 배에 타고 있으면 등대 섬 물가도 등대 앞이다: 배를 대면 탄 사람이 뛰어내린다
export function homeEdge(state) {
  const { player, lighthouse } = state;
  const edge = Math.hypot(player.x - lighthouse.x, player.y - lighthouse.y) - lighthouse.radius;
  return atSea(state) ? Math.min(edge, isleEdge(SHORE_ISLES[0], player.x, player.y) - SAIL.dock) : edge;
}
