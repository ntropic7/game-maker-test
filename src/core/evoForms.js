// v0.27 둘째 진화 12종의 움직임(설계 docs/design/afterlight-v027-embers.md §6). 수치는 config WEAPON_FORMS, 이름 · 설명은 items.js EVOLUTIONS_B.
// 오너 테스트 #7 "캐릭터별 두세 판 하면 새로운 맛이 안 난다": 같은 캐릭터라도 어느 갈래로 진화했는지에 따라 후반 싸움이 달라지게 한다.
// 둘째(B)는 5단계 무기 위에 얹힌다: 무기 코드(combat · weapons · thread · builder)가 정해진 자리에서 여기 함수를 부르고,
// 땅 위에 남는 것(state.formFx: 큰 별 · 불구덩이 · 번지는 얼음 · 포탄 · 작은 지뢰)은 updateForms가 매 틱 돌린다. formFx.beam = 도는 빛기둥.
// 난수는 쓰지 않는다: 자리는 적이 몰린 곳이나 좌표에서 정해 같은 판이 그대로 재현된다. 그림은 render/formFx.js.
import { WEAPON_FORMS, PIO_WEAPONS } from './config.js';
import { dist2, distToSegment, clamp } from './math.js';
import { aimBody, aimBoss, aimPart, aimSpot, aimWho } from './aim.js';
import { emit } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { forgePace, forgeSize, gearMult, metaMult, metaAdd, isFormB, weaponPower, weaponHaste } from './items.js';
import { haloHeld } from './legend.js';
import { elMold, evoSpec } from './kit.js';
import { castArea } from './casts.js';

const evQuery = [];
const evNear = [];
const EV_TWO_PI = Math.PI * 2;

const evBoss = state => {
  const boss = state.boss;
  return boss && boss.state !== 'dead' && boss.state !== 'enter' && !boss.airborne ? boss : null;
};
const evHits = enemy => !enemy.dead && !enemy.practice && !enemy.airborne;

// 원 안 모두에게 피해. 반환: 쓰러뜨린 수. onHit(enemy)은 살아남은 적에게
function evBlast(state, x, y, r, damage, cause, { knock = 0, bossScale = 1, onHit = null } = {}) {
  let kills = 0;
  for (const enemy of state.grid.query(x, y, r + 40, evQuery)) {
    if (!evHits(enemy)) continue;
    const reach = r + enemy.radius * 0.5;
    const d2 = dist2(enemy.x, enemy.y, x, y);
    if (d2 > reach * reach) continue;
    const d = Math.sqrt(d2) || 1;
    if (damageEnemy(state, enemy, damage * (enemy.midboss || enemy.radius >= 40 ? bossScale : 1), cause, (enemy.x - x) / d, (enemy.y - y) / d, knock)) kills++;
    else if (onHit) onHit(enemy);
  }
  const boss = evBoss(state);
  if (boss && dist2(boss.x, boss.y - 20, x, y) < (r + boss.radius) ** 2) damageBoss(state, damage * bossScale, 'loop', cause);
  return kills;
}

// (x, y)에서 range 안 적 가운데 둘레 r 안에 다른 적이 가장 많은 적(가까운 순 tries마리만 견준다). 없으면 null
// v0.40 보스가 닿는 곳에 있으면 떼와 번갈아 보스를 고른다(aim.aimSpot)
// mob = true면 보스를 빼고 떼만 본다(떼를 맡은 거신)
function evCrowded(state, x, y, range, r, tries, mob = false) {
  const foe = state.draft && !mob ? aimSpot(state, x, y, range, r) : null;
  if (foe) return { x: foe.x, y: aimBody(foe), n: 5 };
  evNear.length = 0;
  for (const enemy of state.grid.query(x, y, range, evQuery)) {
    if (!evHits(enemy) || (mob && enemy.midboss)) continue;
    const d2 = dist2(enemy.x, enemy.y, x, y);
    if (d2 <= range * range) evNear.push({ x: enemy.x, y: enemy.y, d2, weight: enemy.midboss ? 5 : enemy.hull ? 4 : 1 });
  }
  const boss = mob ? null : evBoss(state);
  if (boss && dist2(boss.x, boss.y, x, y) <= range * range) evNear.push({ x: boss.x, y: boss.y - 20, d2: dist2(boss.x, boss.y, x, y), weight: 5 });
  if (!evNear.length) return null;
  evNear.sort((a, b) => a.d2 - b.d2);
  // 가까운 몇에만 치우치지 않게 고르게 건너뛰며 견준다
  const step = Math.max(1, Math.floor(evNear.length / tries));
  let best = null;
  let bestN = -1;
  for (let i = 0; i < evNear.length; i += step) {
    const spot = evNear[i];
    let n = 0;
    for (const other of evNear) if (dist2(other.x, other.y, spot.x, spot.y) <= r * r) n += other.weight;
    if (n > bestN) {
      bestN = n;
      best = spot;
    }
  }
  return { x: best.x, y: best.y, n: bestN };
}

