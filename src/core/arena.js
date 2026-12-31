// v0.36 시험장(오너 테스트 #13 "같은게임같은행위 반복하는거같아서"): 무기 · 진화 · 강화를 누르는 즉시 바꿔 들고 떼를 상대로 휘둘러 본다.
// 판 밖이다: 하트가 줄지 않고 보상 · 기록 · 물결 · 보스 · 안내가 없다. 밤의 시계가 쉬는 곳은 sim.stepNight가 state.arena를 보고 가른다.
// 무기를 바꾸면 조용한 판을 새로 만들고(sim.startArena) 선 자리와 떼만 이어받는다: 앞 무기가 남긴 것이 하나도 섞이지 않는다.
import { ARENA, META } from './config.js';
import { clamp } from './math.js';
import { spawnEnemy } from './enemies.js';
import { fuseInto, updateFuse } from './fuse.js';
import { KIT_AWAKE } from './kit.js';

export const ARENA_EXP = Object.freeze({ pio: null, daol: 'weaver', dodam: 'builder' });

function arenaKind(state) {
  let roll = state.rng.range(0, 1);
  for (const [kind, share] of ARENA.mix) {
    roll -= share;
    if (roll < 0) return kind;
  }
  return ARENA.mix[0][0];
}
function arenaPlace(state, ring) {
  const { player, rng, world } = state;
  const a = rng.range(Math.PI * 0.84, Math.PI * 2.16); // 아래쪽 140도는 비운다: 고르는 판이 가려서, 거기서 터지는 한 방은 안 보인다
  const r = rng.range(ring[0], ring[1]);
  return [clamp(player.x + Math.cos(a) * r, 40, world.width - 40), clamp(player.y + Math.sin(a) * r, 40, world.height - 40)];
}
function arenaSpawn(state, ring, at = null) {
  const kind = at ? at.kind : arenaKind(state);
  const [x, y] = at ? [at.x, at.y] : arenaPlace(state, ring);
  const hp = ARENA.hp[kind][state.arena.el ? 1 : 0];
  return spawnEnemy(state, kind, x, y, { hp, maxHp: hp, cooldown: 1e9 }); // 덮치지도 내려찍지도 않는다: 걸어오기만 한다
}

// 조용한 판에 무기 하나만 들린다. prev = 방금까지 돌던 시험장(선 자리와 떼를 잇는다)
export function setupArena(state, { weapon, el = null, star = 0, awake = false }, prev = null) {
  const { player, cards } = state;
  state.arena = { weapon, el, star, awake: Boolean(el && awake), sum: 0, room: 0, marks: [], markAt: 0, dps: 0, rest: ARENA.idle };
  state.t = ARENA.t;
  for (const id in cards.owned) cards.owned[id] = 0;
  cards.owned[weapon] = ARENA.level;
  if (el) fuseInto(state, weapon, el);
  if (el && awake) { // 각성한 모습. 방금 누른 것이면 판에서처럼 바뀌는 장면부터 보여 준다
    state.draft.fused[weapon].plus = KIT_AWAKE.at;
    if (prev && !prev.arena.awake) state.draft.waking.push(weapon);
  }
  state.meta = { ...(state.meta || {}), forge: { [weapon]: star } };
  if (star >= META.forge.max) state.draft.finish[weapon] = META.forge.finish.every - ARENA.finishIn; // 필살은 몇 번 휘두르면 곧 보인다
  // 고른 무기만 보인다: 피오의 탄환 · 다올의 실 · 도담의 망치처럼 늘 나가는 것은 쉰다(망치는 포탑의 몫이라 포탑을 들면 휘두른다)
  if (weapon !== 'split') player.fireCd = 1e9;
  if (state.builds && weapon !== 'turret') state.builds.hammerCd = 1e9;
  state.arena.thread = weapon === 'silk';
  Object.assign(state, { line: [], lost: [], stones: [], lanterns: [], bubbles: [], event: null });
  state.draft.start = false;
  if (state.practice) state.practice = { ...state.practice, phase: 'done' };
  const from = prev ? prev.player : ARENA;
  player.x = from.x;
  player.y = from.y;
  player.facing = prev ? prev.player.facing : 1;
  state.trail = [{ x: player.x, y: player.y }];
  state.enemies.length = 0;
  const live = prev ? prev.enemies.filter(enemy => !enemy.dead) : [];
  for (const enemy of live) arenaSpawn(state, null, enemy);
  for (let i = live.length; i < ARENA.mobs; i++) arenaSpawn(state, prev ? ARENA.far : ARENA.near);
  state.events.length = 0;
  return state;
}

// 걸어야 나오는 무기(지뢰 · 실)는 손을 떼고 있으면 주인공이 알아서 원을 그리며 걷는다: 무기를 누르자마자 그 무기가 보인다
export function arenaInput(state, dt, input) {
  const { arena } = state;
  arena.rest = input.x || input.y ? 0 : arena.rest + dt;
  if (arena.rest < ARENA.idle || !ARENA.walkers.includes(arena.weapon)) return input;
  const a = state.t * ARENA.turn;
  return { x: Math.cos(a) * ARENA.stroll, y: Math.sin(a) * ARENA.stroll };
}

// 매 걸음: 다치지 않고, 쌓이지 않고, 쓰러진 만큼 다시 걸어온다
export function updateArena(state, dt) {
  const { player, cards, arena, builds, lighthouse } = state;
  player.hearts = player.maxHearts;
  lighthouse.hp = lighthouse.maxHp;
  updateFuse(state, false); // 각성하는 장면(등대가 쉬는 판이라 여기서 부른다)
  state.enemyShots.length = 0;
  state.pickups.length = 0;
  state.light = 0;
  cards.pendingLevels = 0;
  cards.pendingGold = 0;
  cards.goldQueue.length = 0;
  // 도담: 세우는 것을 오래 기다리지 않는다. 철갑병은 새로 설 때마다 헌 것이 터지니 첫 번째만 빠르다
  if (builds) for (const kind in builds.cds) builds.cds[kind] = Math.min(builds.cds[kind], kind === 'scarecrow' ? ARENA.crow[state.stats.exp.scarecrowBursts ? 1 : 0] : ARENA.build);
  let alive = 0;
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    alive++;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > ARENA.lost) [enemy.x, enemy.y] = arenaPlace(state, ARENA.far); // 멀리 두고 온 것은 앞으로 데려온다
    else if (d < ARENA.room && d > 0) { // 다치지 않으니 떼가 몸 위에 쌓인다: 주인공이 보이게 한 걸음 비켜 선다
      const out = Math.min(ARENA.room - d, 2.4);
      enemy.x += (dx / d) * out;
      enemy.y += (dy / d) * out;
    }
  }
  // 쓰러진 자리는 초당 fill마리씩 다시 찬다(한꺼번에 세우면 넓게 퍼지는 물결이 새로 선 것까지 잇달아 쓸어 갔다)
  arena.room = Math.min(arena.room + dt * ARENA.fill, 2);
  for (; alive < ARENA.mobs && arena.room >= 1; alive++, arena.room--) arenaSpawn(state, ARENA.far);
  if (state.t < arena.markAt) return;
  arena.markAt = state.t + 0.25;
  arena.marks.push([state.t, arena.sum]);
  if (arena.marks.length > ARENA.span * 4 + 1) arena.marks.shift();
  const [t0, s0] = arena.marks[0];
  arena.dps = state.t - t0 >= 0.9 ? (arena.sum - s0) / (state.t - t0) : 0; // 요 몇 초 동안의 초당 피해
}
