// v0.35 갯마을 항해의 규칙(설계 docs/design/afterlight-v035-voyage.md).
//   무기와 대포로 해적선에 금을 낸다 → 금빛으로 빛나는 배 가까이 가면 뱃머리가 저절로 내닫아 부순다(충파) → 물결과 일제 포격이
//   둘레의 배에 또 금을 낸다 → 갇힌 사람이 날아와 탄다 → 탄 사람만큼 배가 커지고, 몇 사람마다 하트가 찬다. 공격이 곧 버티는 길이다.
//   다 큰 배(거북선)는 쪽배쯤은 금이 가지 않았어도 그대로 부순다(VOYAGE_FOES crush).
// 색의 약속: 금빛 = 들이받는다 · 붉은빛 = 피한다 · 작은 것은 배에 깔린다 · 멀쩡한 배에 부딪치면 다친다.
// 배 몰기와 창은 voyageHelm.js, 몸 셈은 voyageHull.js, 적의 움직임은 voyageFoes.js, 구간과 갈림길은 voyageRoute.js, 보스는 voyageBoss.js.
import { SHIP_GEAR, VOYAGE, VOYAGE_CROWD, VOYAGE_FOES, VOYAGE_GUN, VOYAGE_SHIPS, VOYAGE_LEGS } from './voyageTable.js';
import { voyDeck, voyGap, voyHurtBy, voyPointGap, voyShip } from './voyageHull.js';
import { emit, newId } from './run.js';
import { mothUnit, spawnEnemy } from './enemies.js';
import { damageEnemy, killEnemy } from './damage.js';
import { healPlayer, hurtPlayer } from './player.js';
import { addPickup } from './loot.js';
import { queueEmber } from './embers.js';
import { metaNoteSealBanked } from './meta.js';
import { clamp } from './math.js';

const VOY_CARD_HOLD = 2.3; // 배가 커지는 모습을 본 다음 장비 창을 연다

export function setupVoyage(state) {
  if (!state.night.voyage || state.experiment === 'thread' || state.experiment === 'graze') return;
  const x = VOYAGE.width / 2;
  const y = VOYAGE.height - VOYAGE.start;
  const { player, lighthouse } = state;
  player.x = lighthouse.x = x;
  player.y = lighthouse.y = y;
  state.trail = [{ x, y }];
  state.line = [];
  state.lost = [];
  state.voyage = {
    cam: { x, y: y - VOYAGE.rest },
    vy: -VOYAGE.scroll * 0.4,
    pace: 1,
    stream: 1, // 창이 멈춘 동안 물이 흐르는 빠르기(그림)
    flow: 0,
    trip: 0,
    stage: 0,
    turn: 0,
    lean: 0,
    stick: 0,
    stickX: 0,
    stickY: 0,
    pushX: 0,
    pushY: 0,
    driftX: 0, // 물살 · 바람이 미는 빠르기(voyageWater.js가 매 틱 적는다)
    driftY: 0,
    drops: [], // 하늘에서 떨어지는 것(벼락 · 별)
    sails: 1, // 쌍돛
    slow: 1,
    slowUntil: 0,
    lunge: null,
    lungeAt: 0,
    safeUntil: 0,
    galeUntil: 0,
    chain: 0, // 이어 부순 배(세기 · 소리에 쓰는 값이라 VOYAGE.ram.chainMax에서 멈춘다)
    streak: 0, // 이어 부순 배를 끝까지 센 것(화면 글자 · 기록)
    chainUntil: 0,
    bestChain: 0, // streak의 가장 큰 값
    rams: 0,
    rammed: {}, // 한 번 들이받아 본 보스의 몸(claw · arm · head): 안내 한 줄은 그때까지만
    cracks: 0,
    sunk: 0, // 못 부수고 놓친 배
    crushed: 0,
    downed: 0, // 피오의 탄환이 떨어뜨린 포탄
    parried: 0, // 달려들며 튕겨 낸 포탄
    saved: 0,
    log: [], // 판 기록 [[때, 일]]: 구간 · 배 · 보스(voyNote)
    lightK: VOYAGE.light, // 얻는 빛에 곱한다(run.addLight)
    arms: VOYAGE.arms * (VOYAGE.craft[state.experiment] || 1), // 무기 피해에 곱한다(emberMult 'damage')
    healLeft: VOYAGE.heal[state.step - 1] || 0,
    growAt: 0,
    guns: 0, // 다음 포격까지
    shells: [],
    people: [], // 물에 뜬 사람 · 배로 날아오는 사람
    booms: [], // 조금 뒤에 터질 것(화약선이 이어 터진다)
    rocks: [], // 섬 · 암초 · 난파선(붙박이)
    parts: {}, // 배에 단 장비 { id: 단 때 }(voyageParts.js)
    partAt: {}, // 장비가 다음에 움직일 때
    rockets: [],
    rocketLeft: 0,
    rocketAt: 0,
    bombs: [],
    hook: null,
    flame: 0,
    flameOn: false,
    drumK: 0,
    drumUntil: 0,
    onRam: [], // 배를 부순 순간 부를 것(voyageParts.js. 서로 읽는 고리를 피한다)
    onBump: null,
    boss: null,
    route: null,
  };
}