// ───────── 피오 ─────────
// 빛기둥(빛탄): 부챗살 대신 굵은 빛줄기 한 쌍(앞뒤)이 등대처럼 내 둘레를 돈다. 닿은 적을 모두 꿰뚫고 바깥으로 크게 밀어낸다(push).
// 미는 힘이 이 갈래의 목숨줄이다. 부챗살은 1초에 서른 발 넘게 맞히며 코앞의 나방을 계속 밀어내는데, 처음 만든 '겨눠 쏘는 한 줄기'와
// 살짝만 미는 도는 빛은 처치 수가 같아도 더 많이 맞아서 봇이 곧 쓰러졌다(같은 시드 스무 짝: 부챗살 15승 · 한 줄기 5승). 피해를 올려도 같았다.
export function sweepPillar(state, dt) {
  if (state.phase !== 'playing') return;
  const spec = WEAPON_FORMS.split;
  const { player } = state;
  const fx = state.formFx;
  const beam = fx.beam || (fx.beam = { a: -Math.PI / 2, x: 0, y: 0, length: 0, width: 0, rate: 0, turn: 0, hits: 0, kills: 0, hitAt: state.t, bossAt: -9 });
  beam.x = player.x;
  beam.y = player.y - 8;
  beam.length = spec.length * metaMult(state, 'pioRange') * elMold(state, 'split', 'reach');
  // 피오 특기 부채살(pioExtra)은 갈래 대신 굵기로 바뀐다
  beam.width = spec.width * gearMult(state, 'area') * (1 + 0.15 * metaAdd(state, 'pioExtra')) * elMold(state, 'split', 'size');
  beam.rate = spec.spin / (gearMult(state, 'cooldown') * metaMult(state, 'pioCooldown') * weaponHaste(state) * elMold(state, 'split', 'every'));
  beam.a = (beam.a + beam.rate * dt) % EV_TWO_PI;
  const cos = Math.cos(beam.a);
  const sin = Math.sin(beam.a);
  const half = beam.width / 2;
  const gap = (Math.PI / beam.rate) * 0.6; // 한 번 지나갈 때 한 번만 맞는다(앞뒤 두 줄기라 반 바퀴마다 다시)
  const damage = spec.damage * gearMult(state, 'damage') * weaponPower(state, 'split');
  const on = (x, y, r) => Math.abs(x * cos + y * sin) < beam.length + r * 0.7 && Math.abs(y * cos - x * sin) < half + r * 0.7;
  for (const enemy of state.grid.query(player.x, player.y, beam.length + 40, evQuery)) {
    if (!evHits(enemy) || (enemy.beamAt !== undefined && state.t - enemy.beamAt < gap)) continue;
    const x = enemy.x - beam.x;
    const y = enemy.y - (enemy.midboss ? 30 : 0) - beam.y;
    if (!on(x, y, enemy.radius)) continue;
    enemy.beamAt = state.t;
    beam.hitAt = state.t;
    beam.hits++;
    const d = Math.hypot(x, y) || 1;
    if (damageEnemy(state, enemy, damage * (enemy.midboss ? spec.bossScale : 1), 'pillar', x / d, y / d, 0)) beam.kills++;
    else if (!enemy.midboss) {
      // 순간이동처럼 튀지 않게 속도로 민다(합쳐서 push ÷ 6만큼 밀린다). 도는 쪽으로도 조금 쓸려 간다. 우두머리는 덜 밀린다
      const push = spec.push * (enemy.elite ? 0.4 : 1);
      enemy.kvx = (x / d - (y / d) * 0.3) * push;
      enemy.kvy = (y / d + (x / d) * 0.3) * push;
    }
  }
  const boss = evBoss(state);
  if (boss && state.t - beam.bossAt >= gap && on(boss.x - beam.x, boss.y - 30 - beam.y, boss.radius)) {
    beam.bossAt = state.t;
    beam.hitAt = state.t;
    beam.hits++;
    damageBoss(state, damage * spec.bossScale, 'shot', 'pillar');
  }
  // 반 바퀴마다 한 번 알린다(소리 · 불티)
  beam.turn += beam.rate * dt;
  if (beam.turn >= Math.PI) {
    beam.turn -= Math.PI;
    emit(state, 'pillar', { x: Math.round(beam.x), y: Math.round(beam.y), a: beam.a, length: Math.round(beam.length), width: Math.round(beam.width), hits: beam.hits, kills: beam.kills });
    beam.hits = 0;
    beam.kills = 0;
  }
}

