// v0.19 필드 물건 줍기와 효과: 빛 방울(경험치) · 등불 상자 열기 · 꺼진 등롱 · 주먹밥·자석·폭죽·빛 주머니. 설계: afterlight-v019-stage1.md §5
// 땅에 놓는 일(dropLoot·dropChest·dropMotes)은 loot.js. 상자 보상을 정하고 적용하는 일은 lighthouse.js(카드와 같은 규칙).
// 상태: state.pickups = [{ id, kind: 'mote'|'heal'|'magnet'|'bomb'|'pouch'|'chest'|'goldChest', x, y, value, born, fly? }]
//       state.lanterns = [{ id, x, y, litUntil, lit, lits, hint? }], state.chest = { id, gold, x, y, rewards, waited } | null (phase 'chest' 동안)
import { ECONOMY, LANTERNS, PLAYER, FLARE } from './config.js';
import { startFlare } from './flare.js';
import { gearMult } from './items.js';
import { emberMult } from './emberMult.js';
import { emit, addLight } from './run.js';
import { clamp, dist2 } from './math.js';
import { damageEnemy, damageBoss } from './damage.js';
import { healPlayer } from './player.js';
import { addPickup } from './loot.js';
import { applyChestRewards, resumeAfterChest, openChestWindow } from './lighthouse.js';
import { VOYAGE } from './voyageTable.js';

const pickupBombHits = [];
const SIM_HZ_FOR_CHEST = 60; // 상자 저절로 받기: stepNight 한 번 = 1/60초로 센다(상자 창에서는 게임 시간이 멈춰 있다)

// 매 틱: 빛 방울 끌어오기·먹기(카드 창 슬로모션에도 계속), 땅 물건·상자·등롱 닿기(playing만)
export function updatePickups(state, dt) {
  if (state.phase === 'chest') {
    waitChestClaim(state);
    return;
  }
  if (state.phase !== 'playing' && state.phase !== 'cards') return;
  pickupMotes(state, dt);
  if (state.phase === 'playing') {
    touchPickups(state, dt);
    if (state.phase === 'playing') pickupLanterns(state);
  }
  flushMoteGain(state);
}

// 빛 방울: 줍기 반지름(40 × 바람 방울) 안에 들면 가속해 날아와 먹힌다. 자석이 붙인 방울(eta)은 남은 시간 안에 도착한다.
// v0.38 갯마을: 빼앗겼던 등대의 빛이라 저절로 등대로 돌아간다(잠깐 떠 있다가 VOYAGE.motes만큼 빨라지며)
function pickupMotes(state, dt) {
  if (state.voyage) { pickupHome(state, dt); return; }
  const spec = ECONOMY.motes;
  const { player } = state;
  const reach = spec.pickR * gearMult(state, 'magnet');
  const reach2 = reach * reach;
  const pickups = state.pickups;
  let gained = 0;
  let write = 0;
  for (let read = 0; read < pickups.length; read++) {
    const pickup = pickups[read];
    if (pickup.kind === 'mote') {
      const dx = player.x - pickup.x;
      const dy = player.y - pickup.y;
      const d2 = dx * dx + dy * dy;
      if (!pickup.fly && d2 <= reach2) {
        pickup.fly = true;
        pickup.speed = spec.speed;
      }
      if (pickup.fly) {
        const d = Math.sqrt(d2);
        if (d <= spec.eatR) {
          gained += pickup.value;
          continue;
        }
        pickup.speed = Math.min(spec.maxSpeed, (pickup.speed || spec.speed) + spec.accel * dt);
        let speed = pickup.speed;
        if (pickup.eta !== undefined) {
          pickup.eta -= dt;
          speed = Math.max(speed, d / Math.max(0.05, pickup.eta));
        }
        const move = Math.min(d, speed * dt);
        pickup.x += (dx / d) * move;
        pickup.y += (dy / d) * move;
        if (d - move <= spec.eatR) {
          gained += pickup.value;
          continue;
        }
      }
    }
    pickups[write++] = pickup;
  }
  pickups.length = write;
  if (gained > 0) {
    state.stats.motes += gained;
    // 빛은 틱마다 한 번에 더한다(사건 light도 틱당 하나). 화면·소리용 moteGain은 0.1초 묶음(flushMoteGain).
    addLight(state, gained, 'mote');
    const fx = moteGainState(state);
    fx.amount += gained;
  }
}

