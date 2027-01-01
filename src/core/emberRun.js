// v0.27 불씨 능력의 매 틱 움직임(목록 · 뽑기는 embers.js, 수치는 config EMBER_POWERS, 그림은 render/emberFx.js).
// 피해는 "지금 나오는 나방 체력의 몇 배"(hit)로 센다: 밤이 깊어져 적이 단단해져도 능력의 느낌이 그대로다.
// 보스에게는 최대 체력의 몫(bossShare)으로 센다: 능력 하나로 보스가 녹지 않게.
// 상태(모두 state.embers 아래, 그림이 읽기만 한다): trail[] · blasts[] · balls[] · friends[] · spines[] · webs[] · brood[] · roller · fire · walkUntil
//   · surf { k 0~1 } · guard { up, pop, at } · swirl { on, x, y, r, t }
// 사건: emberBlast { x, y, r, kind } · emberSpikes { x, y, n } · emberWalk { x, y, dur } · emberBite { x, y } · emberFriend { x, y }
import { EMBER_POWERS, ENEMIES } from './config.js';
import { clamp, dist2, lerp } from './math.js';
import { aimFoe } from './aim.js';
import { emit, newId, levelThresholds } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { gearMult } from './items.js';
import { hpCurveScale } from './enemies.js';
import { nearestEnemy } from './combat.js';

const ebNear = [];
const EMBER_TAU = Math.PI * 2;
// 처치 원인(state.stats.byCause)은 'em-<능력>'으로 적는다: 무기 원인 trail(빛실) · chain(지뢰) 따위와 이름이 겹치지 않게
const EB_CAUSE = Object.freeze(Object.fromEntries(['trail', 'chain', 'posts', 'walker', 'popup', 'friend', 'stand', 'spikes', 'roller', 'brood', 'surf', 'guard', 'swirl'].map(id => [id, `em-${id}`])));
let ebUnit = 10; // 이번 틱의 hit 1 = 지금 나오는 나방 한 마리 체력(공격력 배율을 조금 얹음)

function emberUnit(state) {
  const moth = ENEMIES.moth;
  const growth = moth.hpGrowthPer90s ? Math.floor(state.t / 90) * moth.hpGrowthPer90s : 0;
  return (moth.hp + growth) * hpCurveScale(state, 'moth') * gearMult(state, 'damage') ** EMBER_POWERS.gearPow;
}

function ebStrike(state, enemy, hit, id, dx = 0, dy = 0, knock = 0) {
  if (enemy.dead || enemy.practice) return false;
  const cause = EB_CAUSE[id];
  if (enemy.midboss) return damageEnemy(state, enemy, hit * EMBER_POWERS.bossShare * enemy.maxHp, cause, 0, 0, 0);
  return damageEnemy(state, enemy, hit * ebUnit, cause, dx, dy, knock);
}
function ebStrikeBoss(state, x, y, r, hit, id) {
  const boss = state.boss;
  if (!boss || boss.state === 'dead' || boss.state === 'enter' || boss.airborne) return false;
  if (dist2(boss.x, boss.y - 30, x, y) > (r + boss.radius) ** 2) return false;
  damageBoss(state, hit * EMBER_POWERS.bossShare * boss.maxHp, EB_CAUSE[id]);
  return true;
}
// 원 안 모두에게. 맞은 수를 돌려준다
function ebBlast(state, x, y, r, hit, id, knock = 8) {
  let hits = 0;
  // 격자 후보를 먼저 모은 뒤 때린다(때리는 동안 목록이 바뀌지 않게 near를 따로 쓴다)
  for (const enemy of state.grid.query(x, y, r + 60, ebNear)) {
    if (enemy.dead) continue;
    const dx = enemy.x - x;
    const dy = enemy.y - (enemy.midboss ? 30 : 0) - y;
    const reach = r + enemy.radius * 0.7;
    const d2 = dx * dx + dy * dy;
    if (d2 > reach * reach) continue;
    const d = Math.sqrt(d2) || 1;
    ebStrike(state, enemy, hit, id, dx / d, dy / d, knock);
    hits++;
  }
  if (ebStrikeBoss(state, x, y, r, hit, id)) hits++;
  return hits;
}