// 튀는 반딧불: 방금 맞힌 적에게서 가장 가까운 다른 적으로 곧장 꺾는다. 반환: 튀었나(아니면 부르는 쪽이 탄을 없앤다)
export function hopFirefly(state, shot, enemy) {
  const spec = WEAPON_FORMS.firefly;
  if (!(shot.hops > 0)) return false;
  let next = null;
  let best = spec.hop * spec.hop;
  for (const other of state.grid.query(shot.x, shot.y, spec.hop, evQuery)) {
    if (!evHits(other) || other === enemy || other.id === shot.hopFrom) continue;
    const d2 = dist2(other.x, other.y, shot.x, shot.y);
    if (d2 < best) {
      best = d2;
      next = other;
    }
  }
  if (!next) return false;
  shot.hops -= 1;
  shot.hopFrom = shot.hitId;
  shot.hitId = enemy ? enemy.id : 0;
  shot.target = next;
  const a = Math.atan2(next.y - shot.y, next.x - shot.x);
  shot.vx = Math.cos(a) * spec.speed;
  shot.vy = Math.sin(a) * spec.speed;
  shot.life = Math.max(shot.life, spec.life);
  emit(state, 'fireflyHop', { x0: Math.round(shot.x), y0: Math.round(shot.y), x1: Math.round(next.x), y1: Math.round(next.y), left: shot.hops });
  return true;
}

// 던지는 등불: every초마다 모든 등불이 far까지 나갔다 돌아온다. 반환 { k(0~1 뻗은 정도), damage(배율), hitR, gap } 또는 null(평소)
export function tossOrbit(state, fx, dt, live) {
  const spec = WEAPON_FORMS.orbit;
  if (fx.tossAt === undefined) {
    fx.tossAt = 0.8;
    fx.tossT = -1;
  }
  if (fx.tossT < 0) {
    if (live) fx.tossAt -= dt;
    if (fx.tossAt > 0) return null;
    fx.tossT = 0;
    emit(state, 'orbitToss', { x: state.player.x, y: state.player.y - 14, dur: spec.dur, far: spec.far * gearMult(state, 'area') });
  }
  fx.tossT += dt;
  const k = fx.tossT / spec.dur;
  if (k >= 1) {
    fx.tossT = -1;
    fx.tossAt = spec.every * gearMult(state, 'cooldown') * metaMult(state, 'pioCooldown') * weaponHaste(state) - spec.dur;
    if (fx.tossAt < 0.4) fx.tossAt = 0.4;
    return null;
  }
  return { k: Math.sin(k * Math.PI), damage: spec.damageScale, hitR: spec.hitR, gap: spec.gap };
}

// 큰 별(별똥별): 가장 몰린 곳에 커다란 별 하나(warn초 예고) → 불구덩이. 별똥별 5단계의 쏟아지는 별을 대신한다.
// v0.30 유성우는 쏟아지는 작은 운석 사이에 every초마다 하나 부른다
export function callBigStar(state, fx, dt, every = WEAPON_FORMS.meteor.every) {
  const spec = WEAPON_FORMS.meteor;
  fx.starCd = (fx.starCd ?? 0.5) - dt;
  if (fx.starCd > 0) return;
  const { player } = state;
  const r = spec.radius * gearMult(state, 'area');
  const spot = evCrowded(state, player.x, player.y, spec.range, r * 0.8, spec.tries);
  if (!spot) {
    fx.starCd = PIO_WEAPONS.meteor.retry;
    return;
  }
  fx.starCd += every * gearMult(state, 'cooldown') * metaMult(state, 'pioCooldown') * weaponHaste(state);
  fx.meteorSeq = (fx.meteorSeq || 0) + 1;
  const star = {
    id: fx.meteorSeq, x: Math.round(spot.x), y: Math.round(spot.y), at: state.t, impactAt: state.t + spec.warn, r,
    damage: spec.damage * gearMult(state, 'damage') * weaponPower(state, 'meteor'),
  };
  state.formFx.stars.push(star);
  emit(state, 'bigStarWarn', { id: star.id, x: star.x, y: star.y, r, dur: spec.warn });
}