export const voyNote = (state, what) => { state.voyage.log.push([Math.round(state.t * 10) / 10, what]); };
export const voyUnit = state => mothUnit(state);
// 창 안의 자리(가운데에서 dx, dy) → 판의 자리
export const voyAt = (state, dx, dy) => ({ x: state.voyage.cam.x + dx, y: state.voyage.cam.y + dy });

// 적 하나 띄우기: 체력은 "벌레 몇 마리 몫"으로 정한다. 배는 hull만큼 남으면 탄으로는 더 깎이지 않는다(damage.js)
export function voySpawn(state, kind, x, y, extra = {}) {
  const spec = VOYAGE_FOES[kind];
  const hp = spec.units * mothUnit(state) * (extra.tough || 1) * (spec.crack ? VOYAGE_CROWD.hull[state.act - 1] : 1);
  return spawnEnemy(state, kind, x, y, {
    hp, maxHp: hp, hull: spec.crack ? hp * spec.crack : 0, speed: spec.speed, turn: Math.PI, voy: kind, scripted: true, pushX: 0, pushY: 0, born: state.t,
    people: spec.people, fireAt: spec.fire ? state.t + spec.fire.first : 0, ...extra,
  });
}

// ── 사람 ── 물에 떠 있거나(float) 부서진 배에서 튕겨 나와(toss) 배로 날아온다(fly)
export function voyPeople(state, x, y, count, how = 'float', spread = 40) {
  const { voyage, rng } = state;
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = how === 'float' ? spread * Math.sqrt((i + 0.4) / count) : 8;
    voyage.people.push({
      id: newId(state), state: how, t: 0, wait: how === 'toss' ? 0.34 + i * VOYAGE.swim.gap * 0.6 : 0,
      x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.75, vx: how === 'toss' ? Math.cos(a) * rng.range(70, 170) : 0, vy: how === 'toss' ? Math.sin(a) * rng.range(50, 120) : 0,
      variant: rng.int(0, 4), kid: rng.chance(0.18), z: 0, sx: 0, sy: 0,
    });
  }
}

function voyUpdatePeople(state, dt) {
  const { voyage, player } = state;
  const { swim } = VOYAGE;
  const ship = voyShip(state);
  const list = voyage.people;
  let write = 0;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    p.t += dt;
    if (p.state === 'toss') {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-3 * dt);
      p.vy *= Math.exp(-3 * dt);
      p.z = Math.sin(Math.min(1, p.t / p.wait) * Math.PI) * 26;
      if (p.t >= p.wait) { p.state = 'fly'; p.t = 0; p.sx = p.x; p.sy = p.y; }
    } else if (p.state === 'float') {
      const d = Math.hypot(p.x - player.x, (p.y - player.y) / 0.8);
      if (d < swim.reach + ship.half && state.phase === 'playing' && !(voyage.boardAt > state.t)) {
        voyage.boardAt = state.t + swim.gap;
        p.state = 'fly';
        p.t = 0;
        p.sx = p.x;
        p.sy = p.y;
      } else if (p.y > voyage.cam.y + VOYAGE.lost) {
        state.stats.leftBehind = (state.stats.leftBehind || 0) + 1;
        continue;
      }
    } else {
      // 배로 뛰어오른다: 0.42초에 호를 그리며
      const k = Math.min(1, p.t / 0.42);
      p.x = p.sx + (player.x - p.sx) * k;
      p.y = p.sy + (player.y - p.sy) * k;
      p.z = Math.sin(k * Math.PI) * 34;
      if (k >= 1) { voyBoardOne(state, p); continue; }
    }
    list[write++] = p;
  }
  list.length = write;
}

function voyBoardOne(state, p) {
  const { voyage, stats, player } = state;
  voyage.saved += 1;
  stats.banked += 1;
  voyage.crew = Math.min(9, (voyage.crew || 0) + 1);
  emit(state, 'voyBoard', { x: player.x, y: player.y, n: voyage.saved, variant: p.variant, kid: p.kid });
  const every = VOYAGE.heal[state.step - 1] || 0;
  if (every) {
    voyage.healLeft -= 1;
    if (voyage.healLeft <= 0) {
      voyage.healLeft = every;
      healPlayer(state, 1);
    }
  }
  const next = VOYAGE_SHIPS[voyage.stage + 1];
  if (next && !voyage.growAt && voyage.saved >= next.need) voyage.growAt = state.t + 0.35;
}