function pickupHome(state, dt) {
  const spec = VOYAGE.motes;
  const { x, y } = VOYAGE.home;
  const top = y - 60; // 등대 몸통 가운데로 빨려 든다
  const { pickups } = state;
  let gained = 0;
  let write = 0;
  for (const pickup of pickups) {
    if (pickup.kind === 'mote' && state.t - pickup.born >= spec.wait) {
      pickup.fly = true;
      const dx = x - pickup.x;
      const dy = top - pickup.y;
      const d = Math.hypot(dx, dy) || 1;
      pickup.speed = (pickup.speed || spec.speed) + spec.gain * dt;
      const step = Math.min(d, pickup.speed * dt);
      pickup.x += (dx / d) * step;
      pickup.y += (dy / d) * step;
      if (d - step <= spec.near) { gained += pickup.value; continue; }
    }
    pickups[write++] = pickup;
  }
  pickups.length = write;
  if (!gained) return;
  state.stats.motes += gained;
  addLight(state, gained, 'mote');
  moteGainState(state).amount += gained;
}

function moteGainState(state) {
  if (!state.moteFx) state.moteFx = { amount: 0, at: -1 };
  return state.moteFx;
}

// moteGain {amount, x, y, total}: 빛 방울 먹기를 0.1초에 한 번으로 묶는다(음높이가 오르는 방울 소리·숫자 띄우기)
function flushMoteGain(state) {
  const fx = state.moteFx;
  if (!fx || fx.amount <= 0 || state.t - fx.at < ECONOMY.motes.gainGap) return;
  const at = state.voyage ? VOYAGE.home : state.player; // 갯마을의 빛은 등대로 든다
  emit(state, 'moteGain', { amount: fx.amount, x: at.x, y: at.y, total: state.light });
  fx.amount = 0;
  fx.at = state.t;
}

// v0.36 속성을 품은 상자는 wait초 뒤 피오에게 날아온다: 떼 한가운데 떨어져 못 줍고 지나가면 첫 진화가 한 막이나 늦어졌다(봇 27판에서 준 속성을 받은 판이 절반뿐)
const CHEST_FLY = Object.freeze({ wait: 0.75, speed: 140, accel: 900, max: 640 });

// 주먹밥·자석·폭죽·빛 주머니·상자: 피오가 닿으면 줍는다. 상자는 열림 창(phase 'chest')을 열고 이 틱을 끝낸다.
function touchPickups(state, dt = 0) {
  const { player } = state;
  const pickups = state.pickups;
  const touch = PLAYER.radius + ECONOMY.pickups.touchR;
  const chestTouch = PLAYER.radius + ECONOMY.chest.touchR;
  for (let i = 0; i < pickups.length; i++) {
    const pickup = pickups[i];
    if (pickup.kind === 'mote') continue;
    const chest = pickup.kind === 'chest' || pickup.kind === 'goldChest';
    const r = chest ? chestTouch : touch;
    if (chest && pickup.el && state.t - pickup.born >= CHEST_FLY.wait) {
      const dx = player.x - pickup.x;
      const dy = player.y - pickup.y;
      const d = Math.hypot(dx, dy) || 1;
      pickup.fly = true;
      pickup.speed = Math.min(CHEST_FLY.max, (pickup.speed || CHEST_FLY.speed) + CHEST_FLY.accel * dt);
      const step = Math.min(d, pickup.speed * dt);
      pickup.x += (dx / d) * step;
      pickup.y += (dy / d) * step;
    }
    if (dist2(pickup.x, pickup.y, player.x, player.y) > r * r) continue;
    pickups.splice(i, 1);
    i--;
    if (chest) {
      openChestPickup(state, pickup);
      return;
    }
    usePickupItem(state, pickup);
  }
}