// ───────── 다올 ─────────
// 질긴 빛실에 걸린 적: 잠깐 묶인다(한 적은 gap초에 한 번)
export function silkHold(state, enemy) {
  const spec = WEAPON_FORMS.silk;
  if (enemy.midboss || (enemy.silkAt !== undefined && state.t - enemy.silkAt < spec.gap)) return;
  enemy.silkAt = state.t;
  const hold = spec.hold * gearMult(state, 'duration');
  enemy.stun = Math.max(enemy.stun || 0, hold);
  enemy.silkUntil = state.t + hold; // 그림: 실에 감긴 고리
}

// 불기둥(불 장판): 장판마다 하나씩 차례로. 장판 안 적 가운데 가장 몰린 자리에서 솟는다. 반환: 쓰러뜨린 수(장판 처치로 센다)
export function pillarField(state, ring, inside, dt, bossIn) {
  const spec = WEAPON_FORMS.blaze;
  ring.pillarCd = (ring.pillarCd ?? 0.4) - dt;
  if (ring.pillarCd > 0) return 0;
  const alive = inside.filter(enemy => evHits(enemy) && !haloHeld(state, enemy));
  if (!alive.length && !bossIn) {
    ring.pillarCd = spec.retry;
    return 0;
  }
  ring.pillarCd = spec.every * gearMult(state, 'cooldown') * weaponHaste(state);
  const r = spec.radius * gearMult(state, 'area') * metaMult(state, 'daolField');
  let spot = bossIn ? { x: state.boss.x, y: state.boss.y } : alive[0];
  let bestN = bossIn ? 5 : -1;
  for (let i = 0; i < alive.length; i += Math.max(1, Math.floor(alive.length / 8))) {
    let n = 0;
    for (const other of alive) if (dist2(other.x, other.y, alive[i].x, alive[i].y) <= r * r) n += other.midboss ? 5 : 1;
    if (n > bestN) {
      bestN = n;
      spot = alive[i];
    }
  }
  const x = Math.round(spot.x);
  const y = Math.round(spot.y);
  const damage = spec.damage * gearMult(state, 'damage') * weaponPower(state, 'blaze');
  const kills = evBlast(state, x, y, r, damage, 'firePillar', { bossScale: spec.bossScale, onHit: enemy => { if (!enemy.midboss) enemy.stun = Math.max(enemy.stun || 0, spec.stun); } });
  emit(state, 'firePillar', { x, y, r, kills });
  return kills;
}

// 번지는 얼음: 방금 언 적들의 자리에서 시작한다(한꺼번에 seeds곳까지)
export function seedFrost(state, enemies, gen = 1) {
  if (!isFormB(state, 'iceField')) return;
  const spec = WEAPON_FORMS.iceField;
  const list = state.formFx.frost;
  for (const enemy of enemies) {
    if (enemy.dead || list.length >= spec.seeds) break;
    enemy.iceFormAt = state.t;
    list.push({ x: enemy.x, y: enemy.y, at: state.t + spec.delay, gen });
  }
}
function stepFrost(state) {
  const spec = WEAPON_FORMS.iceField;
  const list = state.formFx.frost;
  if (!list.length) return;
  const r = spec.radius * gearMult(state, 'area');
  const freeze = spec.time * gearMult(state, 'duration');
  const damage = spec.damage * gearMult(state, 'damage') * weaponPower(state, 'iceField');
  const due = list.filter(item => state.t >= item.at);
  if (!due.length) return;
  state.formFx.frost = list.filter(item => state.t < item.at);
  for (const seed of due) {
    const points = [];
    const caught = [];
    for (const enemy of state.grid.query(seed.x, seed.y, r + 24, evQuery)) {
      if (!evHits(enemy) || (enemy.iceFormAt !== undefined && state.t - enemy.iceFormAt < spec.gap)) continue;
      if (dist2(enemy.x, enemy.y, seed.x, seed.y) > r * r) continue;
      enemy.iceFormAt = state.t;
      caught.push(enemy);
      if (caught.length >= 7) break; // 한 자리에서 일곱까지(사방으로 눈에 보이게 번질 만큼만)
    }
    for (const enemy of caught) {
      points.push({ x: Math.round(enemy.x), y: Math.round(enemy.y) });
      if (damageEnemy(state, enemy, damage, 'iceSpread', 0, 0, 0)) continue;
      if (enemy.midboss) continue;
      enemy.stun = Math.max(enemy.stun || 0, freeze);
      enemy.frozenUntil = Math.max(enemy.frozenUntil || 0, state.t + freeze);
    }
    if (points.length) {
      emit(state, 'iceSpread', { x: Math.round(seed.x), y: Math.round(seed.y), points, gen: seed.gen });
      if (seed.gen < spec.gens) seedFrost(state, caught, seed.gen + 1);
    }
  }
}