// 배가 커진다: 둘레를 밀어내고, 하트가 늘고, 장비를 하나 고른다
function voyGrowShip(state) {
  const { voyage, player } = state;
  voyage.growAt = 0;
  voyage.stage += 1;
  const ship = voyShip(state);
  player.maxHearts += ship.hearts;
  healPlayer(state, ship.hearts + 1);
  player.inv = Math.max(player.inv, 1.6);
  voyage.safeUntil = Math.max(voyage.safeUntil, state.t + 1.6);
  voyShock(state, player.x, player.y, 230, 9, 300);
  voyNote(state, `ship${voyage.stage}`);
  emit(state, 'voyGrow', { x: player.x, y: player.y, stage: voyage.stage, name: ship.name, saved: voyage.saved });
  state.cards.holdUntil = Math.max(state.cards.holdUntil || 0, state.t + VOY_CARD_HOLD);
  queueEmber(state, 'ship');
}

// ── 물결 · 폭발 ── units = 벌레 한 마리의 체력을 1로 셈. 배는 금이 갈 때까지만 깎인다
export function voyShock(state, x, y, r, units, push = 0, cause = 'shock', skip = null) {
  const damage = units * mothUnit(state);
  let hits = 0;
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy === skip) continue;
    const dx = enemy.x - x;
    const dy = (enemy.y - y) / 0.8;
    const d = Math.hypot(dx, dy) || 1;
    const edge = d - enemy.radius;
    if (edge > r) continue;
    const near = clamp(1 - edge / r, 0, 1);
    if (push && !enemy.midboss) {
      enemy.pushX = (enemy.pushX || 0) + (dx / d) * push * (0.35 + near * 0.65);
      enemy.pushY = (enemy.pushY || 0) + (dy / d) * push * (0.35 + near * 0.65);
    }
    if (enemy.airborne) continue;
    hits += 1;
    damageEnemy(state, enemy, damage * (enemy.midboss ? 1.6 : 0.55 + near * 0.45), cause, dx / d, dy / d, 0);
  }
  return hits;
}

// 화약이 터진다: 적 · 나를 가리지 않는다. delay초 뒤에 터진다(옆의 화약선이 차례로)
export function voyBoom(state, x, y, r, units, delay = 0) {
  state.voyage.booms.push({ x, y, r, units, at: state.t + delay });
}
function voyUpdateBooms(state) {
  const { booms } = state.voyage;
  for (let i = booms.length - 1; i >= 0; i--) {
    const boom = booms[i];
    if (state.t < boom.at) continue;
    booms.splice(i, 1);
    emit(state, 'voyBoom', { x: boom.x, y: boom.y, r: boom.r });
    voyShock(state, boom.x, boom.y, boom.r, boom.units, 240, 'powder');
    const { player, voyage } = state;
    if (state.t >= voyage.safeUntil && Math.hypot(player.x - boom.x, (player.y - boom.y) / 0.8) < boom.r * 0.72 + voyShip(state).half * 0.5) hurtPlayer(state, 'powder');
  }
}

// ── 빛 ── 부순 자리에 여러 방울로 흩었다가 배로 날아온다
export function voyLight(state, x, y, total) {
  const n = clamp(Math.round(total / 4), 1, 12);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996;
    const r = n === 1 ? 0 : 14 + 30 * ((i % 4) / 3);
    addPickup(state, 'mote', x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, total / n);
  }
}
function voyPullLoot(state, dt) {
  const { motes } = VOYAGE;
  const { player, voyage } = state;
  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const item = state.pickups[i];
    if (state.t - item.born < (item.kind === 'mote' ? motes.wait : 0.7)) continue;
    const dx = player.x - item.x;
    const dy = player.y - item.y;
    const d = Math.hypot(dx, dy) || 1;
    if (item.y > voyage.cam.y + VOYAGE.lost) { state.pickups.splice(i, 1); continue; }
    if (item.kind === 'mote') {
      if (!item.fly && d < motes.reach) { item.fly = true; item.speed = motes.speed; }
      continue;
    }
    // 상자는 어디에 떨어졌든, 주먹밥 같은 것은 가까이 가면 배로 날아온다(되돌아가 주울 수 없는 판이다)
    const chest = item.kind === 'chest' || item.kind === 'goldChest';
    if (!item.fly && !(chest || d < motes.item)) continue;
    item.fly = true;
    item.pull = Math.min(620, (item.pull || 120) + 720 * dt);
    const go = Math.min(d, item.pull * dt);
    item.x += (dx / d) * go;
    item.y += (dy / d) * go + voyage.vy * dt;
  }
  voyPullSeals(state, dt);
}
// 봉인 상자(무기 도면)는 배로 날아와 그대로 실린다: 등대까지 지켜 갈 길이 없는 마을이다
function voyPullSeals(state, dt) {
  const { player, voyage } = state;
  for (let i = state.lost.length - 1; i >= 0; i--) {
    const box = state.lost[i];
    if (!box.seal) continue;
    box.age = (box.age || 0) + dt;
    if (box.age < 0.9) { box.y += voyage.vy * dt; continue; }
    const dx = player.x - box.x;
    const dy = player.y - box.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 30) {
      state.lost.splice(i, 1);
      metaNoteSealBanked(state, box, player.x, player.y);
      continue;
    }
    const go = Math.min(d, (260 + box.age * 200) * dt);
    box.x += (dx / d) * go;
    box.y += (dy / d) * go + voyage.vy * dt;
  }
}

