// v0.34 배를 모는 봇(갯마을의 밀물, bot.js가 부른다). 걸을 때와 가는 곳도 피하는 법도 다르다:
// 물에 뜬 사람은 스쳐 건지고, 섬 사람은 물가에 배를 대 태우고, 작은 떼는 빠르게 뚫고 지나가며 들이받는다. 해파리와 보스는 돌아간다.
// 봇 결과는 완주 가능성과 균형의 근거일 뿐 재미의 증거가 아니다.
import { SAIL } from './config.js';
import { dist2 } from './math.js';
import { lineMax } from './run.js';
import { landEdge, tideHeight } from './tideField.js';
import { ramSpeed } from './sail.js';

const BSA_CALL = SAIL.call - 24; // 섬 사람을 부를 때 이만큼 안에 배를 댄다
const BSA_DIRS = Array.from({ length: 16 }, (_, i) => ({ x: Math.cos((i / 16) * Math.PI * 2), y: Math.sin((i / 16) * Math.PI * 2) }));
const BSA_STEP = 0.1;
const bsaDry = (state, x, y) => tideHeight(x, y) > state.tide.level - 0.05;

// 섬 사람을 태우려고 배를 댈 물가 한 점(없으면 null: 내려서 걸어간다). 사람은 움직이지 않으므로 기억해 둔다
function bsaShore(state, memory, villager) {
  const spots = memory.shores ||= new Map();
  const old = spots.get(villager.id);
  if (old && old.x0 === villager.x && old.y0 === villager.y) return old.spot;
  let spot = null;
  let best = Infinity;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (let r = 30; r <= BSA_CALL; r += 15) {
      const x = villager.x + Math.cos(a) * r;
      const y = villager.y + Math.sin(a) * r;
      const edge = landEdge(x, y);
      if (edge < 32 || edge > SAIL.beside - 6) continue;
      const d = r + 0.4 * Math.hypot(x - state.player.x, y - state.player.y);
      if (d < best) { best = d; spot = { x, y }; }
      break;
    }
  }
  spots.set(villager.id, { x0: villager.x, y0: villager.y, spot });
  return spot;
}

// 어디로 몰까: { x, y, kind, land(뭍에 올라도 되는 목표) }
export function sailGoal(state, memory, home) {
  const { player, lighthouse, tide, event } = state;
  if (home) return { x: lighthouse.x, y: lighthouse.y, kind: 'home', land: true };
  const full = state.line.length >= lineMax(state);
  // 등대로 헤엄쳐 오는 습격은 뭍에 오르기 전에 받는다. 다 올라왔으면 내려서 지킨다
  if (state.raid && state.raid.stage === 'on') {
    let near = null;
    let best = Infinity;
    for (const enemy of state.enemies) {
      if (enemy.dead || !enemy.raid) continue;
      const d = dist2(enemy.x, enemy.y, player.x, player.y) + (bsaDry(state, enemy.x, enemy.y) ? 1e6 : 0);
      if (d < best) { best = d; near = enemy; }
    }
    if (near) return best >= 1e6 ? { x: lighthouse.x, y: lighthouse.y, kind: 'guard', land: true } : bsaThrough(player, near, 'ram');
  }
  // 떠내려온 배 옆에 붙는다
  const ferry = event && event.id === 'boat' && event.stage === 'active' && event.boat;
  if (ferry && ferry.riders.length && !full) return { x: ferry.x, y: ferry.y, kind: 'ferry', keep: 96 };
  let goal = null;
  let best = Infinity;
  if (!full) for (const villager of state.lost) {
    if ((villager.status === 'hiding' && !villager.canRejoin) || villager.status === 'homing' || villager.carried || villager.caged) continue;
    const at = villager.wet || bsaDry(state, villager.x, villager.y) === false ? villager : bsaShore(state, memory, villager) || villager;
    let d = Math.hypot(at.x - player.x, at.y - player.y);
    if (villager.status === 'dropped') d *= 0.5;
    if (d > best + 240) continue;
    let mates = 0;
    for (const other of state.lost) if (other !== villager && Math.abs(other.x - villager.x) < 110 && Math.abs(other.y - villager.y) < 110) mates++;
    d -= Math.min(4, mates) * 42;
    if (d < best) { best = d; goal = { x: at.x, y: at.y, kind: 'people', land: at === villager && !villager.wet }; }
  }
  for (const jar of tide.jars) {
    const d = Math.hypot(jar.x - player.x, jar.y - player.y) + 60;
    if (d < best) { best = d; goal = { x: jar.x, y: jar.y, kind: 'jar' }; }
  }
  // 가까운 떼는 들이받고 간다
  for (const school of state.schools || []) {
    if (school.left < 4) continue;
    const d = Math.hypot(school.x - player.x, school.y - player.y);
    if (d < 330 && d < best + 40) { best = d - 40; goal = bsaThrough(player, school, 'ram'); }
  }
  if (goal) return goal;
  memory.patrol = (memory.patrol || 0) + 0.006;
  return { x: lighthouse.x + Math.cos(memory.patrol) * 430, y: lighthouse.y + Math.sin(memory.patrol) * 390, kind: 'patrol' };
}
// 뚫고 지나갈 목표: 그 너머를 겨눈다
function bsaThrough(player, at, kind) {
  const d = Math.hypot(at.x - player.x, at.y - player.y) || 1;
  return { x: at.x + ((at.x - player.x) / d) * 130, y: at.y + ((at.y - player.y) / d) * 130, kind };
}

