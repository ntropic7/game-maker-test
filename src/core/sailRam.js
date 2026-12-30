// v0.34 배로 하는 일 둘(수치 config SAIL): 뱃머리로 들이받기, 물에 뜬 사람과 섬 사람 태우기. 배의 움직임은 sail.js
// 사건: ram { x, y, count, dx, dy, v, big(대장 · 보스를 받았다), combo(이어서 잡은 수) } · ramCombo { x, y, count, pearls, coins } · castaway { x, y, count } · 해파리에 닿으면 shipSting(beasts.js)
import { LINE, SAIL, TIDE } from './config.js';
import { TAU, clamp, dist2 } from './math.js';
import { emit, lineMax, makeVillager, showRuleTip } from './run.js';
import { damageBoss, damageEnemy } from './damage.js';
import { mothUnit } from './enemies.js';
import { landEdge, tideHeight } from './tideField.js';
import { atSea, ramSpeed } from './sail.js';
import { canJoinNow, joinLost } from './line.js';
import { stingShip } from './beasts.js';

const RAM_FLY = new Set(['owl', 'bat']); // 위로 지나가는 것
const RAM_BOW = 14; // 뱃머리가 배 가운데보다 앞선 만큼
const RAM_AGAIN = 0.45; // 한 마리를 다시 들이받을 때까지(초)

// 이어서 들이받기: gap초 안에 또 잡으면 이어진다. 끊겼을 때 많이 잡았으면 진주가 남는다(떼 한가운데를 가르고 나온 값)
function endCombo(state, sail) {
  const { combo } = sail;
  sail.combo = 0;
  let pearls = 0;
  for (const [need, gain] of SAIL.combo.pearls) if (combo >= need) pearls = gain;
  if (!pearls) return;
  const { stats, player } = state;
  stats.tide.pearls += pearls;
  stats.tide.best = Math.max(stats.tide.best, combo);
  emit(state, 'ramCombo', { x: player.x, y: player.y, count: combo, pearls, coins: pearls * TIDE.pearl });
}

export function updateRam(state) {
  const { sail, player } = state;
  if (sail && sail.combo && state.t - sail.comboAt > SAIL.combo.gap) endCombo(state, sail);
  if (!atSea(state) || state.phase !== 'playing') return;
  const v = Math.max(1, sail.v);
  const ux = player.vx / v;
  const uy = player.vy / v;
  const fast = sail.v >= ramSpeed(state);
  const hurt = mothUnit(state) * (SAIL.power[0] + SAIL.power[1] * Math.min(1.35, sail.v / SAIL.speed));
  let hits = 0;
  let kills = 0;
  let big = false;
  let stung = false;
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.practice || enemy.airborne || RAM_FLY.has(enemy.kind)) continue;
    const jelly = enemy.look === 'jelly';
    if (!fast && !jelly) continue;
    const heavy = enemy.elite || enemy.midboss;
    if (enemy.rammedAt !== undefined && state.t - enemy.rammedAt < (heavy ? SAIL.chiefRest : RAM_AGAIN)) continue;
    // 배는 옆으로 길다: 위아래는 조금 짧게 잰다
    const dx = enemy.x - player.x - ux * RAM_BOW;
    const dy = (enemy.y - player.y - uy * RAM_BOW) * 1.35;
    const reach = (jelly ? 44 : 56) + enemy.radius * (enemy.midboss ? 0.8 : 1);
    if (dx * dx + dy * dy > reach * reach) continue;
    enemy.rammedAt = state.t;
    if (jelly) { // 해파리에 닿으면 배가 감전된다. 천천히 스쳐도 터진다. 더 받지는 못하지만 같은 틱에 먼저 받은 것은 아래에서 셈한다
      stingShip(state, enemy);
      stung = true;
      break;
    }
    // 뱃전을 따라 옆으로 튕겨 난다
    const side = Math.sign(ux * dy - uy * dx) || 1;
    const px = ux * 0.55 - uy * 0.83 * side;
    const py = uy * 0.55 + ux * 0.83 * side;
    // 등대로 헤엄쳐 가는 불가사리는 배로 막는다: 한 번 받으면 떨어져 나간다
    const least = enemy.kind === 'gnawer' ? enemy.maxHp * (heavy ? 0.4 : 1) : 0;
    damageEnemy(state, enemy, Math.max(least, heavy ? hurt * SAIL.chief : hurt), 'ram', px, py, enemy.midboss ? 0 : 30);
    if (enemy.dead) kills += 1;
    if (!enemy.dead && !enemy.midboss) { enemy.kvx = px * 260; enemy.kvy = py * 260; }
    hits += 1;
    if (heavy) big = true;
    else { player.vx *= SAIL.drag; player.vy *= SAIL.drag; }
  }
  const { boss } = state;
  if (fast && !stung && boss && boss.state !== 'dead' && boss.state !== 'enter' && !boss.airborne && !(state.t - boss.rammedAt < SAIL.chiefRest)
    && dist2(boss.x, boss.y, player.x + ux * RAM_BOW, player.y + uy * RAM_BOW) < (56 + boss.radius * 0.8) ** 2) {
    boss.rammedAt = state.t;
    damageBoss(state, hurt * SAIL.chief, 'ram');
    hits += 1;
    big = true;
  }
  if (big) { player.vx *= -0.35; player.vy *= -0.35; }
  if (!hits) return;
  state.stats.rammed = (state.stats.rammed || 0) + hits;
  if (kills) {
    sail.combo += kills;
    sail.comboAt = state.t;
  }
  emit(state, 'ram', { x: player.x + ux * 48, y: player.y + uy * 34, count: hits, dx: ux, dy: uy, v: sail.v, big, combo: sail.combo });
}