// 창 밖에서 들어오는 적은 보이는 곳까지 와야 맞는다
function voyUnveil(state, foe) {
  const { cam } = state.voyage;
  const { open } = VOYAGE;
  const dy = foe.y - cam.y;
  if (Math.abs(foe.x - cam.x) > open.x || dy < -open.y || dy > open.down) return;
  foe.veiled = false;
  foe.airborne = false;
  foe.seenAt = state.t;
}

// ── 금 ── 탄으로 깎인 배는 돛이 찢기고 금빛으로 빛난다. 더는 쏘지 못하고 화면 아래로 흘러내린다
function voyCrackShip(state, foe) {
  foe.cracked = true;
  foe.airborne = true; // 무기가 더는 겨누지 않는다(남은 일은 뱃머리의 몫)
  foe.crackedAt = state.t;
  foe.sinkAt = state.t + VOYAGE.sink;
  foe.aimAt = 0;
  state.voyage.cracks += 1;
  emit(state, 'voyCrack', { x: foe.x, y: foe.y, id: foe.id, kind: foe.kind });
}

// 뱃머리가 노릴 배: 가까운 금 간 배. 엄지를 반대로 밀고 있으면 달려들지 않는다
function voyPickLunge(state) {
  const { ram } = VOYAGE;
  const { voyage, player } = state;
  if (voyage.lunge || state.t < voyage.lungeAt || state.phase !== 'playing') return;
  let best = null;
  let bestGap = Infinity;
  const reach = ram.reach * (voyage.parts.sails ? SHIP_GEAR.sails.reach : 1);
  for (const foe of state.enemies) {
    if (foe.dead || !(foe.cracked || foe.ramOpen > state.t)) continue;
    const dx = foe.x - player.x;
    const dy = foe.y - player.y;
    if (Math.abs(dx) > 330 || Math.abs(dy) > 330) continue;
    const gap = voyGap(state, foe);
    if (gap > (dy > 36 ? ram.behind : reach) || gap >= bestGap) continue;
    const d = Math.hypot(dx, dy) || 1;
    if (voyage.stick > 0.35 && (voyage.stickX * dx + voyage.stickY * dy) / d < ram.away) continue;
    best = foe;
    bestGap = gap;
  }
  if (!best) return;
  voyage.lunge = { id: best.id, until: state.t + ram.time, fx: 0, fy: -1 };
  voyage.safeUntil = Math.max(voyage.safeUntil, state.t + ram.time + 0.1);
  voyAimLunge(state, best);
  emit(state, 'voyLunge', { x: player.x, y: player.y, id: best.id, tx: best.x, ty: best.y });
}
function voyAimLunge(state, foe) {
  const { player, voyage } = state;
  const dx = foe.x - player.x;
  const dy = foe.y - player.y;
  const d = Math.hypot(dx, dy) || 1;
  voyage.lunge.fx = dx / d;
  voyage.lunge.fy = dy / d;
}
function voyKeepLunge(state) {
  const { voyage } = state;
  if (!voyage.lunge) return;
  const foe = state.enemies.find(enemy => enemy.id === voyage.lunge.id);
  if (!foe || foe.dead || state.t >= voyage.lunge.until) {
    voyage.lunge = null;
    voyage.lungeAt = state.t + VOYAGE.ram.gap;
  } else voyAimLunge(state, foe);
}