function ebSetup(embers, state) {
  const { player } = state;
  embers.ready = true;
  embers.trail = [];
  embers.trailTick = 0;
  embers.webs = [];
  embers.webTick = 0;
  embers.blasts = [];
  embers.balls = [];
  embers.friends = [];
  embers.spines = [];
  embers.brood = [];
  embers.dead = embers.dead || [];
  embers.roller = null;
  embers.fire = { r: 0, still: 0, tick: 0 };
  embers.walkUntil = 0;
  embers.walkTick = 0;
  embers.surf = { k: 0 };
  embers.guard = { up: true, pop: false, at: 0 };
  embers.swirl = { on: false, cd: EMBER_POWERS.swirl.first, x: 0, y: 0, r: 0, t: 0, tick: 0 };
  embers.spikeCd = 1.5;
  embers.at = { x: player.x, y: player.y, webX: player.x, webY: player.y };
  embers.seen = { banks: state.stats.banks, level: ebLevels(state), hurt: state.stats.heartsLost };
  embers.pass = 0;
}

export function updateEmbers(state, dt) {
  const embers = state.embers;
  if (!embers || !embers.on || (state.phase !== 'playing' && state.phase !== 'cards')) return;
  if (!embers.ready) ebSetup(embers, state);
  const on = embers.on;
  ebUnit = emberUnit(state);
  if (on.trail) ebUpdateTrail(state, embers, on.trail, dt);
  if (on.webs) ebUpdateSnares(state, embers, on.webs, dt);
  if (on.chain || on.friend) ebReadDead(state, embers, on);
  if (on.posts) ebUpdatePosts(state, embers, on.posts, dt);
  if (on.walker) ebUpdateWalker(state, embers, on.walker, dt);
  if (on.popup) ebUpdatePopup(state, embers, on.popup);
  if (on.friend) ebUpdateFriends(state, embers, on.friend, dt);
  if (on.stand) ebUpdateStand(state, embers, on.stand, dt);
  if (on.spikes) ebUpdateSpikes(state, embers, on.spikes, dt);
  if (on.roller) ebUpdateRoller(state, embers, on.roller, dt);
  if (on.brood) ebUpdateBrood(state, embers, on.brood, dt);
  if (on.surf) ebUpdateSurf(state, embers, on.surf, dt);
  if (on.guard) ebUpdateGuard(state, embers, on.guard);
  if (on.swirl) ebUpdateSwirl(state, embers, on.swirl, dt);
  if (embers.blasts.length) ebUpdateBlasts(state, embers);
  embers.seen.banks = state.stats.banks;
  embers.seen.level = ebLevels(state);
  embers.seen.hurt = state.stats.heartsLost;
}

// 예약된 폭발(연쇄 · 폭죽)
function ebUpdateBlasts(state, embers) {
  const list = embers.blasts;
  let write = 0;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (state.t < b.at) {
      list[write++] = b;
      continue;
    }
    ebBlast(state, b.x, b.y, b.r, b.hit, b.kind);
    emit(state, 'emberBlast', { x: b.x, y: b.y, r: b.r, kind: b.kind });
  }
  list.length = write;
}

// 쓰러진 적(damage.killEnemy가 embers.dead에 적는다): 연쇄 폭발 · 불나방 친구
function ebReadDead(state, embers, on) {
  const dead = embers.dead;
  if (!dead.length) return;
  for (const d of dead) {
    if (on.chain && embers.blasts.length < on.chain.cap && state.rng.chance(on.chain.chance)) {
      embers.blasts.push({ x: d.x, y: d.y, at: state.t + on.chain.delay, born: state.t, r: on.chain.r, hit: on.chain.hit, kind: 'chain' });
    }
    if (on.friend && d.kind === 'moth' && d.cause !== EB_CAUSE.friend && embers.friends.length < on.friend.max && state.rng.chance(on.friend.chance)) {
      embers.friends.push({ id: newId(state), x: d.x, y: d.y, a: state.rng.range(0, EMBER_TAU), t: 0, target: 0, vx: 0, vy: 0 });
      emit(state, 'emberFriend', { x: d.x, y: d.y });
    }
  }
  dead.length = 0;
}