// 번개 그물(번개 장판): 번개가 붙은 장판의 가운데끼리(먼저 깔린 순서로, 셋부터는 둥글게) 번개로 잇는다. 다올이 가까우면 다올까지.
// 줄에 닿은 적은 every초마다 맞는다. 반환: 쓰러뜨린 수
export function netFields(state, dt) {
  const spec = WEAPON_FORMS.zapField;
  const fx = state.formFx;
  const rings = isFormB(state, 'zapField') ? state.thread.loops.filter(ring => ring.zap) : [];
  if (!rings.length) {
    fx.net = null;
    return 0;
  }
  const { player } = state;
  const links = [];
  const join = (a, b, reach) => {
    if (dist2(a.x, a.y, b.x, b.y) <= reach * reach) links.push({ x0: a.x, y0: a.y, x1: b.x, y1: b.y });
  };
  const nodes = rings.map(ring => ({ x: ring.cx, y: ring.cy }));
  for (let i = 1; i < nodes.length; i++) join(nodes[i - 1], nodes[i], spec.reach);
  if (nodes.length > 2) join(nodes[nodes.length - 1], nodes[0], spec.reach);
  join(nodes[nodes.length - 1], { x: player.x, y: player.y - 10 }, spec.hero);
  if (!fx.net) fx.net = { links, cd: 0.2, hitAt: -9 };
  fx.net.links = links;
  if (!links.length) return 0;
  fx.net.cd -= dt;
  if (fx.net.cd > 0) return 0;
  fx.net.cd = spec.every * gearMult(state, 'cooldown') * weaponHaste(state);
  fx.net.hitAt = state.t;
  const half = spec.half * gearMult(state, 'area');
  const damage = spec.damage * gearMult(state, 'damage') * weaponPower(state, 'zapField');
  const seen = new Set();
  let kills = 0;
  let bossHit = false;
  const boss = evBoss(state);
  for (const link of links) {
    const mx = (link.x0 + link.x1) / 2;
    const my = (link.y0 + link.y1) / 2;
    const reach = Math.hypot(link.x1 - link.x0, link.y1 - link.y0) / 2 + half + 40;
    for (const enemy of state.grid.query(mx, my, reach, evQuery)) {
      if (!evHits(enemy) || seen.has(enemy) || haloHeld(state, enemy)) continue;
      if (distToSegment(enemy.x, enemy.y - 6, link.x0, link.y0, link.x1, link.y1) > half + enemy.radius * 0.5) continue;
      seen.add(enemy);
      if (damageEnemy(state, enemy, damage * (enemy.midboss ? spec.bossScale : 1), 'net', 0, 0, 0)) kills++;
    }
    if (!bossHit && boss && distToSegment(boss.x, boss.y - 20, link.x0, link.y0, link.x1, link.y1) < half + boss.radius) {
      bossHit = true;
      damageBoss(state, damage * spec.bossScale, 'loop');
    }
  }
  if (seen.size || bossHit) emit(state, 'netZap', { hits: seen.size + (bossHit ? 1 : 0), kills, x: Math.round(player.x), y: Math.round(player.y) });
  return kills;
}