// 들이받아 부순 배의 남은 체력도 무기별 피해에 넣는다(killEnemy는 세지 않는다). 빼면 가장 많이 한 일이 표에서 0%로 보인다
function voyNoteRam(state, foe) {
  const all = state.stats.byWeapon;
  if (!all) return;
  const row = all.ram || (all.ram = { dmg: 0, kills: 0 });
  row.dmg += Math.max(0, foe.hp);
  row.kills += 1;
}
// 충파: 부순다. 물결과 일제 포격이 둘레의 배에 또 금을 내서 이어 부술 수 있다
function voySmashShip(state, foe) {
  const { ram } = VOYAGE;
  const { voyage, player } = state;
  const spec = VOYAGE_FOES[foe.kind];
  const soft = Boolean(spec.soft);
  const dx = foe.x - player.x;
  const dy = foe.y - player.y;
  const d = Math.hypot(dx, dy) || 1;
  const x = player.x + dx * 0.72;
  const y = player.y + dy * 0.72;
  voyage.rams += 1;
  if (soft) {
    voyNoteRam(state, foe);
    killEnemy(state, foe, 'ram');
    voyLight(state, foe.x, foe.y, spec.light);
    voyShock(state, foe.x, foe.y, 58, 1.4, 60, 'shock', foe);
    emit(state, 'voySmash', { x, y, sx: foe.x, sy: foe.y, id: foe.id, kind: foe.kind, turn: foe.turn, size: foe.size || 1, soft: true, chain: 0, dx: dx / d, dy: dy / d, r: 58, people: foe.people || 0 });
    if (foe.people) voyPeople(state, foe.x, foe.y, foe.people, 'toss');
    return;
  }
  voyage.streak = state.t < voyage.chainUntil ? voyage.streak + 1 : 1;
  voyage.chain = Math.min(ram.chainMax, voyage.streak);
  voyage.chainUntil = state.t + ram.chain[state.act - 1];
  voyage.bestChain = Math.max(voyage.bestChain, voyage.streak);
  voyage.safeUntil = Math.max(voyage.safeUntil, state.t + ram.safe);
  voyage.galeUntil = state.t + ram.gale;
  voyage.lunge = null;
  voyage.lungeAt = state.t + ram.gap;
  const big = foe.radius >= 40;
  state.hitStop = Math.max(state.hitStop, big ? ram.stopBig : ram.stop);
  const r = ram.shock + ram.shockPer * voyage.stage + (big ? 34 : 0);
  voyNoteRam(state, foe);
  killEnemy(state, foe, 'ram');
  voyLight(state, foe.x, foe.y, spec.light * (1 + 0.12 * (voyage.chain - 1)));
  emit(state, 'voySmash', { x, y, sx: foe.x, sy: foe.y, id: foe.id, kind: foe.kind, skin: foe.skin || null, turn: foe.turn, size: foe.size || 1, soft: false, big, chain: voyage.chain, streak: voyage.streak, dx: dx / d, dy: dy / d, r, people: foe.people || 0 });
  voyShock(state, x, y, r, ram.hurt * (1 + ram.hurtPer * (voyage.chain - 1)) * (big ? 1.5 : 1), ram.push, 'shock', foe);
  if (foe.people) voyPeople(state, foe.x, foe.y, foe.people, 'toss');
  if (foe.onSmash) foe.onSmash(state, foe);
  voyVolley(state, true);
  for (const fn of voyage.onRam) fn(state, foe, x, y);
}

// 멀쩡한 배에 부딪쳤다: 서로 밀리고, 그 배도 깎이고, 나는 하트를 잃는다
function voyBumpShip(state, foe) {
  const { bump } = VOYAGE;
  const { voyage, player } = state;
  const dx = player.x - foe.x;
  const dy = player.y - foe.y;
  const d = Math.hypot(dx, dy) || 1;
  const heavy = foe.radius >= 40 || foe.kind === 'battery' ? 0.25 : 1;
  // 화면에 막 나타난 배에는 부딪쳐도 밀리기만 한다: 보고 피할 틈이 없었다(봇이 부딪쳐 다친 것 셋 중 하나가 나타난 지 0.7초 안이었다)
  const safe = state.t < voyage.safeUntil || state.t < (foe.seenAt ?? -9) + bump.grace;
  voyage.pushX = clamp(voyage.pushX + (dx / d) * bump.push * 0.4, -bump.push, bump.push);
  voyage.pushY = clamp(voyage.pushY + (dy / d) * bump.push * 0.4, -bump.push, bump.push);
  foe.pushX = (foe.pushX || 0) - (dx / d) * bump.push * 0.3 * heavy;
  foe.pushY = (foe.pushY || 0) - (dy / d) * bump.push * 0.3 * heavy;
  if (state.t < (foe.bumpAt || 0)) return;
  foe.bumpAt = state.t + 0.7;
  if (!safe && voyage.onBump && voyage.onBump(state, foe)) return; // 철갑 가시
  emit(state, 'voyBump', { x: (player.x + foe.x) / 2, y: (player.y + foe.y) / 2, id: foe.id, safe });
  damageEnemy(state, foe, Math.max(foe.maxHp * bump.hurt, 2 * mothUnit(state)), 'ram', -dx / d, -dy / d, 0);
  if (!safe) hurtPlayer(state, 'hull');
}

// 뱃머리와 뱃전에 닿은 것들
function voyTouchFoes(state) {
  const { player, voyage } = state;
  for (const foe of state.enemies) {
    if (foe.dead || foe.midboss || foe.ghost) continue;
    if (Math.abs(foe.x - player.x) > 210 || Math.abs(foe.y - player.y) > 220) continue;
    if (voyGap(state, foe) > 0) continue;
    const spec = VOYAGE_FOES[foe.kind];
    if (foe.cracked || foe.ramOpen > state.t || (spec && (spec.soft || voyage.stage >= spec.crush))) { voySmashShip(state, foe); continue; }
    if (foe.airborne) continue;
    if (!spec) {
      // 작은 것은 배에 깔린다. 가시 · 전기가 있는 것(sting)만 아프다
      if (foe.sting && state.t >= voyage.safeUntil) hurtPlayer(state, foe.sting);
      voyage.crushed += 1;
      killEnemy(state, foe, 'ram');
      emit(state, 'voyCrush', { x: foe.x, y: foe.y, kind: foe.kind, look: foe.look || null });
      continue;
    }
    if (spec.boom) { killEnemy(state, foe, 'ram'); continue; } // 터지는 것은 afterDeaths가 터뜨린다
    if (foe.kind === 'shark') {
      if (state.t < voyage.safeUntil || foe.phase !== 'dash') { killEnemy(state, foe, 'ram'); voyLight(state, foe.x, foe.y, spec.light); } else if (hurtPlayer(state, 'shark')) foe.t = 99;
      continue;
    }
    voyBumpShip(state, foe);
  }
}