// 불 발자국: gap마다 불길 하나. 한 번 훑을 때(tick) 적 하나는 한 번만 탄다
function ebUpdateTrail(state, embers, spec, dt) {
  const { player } = state;
  const list = embers.trail;
  if (state.phase === 'playing' && dist2(player.x, player.y, embers.at.x, embers.at.y) >= spec.gap * spec.gap) {
    embers.at.x = player.x;
    embers.at.y = player.y;
    list.push({ id: newId(state), x: player.x, y: player.y + 3, r: spec.r * gearMult(state, 'area'), t: 0, life: spec.life * gearMult(state, 'duration') });
    if (list.length > spec.cap) list.shift();
  }
  let write = 0;
  for (const patch of list) {
    patch.t += dt;
    if (patch.t < patch.life) list[write++] = patch;
  }
  list.length = write;
  embers.trailTick -= dt;
  if (embers.trailTick > 0 || !list.length) return;
  embers.trailTick = spec.tick;
  const pass = ++embers.pass;
  let bossHit = false;
  for (const patch of list) {
    for (const enemy of state.grid.query(patch.x, patch.y, patch.r + 40, ebNear)) {
      if (enemy.dead || enemy.emberPass === pass || dist2(enemy.x, enemy.y, patch.x, patch.y) > (patch.r + enemy.radius * 0.6) ** 2) continue;
      enemy.emberPass = pass;
      ebStrike(state, enemy, spec.hit, 'trail');
    }
    if (!bossHit) bossHit = ebStrikeBoss(state, patch.x, patch.y, patch.r, spec.hit, 'trail');
  }
}

// 끈끈이: 밟은 적은 느려지고(enemies.fieldSlow) 더 아프게 맞는다(damage.damageEnemy) — enemy.snaredUntil 하나로
function ebUpdateSnares(state, embers, spec, dt) {
  const { player } = state;
  const list = embers.webs;
  if (state.phase === 'playing' && dist2(player.x, player.y, embers.at.webX, embers.at.webY) >= spec.gap * spec.gap) {
    embers.at.webX = player.x;
    embers.at.webY = player.y;
    list.push({ id: newId(state), x: player.x, y: player.y + 3, r: spec.r * gearMult(state, 'area'), t: 0, life: spec.life * gearMult(state, 'duration') });
    if (list.length > spec.cap) list.shift();
  }
  let write = 0;
  for (const web of list) {
    web.t += dt;
    if (web.t < web.life) list[write++] = web;
  }
  list.length = write;
  embers.webTick -= dt;
  if (embers.webTick > 0) return;
  embers.webTick = 0.12;
  const until = state.t + 0.2;
  for (const web of list) {
    for (const enemy of state.grid.query(web.x, web.y, web.r + 30, ebNear)) {
      if (!enemy.dead && dist2(enemy.x, enemy.y, web.x, web.y) < (web.r + enemy.radius * 0.4) ** 2) enemy.snaredUntil = until;
    }
  }
}

// 등롱 포대: 켜진 등롱마다 가까운 적에게 불덩이
function ebUpdatePosts(state, embers, spec, dt) {
  if (state.phase === 'playing') {
    for (const lantern of state.lanterns) {
      if (!lantern.lit) continue;
      lantern.ballCd = (lantern.ballCd ?? 0.35) - dt;
      if (lantern.ballCd > 0) continue;
      const target = nearestEnemy(state, lantern.x, lantern.y, spec.range);
      if (!target) {
        lantern.ballCd = 0.25;
        continue;
      }
      lantern.ballCd = spec.every * gearMult(state, 'cooldown');
      const x = lantern.x;
      const y = lantern.y - spec.rise;
      const big = target.midboss || target === state.boss;
      const tx = target.x;
      const ty = target.y - (big ? 30 : 6);
      const d = Math.hypot(tx - x, ty - y) || 1;
      embers.balls.push({ id: newId(state), x, y, vx: ((tx - x) / d) * spec.speed, vy: ((ty - y) / d) * spec.speed, left: d / spec.speed });
    }
  }
  const balls = embers.balls;
  let write = 0;
  for (const ball of balls) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.left -= dt;
    if (ball.left > 0) {
      balls[write++] = ball;
      continue;
    }
    ebBlast(state, ball.x, ball.y, spec.r * gearMult(state, 'area'), spec.hit, 'posts');
    emit(state, 'emberBlast', { x: ball.x, y: ball.y, r: spec.r, kind: 'posts' });
  }
  balls.length = write;
}