// 목표 쪽으로 가되, 1초 안에 뭍 · 해파리 · 보스 · 예고 자리에 닿지 않는 쪽. 배의 미끄러짐을 셈에 넣는다
export function sailSteer(state, goal) {
  const { player, sail } = state;
  const { boss } = state;
  const top = SAIL.speed + sail.surf;
  const ram = ramSpeed(state);
  let best = -Infinity;
  let pick = { x: 0, y: 0 };
  const d0 = Math.hypot(goal.x - player.x, goal.y - player.y) || 1;
  const straight = { x: (goal.x - player.x) / d0, y: (goal.y - player.y) / d0 };
  for (const dir of [straight, ...BSA_DIRS]) {
    let { x, y, vx, vy } = player;
    let cost = 0;
    const met = new Set();
    for (let i = 1; i <= 10; i++) {
      const t = i * BSA_STEP;
      const k = 1 - Math.exp(-SAIL.pull * BSA_STEP);
      vx += (dir.x * top - vx) * k;
      vy += (dir.y * top - vy) * k;
      x += vx * BSA_STEP;
      y += vy * BSA_STEP;
      const soon = 1.3 - t;
      if (x < 60 || y < 80 || x > state.world.width - 60 || y > state.world.height - 50) cost += 0.3;
      if (bsaDry(state, x, y) && !(goal.land && Math.hypot(goal.x - x, goal.y - y) < 330)) { cost += 1.5 * soon; break; }
      const fast = Math.hypot(vx, vy) > ram;
      for (const enemy of state.enemies) {
        if (enemy.dead || met.has(enemy) || enemy.kind === 'owl' || (enemy.airborne && enemy.phase !== 'blinkAim')) continue;
        const jelly = enemy.look === 'jelly';
        const bad = jelly || enemy.midboss || (enemy.elite && !fast);
        if (!bad && fast) continue;
        const reach = (jelly ? (enemy.phase === 'blinkAim' || enemy.phase === 'fuse' ? enemy.ringR + 16 : 62) : bad ? 78 : 26) + enemy.radius;
        const ex = enemy.phase === 'blinkAim' ? enemy.tx : enemy.x;
        const ey = enemy.phase === 'blinkAim' ? enemy.ty : enemy.y;
        if ((x - ex) ** 2 + (y - ey) ** 2 > reach * reach) continue;
        met.add(enemy);
        cost += (jelly ? 1.7 : enemy.midboss ? 3 : enemy.elite ? 1.6 : 0.5) * soon;
      }
      if (boss && boss.state !== 'dead' && (x - boss.x) ** 2 + (y - boss.y) ** 2 < (boss.radius + 90) ** 2) cost += 1.2 * soon;
      for (const hazard of state.hazards) if (!hazard.resolved && Math.abs(hazard.dur - hazard.t - t) < 0.16 && (x - hazard.x) ** 2 + (y - hazard.y) ** 2 < (hazard.r + 18) ** 2) cost += 2.6 * soon;
      for (const shot of state.enemyShots || []) if ((x - shot.x - shot.vx * t) ** 2 + (y - shot.y - shot.vy * t) ** 2 < 24 * 24) cost += 1.4 * soon;
    }
    const gain = (d0 - Math.hypot(goal.x - x, goal.y - y)) / (SAIL.speed * 0.8);
    const score = gain - cost + (dir === straight ? 0.05 : 0);
    if (score > best) { best = score; pick = dir; }
  }
  // 떠내려온 배 옆에서는 늦춘다
  if (goal.keep && d0 < goal.keep) return { x: pick.x * 0.35, y: pick.y * 0.35 };
  return { x: pick.x, y: pick.y };
}
