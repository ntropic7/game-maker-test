// v0.35 배의 몸(자리 셈만): 뱃머리 방향으로 길쭉한 몸끼리 닿았는지 본다. 원으로 재면 옆을 스쳐도 부딪치거나 앞이 닿아도 안 부딪쳤다.
// 화면은 비스듬히 내려다본 바다라 앞뒤 길이가 위아래로는 HULL_FLAT만큼 눌려 보인다(render/voyageMesh.js VM_FLAT). 판정도 보이는 대로 잰다.
// 이 파일은 수표와 셈 도구만 읽는다(enemies.js와 voyage.js가 함께 부른다).
import { VOYAGE_FOES, VOYAGE_SHIPS } from './voyageTable.js';
import { clamp } from './math.js';

export const HULL_FLAT = 0.8;

export const voyShip = state => VOYAGE_SHIPS[state.voyage.stage];

// 배의 앞뒤 등뼈(반폭만큼 안쪽)를 out = [ax, ay, bx, by, r]에 적는다. turn = 뱃머리 방향(0 = 북쪽, + = 동쪽)
function voySpine(out, x, y, turn, back, bow, half) {
  const sx = Math.sin(turn);
  const sy = -Math.cos(turn) * HULL_FLAT;
  const r = half * 0.92;
  const a = Math.max(0, back - r);
  const b = Math.max(0, bow - r);
  out[0] = x - sx * a;
  out[1] = y - sy * a;
  out[2] = x + sx * b;
  out[3] = y + sy * b;
  out[4] = r;
  return out;
}
const voyMineAt = [0, 0, 0, 0, 0];
const voyFoeAt = [0, 0, 0, 0, 0];

export function voyMySpine(state, out = voyMineAt) {
  const ship = voyShip(state);
  return voySpine(out, state.player.x, state.player.y, state.voyage.turn, ship.back, ship.bow, ship.half);
}
export function voyFoeSpine(foe, out = voyFoeAt) {
  const spec = VOYAGE_FOES[foe.kind];
  if (!spec || !spec.hull) {
    out[0] = out[2] = foe.x;
    out[1] = out[3] = foe.y;
    out[4] = foe.radius;
    return out;
  }
  const k = foe.size || 1;
  return voySpine(out, foe.x, foe.y, foe.turn || 0, spec.hull[0] * k, spec.hull[1] * k, spec.hull[2] * k);
}

function voyPointSpine(x, y, s) {
  const dx = s[2] - s[0];
  const dy = s[3] - s[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? clamp(((x - s[0]) * dx + (y - s[1]) * dy) / l2, 0, 1) : 0;
  return Math.hypot(x - s[0] - dx * t, y - s[1] - dy * t);
}
// 두 등뼈 사이의 거리(서로 가로지르면 0). 끝 네 점과 가운데만 재도 배 크기에서는 넉넉하다
function voySpineGap(a, b) {
  const d1x = a[2] - a[0];
  const d1y = a[3] - a[1];
  const d2x = b[2] - b[0];
  const d2y = b[3] - b[1];
  const cross = d1x * d2y - d1y * d2x;
  if (Math.abs(cross) > 1e-6) {
    const t = ((b[0] - a[0]) * d2y - (b[1] - a[1]) * d2x) / cross;
    const u = ((b[0] - a[0]) * d1y - (b[1] - a[1]) * d1x) / cross;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return 0;
  }
  return Math.min(voyPointSpine(a[0], a[1], b), voyPointSpine(a[2], a[3], b), voyPointSpine(b[0], b[1], a), voyPointSpine(b[2], b[3], a));
}

// 내 배와 적의 몸 사이 빈틈(0보다 작으면 닿았다)
export function voyGap(state, foe) {
  const mine = voyMySpine(state);
  const other = voyFoeSpine(foe);
  return voySpineGap(mine, other) - mine[4] - other[4];
}

// 점(내 포탄)에서 적의 몸까지
export function voyPointGap(foe, x, y) {
  const s = voyFoeSpine(foe);
  return voyPointSpine(x, y, s) - s[4];
}
// 배 위의 자리(s 우현 · f 앞)를 판의 자리로
export function voyDeck(out, x, y, turn, s, f) {
  const c = Math.cos(turn);
  const n = Math.sin(turn);
  out.x = x + s * c + f * n;
  out.y = y + (s * n - f * c) * HULL_FLAT;
  return out;
}

// 적 탄 · 위험한 원이 내 배에 닿았나. 그림보다 작게 본다: 뱃전을 스친 탄은 맞지 않는다
export function voyHurtBy(state, x, y, r = 0) {
  const ship = voyShip(state);
  const { player, voyage } = state;
  const dx = x - player.x;
  const dy = (y - player.y) / HULL_FLAT;
  const c = Math.cos(voyage.turn);
  const s = Math.sin(voyage.turn);
  const across = dx * c + dy * s;
  const along = dx * s - dy * c - (ship.bow - ship.back) / 2;
  const a = ship.half * 0.6 + r;
  const b = (ship.bow + ship.back) * 0.5 * 0.78 + r;
  return (across / a) ** 2 + (along / b) ** 2 < 1;
}

// 보스의 띠 · 부채꼴이 재는 배의 속: 앞 · 가운데 · 뒤의 원 셋. 돛과 뱃전 끝은 스쳐도 맞지 않는다
const voyCoreAt = [{ x: 0, y: 0, r: 0 }, { x: 0, y: 0, r: 0 }, { x: 0, y: 0, r: 0 }];
export function voyCore(state) {
  const ship = voyShip(state);
  const { player, voyage } = state;
  const r = ship.half * 0.5 + 2;
  voyDeck(voyCoreAt[0], player.x, player.y, voyage.turn, 0, ship.bow * 0.52);
  voyDeck(voyCoreAt[1], player.x, player.y, voyage.turn, 0, 0);
  voyDeck(voyCoreAt[2], player.x, player.y, voyage.turn, 0, -ship.back * 0.52);
  for (const spot of voyCoreAt) spot.r = r;
  return voyCoreAt;
}