// 걷는 등대: 맡긴 사람이 많을수록 오래, 내 둘레가 되풀이해 터진다
function ebUpdateWalker(state, embers, spec, dt) {
  if (state.stats.banks > embers.seen.banks) {
    const last = state.stats.bankLog[state.stats.bankLog.length - 1];
    const dur = Math.min(spec.max, spec.base + (last ? last.n : 1) * spec.per);
    embers.walkUntil = Math.max(embers.walkUntil, state.t) > state.t ? Math.min(state.t + spec.max, embers.walkUntil + dur * 0.5) : state.t + dur;
    embers.walkDur = embers.walkUntil - state.t;
    embers.walkTick = 0.25;
    emit(state, 'emberWalk', { x: state.player.x, y: state.player.y, dur: embers.walkDur });
  }
  if (state.t >= embers.walkUntil || state.phase !== 'playing') return;
  embers.walkTick -= dt;
  if (embers.walkTick > 0) return;
  embers.walkTick += spec.every;
  const r = spec.r * gearMult(state, 'area');
  ebBlast(state, state.player.x, state.player.y - 10, r, spec.hit, 'walker', 16);
  emit(state, 'emberBlast', { x: state.player.x, y: state.player.y - 10, r, kind: 'walker' });
}

// 레벨업 폭죽이 세는 레벨. 레벨은 30에서 끝나는데 봇은 대개 8분쯤 닿아서 마지막 보스전 내내 폭죽이 멎었다.
// 끝 레벨 뒤에는 마지막 한 레벨만큼 빛을 더 모을 때마다 한 번 오른 것으로 센다(카드는 없다)
function ebLevels(state) {
  const steps = levelThresholds(state);
  const last = steps[steps.length - 1];
  return state.level <= steps.length ? state.level : state.level + Math.floor((state.light - last) / (last - steps[steps.length - 2]));
}

// 레벨업 폭죽: 화면 안 적에게 하나씩, 모자라면 아무 데나
function ebUpdatePopup(state, embers, spec) {
  if (ebLevels(state) <= embers.seen.level) return;
  const { player } = state;
  const inView = [];
  for (const enemy of state.enemies) if (!enemy.dead && !enemy.practice && Math.abs(enemy.x - player.x) < spec.halfW && Math.abs(enemy.y - player.y) < spec.halfH) inView.push(enemy);
  const count = spec.count + spec.perAct * (state.act || 1);
  for (let i = 0; i < count; i++) {
    let x = player.x + state.rng.range(-spec.halfW, spec.halfW) * 0.9;
    let y = player.y + state.rng.range(-spec.halfH, spec.halfH) * 0.8;
    if (inView.length) {
      const enemy = inView.splice(state.rng.int(0, inView.length - 1), 1)[0];
      x = enemy.x;
      y = enemy.y;
    } else if (state.boss && state.boss.state !== 'dead' && i % 3 === 0) {
      x = state.boss.x + state.rng.range(-40, 40);
      y = state.boss.y - 30 + state.rng.range(-30, 30);
    }
    embers.blasts.push({ x, y, at: state.t + spec.first + i * spec.gap, born: state.t + i * spec.gap, r: spec.r, hit: spec.hit, kind: 'popup' });
  }
}