// 이 틱에 쓰러진 것의 뒤처리: 화약선 · 복어는 터지고, 상어 · 포대는 빛을 흩는다
export function voyAfterDeaths(state) {
  for (const foe of state.enemies) {
    if (!foe.dead || foe.voyDone || !foe.voy) continue;
    foe.voyDone = true;
    if (foe.dissolved) continue;
    const spec = VOYAGE_FOES[foe.kind];
    if (!spec) continue;
    if (spec.boom) {
      voyLight(state, foe.x, foe.y, spec.light);
      voyBoom(state, foe.x, foe.y, spec.boom.r, spec.boom.hurt, spec.powder ? 0.13 : 0.05);
    } else if (!spec.hull) voyLight(state, foe.x, foe.y, spec.light);
    if (foe.onDeath) foe.onDeath(state, foe);
  }
}

// ── 대포 ──
const voyGunAt = { x: 0, y: 0 };
function voyGunTarget(state, x, y, side, taken) {
  const { player, voyage } = state;
  const reach = VOYAGE_GUN.reach;
  let best = null;
  let score = Infinity;
  const nx = Math.cos(voyage.turn) * side;
  for (const foe of state.enemies) {
    if (foe.dead || foe.airborne || foe.practice) continue;
    const dx = foe.x - x;
    const dy = foe.y - y;
    const d = Math.hypot(dx, dy) - foe.radius;
    if (d > reach || dx * nx < -26) continue;
    const ship = VOYAGE_FOES[foe.kind] && VOYAGE_FOES[foe.kind].hull;
    const s = d + (ship || foe.midboss ? 0 : 160) + (taken.includes(foe) ? 90 : 0) + Math.abs(foe.y - player.y) * 0.1;
    if (s < score) { score = s; best = foe; }
  }
  return best;
}
// 뱃전 양쪽이 함께 쏜다. all = 충파 뒤의 일제 포격(겨눌 것이 없어도 옆으로 쏜다)
export function voyVolley(state, all = false) {
  const { voyage, player } = state;
  const ship = voyShip(state);
  if (!ship.guns.length) return 0;
  const taken = [];
  const ports = [];
  for (const side of [-1, 1]) {
    for (const [s, f] of ship.guns) {
      voyDeck(voyGunAt, player.x, player.y, voyage.turn, s * side, f);
      const foe = voyGunTarget(state, voyGunAt.x, voyGunAt.y, side, taken);
      if (!foe && !all) continue;
      if (foe) taken.push(foe);
      const nx = Math.cos(voyage.turn) * side;
      const ny = Math.sin(voyage.turn) * side;
      let dx = foe ? foe.x - voyGunAt.x : nx * 200;
      let dy = foe ? foe.y - voyGunAt.y : ny * 200;
      const d = Math.hypot(dx, dy) || 1;
      dx /= d;
      dy /= d;
      voyage.shells.push({ id: newId(state), x: voyGunAt.x, y: voyGunAt.y, vx: dx * VOYAGE_GUN.speed, vy: dy * VOYAGE_GUN.speed + voyage.vy, life: VOYAGE_GUN.life, r: VOYAGE_GUN.r, damage: VOYAGE_GUN.damage * (voyage.gunPower || 1), born: state.t });
      ports.push({ x: voyGunAt.x, y: voyGunAt.y, dx, dy });
    }
  }
  if (ports.length) emit(state, 'voyGuns', { x: player.x, y: player.y, ports, all });
  return ports.length;
}
// 새벽을 맞으면 축포를 세 번 쏜다. 탄은 없다: 소리와 연기, 하늘의 불꽃(render/voyageDawn.js)
const VOY_SALUTE = Object.freeze([1.5, 2.2, 2.9]);
export function voySalute(state) {
  const { voyage, player } = state;
  voyage.turn *= 0.95;
  const n = voyage.salutes || 0;
  if (n >= VOY_SALUTE.length || state.endTimer < VOY_SALUTE[n]) return;
  voyage.salutes = n + 1;
  const ports = [];
  for (const side of [-1, 1]) for (const [s, f] of voyShip(state).guns) {
    voyDeck(voyGunAt, player.x, player.y, voyage.turn, s * side, f);
    ports.push({ x: voyGunAt.x, y: voyGunAt.y, dx: Math.cos(voyage.turn) * side, dy: Math.sin(voyage.turn) * side });
  }
  if (ports.length) emit(state, 'voyGuns', { x: player.x, y: player.y, ports, all: true, salute: true });
}
function voyUpdateGuns(state, dt) {
  const { voyage } = state;
  if (state.phase !== 'playing') return;
  voyage.guns -= dt * (voyage.gunRate || 1);
  if (voyage.guns > 0) return;
  voyage.guns = voyVolley(state) ? VOYAGE_GUN.every : 0.25;
}
function voyUpdateShells(state, dt) {
  const list = state.voyage.shells;
  let write = 0;
  for (let i = 0; i < list.length; i++) {
    const shell = list[i];
    shell.x += shell.vx * dt;
    shell.y += shell.vy * dt;
    shell.life -= dt;
    let hit = null;
    for (const foe of state.enemies) {
      if (foe.dead || foe.airborne) continue;
      if (Math.abs(foe.x - shell.x) > 150 || Math.abs(foe.y - shell.y) > 150) continue;
      if (shell.seen && shell.seen.includes(foe.id)) continue; // 꿰뚫는 포탄은 한 배를 한 번만 친다
      if (voyPointGap(foe, shell.x, shell.y) < shell.r) { hit = foe; break; }
    }
    if (hit) {
      const v = Math.hypot(shell.vx, shell.vy) || 1;
      const cause = shell.cause || 'broadside';
      if (shell.seen) shell.seen.push(hit.id);
      damageEnemy(state, hit, shell.damage * (hit.midboss ? shell.bossK || 1 : 1) * mothUnit(state), cause, shell.vx / v, shell.vy / v, 0);
      if (shell.splash) voyShock(state, shell.x, shell.y, shell.splash, shell.damage * 0.4, 60, cause, hit);
      emit(state, 'voyShell', { x: shell.x, y: shell.y, big: Boolean(shell.big), id: hit.id });
      if (!shell.pierce) continue;
      if (shell.pierce > 0) shell.pierce -= 1;
    }
    if (shell.life <= 0) {
      emit(state, 'voySplash', { x: shell.x, y: shell.y, r: shell.r });
      continue;
    }
    list[write++] = shell;
  }
  list.length = write;
}

