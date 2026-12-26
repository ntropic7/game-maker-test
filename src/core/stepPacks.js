// v0.32 단계마다 새로 나오는 몹이 언제 몇 마리 나오나(움직임은 stepMobs.js, 수치는 config STEP_PACKS). stepRules.updateStep이 매 틱 부른다.
// 2단계 메뚜기 떼 · 4단계 박쥐 떼 · 5단계는 메뚜기 떼 → 박쥐 떼 → 별벌레 차례. 3단계 별벌레는 떨어진 별을 먹은 벌레라 stepRules가 만든다.
// 막 사이 숨 고르기에는 나오지 않고, 보스가 있는 동안은 조금 줄여서 나온다.
// 상태: state.stepRun.pack = { next, n } · state.stepRun.lanes = [{ x, y, angle, w, len, from, go, until }](박쥐가 지나갈 길: from부터 보이고 go에 날아들어 until에 다 지나간다. 그림과 봇이 읽는다)
// 사건: hopperPack { x, y, n } · hopperJump(stepMobs) · batWarn { x, y, angle, w, dur } · batFly(stepMobs)
import { ENEMIES, STEP_PACKS } from './config.js';
import { clamp } from './math.js';
import { emit } from './run.js';
import { stepInfo } from './difficulty.js';
import { actBreakOn, beatsQuiet, nightNominal } from './director.js';
import { midbossAlive } from './midboss.js';
import { spawnEnemy } from './enemies.js';

const SP_TAU = Math.PI * 2;

export function updatePacks(state, run) {
  turnBats(state, run);
  if (run.lanes) run.lanes = run.lanes.filter(lane => state.t < lane.until);
  const kinds = STEP_PACKS.steps[stepInfo(state).id];
  if (!kinds || state.phase !== 'playing' || beatsQuiet(state)) return;
  const pack = run.pack ??= { next: STEP_PACKS.first, n: 0 };
  if (state.t < pack.next) return;
  if (actBreakOn(state)) { pack.next = state.t + 1; return; }
  const kind = kinds[pack.n % kinds.length];
  const spec = STEP_PACKS[kind];
  const gap = kinds.length > 1 ? STEP_PACKS.mixed : STEP_PACKS.every;
  pack.next = state.t + state.rng.range(gap[0], gap[1]);
  pack.n += 1;
  let alive = 0;
  for (const enemy of state.enemies) if (enemy.kind === kind && !enemy.dead) alive++;
  let count = packCount(spec.counts, nightNominal(state));
  const fight = Boolean(state.boss) || midbossAlive(state);
  if (fight) count = Math.max(1, Math.round(count * STEP_PACKS.bossScale));
  count = Math.min(count, spec.cap - alive);
  if (count <= 0) return;
  if (kind === 'hopper') spawnHoppers(state, run, count);
  else if (kind === 'bat') {
    const angle = state.rng.range(0, SP_TAU);
    const cross = !fight && nightNominal(state) >= spec.crossAt; // 보스가 있으면 한 줄만: 보스의 빨간 예고와 겹쳐 화면이 다 빨개졌다
    const n = cross ? Math.max(3, Math.round(count * spec.crossScale)) : count;
    spawnBats(state, run, n, angle, spec.warn);
    if (cross) spawnBats(state, run, n, angle + Math.PI / 2, spec.warn + spec.crossLag);
  }
  else for (let i = 0; i < count; i++) spawnStarbug(state, ...packSpot(state, state.rng.range(0, SP_TAU), 500));
}

function packCount(table, t) {
  let value = table[0][1];
  for (const [at, n] of table) if (t >= at) value = n;
  return value;
}

// 주인공에게서 r 떨어진 맵 안 자리: 처음 각이 맵 밖이면 돌려 가며 찾는다
function packSpot(state, angle, r) {
  const { player, world } = state;
  for (let i = 0; i < 12; i++) {
    const a = angle + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.55;
    const x = player.x + Math.cos(a) * r;
    const y = player.y + Math.sin(a) * r;
    if (x > 0 && x < world.width && y > 0 && y < world.height) return [x, y];
  }
  return [clamp(player.x + Math.cos(angle) * r, 0, world.width), clamp(player.y + Math.sin(angle) * r, 0, world.height)];
}