// 땅 물건 효과. 사건 pickup {kind, x, y, value}(value: 주먹밥 하트 · 빛 주머니 빛 · 자석이 끈 방울 수 · 폭죽에 맞은 적 수)
function usePickupItem(state, pickup) {
  const spec = ECONOMY.pickups;
  const { player } = state;
  let value = pickup.value || 0;
  if (pickup.kind === 'heal') {
    value = spec.heal;
    healPlayer(state, value);
  } else if (pickup.kind === 'pouch') {
    value = spec.pouchLight;
    addLight(state, value, 'pouch');
  } else if (pickup.kind === 'magnet') {
    // 맵의 모든 빛 방울이 피오에게 날아온다(약 1.2초 안에 도착)
    value = 0;
    for (const mote of state.pickups) {
      if (mote.kind !== 'mote') continue;
      mote.fly = true;
      mote.speed = Math.max(mote.speed || 0, ECONOMY.motes.speed);
      mote.eta = Math.min(mote.eta ?? Infinity, ECONOMY.motes.magnetTime);
      value++;
    }
  } else if (pickup.kind === 'bomb') {
    // 폭죽: 피오 200 안 적 모두에게 50(연습 무리 제외), 보스도 맞는다
    const r2 = spec.bomb.radius * spec.bomb.radius;
    pickupBombHits.length = 0;
    for (const enemy of state.enemies) {
      if (!enemy.dead && !enemy.practice && dist2(enemy.x, enemy.y, player.x, player.y) <= r2) pickupBombHits.push(enemy);
    }
    value = pickupBombHits.length;
    for (const enemy of pickupBombHits) damageEnemy(state, enemy, spec.bomb.damage, 'bomb', 0, 0, 0);
    pickupBombHits.length = 0;
    const boss = state.boss;
    if (boss && boss.state !== 'dead' && boss.state !== 'enter' && dist2(boss.x, boss.y, player.x, player.y) <= (spec.bomb.radius + boss.radius) ** 2) {
      damageBoss(state, spec.bomb.damage, 'bomb');
      value++;
    }
  }
  state.stats.pickups[pickup.kind] = (state.stats.pickups[pickup.kind] || 0) + 1;
  emit(state, 'pickup', { kind: pickup.kind, x: pickup.x, y: pickup.y, value, id: pickup.id });
}

// 상자 열기: 보상을 정하고 시간을 멈춘다(phase 'chest', timeScale 0). UI는 chestOpened로 룰렛 연출 → "받기"가 claimChest.
// v0.21: 창 여는 일은 lighthouse.openChestWindow 한 길(봉인 상자를 맡길 때도 같은 창을 연다)
function openChestPickup(state, pickup) {
  openChestWindow(state, pickup.id, pickup.x, pickup.y, pickup.kind === 'goldChest', pickup.el ? { el: pickup.el } : null);
}

// 상자 창 기다리기: 받기를 누르지 않으면 실제 autoClaim초 뒤 저절로 받는다(봇·테스트 루프가 멈춰 서지 않게)
function waitChestClaim(state) {
  const chest = state.chest;
  if (!chest) {
    resumeAfterChest(state);
    return;
  }
  chest.waited += 1;
  if (chest.waited >= ECONOMY.chest.autoClaim * SIM_HZ_FOR_CHEST) claimChest(state, true);
}

// 상자 열림 연출 뒤 "받기"(main.js가 UI 버튼에 잇는다). 보상을 적용하고 playing으로(밀린 카드 창이 있으면 바로 연다).
// 사건 chestClaimed {x, y, gold, rewards, auto} 다음에 진화면 evolved, 레벨이 오르면 levelUp·cardsOffered가 이어진다.
export function claimChest(state, auto = false) {
  if (state.phase !== 'chest' || !state.chest) return false;
  const chest = state.chest;
  state.chest = null;
  emit(state, 'chestClaimed', { id: chest.id, x: chest.x, y: chest.y, gold: chest.gold, rewards: chest.rewards, auto: Boolean(auto) });
  applyChestRewards(state, chest.rewards);
  resumeAfterChest(state);
  return true;
}

// v0.20 밤 데이터의 등롱 자리(NIGHTS[…].lanternPosts)로 등롱을 놓는다(director.setupNight가 부른다).
// 과수원은 createRun이 이미 놓았고(LANTERNS.posts) 밤 데이터에 자리가 없어 그대로 둔다. 옛 실험 A/B(thread·graze)는 등롱이 없다.
export function setupNightLanterns(state) {
  const posts = state.night.lanternPosts;
  if (!posts || state.lanterns.length || state.experiment === 'thread' || state.experiment === 'graze') return;
  state.lanterns = posts.map((post, index) => ({ id: index + 1, x: post.x, y: post.y, litUntil: 0, lit: false, lits: 0 }));
}