// 배에 오를 사람: 뱃전(scoop)에 닿은 사람은 모두, 섬에 배를 대고 있으면 그 섬 사람이 call 안에서 한 명씩 뛰어온다
export function boardPeople(state) {
  const { sail, player, lost } = state;
  if (!atSea(state) || state.phase !== 'playing') return;
  const beside = landEdge(player.x, player.y) < SAIL.beside;
  let guest = null;
  let best = SAIL.call ** 2;
  for (let i = lost.length - 1; i >= 0; i--) {
    const villager = lost[i];
    if (!canJoinNow(villager) || villager.carried || villager.caged || villager.netUntil !== undefined) continue;
    if (state.line.length >= lineMax(state) && !villager.seal) continue;
    const d = dist2(villager.x, villager.y, player.x, player.y);
    if (d <= SAIL.scoop ** 2) {
      joinLost(state, i);
      showRuleTip(state, 'sail.dock', '등대 섬에 배를 대면 주민이 내립니다', 3);
    }
    else if (beside && d < best && !villager.wet && !villager.seal && villager.status === 'lost') { best = d; guest = villager; }
  }
  if (!guest || state.t < sail.hailAt || state.line.length >= lineMax(state)) return;
  sail.hailAt = state.t + SAIL.hail;
  joinLost(state, lost.indexOf(guest));
}

// 물이 들면 깊은 물에 사람이 떠 있다: 배로 건지러 간다
export function castAway(state, groups, near = 300, far = 640) {
  const { rng, player, world } = state;
  const { castaway } = SAIL;
  for (let g = 0; g < groups; g++) {
    if (state.lost.length >= castaway.most) return;
    for (let tries = 0; tries < 30; tries++) {
      const a = rng.range(0, TAU);
      const r = rng.range(near, far);
      const x = clamp(player.x + Math.cos(a) * r, 90, world.width - 90);
      const y = clamp(player.y + Math.sin(a) * r, 130, world.height - 110);
      if (tideHeight(x, y) > 0.55 || Math.hypot(x - player.x, y - player.y) < near * 0.7) continue;
      if (state.lost.some(item => Math.hypot(item.x - x, item.y - y) < 150)) continue;
      const count = rng.int(castaway.size[0], castaway.size[1]);
      for (let i = 0; i < count; i++) {
        const b = (i / count) * TAU + rng.range(-0.4, 0.4);
        state.lost.push(makeVillager(state, x + Math.cos(b) * LINE.joinRadius, y + Math.sin(b) * LINE.joinRadius * 0.8, { cluster: null }));
      }
      emit(state, 'castaway', { x, y, count });
      break;
    }
  }
}