// 메뚜기 떼: 해바라기 씨처럼 둥글게 모여서 한 박자로 뛴다. 바람이 불면 바람이 불어오는 쪽에서 온다
function spawnHoppers(state, run, count) {
  const spec = ENEMIES.hopper;
  const wind = run.wind;
  const [x, y] = packSpot(state, wind ? Math.atan2(-wind.dy, -wind.dx) : state.rng.range(0, SP_TAU), STEP_PACKS.hopper.out);
  for (let i = 0; i < count; i++) {
    const r = spec.gap * 0.62 * Math.sqrt(i);
    const ox = Math.cos(i * 2.4) * r;
    const oy = Math.sin(i * 2.4) * r;
    spawnEnemy(state, 'hopper', x + ox, y + oy, { ox, oy, lag: i * 0.018, lead: i === 0 });
  }
  emit(state, 'hopperPack', { x, y, n: count });
}

// 박쥐 떼: 길(lane) 하나를 warn초 동안 보여 준 뒤 그 길로 날아든다
function spawnBats(state, run, count, angle, wait) {
  const spec = STEP_PACKS.bat;
  const flock = (run.flocks = (run.flocks || 0) + 1);
  const bats = [];
  for (let i = 0; i < count; i++) {
    const bat = spawnEnemy(state, 'bat', state.player.x, state.player.y, { flock, lead: i === 0, slotW: ((i % spec.cols) - (spec.cols - 1) / 2) * spec.gap + state.rng.range(-6, 6), slotL: -Math.floor(i / spec.cols) * spec.gap - state.rng.range(0, 14) });
    if (bat) bats.push(bat);
  }
  sendBats(state, run, bats, angle, wait);
}

function sendBats(state, run, bats, angle, wait) {
  const spec = STEP_PACKS.bat;
  const { player } = state;
  const lead = (wait + spec.out / ENEMIES.bat.speed) * spec.lead;
  const cx = player.x + player.vx * lead;
  const cy = player.y + player.vy * lead;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (const bat of bats) {
    const along = bat.slotL - spec.out;
    bat.x = cx + cos * along - sin * bat.slotW;
    bat.y = cy + sin * along + cos * bat.slotW;
    bat.angle = angle;
    bat.phase = 'wait';
    bat.t = 0;
    bat.wait = wait;
  }
  const w = spec.cols * spec.gap + ENEMIES.bat.radius;
  (run.lanes ||= []).push({ x: cx, y: cy, angle, w, len: spec.out * 2, from: state.t, go: state.t + wait, until: state.t + wait + (spec.out * 1.25) / ENEMIES.bat.speed });
  emit(state, 'batWarn', { x: cx, y: cy, angle, w, dur: wait });
}

// 한 번 지나간 떼는 다 모이면 돌아서서 다시 주인공 쪽 길로 온다. 정한 만큼 지나갔으면 떠난다(보상 없음)
function turnBats(state, run) {
  let waiting = null;
  for (const bat of state.enemies) {
    if (bat.kind !== 'bat' || bat.dead || bat.wait !== Infinity) continue;
    if ((bat.pass || 1) > ENEMIES.bat.passes) {
      bat.dead = true;
      bat.dissolved = true;
      continue;
    }
    (waiting ||= new Map()).set(bat.flock, [...(waiting?.get(bat.flock) || []), bat]);
  }
  if (!waiting || actBreakOn(state)) return;
  for (const [flock, bats] of waiting) {
    if (state.enemies.some(bat => bat.kind === 'bat' && !bat.dead && bat.flock === flock && bat.phase === 'fly')) continue;
    const angle = Math.atan2(state.player.y - bats[0].y, state.player.x - bats[0].x);
    sendBats(state, run, bats, angle, STEP_PACKS.bat.warnAgain);
  }
}

// 별벌레 하나(3단계는 별을 먹은 자리에서, 5단계는 화면 밖에서 걸어온다)
export function spawnStarbug(state, x, y) {
  return spawnEnemy(state, 'starbug', x, y);
}