// 꺼진 등롱: 피오가 닿으면 litTime초 동안 켜지고 옆에 물건 하나를 떨군다. 시간이 지나면 꺼지고 다시 밝힐 수 있다.
function pickupLanterns(state) {
  const lanterns = state.lanterns;
  if (!lanterns || !lanterns.length) return;
  const { player } = state;
  const touch = LANTERNS.touchR + PLAYER.radius;
  for (const lantern of lanterns) {
    if (lantern.lit && state.t >= lantern.litUntil) {
      lantern.lit = false;
      lantern.litUntil = 0;
      emit(state, 'lanternDim', { id: lantern.id, x: lantern.x, y: lantern.y });
    }
    if (lantern.lit || dist2(lantern.x, lantern.y, player.x, player.y) > touch * touch) continue;
    lightLanternPost(state, lantern);
  }
  lanternHintOnce(state);
}

function lightLanternPost(state, lantern) {
  const { player } = state;
  lantern.lit = true;
  lantern.litUntil = state.t + LANTERNS.litTime * emberMult(state, 'lantern'); // v0.27 등롱 포대는 두 배 오래
  lantern.lits = (lantern.lits || 0) + 1;
  lantern.hint = false;
  state.stats.lanternsLit += 1;
  // 떨굴 물건: 주먹밥 30% · 자석 25% · 폭죽 20% · 빛 주머니 25%
  let roll = state.rng.next();
  let kind = LANTERNS.drops[LANTERNS.drops.length - 1][0];
  for (const [id, chance] of LANTERNS.drops) {
    roll -= chance;
    if (roll < 0) {
      kind = id;
      break;
    }
  }
  // 등롱 너머(피오 반대쪽)에 떨군다: 보이고, 한 걸음 더 가면 줍는다
  const dx = lantern.x - player.x;
  const dy = lantern.y - player.y;
  const d = Math.hypot(dx, dy);
  const ux = d > 1 ? dx / d : 0;
  const uy = d > 1 ? dy / d : 1;
  const off = ECONOMY.pickups.dropOffset;
  const x = clamp(lantern.x + ux * off, 20, state.world.width - 20);
  const y = clamp(lantern.y + uy * off, 30, state.world.height - 16);
  const drop = addPickup(state, kind, x, y, kind === 'heal' ? ECONOMY.pickups.heal : kind === 'pouch' ? ECONOMY.pickups.pouchLight : 0);
  emit(state, 'lanternLit', { id: lantern.id, x: lantern.x, y: lantern.y, drop: kind, dropId: drop.id, dropX: x, dropY: y, until: lantern.litUntil });
  // v0.26 작은 불길: 둘레 나방이 잠깐 켜진 등롱 불로 날아들어 탄다(설계 v026 §3.1, flare.js). 불꽃 자리는 등롱 머리(그림 높이)
  const spec = FLARE.lantern;
  startFlare(state, lantern.x, lantern.y, 0, spec.r, { source: 'lantern', time: spec.time, burnR: spec.burnR, cause: 'lantern', ty: lantern.y - spec.rise });
}

// 0:15 첫 등롱 안내: 아직 하나도 밝히지 않았으면 가장 가까운 등롱이 반짝인다(사건 lanternHint, 판에 한 번).
// 첫 판은 첫 1분(규칙 5개 보호)과 안내가 끝난 뒤부터. 다른 안내(팁)가 떠 있거나 연습 중이면 기다리고, 15초 안에 못 띄우면 접는다.
// v0.24(오너 테스트 #5): 반짝임과 함께 뜨던 한 줄('꺼진 등롱을 밝혀 봐!', 프로필 1회 lanternHint)은 뺐다. 반짝임만 남는다.
function lanternHintOnce(state) {
  if (state.lanternHinted || state.stats.lanternsLit > 0) return;
  if (state.firstNight && !state.tutorial.done) return;
  if (state.lanternHintFrom === undefined) state.lanternHintFrom = state.firstNight ? Math.max(ECONOMY.lanternHintFirstNight, state.t) : ECONOMY.lanternHintAt;
  if (state.t < state.lanternHintFrom) return;
  if (state.t > state.lanternHintFrom + ECONOMY.lanternHintWindow) {
    state.lanternHinted = true;
    return;
  }
  if (state.tip && state.t < state.tip.until) return;
  if (state.practice && (state.practice.phase === 'show' || state.practice.phase === 'ready')) return;
  state.lanternHinted = true;
  const { player } = state;
  let nearest = null;
  let best = Infinity;
  for (const lantern of state.lanterns) {
    const d = dist2(lantern.x, lantern.y, player.x, player.y);
    if (d < best) {
      best = d;
      nearest = lantern;
    }
  }
  if (!nearest) return;
  nearest.hint = true;
  emit(state, 'lanternHint', { id: nearest.id, x: nearest.x, y: nearest.y });
}