// ───────── 도담 ─────────
// 대포 포탑: 가장 몰린 곳으로 포탄을 띄운다. 반환: 다음 발사까지(초), 과녁이 없으면 0
export function fireShell(state, turret) {
  const spec = WEAPON_FORMS.turret;
  const r = spec.radius * gearMult(state, 'area') * forgeSize(state, 'turret') * elMold(state, 'turret', 'size') * (state.draft ? evoSpec(state, 'turret').size : 1);
  aimWho(state, 'turret');
  const spot = evCrowded(state, turret.x, turret.y, spec.range * elMold(state, 'turret', 'reach'), r * 0.8, spec.tries);
  if (!spot) return 0;
  const x = Math.round(spot.x);
  const y = Math.round(spot.y);
  turret.aim = Math.atan2(y - (turret.y - 14), x - turret.x);
  turret.shellAt = state.t; // 그림: 쏘는 순간 움찔
  const count = state.draft ? evoSpec(state, 'turret').shells : 1; // v0.36 각성하면 세 발이 겨눈 자리와 그 양옆에 차례로 떨어진다
  for (let i = 0; i < count; i++) {
    const side = i ? (i % 2 ? 1 : -1) * r * 1.25 : 0;
    state.formFx.shells.push({
      id: (state.formFx.seq = (state.formFx.seq || 0) + 1), x0: turret.x, y0: turret.y - 18, x: Math.round(x - Math.sin(turret.aim) * side), y: Math.round(y + Math.cos(turret.aim) * side),
      at: state.t + i * 0.08, hitAt: state.t + spec.flight + i * 0.08, r, damage: spec.damage * gearMult(state, 'damage') * weaponPower(state, 'turret'),
    });
  }
  emit(state, 'shellShot', { id: turret.id, x: turret.x, y: turret.y - 18, tx: x, ty: y, dur: spec.flight });
  // 포탑끼리 한꺼번에 같은 곳을 쏘지 않게 포탑 번호로 조금씩 어긋난다
  return spec.every * (1 + ((turret.id % 4) - 1.5) * 0.06) * gearMult(state, 'cooldown') * weaponHaste(state) * forgePace(state, 'turret') * elMold(state, 'turret', 'every');
}

// 튀는 지뢰: 터진 자리에서 작은 지뢰 넷이 사방으로 튀어 delay초 뒤 터진다
export function scatterBomblets(state, mine, radius, damage) {
  const spec = WEAPON_FORMS.mine;
  const base = (((Math.round(mine.x) * 7 + Math.round(mine.y) * 13) % 90) * Math.PI) / 180;
  const reach = spec.reach * gearMult(state, 'area');
  const list = [];
  for (let i = 0; i < spec.pieces; i++) {
    const a = base + (i * EV_TWO_PI) / spec.pieces;
    const piece = {
      x0: mine.x, y0: mine.y, x: clamp(mine.x + Math.cos(a) * reach, 10, state.world.width - 10), y: clamp(mine.y + Math.sin(a) * reach, 10, state.world.height - 10),
      at: state.t, hitAt: state.t + spec.delay + i * 0.05, r: radius * spec.radiusScale, damage: damage * spec.damageScale,
    };
    state.formFx.bomblets.push(piece);
    list.push({ x: Math.round(piece.x), y: Math.round(piece.y) });
  }
  emit(state, 'bomblets', { x: Math.round(mine.x), y: Math.round(mine.y), pieces: list, dur: spec.delay });
}

// 회오리 토템: 둘레 적을 끌어당기며 돌린다(큰 적은 조금만, 막 보스는 그대로)
export function swirlTotem(state, totem, dt) {
  const spec = WEAPON_FORMS.totem;
  const r = spec.pull * gearMult(state, 'area') * forgeSize(state, 'totem') * elMold(state, 'totem', 'reach');
  totem.swirl = r; // 그림
  for (const enemy of state.grid.query(totem.x, totem.y, r + 20, evQuery)) {
    if (!evHits(enemy) || enemy.midboss || enemy.stun > 0.5) continue;
    const dx = totem.x - enemy.x;
    const dy = totem.y - enemy.y;
    const d = Math.hypot(dx, dy);
    if (d > r || d < 16) continue;
    const heavy = enemy.elite || enemy.radius > 18 ? spec.heavy : 1;
    const pull = spec.speed * heavy * dt;
    const turn = spec.swirl * heavy * dt * (0.4 + 0.6 * (d / r));
    enemy.x += (dx / d) * pull - (dy / d) * turn;
    enemy.y += (dy / d) * pull + (dx / d) * turn;
  }
}

// v0.40 거신이 설 자리. 몸이 보스만큼 커서, 보스 자리로 곧장 걸어가면 나와 보스 사이를 막고 서서 보스가 절반 가까이 가려졌다
// (시험장 46~53%. 다른 무기 서른여섯은 모두 14% 아래다). 그래서 일을 나눈다:
// - 첫째는 보스의 어깨 뒤에서 밟는다(보스가 앞에 그려져 온몸이 보인다). 둘째는 떼 한가운데, 셋째는 보스의 반대쪽 어깨
// - 보스가 없으면 모두 떼로 간다
const GIANT = Object.freeze({ side: 1.6, back: 0.6, reach: 0.84, leap: 260 }); // 어깨 자리(보스 몸집의 배수) · 밟아서 닿는 거리의 몫 · 이 안의 보스 곁에는 바로 내려선다
const giantStomp = state => WEAPON_FORMS.scarecrow.stompR * gearMult(state, 'area') * forgeSize(state, 'scarecrow') * elMold(state, 'scarecrow', 'size') * (state.draft ? evoSpec(state, 'scarecrow').size : 1);