// 빛 구슬: 둘레를 돌다가 가까운 적에게 날아가 터진다
function ebUpdateFriends(state, embers, spec, dt) {
  const { player } = state;
  const list = embers.friends;
  let write = 0;
  let index = 0;
  for (const f of list) {
    f.t += dt;
    if (!f.target) {
      f.a += dt * 3.1;
      const tx = player.x + Math.cos(f.a + index) * spec.orbit;
      const ty = player.y - 14 + Math.sin(f.a + index) * spec.orbit * 0.62;
      const k = 1 - Math.exp(-7 * dt);
      f.x += (tx - f.x) * k;
      f.y += (ty - f.y) * k;
      if (f.t > spec.wait && state.phase === 'playing') {
        const target = aimFoe(state, player.x, player.y, spec.range);
        if (target) {
          f.target = 1;
          const ax = target.x;
          const ay = target.y - (target.midboss || target === state.boss ? 30 : 6);
          const d = Math.hypot(ax - f.x, ay - f.y) || 1;
          f.vx = ((ax - f.x) / d) * spec.speed;
          f.vy = ((ay - f.y) / d) * spec.speed;
          f.left = d / spec.speed;
        } else f.t = spec.wait - 0.25;
      }
    } else {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.left -= dt;
      if (f.left <= 0) {
        ebBlast(state, f.x, f.y, spec.r * gearMult(state, 'area'), spec.hit, 'friend');
        emit(state, 'emberBlast', { x: f.x, y: f.y, r: spec.r, kind: 'friend' });
        continue;
      }
    }
    index++;
    list[write++] = f;
  }
  list.length = write;
}

// 모닥불: 멈춰 서 있으면 고리가 자라고, 걷기 시작하면 금세 줄어든다
function ebUpdateStand(state, embers, spec, dt) {
  const { player } = state;
  const fire = embers.fire;
  const still = state.phase === 'playing' && Math.hypot(player.vx, player.vy) < 24;
  fire.still = still ? fire.still + dt : 0;
  const max = spec.max * gearMult(state, 'area');
  if (still && fire.still >= spec.after) {
    if (fire.r <= 0) {
      fire.r = spec.from;
      emit(state, 'emberFire', { x: player.x, y: player.y });
    }
    fire.r = Math.min(max, fire.r + spec.grow * dt);
  } else fire.r = Math.max(0, fire.r - spec.fade * dt);
  if (fire.r <= 0) return;
  fire.tick -= dt;
  if (fire.tick > 0) return;
  fire.tick = spec.tick;
  ebBlast(state, player.x, player.y, fire.r, spec.hit, 'stand', 2);
}

// 빛 화살: 6초마다, 그리고 맞을 때
function ebUpdateSpikes(state, embers, spec, dt) {
  const { player } = state;
  const hurt = state.stats.heartsLost > embers.seen.hurt;
  if (state.phase === 'playing') embers.spikeCd -= dt;
  if (hurt || embers.spikeCd <= 0) {
    const count = hurt ? spec.hurtCount : spec.count;
    if (!hurt) embers.spikeCd = spec.every * gearMult(state, 'cooldown');
    const turn = state.rng.range(0, EMBER_TAU);
    for (let i = 0; i < count; i++) {
      const a = turn + (i / count) * EMBER_TAU;
      embers.spines.push({ id: newId(state), x: player.x, y: player.y - 12, vx: Math.cos(a) * spec.speed, vy: Math.sin(a) * spec.speed, left: spec.life, pierce: spec.pierce, hits: [] });
    }
    emit(state, 'emberSpikes', { x: player.x, y: player.y, n: count });
  }
  const list = embers.spines;
  let write = 0;
  for (const s of list) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.left -= dt;
    for (const enemy of state.grid.query(s.x, s.y, spec.r + 60, ebNear)) {
      if (enemy.dead || s.hits.includes(enemy.id)) continue;
      const lift = enemy.midboss ? 30 : 8;
      if (dist2(enemy.x, enemy.y - lift, s.x, s.y) > (spec.r + enemy.radius) ** 2) continue;
      s.hits.push(enemy.id);
      ebStrike(state, enemy, spec.hit, 'spikes', s.vx / spec.speed, s.vy / spec.speed, 10);
      if (s.hits.length >= s.pierce) break;
    }
    if (!s.bossHit && ebStrikeBoss(state, s.x, s.y, spec.r, spec.hit * 0.6, 'spikes')) s.bossHit = true;
    if (s.left > 0 && s.hits.length < s.pierce) list[write++] = s;
  }
  list.length = write;
}