// ── 붙박이(섬 · 암초 · 난파선) ── { id, kind, x, y, r, … } 닿으면 튕기고 하트를 잃는다
function voyTouchRocks(state) {
  const { voyage, player } = state;
  const ship = voyShip(state);
  for (let i = voyage.rocks.length - 1; i >= 0; i--) {
    const rock = voyage.rocks[i];
    if (rock.y - rock.r > voyage.cam.y + VOYAGE.lost + 60) { voyage.rocks.splice(i, 1); continue; }
    if (rock.gone || rock.soft) continue;
    if (Math.abs(rock.x - player.x) > rock.r + 120 || Math.abs(rock.y - player.y) > rock.r + 120) continue;
    // 선체를 세 자리로 재서 가장 깊이 박힌 곳을 민다
    let deep = 0;
    let px = 0;
    let py = 0;
    for (const f of [-ship.back * 0.55, 0, ship.bow * 0.62]) {
      voyDeck(voyGunAt, player.x, player.y, voyage.turn, 0, f);
      const dx = voyGunAt.x - rock.x;
      const dy = (voyGunAt.y - rock.y) / 0.8;
      const d = Math.hypot(dx, dy) || 1;
      const over = rock.r + ship.half * 0.72 - d;
      if (over > deep) { deep = over; px = dx / d; py = dy / d; }
    }
    if (deep <= 0) continue;
    player.x += px * deep;
    player.y += py * deep * 0.8;
    if (rock.breakable && (voyage.stage >= 2 || state.t < voyage.safeUntil)) {
      rock.gone = true;
      emit(state, 'voyRock', { x: rock.x, y: rock.y, r: rock.r });
      if (rock.light) voyLight(state, rock.x, rock.y, rock.light);
      continue;
    }
    voyage.pushX = px * 210;
    voyage.pushY = py * 170;
    if (state.t < (rock.bumpAt || 0)) continue;
    rock.bumpAt = state.t + 0.7;
    emit(state, 'voyBump', { x: rock.x + px * -rock.r, y: rock.y - py * rock.r, rock: true, safe: state.t < voyage.safeUntil });
    if (state.t >= voyage.safeUntil) hurtPlayer(state, 'rock');
  }
}

// 뒤로 처졌거나 멀리 흘러간 것은 거둔다(보상 없음)
function voySweepBehind(state) {
  const { cam } = state.voyage;
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.midboss) continue;
    if (enemy.cracked && state.t >= enemy.sinkAt) {
      // 끝내 못 부순 배: 스스로 가라앉으며 빛을 반만 남긴다. 갇힌 사람은 물에 뜬다
      const spec = VOYAGE_FOES[enemy.kind];
      enemy.dead = true;
      enemy.dissolved = true;
      state.voyage.sunk += 1;
      voyLight(state, enemy.x, enemy.y, spec.light * 0.5);
      if (enemy.people) voyPeople(state, enemy.x, enemy.y, Math.ceil(enemy.people / 2), 'float', 34);
      emit(state, 'voySunk', { x: enemy.x, y: enemy.y, id: enemy.id, kind: enemy.kind, turn: enemy.turn });
      continue;
    }
    if (enemy.y > cam.y + VOYAGE.lost + (enemy.radius || 0) || (Math.abs(enemy.x - cam.x) > 620 && state.t - (enemy.born || 0) > 4)) {
      enemy.dead = true;
      enemy.dissolved = true;
    }
  }
  const shots = state.enemyShots;
  for (let i = shots.length - 1; i >= 0; i--) if (shots[i].y > cam.y + 620 || Math.abs(shots[i].x - cam.x) > 420) shots.splice(i, 1);
}