function giantSpot(state, crow, look) {
  const { player } = state;
  const { near } = WEAPON_FORMS.scarecrow;
  aimWho(state, 'scarecrow');
  const foe = state.draft && !crow.mob ? aimPart(state, crow.x, crow.y, look) || aimBoss(state, crow.x, crow.y, look) : null;
  let x = player.x + near;
  let y = player.y;
  if (foe) {
    const key = foe.id ?? foe.type;
    if (crow.sideOf !== key) {
      const mate = state.builds.scarecrows.find(other => other !== crow && other.sideOf === key);
      crow.sideOf = key;
      crow.side = mate ? -mate.side : crow.x < foe.x ? -1 : 1;
    }
    x = foe.x + crow.side * Math.min(foe.radius * GIANT.side, (giantStomp(state) + foe.radius * 0.6) * GIANT.reach);
    y = foe.y - foe.radius * GIANT.back;
  } else {
    crow.sideOf = undefined;
    const spot = evCrowded(state, crow.x, crow.y, look, 110, 10, Boolean(crow.mob));
    if (spot) ({ x, y } = spot);
  }
  // 도담 곁(near)으로는 오지 않는다: 적을 도담에게 끌고 오면 약해진다(v0.21 QA)
  const dx = x - player.x;
  const dy = y - player.y;
  const d = Math.hypot(dx, dy);
  if (d < near) {
    x = player.x + (d > 1 ? dx / d : 1) * near;
    y = player.y + (d > 1 ? dy / d : 0) * near;
  }
  return { x, y };
}

// 새 거신이 내려설 곳. 발밑에서 걸어 나가면 내 둘레와 보스를 한참 가린다. 반환에 맡은 일(mob)과 쪽(side)이 함께 있다(builder.raiseBuild가 싣는다)
export function giantLand(state) {
  const { player } = state;
  const list = state.builds.scarecrows;
  const mobs = list.filter(crow => crow.mob).length;
  const seat = { x: player.x, y: player.y, mob: mobs < list.length - mobs };
  const { x, y } = giantSpot(state, seat, GIANT.leap);
  return { ...seat, x, y };
}

// 걷는 허수아비(거신): 맡은 자리로 걸어가며 stomp초마다 발을 굴러 둘레를 때린다. 반환: 쓰러뜨린 수
export function walkScarecrow(state, crow, dt) {
  const spec = WEAPON_FORMS.scarecrow;
  if (crow.walkAt === undefined || state.t >= crow.walkAt) {
    crow.walkAt = state.t + spec.retarget;
    const spot = giantSpot(state, crow, spec.look);
    crow.tx = spot.x;
    crow.ty = spot.y;
  }
  const dx = crow.tx - crow.x;
  const dy = crow.ty - crow.y;
  const d = Math.hypot(dx, dy);
  crow.walking = d > 6;
  if (crow.walking) {
    const stepLen = Math.min(d, spec.speed * elMold(state, 'scarecrow', 'reach') * dt);
    crow.x = clamp(crow.x + (dx / d) * stepLen, 20, state.world.width - 20);
    crow.y = clamp(crow.y + (dy / d) * stepLen, 20, state.world.height - 20);
    if (Math.abs(dx) > 2) crow.flip = dx < 0;
  }
  if (crow.stompAt === undefined) crow.stompAt = state.t + spec.stomp;
  if (crow.echo && state.t >= crow.echo.at) { // v0.36 각성한 거신: 밟은 자리에서 땅울림이 한 번 더 넓게 퍼진다
    const { x, y, r, damage } = crow.echo;
    crow.echo = null;
    const { push, toss, stun } = evoSpec(state, 'scarecrow');
    const before = state.stats.kills;
    castArea(state, x, y, r, r * 0.86, damage, 'stomp', { push, toss, stun });
    emit(state, 'crowStomp', { x: Math.round(x), y: Math.round(y), r, kills: state.stats.kills - before, second: true });
  }
  if (state.t < crow.stompAt) return 0;
  crow.stompAt = state.t + spec.stomp * gearMult(state, 'cooldown') * weaponHaste(state) * forgePace(state, 'scarecrow') * elMold(state, 'scarecrow', 'every');
  const { push, toss, stun, echo, echoAt } = evoSpec(state, 'scarecrow');
  crow.stompedAt = state.t;
  const r = giantStomp(state);
  const damage = spec.stompDamage * gearMult(state, 'damage') * weaponPower(state, 'scarecrow');
  const before = state.stats.kills;
  if (state.draft) castArea(state, crow.x, crow.y, r, r * 0.86, damage, 'stomp', { push, toss, stun });
  const kills = state.draft ? state.stats.kills - before : evBlast(state, crow.x, crow.y, r, damage, 'stomp');
  if (state.draft && echo) crow.echo = { at: state.t + echoAt, x: crow.x, y: crow.y, r: r * echo, damage: damage * 0.8 };
  emit(state, 'crowStomp', { x: Math.round(crow.x), y: Math.round(crow.y), r, kills });
  return kills;
}