// 불덩이: 주인공을 따라가는 네모(대략 화면) 안에서 벽마다 튕긴다
function ebUpdateRoller(state, embers, spec, dt) {
  const { player } = state;
  let ball = embers.roller;
  if (!ball) {
    const a = state.rng.range(0.6, 1.1) + (state.rng.int(0, 3) * Math.PI) / 2;
    ball = embers.roller = { x: player.x, y: player.y - 40, vx: Math.cos(a) * spec.speed, vy: Math.sin(a) * spec.speed, r: spec.r, a: 0, bounces: 0 };
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.a += (ball.vx / spec.r) * dt;
  const left = Math.max(spec.r, player.x - spec.halfW);
  const right = Math.min(state.world.width - spec.r, player.x + spec.halfW);
  const top = Math.max(spec.r, player.y - spec.halfH);
  const bottom = Math.min(state.world.height - spec.r, player.y + spec.halfH);
  let bounced = false;
  if ((ball.x < left && ball.vx < 0) || (ball.x > right && ball.vx > 0)) {
    ball.vx = -ball.vx;
    bounced = true;
  }
  if ((ball.y < top && ball.vy < 0) || (ball.y > bottom && ball.vy > 0)) {
    ball.vy = -ball.vy;
    bounced = true;
  }
  // 주인공이 멀리 달아나면 화면 끝에 붙어 따라온다
  ball.x = clamp(ball.x, left - 30, right + 30);
  ball.y = clamp(ball.y, top - 30, bottom + 30);
  const boss = state.boss;
  if (boss && boss.state !== 'dead' && boss.state !== 'enter' && !boss.airborne && state.t >= (ball.bossAt || 0) && dist2(boss.x, boss.y - 30, ball.x, ball.y) < (boss.radius + spec.r) ** 2) {
    ebStrikeBoss(state, ball.x, ball.y, spec.r, spec.hit, 'roller');
    ball.bossAt = state.t + 0.5;
    ebTurnFrom(ball, boss.x, boss.y - 30, spec.speed);
    bounced = true;
  }
  for (const enemy of state.grid.query(ball.x, ball.y, spec.r + 64, ebNear)) {
    if (enemy.dead || (enemy.rolledUntil || 0) > state.t) continue;
    const lift = enemy.midboss ? 30 : 0;
    const dx = enemy.x - ball.x;
    const dy = enemy.y - lift - ball.y;
    if (dx * dx + dy * dy > (spec.r + enemy.radius) ** 2) continue;
    enemy.rolledUntil = state.t + spec.again;
    const d = Math.hypot(dx, dy) || 1;
    ebStrike(state, enemy, spec.hit, 'roller', dx / d, dy / d, spec.knock);
    if (enemy.midboss) {
      ebTurnFrom(ball, enemy.x, enemy.y - 30, spec.speed);
      bounced = true;
    }
  }
  if (bounced) {
    ball.bounces++;
    emit(state, 'emberBounce', { x: ball.x, y: ball.y });
  }
}
function ebTurnFrom(ball, x, y, speed) {
  const dx = ball.x - x;
  const dy = ball.y - y;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
}

// 종이비행기: 뒤를 따르다가 가까운 적을 들이받는다
function ebUpdateBrood(state, embers, spec, dt) {
  const { player } = state;
  const list = embers.brood;
  while (list.length < spec.count) {
    const i = list.length;
    list.push({ id: newId(state), i, x: player.x, y: player.y + 10, hx: 0, hy: 0, state: 'follow', t: i * 0.2, face: 1 });
  }
  const taken = [];
  for (const b of list) {
    b.t -= dt;
    if (b.state === 'follow') {
      const a = state.t * 1.7 + (b.i / spec.count) * EMBER_TAU; // 머리 위를 돈다
      const tx = player.x + Math.cos(a) * 48;
      const ty = player.y - 6 + Math.sin(a) * 22;
      const k = 1 - Math.exp(-spec.follow * dt);
      const ox = b.x;
      b.x += (tx - b.x) * k;
      b.y += (ty - b.y) * k;
      if (Math.abs(b.x - ox) > 0.05) b.face = b.x > ox ? 1 : -1;
      if (b.t > 0 || state.phase !== 'playing') continue;
      const target = ebBroodTarget(state, spec.range, taken);
      if (!target) {
        b.t = 0.15;
        continue;
      }
      taken.push(target);
      b.state = 'leap';
      b.t = spec.leap;
      b.hx = b.x;
      b.hy = b.y;
      b.tx = target.x;
      b.ty = target.y - (target.midboss || target === state.boss ? 24 : 2);
      b.face = b.tx > b.x ? 1 : -1;
    } else if (b.state === 'leap') {
      const k = clamp(1 - b.t / spec.leap, 0, 1);
      b.x = b.hx + (b.tx - b.hx) * k;
      b.y = b.hy + (b.ty - b.hy) * k;
      b.up = Math.sin(k * Math.PI) * 26;
      if (b.t > 0) continue;
      b.up = 0;
      ebBlast(state, b.x, b.y, spec.r, spec.hit, 'brood', 4);
      emit(state, 'emberBite', { x: b.x, y: b.y });
      b.state = 'follow';
      b.t = spec.rest * gearMult(state, 'cooldown') + b.i * 0.07;
    }
  }
}
// 주인공 가까이의 적 가운데 아직 아무도 안 노린 것
function ebBroodTarget(state, range, taken) {
  const { player } = state;
  let best = null;
  let bestD = range * range;
  for (const enemy of state.grid.query(player.x, player.y, range, ebNear)) {
    if (enemy.dead || enemy.practice || enemy.airborne || taken.includes(enemy)) continue;
    const d = dist2(enemy.x, enemy.y, player.x, player.y);
    if (d < bestD) {
      bestD = d;
      best = enemy;
    }
  }
  const boss = state.boss;
  if (!best && boss && boss.state !== 'dead' && boss.state !== 'enter' && !boss.airborne && dist2(boss.x, boss.y, player.x, player.y) < (range + boss.radius) ** 2) return boss;
  return best;
}

// 파도타기: 쉬지 않고 달리면 k가 차며 빨라지고(emberMult 'speed'), 멈추거나 확 돌아서는 순간 물결이 터진다. 오래 달렸을수록 크다
function ebUpdateSurf(state, embers, spec, dt) {
  if (state.phase !== 'playing') return;
  const { player } = state;
  const { surf } = embers;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > spec.run) surf.k = Math.min(1, surf.k + dt / spec.full);
  else if (speed < spec.stop && surf.k > 0) {
    if (surf.k >= spec.from) {
      const r = lerp(spec.r[0], spec.r[1], surf.k) * gearMult(state, 'area');
      ebBlast(state, player.x, player.y - 6, r, lerp(spec.hit[0], spec.hit[1], surf.k), 'surf', spec.knock);
      emit(state, 'emberBlast', { x: player.x, y: player.y - 6, r, kind: 'surf' });
    }
    surf.k = 0;
  }
}