// 피오의 탄환은 날아오는 포탄을 맞혀 떨어뜨린다. 다올은 실이 포탄을 막아 주고(thread.catchShots) 도담은 하트가 하나 많다: 피오만 자주 맞았다
function voyShootDown(state) {
  const balls = state.enemyShots;
  if (state.experiment || !balls.length || !state.shots.length) return;
  for (let i = balls.length - 1; i >= 0; i--) {
    const ball = balls[i];
    if (ball.kind !== 'ball' || !state.shots.some(shot => shot.from === 'pio' && Math.hypot(shot.x - ball.x, shot.y - ball.y) < shot.r + ball.r + VOYAGE.shotDown)) continue;
    balls.splice(i, 1);
    state.voyage.downed += 1;
    emit(state, 'voyShotDown', { x: ball.x, y: ball.y });
  }
}

// 달려드는 배는 포탄을 뱃머리로 튕겨 낸다: 부수는 순간에 포탄을 맞으면 가장 신나야 할 때가 가장 아픈 때가 된다(봇이 맞은 포탄 셋 중 둘이 그때였다)
function voyParry(state) {
  if (state.t >= state.voyage.safeUntil) return;
  const balls = state.enemyShots;
  for (let i = balls.length - 1; i >= 0; i--) {
    const ball = balls[i];
    if (ball.kind !== 'ball' || !voyHurtBy(state, ball.x, ball.y, ball.r + 6)) continue;
    balls.splice(i, 1);
    state.voyage.parried += 1;
    emit(state, 'voyShotDown', { x: ball.x, y: ball.y });
  }
}

// 한 틱(적이 움직인 다음, 무기가 쏘기 전)
export function updateVoyage(state, dt) {
  const { voyage, player, lighthouse } = state;
  // 등대는 배에 실려 간다: 진화 창과 옛 규칙이 등대 자리를 묻는다. 맡기기는 없다
  lighthouse.x = player.x;
  lighthouse.y = player.y;
  lighthouse.hp = lighthouse.maxHp;
  if (voyage.growAt && state.t >= voyage.growAt && state.phase === 'playing' && !voyage.lunge) voyGrowShip(state);
  for (const foe of state.enemies) {
    if (foe.dead || foe.voyBoss || foe.cracked) continue;
    if (foe.veiled) voyUnveil(state, foe);
    else if (foe.hull && foe.hp <= foe.hull + 0.01) voyCrackShip(state, foe);
  }
  voyKeepLunge(state);
  voyPickLunge(state);
  voyTouchFoes(state);
  voyTouchRocks(state);
  voyUpdateGuns(state, dt);
  voyUpdateShells(state, dt);
  voyShootDown(state);
  voyParry(state);
  voyUpdateBooms(state);
  voyUpdatePeople(state, dt);
  voyPullLoot(state, dt);
  voySweepBehind(state);
}

// ── 화면 · 요약이 읽는 것 ──
export function voyageHud(state) {
  const { voyage } = state;
  if (!voyage) return null;
  const ship = voyShip(state);
  const next = VOYAGE_SHIPS[voyage.stage + 1] || null;
  return { stage: voyage.stage, name: ship.name, saved: voyage.saved, need: next ? next.need : null, from: ship.need, next: next ? next.name : null, chain: state.t < voyage.chainUntil ? voyage.chain : 0,
    parts: Object.keys(voyage.parts), leagues: Math.round(voyage.trip / 100) / 10, phase: voyage.route.phase, cells: voyRouteCells(state) };
}
// 뱃길에서 지나온 칸(구간 하나 · 보스 하나가 한 칸). 구간 안에서는 지난 시간만큼 조금씩 는다
function voyRouteCells(state) {
  const { route } = state.voyage;
  if (route.phase === 'leg') return route.cells + Math.min(1, route.t / VOYAGE_LEGS[route.leg].dur) * 0.98;
  if (route.phase === 'boss') { const boss = state.voyage.boss; return route.cells + (boss && !boss.dead ? 0.5 * (1 - boss.hp / boss.maxHp) : 0.5) + 0.2; }
  return route.cells;
}
export function voyageSummary(state) {
  const { voyage } = state;
  if (!voyage) return null;
  const { route, boss } = voyage;
  const at = route.phase === 'boss' && boss ? boss.kind : route.leg || route.taken[route.taken.length - 1] || null; // 어디까지 갔나: 바다 이름 · 싸우던 보스
  return { stage: voyage.stage, ship: voyShip(state).name, at, saved: voyage.saved, rams: voyage.rams, chain: voyage.bestChain, cracks: voyage.cracks, sunk: voyage.sunk, crushed: voyage.crushed, parts: Object.keys(voyage.parts), trip: Math.round(voyage.trip), log: voyage.log.map(item => [...item]) };
}
