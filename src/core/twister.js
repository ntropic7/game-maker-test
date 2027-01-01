// v0.39 회오리바람: 과수원 2단계(폭풍우 치는 밤)의 위험. 바람은 내 몸을 밀지 않는다 — 나를 움직이는 것은 엄지뿐이다(오너 테스트 #14).
// 돌풍이 일 때마다 회오리 몇이 바람을 타고 화면을 가로지른다. 붉은 길이 먼저 보이고(돌풍의 예고와 같은 동안), 밑동에 닿으면 하트를 잃는다.
// 나방은 빨려 들어 함께 돌다가 끝에서 사방으로 흩어진다: 떼가 한데 모이므로 피하면서 쓸어 버릴 기회이기도 하다.
// 상태: stepRun.twisters[{ id, ox, oy, dx, dy, s, len, ph, x, y, go, on }]. 길의 한 점 = twisterAt(tw, s)(그림 · 봇도 같은 것을 쓴다)
// 사건: twisterAim { x, y, n, dur } · twisterGo { x, y, n }
import { PLAYER, STEP_TWISTER } from './config.js';
import { emit, newId } from './run.js';
import { hurtPlayer } from './player.js';

// 길은 곧지 않고 물결친다: 바람 쪽으로 s만큼 가는 동안 옆으로 sway만큼 오간다
export function twisterAt(tw, s, out = {}) {
  const side = Math.sin((s / STEP_TWISTER.wave) * Math.PI * 2 + tw.ph) * STEP_TWISTER.sway;
  out.x = tw.ox + tw.dx * s - tw.dy * side;
  out.y = tw.oy + tw.dy * s + tw.dx * side;
  return out;
}

export function callTwisters(state, run, dx, dy, warn) {
  const spec = STEP_TWISTER;
  const { player, rng } = state;
  const boss = Boolean(state.boss) || Boolean(state.director.midboss && !state.director.midboss.dead);
  const n = boss ? spec.bossCount : spec.count[Math.min(spec.count.length, state.act || 1) - 1];
  const out = Math.abs(dx) * spec.out[0] + Math.abs(dy) * spec.out[1];
  const cx = player.x + player.vx * warn * 0.45;
  const cy = player.y + player.vy * warn * 0.45;
  const first = rng.sign();
  let gap = 0;
  for (let i = 0; i < n; i++) {
    // 하나는 내 쪽으로, 나머지는 양옆으로 번갈아
    if (i % 2 === 1) gap += rng.range(...spec.apart);
    const off = i === 0 ? rng.range(-18, 18) : gap * (i % 2 ? first : -first);
    const tw = { id: newId(state), ox: cx - dx * out - dy * off, oy: cy - dy * out + dx * off, dx, dy, s: 0, len: out * 2 + 120, ph: rng.range(0, Math.PI * 2), x: 0, y: 0, go: state.t + warn + i * 0.22, on: false };
    twisterAt(tw, 0, tw);
    (run.twisters ||= []).push(tw);
  }
  emit(state, 'twisterAim', { x: cx, y: cy, n, dur: warn });
}

function twLet(enemy, state) {
  enemy.twist = 0;
  enemy.streamUntil = state.t + 0.4;
  enemy.streamVx = Math.cos(enemy.twA) * STEP_TWISTER.fling;
  enemy.streamVy = Math.sin(enemy.twA) * STEP_TWISTER.fling;
}

export function updateTwisters(state, run, dt) {
  const list = run.twisters;
  if (!list || !list.length) return;
  const spec = STEP_TWISTER;
  const { player } = state;
  for (let i = list.length - 1; i >= 0; i--) {
    const tw = list[i];
    if (state.t < tw.go) continue;
    if (!tw.on) {
      tw.on = true;
      if (!list.some(other => other !== tw && other.on)) emit(state, 'twisterGo', { x: tw.x, y: tw.y, n: list.length });
    }
    tw.s += spec.speed * dt;
    twisterAt(tw, tw.s, tw);
    const gone = tw.s >= tw.len;
    let held = 0;
    for (const enemy of state.enemies) {
      if (enemy.dead || enemy.kind !== 'moth' || enemy.elite || enemy.practice || enemy.flare) continue;
      if (enemy.twist) {
        if (enemy.twist !== tw.id) continue;
        if (gone) { twLet(enemy, state); continue; }
      } else {
        if (gone || held >= spec.hold || enemy.streamUntil > state.t) continue;
        const ex = enemy.x - tw.x;
        const ey = (enemy.y - tw.y) / spec.flat;
        const d = Math.hypot(ex, ey);
        if (d > spec.reach) continue;
        enemy.twist = tw.id;
        enemy.twR = d;
        enemy.twA = Math.atan2(ey, ex);
        enemy.path = null;
      }
      held += 1;
      enemy.twR += (spec.ring + (enemy.id % 4) * 9 - enemy.twR) * Math.min(1, dt * 2.6);
      enemy.twA += spec.spin * dt;
      enemy.x = tw.x + Math.cos(enemy.twA) * enemy.twR;
      enemy.y = tw.y + Math.sin(enemy.twA) * enemy.twR * spec.flat;
      enemy.facing = Math.sin(enemy.twA) > 0 ? -1 : 1;
    }
    if (gone) { list.splice(i, 1); continue; }
    if ((player.x - tw.x) ** 2 + (player.y - tw.y) ** 2 < (spec.r + PLAYER.hurtRadius) ** 2) hurtPlayer(state, 'twister');
  }
}