// 물방울 방패: 막는 일은 emberMult.emberBlock이 하고, 여기서는 터지는 물결과 다시 생기는 때만 맡는다
function ebUpdateGuard(state, embers, spec) {
  const { guard } = embers;
  const { player } = state;
  if (guard.pop) {
    guard.pop = false;
    const r = spec.r * gearMult(state, 'area');
    ebBlast(state, player.x, player.y - 10, r, spec.hit, 'guard', spec.knock);
    emit(state, 'emberBlast', { x: player.x, y: player.y - 10, r, kind: 'guard' });
  }
  if (!guard.up && state.t >= guard.at) {
    guard.up = true;
    emit(state, 'emberGuard', { x: player.x, y: player.y });
  }
}

// 물 소용돌이: 적이 가장 많이 모인 자리에 생겨 둘레의 적을 가운데로 끌어당기고, 끝나면 한 번 솟구친다
function ebUpdateSwirl(state, embers, spec, dt) {
  const { swirl } = embers;
  const { player } = state;
  if (!swirl.on) {
    if (state.phase !== 'playing') return;
    swirl.cd -= dt;
    if (swirl.cd > 0) return;
    const spot = ebSwirlSpot(state, spec);
    if (!spot) {
      swirl.cd = 0.4;
      return;
    }
    Object.assign(swirl, { on: true, x: spot.x, y: spot.y, r: spec.r * gearMult(state, 'area'), t: 0, tick: 0 });
    emit(state, 'emberSwirl', { x: swirl.x, y: swirl.y, r: swirl.r, dur: spec.dur });
  }
  swirl.t += dt;
  const { x, y, r } = swirl;
  for (const enemy of state.grid.query(x, y, r + 30, ebNear)) {
    if (enemy.dead || enemy.midboss || enemy.practice || enemy.airborne) continue;
    const dx = x - enemy.x;
    const dy = y - enemy.y;
    const d = Math.hypot(dx, dy);
    if (d > r || d < 6) continue;
    const step = Math.min(d, spec.pull * (enemy.elite ? 0.35 : 1) * dt);
    enemy.x += (dx / d) * step;
    enemy.y += (dy / d) * step;
  }
  swirl.tick -= dt;
  if (swirl.tick <= 0) {
    swirl.tick += spec.tick;
    ebBlast(state, x, y, r * 0.8, spec.hit, 'swirl', 0);
  }
  if (swirl.t < spec.dur) return;
  swirl.on = false;
  swirl.cd = spec.every * gearMult(state, 'cooldown') - spec.dur;
  ebBlast(state, x, y, r * spec.lastR, spec.last, 'swirl', 6);
  emit(state, 'emberBlast', { x, y, r: r * spec.lastR, kind: 'swirl' });
  if (dist2(x, y, player.x, player.y) > 700 ** 2) swirl.cd = 0.5; // 등대로 돌아온 사이에 멀리서 끝났으면 곧 다시
}
// 가까운 적 가운데 둘레에 적이 가장 많은 자리. 셋이 안 모이면 아무나
function ebSwirlSpot(state, spec) {
  const { player } = state;
  const near = state.grid.query(player.x, player.y, spec.range, []);
  let best = null;
  let most = 0;
  const step = Math.max(1, Math.floor(near.length / 16));
  for (let i = 0; i < near.length; i += step) {
    const enemy = near[i];
    if (enemy.dead || enemy.practice || dist2(enemy.x, enemy.y, player.x, player.y) > spec.range ** 2) continue;
    const n = state.grid.query(enemy.x, enemy.y, spec.r * 0.8, ebNear).length;
    if (n > most) {
      most = n;
      best = enemy;
    }
  }
  if (best) {
    // 그 둘레 적들의 한가운데로(모인 자리의 가장자리에 생기면 반만 끌려왔다)
    let x = 0;
    let y = 0;
    let n = 0;
    for (const enemy of state.grid.query(best.x, best.y, spec.r * 0.8, ebNear)) {
      if (enemy.dead || enemy.practice) continue;
      x += enemy.x;
      y += enemy.y;
      n++;
    }
    x = n ? x / n : best.x;
    y = n ? y / n : best.y;
    // 둘러싸였을 때 내 발밑에 생기면 적을 나에게 끌어온다: 적어도 away만큼 떨어뜨린다
    const dx = x - player.x;
    const dy = y - player.y;
    const d = Math.hypot(dx, dy);
    if (d < spec.away) {
      const ax = d > 12 ? dx / d : (best.x - player.x) / (Math.hypot(best.x - player.x, best.y - player.y) || 1);
      const ay = d > 12 ? dy / d : (best.y - player.y) / (Math.hypot(best.x - player.x, best.y - player.y) || 1);
      x = player.x + ax * spec.away;
      y = player.y + ay * spec.away;
    }
    return { x, y };
  }
  const { boss } = state;
  if (boss && boss.state !== 'dead' && boss.state !== 'enter' && dist2(boss.x, boss.y, player.x, player.y) < (spec.range + boss.radius) ** 2) return boss;
  return null;
}