// ───────── 매 틱: 땅 위에 남은 것(sim.stepNight가 무기 뒤에 부른다) ─────────
export function updateForms(state, dt) {
  const fx = state.formFx;
  if (!fx || state.phase !== 'playing') return;
  if (fx.stars.length) {
    for (const star of fx.stars) if (state.t >= star.impactAt) landStar(state, star);
    fx.stars = fx.stars.filter(star => state.t < star.impactAt);
  }
  if (fx.craters.length) stepCraters(state, dt);
  if (fx.frost.length) stepFrost(state);
  if (fx.shells.length) {
    const spec = WEAPON_FORMS.turret;
    for (const shell of fx.shells) {
      if (state.t < shell.hitAt) continue;
      const { push, toss, stun, boss } = evoSpec(state, 'turret');
      const kills = state.draft ? castArea(state, shell.x, shell.y, shell.r, shell.r, shell.damage, 'shell', { push, toss, stun, boss })
        : evBlast(state, shell.x, shell.y, shell.r, shell.damage, 'shell', { knock: 8, bossScale: spec.bossScale });
      emit(state, 'shellBoom', { x: shell.x, y: shell.y, r: shell.r, kills });
    }
    fx.shells = fx.shells.filter(shell => state.t < shell.hitAt);
  }
  if (fx.bomblets.length) {
    const exp = state.stats.exp;
    for (const piece of fx.bomblets) {
      if (state.t < piece.hitAt) continue;
      const kills = evBlast(state, piece.x, piece.y, piece.r, piece.damage, 'bomblet', { knock: 4 });
      if (exp && exp.mineKills !== undefined) exp.mineKills += kills;
      emit(state, 'bombletBoom', { x: Math.round(piece.x), y: Math.round(piece.y), r: piece.r, kills });
    }
    fx.bomblets = fx.bomblets.filter(piece => state.t < piece.hitAt);
  }
}

function landStar(state, star) {
  const spec = WEAPON_FORMS.meteor;
  const kills = evBlast(state, star.x, star.y, star.r, star.damage, 'meteor', { knock: 16, bossScale: spec.bossScale });
  const until = state.t + spec.burn * gearMult(state, 'duration');
  state.formFx.craters.push({ id: star.id, x: star.x, y: star.y, r: star.r * 0.82, at: state.t, until });
  emit(state, 'bigStarFall', { id: star.id, x: star.x, y: star.y, r: star.r, kills, until });
}

function stepCraters(state, dt) {
  const spec = WEAPON_FORMS.meteor;
  const dps = spec.dps * gearMult(state, 'damage') * weaponPower(state, 'meteor');
  const boss = evBoss(state);
  for (const crater of state.formFx.craters) {
    for (const enemy of state.grid.query(crater.x, crater.y, crater.r + 24, evQuery)) {
      if (!evHits(enemy)) continue;
      const reach = crater.r + enemy.radius * 0.4;
      if (dist2(enemy.x, enemy.y, crater.x, crater.y) > reach * reach) continue;
      enemy.burnUntil = Math.max(enemy.burnUntil || 0, state.t + 0.2);
      damageEnemy(state, enemy, dps * dt, 'crater', 0, 0, 0);
    }
    if (boss && dist2(boss.x, boss.y - 10, crater.x, crater.y) < (crater.r + boss.radius * 0.6) ** 2) damageBoss(state, dps * dt, 'loop', 'crater');
  }
  state.formFx.craters = state.formFx.craters.filter(crater => state.t < crater.until);
}
