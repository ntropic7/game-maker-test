// v0.21 무기(Core-W) 검사: 기존 무기 12개 5단계 · 진화 조건(5단계 + 짝 장비) · 전설 3종(은하수 · 달무리 · 불꽃 요새)
// · 전설 카드 무게와 잠금(meta 없으면 옛 동작) · 무기 칸 4 · 봇 카드 고르기 · 결정성 · 캐릭터 특기(D4) 키.
// 설계: docs/design/afterlight-v021-growth.md §2.2b·§4·§10. 수치는 config.js(PIO_WEAPONS·DAOL_WEAPONS·BUILDER·WEAPON_EVOLVE·LEGEND)에서 읽는다.
// 규칙만 보려고 진행자를 멈춘 조용한 밤(quietNight)에 검사할 것만 놓는다. 봇 결과가 아니라 규칙 검사다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnEnemy } from '../../src/core/enemies.js';
import { spawnBoss } from '../../src/core/boss.js';
import { dropChest } from '../../src/core/loot.js';
import { startNight, stepNight, drainEvents, chooseCard, claimChest, hudSnapshot, runSummary, forceGoldWindow, STEP } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { chestRewards } from '../../src/core/lighthouse.js';
import { threadLife } from '../../src/core/thread.js';
import { updateMilkyway, triggerMoonHalo, updateMoonHalo, updateFireTower } from '../../src/core/legend.js';
import { PIO_WEAPONS, DAOL_WEAPONS, BUILDER, WEAPON_EVOLVE, WEAPON_KILL_CAUSES, LEGEND, PLAYER, THREAD, WEAVER, ECONOMY } from '../../src/core/config.js';
import { INFUSION } from '../../src/core/config.js';
import { ITEMS, ITEM_BY_ID, EVOLUTIONS, LEGEND_CARD_WEIGHT, WEAPON_SLOTS, readyEvolutions, itemCardWeight, legendOpen, metaMult, metaAdd, charWeapons, itemFor, itemChar } from '../../src/core/items.js';
import { quietNight, placePlayer, FROZEN, first, all, untilCards } from './helpers12.js';
import { tick, walkPath } from './helpers13.js';
import { hurtPlayer } from '../../src/core/player.js';

const HP = 99999;
const SOLID = Object.freeze({ ...FROZEN, hp: HP, maxHp: HP });
const STOP = Object.freeze({ x: 0, y: 0 });
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
// v0.22 무기 피해는 늘 × INFUSION.baseScale(빛 머금기의 기본 낮춤, items.weaponPower). 무기 피해 기대값에 곱한다
const B = INFUSION.baseScale;
const lost = enemy => HP - enemy.hp;
const EXP = { pio: null, daol: 'weaver', dodam: 'builder' };
const CHARS = ['pio', 'daol', 'dodam'];
const LEGENDS = { pio: 'milkyway', daol: 'moonHalo', dodam: 'fireTower' };
const OLD12 = ['split', 'firefly', 'orbit', 'meteor', 'silk', 'blaze', 'iceField', 'zapField', 'turret', 'mine', 'totem', 'scarecrow'];

// 캐릭터의 조용한 밤: 다올은 연습이 끝난 것으로, 9초·24초 시작 나방 떼도 끈다. 피오 사격은 끈다(필요한 테스트만 켠다)
function quiet(char, seed = 5, options = {}) {
  const state = quietNight({ seed, experiment: EXP[char], ...options });
  state.director.openingDone = 99;
  if (char === 'daol') state.practice = { kind: 'weaver', phase: 'done', x: 0, y: 0, r: 0, ax: 0, ay: 0, bx: 0, by: 0, ids: [], left: 0, count: 0, startedAt: 0, slowUntil: -1, endedAt: 0 };
  state.player.fireCd = 1e9;
  drainEvents(state);
  return state;
}
// 특기 키를 가진 meta(core-m applyMeta가 두는 모양의 일부)
// 병합 뒤(core-m): state.meta.open은 "이 판에 열린 무기 전부"(처음 무기 + 해방한 봉인)다. 이 파일의 검사는 봉인이 아니라 전설만 보므로
// 그 캐릭터의 전설 아닌 무기는 모두 열어 두고, 넘긴 open(전설)을 더한다.
const withMeta = (state, meta = {}) => {
  const base = ITEMS.filter(item => item.cat === 'weapon' && !item.legend && itemFor(item, itemChar(state))).map(item => item.id);
  return Object.assign(state, { meta: { mult: {}, add: {}, ...meta, open: [...base, ...(meta.open || [])] } });
};
function holdFireflies(state) {
  state.weaponFx = { fireflyCd: 1e9, orbitAngle: 0, orbitBossAt: -9 };
}
function placeHead(state, x, y) {
  placePlayer(state, x, y);
  if (state.thread) {
    state.thread.points = [{ x, y, d: state.thread.walked, t: state.t }];
    state.thread.hx = x;
    state.thread.hy = y;
  }
}
function circlePath(cx, cy, r, turns = 1.12, start = Math.PI / 2) {
  const points = [];
  const steps = Math.ceil(56 * turns);
  for (let i = 1; i <= steps; i++) {
    const a = start + (i / 56) * Math.PI * 2;
    points.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return points;
}
// 다올이 (cx, cy) 둘레를 감아 원을 닫는다. 반환: 그동안의 사건
function closeLoop(state, cx, cy, r) {
  placeHead(state, cx, cy + r);
  const events = [];
  tick(state, 4, walkPath(circlePath(cx, cy, r)), { onTick: (s, ev) => { events.push(...ev); return Boolean(first(ev, 'loopClosed')); } });
  return events;
}
function untilEvent(state, type, seconds = 8, input = STOP) {
  let hit = null;
  tick(state, seconds, input, { onTick: (s, ev) => { hit = hit || first(ev, type); return Boolean(hit); } });
  return hit;
}
// 한 번 쏠 때 나온 피오 빛탄(from 'pio')
function pioVolley(state) {
  state.player.fireCd = 0;
  const before = new Set(state.shots);
  stepNight(state, STEP, STOP);
  drainEvents(state);
  return state.shots.filter(shot => !before.has(shot) && shot.from === 'pio');
}

// ───────────────────────── 5단계 표 ─────────────────────────

test('5단계 표: 기존 무기 12개는 최대 5단계(시작 단계 그대로), 단계 줄·수치 줄이 5개, 1~3단계 수치는 v0.20 그대로', () => {
  for (const id of OLD12) {
    const item = ITEM_BY_ID[id];
    assert.equal(item.max, 5, `${id} 최대 5단계`);
    assert.equal(item.levels.length, 5, `${id} 단계 줄`);
    assert.equal(item.details.length, 5, `${id} 수치 줄`);
    assert.ok(!item.legend, `${id}는 전설이 아니다`);
    for (const line of [...item.levels, ...item.details]) assert.ok(typeof line === 'string' && line.length > 0 && !/[()]/.test(line), `${id} 줄 "${line}"(괄호 없음)`);
  }
  assert.deepEqual(ITEM_BY_ID.split.start, { pio: 1 });
  assert.deepEqual(ITEM_BY_ID.silk.start, { daol: 1 });
  assert.deepEqual(ITEM_BY_ID.blaze.start, { daol: 1 });
  assert.deepEqual(ITEM_BY_ID.turret.start, { dodam: 1 });
  // 단계 배열은 모두 5칸
  const arrays = [
    ...['interval', 'count', 'damage', 'pierce'].map(k => PIO_WEAPONS.firefly[k]),
    ...['count', 'radius', 'damage', 'knock', 'hitR'].map(k => PIO_WEAPONS.orbit[k]),
    ...['interval', 'count', 'radius'].map(k => PIO_WEAPONS.meteor[k]),
    PIO_WEAPONS.split.spread, PIO_WEAPONS.split.damageScale, PIO_WEAPONS.split.r, DAOL_WEAPONS.silk.width,
    ...['timeAdd', 'power', 'countAdd'].map(k => DAOL_WEAPONS.blaze[k]),
    ...['freeze', 'shatter', 'frost'].map(k => DAOL_WEAPONS.iceField[k]),
    ...['interval', 'strikes', 'chain'].map(k => DAOL_WEAPONS.zapField[k]),
    ...['every', 'max', 'life', 'fire', 'shots'].map(k => BUILDER.turret[k]),
    ...['every', 'max', 'radius', 'fire', 'fireScale'].map(k => BUILDER.mine[k]),
    ...['every', 'max', 'radius', 'slow'].map(k => BUILDER.totem[k]),
    ...['every', 'max', 'taunt', 'hp', 'life', 'burstRadius', 'burstDamage'].map(k => BUILDER.scarecrow[k]),
  ];
  for (const values of arrays) assert.equal(values.length, 5);
  // 1~3단계는 v0.20 값 그대로(4·5단계만 새로)
  const first3 = values => values.slice(0, 3);
  assert.deepEqual(first3(PIO_WEAPONS.firefly.count), [2, 3, 4]);
  assert.deepEqual(first3(PIO_WEAPONS.orbit.radius), [60, 66, 74]);
  assert.deepEqual(first3(PIO_WEAPONS.meteor.interval), [2.4, 2.0, 1.6]);
  assert.deepEqual(PIO_WEAPONS.split.spread.slice(0, 3).map(list => list.length), [1, 3, 5]);
  assert.deepEqual(first3(PIO_WEAPONS.split.damageScale), [1, 0.7, 0.7]);
  assert.deepEqual(first3(DAOL_WEAPONS.blaze.power), [0, 0.4, 0.8]);
  assert.deepEqual(first3(DAOL_WEAPONS.iceField.freeze), [1.4, 2.0, 2.0]);
  assert.deepEqual(first3(DAOL_WEAPONS.zapField.strikes), [1, 1, 2]);
  assert.deepEqual(first3(BUILDER.turret.max), [3, 4, 4]);
  assert.deepEqual(first3(BUILDER.mine.radius), [64, 76, 76]);
  assert.deepEqual(first3(BUILDER.totem.max), [2, 3, 3]);
  assert.deepEqual(first3(BUILDER.scarecrow.taunt), [150, 180, 210]);
  // 4·5단계는 눈에 보이는 것이 오른다(개수·크기·덧붙는 효과)
  assert.equal(PIO_WEAPONS.split.spread[3].length, 7);
  assert.ok(PIO_WEAPONS.split.r[4] > PIO_WEAPONS.split.r[3]);
  assert.ok(PIO_WEAPONS.firefly.count[4] > PIO_WEAPONS.firefly.count[2]);
  assert.ok(PIO_WEAPONS.orbit.count[4] <= 5, '회전 등불은 5개를 넘지 않는다(햇무리가 여섯 개)');
  assert.ok(PIO_WEAPONS.orbit.hitR[4] > PIO_WEAPONS.orbit.hitR[2]);
  assert.ok(PIO_WEAPONS.meteor.count[3] > PIO_WEAPONS.meteor.count[2]);
  assert.ok(DAOL_WEAPONS.silk.width[4] > 1);
  assert.ok(DAOL_WEAPONS.iceField.frost[4] > 0);
  assert.ok(DAOL_WEAPONS.zapField.strikes[4] > DAOL_WEAPONS.zapField.strikes[2]);
  assert.ok(BUILDER.turret.shots[4] === 3 && BUILDER.totem.max[4] > BUILDER.totem.max[2] && BUILDER.scarecrow.max[4] === 3);
});

test('빛탄 4·5단계: 4단계 7갈래(한 발 ×0.7), 5단계 굵은 빛탄 7갈래(반지름 7, 한 발 ×0.9). 1단계는 한 줄기 그대로(v0.21 3차 빛탄 피해 6.3)', () => {
  const spec = PIO_WEAPONS.split;
  for (const [level, count, damage, r] of [[1, 1, 6.3, 5], [3, 5, 4.41, 5], [4, 7, 4.41, 5], [5, 7, 5.67, 7]]) {
    const state = quiet('pio');
    state.cards.owned.split = level;
    placePlayer(state, 500, 1100);
    spawnEnemy(state, 'moth', 500, 950, { ...SOLID });
    const shots = pioVolley(state);
    assert.equal(shots.length, count, `${level}단계 ${count}발`);
    for (const shot of shots) {
      assert.ok(near(shot.damage, PLAYER.shotDamage * spec.damageScale[level - 1] * B) && near(shot.damage, damage * B), `${level}단계 한 발 ${shot.damage}`);
      assert.equal(shot.r, r);
    }
  }
});

test('반딧불·회전 등불·별똥별 4·5단계: 반딧불 6마리 · 등불 5개(닿는 반지름 18, 객체 r) · 별똥별 4개씩', () => {
  const fly = quiet('pio');
  fly.cards.owned.firefly = 5;
  placePlayer(fly, 500, 1100);
  for (let i = 0; i < 8; i++) spawnEnemy(fly, 'moth', 380 + i * 30, 950, { ...SOLID });
  const launch = untilEvent(fly, 'fireflies', 3);
  assert.equal(launch.count, PIO_WEAPONS.firefly.count[4]);
  const orbit = quiet('pio');
  orbit.cards.owned.orbit = 5;
  holdFireflies(orbit);
  placePlayer(orbit, 500, 1000);
  tick(orbit, STEP);
  assert.equal(orbit.orbiters.length, 5);
  assert.ok(orbit.orbiters.every(o => o.r === PIO_WEAPONS.orbit.hitR[4]), '등불 객체에 닿는 반지름(아트용)');
  assert.ok(near(Math.hypot(orbit.orbiters[0].x - 500, orbit.orbiters[0].y - 986), PIO_WEAPONS.orbit.radius[4]));
  const meteor = quiet('pio');
  meteor.cards.owned.meteor = 4;
  holdFireflies(meteor);
  placePlayer(meteor, 500, 1000);
  for (let i = 0; i < 6; i++) spawnEnemy(meteor, 'moth', 380 + i * 50, 850, { ...SOLID });
  const warns = [];
  tick(meteor, PIO_WEAPONS.meteor.firstAt + 0.05, STOP, { onTick: (s, ev) => { warns.push(...all(ev, 'meteorWarn')); return false; } });
  assert.equal(warns.length, PIO_WEAPONS.meteor.count[3]);
  for (const w of warns) assert.equal(w.r, PIO_WEAPONS.meteor.radius[3]);
});

test('다올 4·5단계: 빛실이 굵어진다(thread.silkWidth · 닿는 폭) · 번개 네 줄기 · 얼음 서리(들어온 적도 언다, 깨짐 ×2)', () => {
  const silk = quiet('daol');
  silk.cards.owned.silk = 5;
  placeHead(silk, 500, 1000);
  tick(silk, 0.2, { x: 1, y: 0 });
  assert.equal(silk.thread.silkWidth, DAOL_WEAPONS.silk.width[4]);
  // 실 점 곁(가로 16)의 적: 1단계 폭(12 + 몸 절반 5.5)으로는 안 닿고 5단계(×1.5)면 닿는다
  const burnAt = (level, offset) => {
    const state = quiet('daol', 9);
    state.cards.owned.silk = level;
    placeHead(state, 300, 1000);
    tick(state, 0.5, { x: 1, y: 0 });
    const moth = spawnEnemy(state, 'moth', 330, 1000 + offset, { ...SOLID });
    tick(state, 0.3, STOP);
    return lost(moth);
  };
  assert.equal(burnAt(1, 19), 0, '1단계 빛실은 19 떨어진 적에 안 닿는다');
  assert.ok(burnAt(5, 19) > 0, '5단계 굵은 빛실은 닿는다');
  // 번개 5단계: 장판 하나에 네 줄기
  const zap = quiet('daol', 7);
  zap.cards.owned.zapField = 5;
  for (let i = 0; i < 8; i++) spawnEnemy(zap, 'moth', 470 + (i % 4) * 20, 480 + Math.floor(i / 4) * 30, { ...SOLID });
  closeLoop(zap, 500, 500, 70);
  const strikes = [];
  tick(zap, 1.2, STOP, { onTick: (s, ev) => { strikes.push(...all(ev, 'fieldZap')); return false; } });
  const byTime = new Map();
  for (const e of strikes) byTime.set(e.t, (byTime.get(e.t) || 0) + 1);
  assert.ok([...byTime.values()].some(n => n === DAOL_WEAPONS.zapField.strikes[4]), `한 번에 ${DAOL_WEAPONS.zapField.strikes[4]}줄기: ${[...byTime.values()]}`);
  // 얼음 5단계 서리: 장판이 깔린 뒤 걸어 들어온 적도 언다(깨짐 ×2). 4단계는 서리가 없다
  for (const level of [4, 5]) {
    const ice = quiet('daol', 11);
    ice.cards.owned.iceField = level;
    closeLoop(ice, 500, 500, 70);
    assert.equal(ice.thread.loops.length, 1);
    const walker = spawnEnemy(ice, 'moth', 500, 500, { ...SOLID, speed: 0 });
    const events = tick(ice, 0.1, STOP);
    if (level === 5) {
      assert.ok(walker.frozenUntil > ice.t && walker.stun > 0, '들어온 적이 언다');
      assert.equal(walker.shatter, DAOL_WEAPONS.iceField.shatter[4]);
      assert.ok(first(events, 'freeze')?.frost, 'freeze 사건(frost: true)');
    } else {
      assert.ok(!(walker.frozenUntil > ice.t), '4단계는 들어온 적을 얼리지 않는다');
    }
  }
});

test('도담 5단계: 포탑 세 발(가운데 기준 0.12 간격) · 지뢰 큰 불(반지름 × fireScale) · 수치 줄', () => {
  const state = quiet('dodam');
  state.cards.owned.turret = 5;
  placePlayer(state, 500, 1150);
  const placed = untilEvent(state, 'buildPlaced', 2);
  assert.equal(placed.kind, 'turret');
  state.builds.cds.turret = 1e9;
  const turret = state.builds.turrets[0];
  placePlayer(state, 500, 1360);
  spawnEnemy(state, 'moth', turret.x + 120, turret.y - 14, { ...SOLID });
  const before = new Set(state.shots);
  const shot = untilEvent(state, 'turretShot', 1);
  const fresh = state.shots.filter(s => !before.has(s) && s.from === 'turret');
  assert.equal(fresh.length, 3, '세 발');
  const angles = fresh.map(s => Math.atan2(s.vy, s.vx) - shot.aim).sort((a, b) => a - b);
  assert.ok(near(angles[0], -0.12, 1e-9) && near(angles[1], 0, 1e-9) && near(angles[2], 0.12, 1e-9), `각도 ${angles}`);
  const mine = quiet('dodam');
  Object.assign(mine.cards.owned, { turret: 0, mine: 5 });
  placePlayer(mine, 500, 1100);
  mine.builds.mines.push({ id: 901, x: 250, y: 300, armAt: 0 });
  spawnEnemy(mine, 'moth', 250, 300, { ...SOLID });
  const boom = untilEvent(mine, 'mineBoom', 1);
  assert.equal(boom.r, BUILDER.mine.radius[4]);
  assert.ok(boom.fire);
  assert.ok(near(mine.builds.fires[0].r, BUILDER.mine.fireRadius * BUILDER.mine.fireScale[4]));
});

// ───────────────────────── 진화: 5단계 + 짝 장비 ─────────────────────────

test('진화 조건: 4단계 + 짝 장비는 아직, 5단계 + 짝 장비면 준비(금빛 창 맨 앞 · 상자 진화). 시작 단계는 1 그대로', () => {
  for (const evolution of EVOLUTIONS) {
    const char = evolution.char;
    const state = quiet(char);
    state.cards.owned[evolution.gear] = 1;
    state.cards.owned[evolution.weapon] = 4;
    assert.ok(!readyEvolutions(state).some(item => item.id === evolution.id), `${evolution.id}: 4단계는 아직`);
    state.cards.owned[evolution.weapon] = 5;
    assert.ok(readyEvolutions(state).some(item => item.id === evolution.id), `${evolution.id}: 5단계면 준비`);
  }
  const state = quiet('pio', 2);
  Object.assign(state.cards.owned, { firefly: 5, bottle: 1 });
  forceGoldWindow(state, { named: [], kidsAll: false });
  assert.equal(state.cards.offer[0].id, 'evo:firefly');
  const chest = quiet('dodam', 5);
  Object.assign(chest.cards.owned, { mine: 5, bigEmber: 1 });
  assert.equal(chestRewards(chest, false)[0].id, 'evo:mine');
  chest.cards.owned.mine = 4;
  assert.notEqual(chestRewards(chest, false)[0].id, 'evo:mine', '4단계 지뢰는 상자에서도 진화하지 않는다');
  // 진화가 5단계보다 약해지지 않는다: 유성우(0.25초마다 1개) 넓이×피해 > 5단계 별똥(1.4초마다 4개)
  const m = PIO_WEAPONS.meteor;
  const e = WEAPON_EVOLVE.meteor;
  const plain = (m.count[4] / m.interval[4]) * m.damage * m.radius[4] ** 2;
  const shower = (1 / e.every) * e.damage * e.radius ** 2;
  assert.ok(shower > plain * 1.2, `유성우 ${shower.toFixed(0)} > 5단계 ${plain.toFixed(0)}`);
  assert.ok(WEAPON_EVOLVE.orbit.count > PIO_WEAPONS.orbit.count[4], '햇무리 여섯 개 > 5단계 등불');
});

// ───────────────────────── 전설: 은하수 ─────────────────────────

test('은하수: 그림 상태 { angle, arms, len, width, level } · 갈래가 지날 때 꿰뚫어 한 번씩(다음 갈래까지 다시 안 맞는다) · 길이 밖은 안 맞는다 · 처치 원인 milkyway', () => {
  const spec = LEGEND.milkyway;
  const state = quiet('pio');
  assert.deepEqual(state.legend, { milkyway: null, moonHalo: [], fireTower: [] }, '처음부터 그림 상태가 있다');
  state.cards.owned.milkyway = 1;
  holdFireflies(state);
  placePlayer(state, 500, 1000);
  const cy = 1000 + spec.pivotY;
  // 0번 갈래는 처음 오른쪽(각 0)을 본다: 오른쪽 150의 적은 곧바로, 1번 갈래(반대쪽)가 반 바퀴 돌아 오면 또 맞는다
  const onBeam = spawnEnemy(state, 'moth', 650, cy, { ...SOLID });
  const behind = spawnEnemy(state, 'moth', 500 + spec.len[0] + 10, cy, { ...SOLID }); // 길이 밖
  const halfTurn = Math.PI / spec.spin;
  const events = tick(state, halfTurn - 0.3);
  assert.deepEqual(Object.keys(state.legend.milkyway).sort(), ['angle', 'arms', 'len', 'level', 'width']);
  assert.equal(state.legend.milkyway.arms, 2);
  assert.equal(state.legend.milkyway.len, spec.len[0]);
  assert.ok(near(lost(onBeam), spec.damage[0] * B), '첫 갈래에 한 번');
  assert.equal(lost(behind), 0, '길이 밖은 안 맞는다');
  tick(state, 0.6);
  assert.ok(near(lost(onBeam), spec.damage[0] * B * 2), '다음 갈래가 오면 또 한 번');
  assert.ok(all(events, 'legendFire').every(e => e.weapon === 'milkyway'));
  // 처치 원인
  const kill = quiet('pio');
  kill.cards.owned.milkyway = 1;
  placePlayer(kill, 500, 1000);
  spawnEnemy(kill, 'moth', 620, cy, { ...FROZEN, hp: 5, maxHp: 5 });
  tick(kill, STEP);
  assert.equal(kill.stats.byCause.milkyway, 1);
  // 전설을 잃으면(단계 0) 그림 상태도 null
  kill.cards.owned.milkyway = 0;
  tick(kill, STEP);
  assert.equal(kill.legend.milkyway, null);
});

test('은하수 5단계: 세 갈래(120도) + 별 부스러기(맞힌 4번마다 바깥쪽 3발, 그림은 별가루 탄 · 원인 milkyDust) · 보스도 갈래마다 한 번', () => {
  const spec = LEGEND.milkyway;
  const state = quiet('pio');
  state.cards.owned.milkyway = 5;
  holdFireflies(state);
  placePlayer(state, 500, 1000);
  const cy = 1000 + spec.pivotY;
  for (let i = 0; i < 8; i++) spawnEnemy(state, 'moth', 560 + i * 25, cy, { ...SOLID });
  // 격자를 채우고(stepNight가 하는 일) 은하수만 한 번 갱신한다: 부스러기 탄이 움직여 맞기 전에 센다
  state.grid.clear();
  for (const enemy of state.enemies) state.grid.insert(enemy);
  updateMilkyway(state, STEP);
  assert.equal(state.legend.milkyway.arms, 3);
  const dust = state.shots.filter(shot => shot.cause === 'milkyDust');
  assert.equal(dust.length, (8 / spec.dustEvery) * spec.dustCount);
  assert.ok(dust.every(shot => shot.from === 'star' && shot.vx > 0), '바깥쪽(오른쪽)으로 튄다');
  // 부스러기 처치: 갈래 끝(260)의 적을 맞혀 부스러기가 튀면, 갈래가 닿지 않는 바깥(300)의 약한 적이 부스러기에 쓰러진다
  const kill = quiet('pio');
  kill.cards.owned.milkyway = 5;
  placePlayer(kill, 500, 1000);
  spawnEnemy(kill, 'moth', 760, cy, { ...SOLID });
  const outside = spawnEnemy(kill, 'moth', 800, cy, { ...FROZEN, hp: 3, maxHp: 3 });
  kill.legendFx = { milkyTurn: 0, milkyHits: spec.dustEvery - 1, milkyBossAt: -99, haloReadyAt: 0, haloSeq: 0, towerReadyAt: 0, towerSeq: 0 }; // 다음 명중이 부스러기
  tick(kill, 0.3);
  assert.ok(outside.dead);
  assert.equal(kill.stats.byCause.milkyDust, 1, '부스러기 처치');
  assert.equal(kill.stats.byCause.milkyway ?? 0, 0, '갈래는 바깥 적에 안 닿는다');
  // 보스: 몸통이 0번 갈래 위에 있으면 갈래마다 한 번(장수풍뎅이 껍질 ×0.7, v0.23 PM)
  const bossNight = quiet('pio');
  bossNight.cards.owned.milkyway = 5;
  holdFireflies(bossNight);
  placePlayer(bossNight, 500, 1100);
  spawnBoss(bossNight);
  const boss = bossNight.boss;
  Object.assign(boss, { state: 'recover', timer: 99, ashTimer: 99, chargeTimer: 99, x: 700, y: 1100 + spec.pivotY + 30 });
  const before = boss.hp;
  // 다음 갈래(120도 뒤)가 오기까지의 gapShare 안에는 다시 맞지 않는다. 보스는 몸이 커서 갈래가 몸 가장자리에 닿을 때 맞는다
  const gap = spec.gapShare * ((2 * Math.PI) / 3 / spec.spin);
  const hits = all(tick(bossNight, gap - 0.1), 'bossHit');
  assert.equal(hits.length, 1, '한 갈래 한 번');
  assert.ok(near(before - boss.hp, spec.damage[4] * B * 0.7, 1e-6));
  const later = all(tick(bossNight, 1.2), 'bossHit');
  assert.equal(later.length, 1, '다음 갈래가 오면 또 한 번');
});

// ───────────────────────── 전설: 달무리 ─────────────────────────

test('달무리: 원을 닫으면 뜬다(legendFire) → 1.5초 끌어모으고(붙잡힌 적은 장판에 안 탄다) → 내리치기(moonHaloSlam · 원인 moonHalo) → 대기 동안은 다시 안 뜬다', () => {
  const spec = LEGEND.moonHalo;
  const state = quiet('daol', 3);
  state.cards.owned.moonHalo = 1;
  // 원(반지름 70) 밖 150 거리의 적: 끄는 범위(원 + reach) 안
  const out = spawnEnemy(state, 'moth', 500 + 150, 500, { ...SOLID, speed: 0 });
  const weak = spawnEnemy(state, 'moth', 500 - 140, 500, { ...FROZEN, hp: spec.damage[0] * B - 1, maxHp: spec.damage[0] * B - 1, speed: 0 });
  const events = closeLoop(state, 500, 500, 70);
  const fire = first(events, 'legendFire');
  assert.equal(fire?.weapon, 'moonHalo');
  const halo = state.legend.moonHalo[0];
  assert.deepEqual(['id', 'x', 'y', 'r', 'phase', 't', 'tMax'].every(key => key in halo), true, '그림 상태 모양');
  assert.equal(halo.phase, 'pull');
  assert.ok(halo.r >= 70 + spec.reach[0] - 1, `끄는 범위 ${halo.r}`);
  const d0 = Math.hypot(out.x - halo.x, out.y - halo.y);
  const hpBefore = weak.hp;
  tick(state, spec.pull * 0.6);
  assert.ok(Math.hypot(out.x - halo.x, out.y - halo.y) < d0 - 50, '안쪽으로 끌려온다');
  assert.ok(out.stun > 0, '끌려오는 동안 붙잡힌다');
  assert.equal(weak.hp, hpBefore, '붙잡힌 적은 장판·빛실에 타지 않는다');
  const slamEvents = [];
  tick(state, spec.pull * 0.5, STOP, { onTick: (s, ev) => { slamEvents.push(...ev); return Boolean(first(ev, 'moonHaloSlam')); } });
  const slam = first(slamEvents, 'moonHaloSlam');
  assert.ok(slam, '내리치기');
  assert.equal(state.legend.moonHalo[0].phase, 'slam');
  assert.ok(weak.dead, '내리치기에 쓰러진다');
  assert.equal(state.stats.byCause.moonHalo, 1);
  assert.equal(lost(out) >= spec.damage[0] * B - 1e-9, true);
  tick(state, spec.slamTime + spec.hitStop + 0.1); // 내리칠 때 짧은 멈춤(hitStop) 동안은 판 시간이 흐르지 않는다
  assert.equal(state.legend.moonHalo.length, 0, '내리친 빛이 사라지면 목록에서 빠진다');
  // 대기(6초) 안에 다시 원을 닫아도 뜨지 않는다
  spawnEnemy(state, 'moth', 300 + 120, 300, { ...SOLID, speed: 0 });
  const again = closeLoop(state, 300, 300, 60);
  assert.ok(first(again, 'loopClosed'));
  assert.equal(all(again, 'legendFire').length, 0, '대기 중');
});

test('달무리: 둘레에 적이 없으면 뜨지 않고 대기도 쓰지 않는다 · 단계가 없으면 아무 일도 없다 · 피오·도담 판에서는 뜨지 않는다', () => {
  const empty = quiet('daol', 4);
  empty.lanterns.length = 0; // v0.26: (380, 330) 등롱이 원을 그리다 켜지면 작은 불길이 둘레 나방을 태운다. 달무리만 보려고 등롱을 치운다
  empty.cards.owned.moonHalo = 3;
  const events = closeLoop(empty, 500, 500, 70);
  assert.ok(first(events, 'loopClosed'));
  assert.equal(all(events, 'legendFire').length, 0);
  assert.ok(!(empty.legendFx && empty.legendFx.haloReadyAt > empty.t), '대기를 쓰지 않는다');
  spawnEnemy(empty, 'moth', 300 + 100, 300, { ...SOLID, speed: 0 });
  assert.equal(all(closeLoop(empty, 300, 300, 60), 'legendFire').length, 1, '다음 원에서 뜬다');
  const none = quiet('daol', 4);
  spawnEnemy(none, 'moth', 600, 500, { ...SOLID, speed: 0 });
  assert.equal(all(closeLoop(none, 500, 500, 70), 'legendFire').length, 0);
  assert.equal(none.legend.moonHalo.length, 0);
});

// ───────────────────────── 전설: 불꽃 요새 ─────────────────────────

test('불꽃 요새: 1.5초 멈추면 선다(fireTowerBuild) · 1.2초마다 여러 적에게 탄(legendFire, 탄 ≤ 표적 수) · 떨어진 자리 폭발(fireTowerShell · 원인 fireTower) · HUD tower', () => {
  const spec = LEGEND.fireTower;
  const state = quiet('dodam');
  Object.assign(state.cards.owned, { turret: 0, fireTower: 1 });
  placePlayer(state, 500, 1100);
  assert.deepEqual(hudSnapshot(state).builds.tower, { ready: true, charge: 0 });
  const events = [];
  let built = null;
  tick(state, 2, STOP, { onTick: (s, ev) => { events.push(...ev); built = built || first(ev, 'fireTowerBuild'); return Boolean(built); } });
  assert.ok(built, '요새가 선다');
  assert.ok(near(built.t, spec.still, 2.5 * STEP), `멈춘 지 ${built.t.toFixed(2)}초`);
  const tower = state.legend.fireTower[0];
  assert.deepEqual(['id', 'x', 'y', 't', 'life', 'level', 'shells'].every(key => key in tower), true, '그림 상태 모양');
  assert.equal(tower.life, spec.life[0]);
  assert.equal(hudSnapshot(state).builds.tower.ready, false, '다시 세우기 대기');
  // 사거리 안 적 6마리(서로 떨어져) → 한 번에 표적 수(1단계 3)만큼
  for (let i = 0; i < 6; i++) spawnEnemy(state, 'moth', 300 + i * 80, 900, { ...SOLID });
  const volley = untilEvent(state, 'legendFire', 2);
  assert.equal(volley.weapon, 'fireTower');
  assert.equal(volley.count, spec.targets[0]);
  assert.equal(tower.shells.length, spec.targets[0]);
  assert.ok(tower.shells.every(shell => ['x', 'y', 'tx', 'ty', 't', 'tMax'].every(key => key in shell)));
  const shells = [];
  tick(state, spec.flight + 0.05, STOP, { onTick: (s, ev) => { shells.push(...all(ev, 'fireTowerShell')); return false; } });
  assert.equal(shells.length, spec.targets[0]);
  assert.ok(shells.every(e => e.r === spec.blast[0]));
  // 처치 원인
  const kill = quiet('dodam');
  Object.assign(kill.cards.owned, { turret: 0, fireTower: 1 });
  placePlayer(kill, 500, 1100);
  spawnEnemy(kill, 'moth', 500, 900, { ...FROZEN, hp: 5, maxHp: 5 });
  tick(kill, spec.still + spec.firstShot + spec.flight + 0.2);
  assert.equal(kill.stats.byCause.fireTower, 1);
});

test('불꽃 요새: 최대 1개(멀리서 다시 세우면 옛 요새는 무너지고, 곁이면 고쳐 세운다) · 수명이 다하면 fireTowerGone · 움직이면 서지 않는다', () => {
  const spec = LEGEND.fireTower;
  const state = quiet('dodam');
  Object.assign(state.cards.owned, { turret: 0, fireTower: 1 });
  placePlayer(state, 500, 1100);
  untilEvent(state, 'fireTowerBuild', 2);
  const firstId = state.legend.fireTower[0].id;
  // 다시 세우기 대기가 끝나면 다른 자리에서 멈춘다 → 옛 요새는 무너진다
  state.legendFx.towerReadyAt = state.t;
  placePlayer(state, 200, 600);
  const events = [];
  tick(state, 2, STOP, { onTick: (s, ev) => { events.push(...ev); return Boolean(first(ev, 'fireTowerBuild')); } });
  assert.equal(first(events, 'fireTowerGone')?.id, firstId);
  assert.equal(state.legend.fireTower.length, 1);
  assert.notEqual(state.legend.fireTower[0].id, firstId);
  // 곁에서 다시 서면 고쳐 세운다(수명을 처음으로)
  const tower = state.legend.fireTower[0];
  tick(state, 3, { x: 1, y: 0 });
  placePlayer(state, tower.x, tower.y - spec.offsetY);
  state.legendFx.towerReadyAt = state.t;
  const repaired = untilEvent(state, 'fireTowerBuild', 2);
  assert.equal(repaired.repaired, true);
  assert.equal(state.legend.fireTower[0].id, tower.id);
  assert.ok(tower.t < 0.1, '수명을 처음으로');
  // 수명이 다하면 무너진다
  tower.t = tower.life - 0.05;
  state.legendFx.towerReadyAt = 1e9;
  const gone = untilEvent(state, 'fireTowerGone', 1, { x: 1, y: 0 });
  assert.equal(gone.id, tower.id);
  assert.equal(state.legend.fireTower.length, 0);
  // 계속 걸으면 서지 않는다
  const walk = quiet('dodam');
  Object.assign(walk.cards.owned, { turret: 0, fireTower: 1 });
  placePlayer(walk, 300, 1100);
  assert.equal(all(tick(walk, 3, { x: 1, y: 0 }), 'fireTowerBuild').length, 0);
});

// ───────────────────────── 전설 카드: 잠금 · 무게 · 무기 칸 ─────────────────────────

function sampleOffers(state, times) {
  const seen = new Map();
  for (let i = 0; i < times; i++) {
    state.cards.pendingLevels = 1;
    untilCards(state);
    for (const card of state.cards.offer || []) seen.set(card.id, card);
    state.cards.offer = null;
    state.cards.pendingLevels = 0;
    state.phase = 'playing';
    state.timeScale = 1;
  }
  return seen;
}

test('전설 항목: 무기(cat weapon) · legend · 5단계 · 진화 없음 · 이름·설명·단계 줄은 작가 문장 · 처치 원인 표 · 그 캐릭터 무기 다섯', () => {
  for (const char of CHARS) {
    const item = ITEM_BY_ID[LEGENDS[char]];
    assert.equal(item.cat, 'weapon');
    assert.equal(item.legend, true);
    assert.deepEqual(item.chars, [char]);
    assert.equal(item.max, 5);
    assert.equal(item.levels.length, 5);
    assert.equal(item.details.length, 5);
    assert.ok(item.name && item.desc);
    assert.equal(item.cardWeight, LEGEND_CARD_WEIGHT);
    assert.ok(!EVOLUTIONS.some(evolution => evolution.weapon === item.id), '진화 없음');
    assert.ok(WEAPON_KILL_CAUSES[item.id].length >= 1);
    assert.equal(charWeapons(char).length, 5);
  }
  assert.deepEqual(LEGEND_CARD_WEIGHT, { offer: 0.5, chest: 1.5 });
  assert.equal(itemCardWeight(ITEM_BY_ID.milkyway, 'offer'), 0.5);
  assert.equal(itemCardWeight(ITEM_BY_ID.milkyway, 'chest'), 1.5);
  assert.equal(itemCardWeight(ITEM_BY_ID.firefly, 'offer'), 1);
});

test('전설 잠금: meta가 없으면(옛 동작) 레벨업·상자에 전설이 안 나온다 · meta.open에 있으면 나온다(카드 legend 표시)', () => {
  for (const char of CHARS) {
    const id = LEGENDS[char];
    const locked = quiet(char, 13);
    assert.equal(legendOpen(locked, id), false);
    assert.ok(!sampleOffers(locked, 40).has(id), `${char}: meta 없으면 안 나온다`);
    const open = withMeta(quiet(char, 13), { open: [id] });
    assert.equal(legendOpen(open, id), true);
    const card = sampleOffers(open, 60).get(id);
    assert.ok(card, `${char}: 열리면 나온다`);
    assert.equal(card.legend, true);
    assert.equal(card.level, 1);
    assert.equal(card.isNew, true);
  }
  // 가방에도 전설 표시(잠긴 전설을 숨길지는 UI 몫)
  const bag = hudSnapshot(quiet('pio')).items.weapons;
  assert.equal(bag.find(entry => entry.id === 'milkyway').legend, true);
  assert.equal(bag.find(entry => entry.id === 'split').legend, false);
});

test('전설 무게: 레벨업 창에는 같은 자리의 새 무기보다 덜(×0.5), 상자에는 더(×1.5) 나온다 · 열린 전설은 아직 없어도 상자에서 1단계로', () => {
  // 피오: 빛탄만 가진 채 레벨 2(새 무기 보장 창)를 여러 번 연다 → 새 무기 넷 중 은하수 비율은 0.5 / (1 + 1 + 1 + 0.5)
  const offers = withMeta(quiet('pio', 17), { open: ['milkyway'] });
  let legend = 0;
  let other = 0;
  for (let i = 0; i < 400; i++) {
    offers.cards.pendingLevels = 1;
    offers.level = 2;
    untilCards(offers);
    for (const card of offers.cards.offer) {
      if (card.id === 'milkyway') legend++;
      else if (card.id === 'firefly') other++;
    }
    offers.cards.offer = null;
    offers.cards.pendingLevels = 0;
    offers.phase = 'playing';
    offers.timeScale = 1;
  }
  assert.ok(legend > 0 && legend < other * 0.75, `은하수 ${legend} · 반딧불 ${other}`);
  // 상자: 가진 무기 단계 올리기(무게 2) 사이에서 아직 없는 전설(무게 2 × 1.5)도 나온다
  let fromChest = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const state = withMeta(quiet('dodam', seed), { open: ['fireTower'] });
    Object.assign(state.cards.owned, { turret: 2 });
    const rewards = chestRewards(state, false);
    const pick = rewards.find(reward => reward.id === 'fireTower');
    if (pick) {
      fromChest++;
      assert.equal(pick.level, 1);
      assert.equal(pick.legend, true);
    }
  }
  assert.ok(fromChest >= 25, `60상자 중 불꽃 요새 ${fromChest}(무게 3 : 포탑 2)`);
  // 잠긴 전설은 상자에서도 안 나온다
  const locked = quiet('dodam', 3);
  locked.cards.owned.turret = 5;
  assert.deepEqual(chestRewards(locked, false).map(r => r.id), ['rice', 'pouch']);
});

test('무기 칸 4: 무기 넷을 가지면 새 무기·새 전설 카드가 안 나오고(상자도), 가진 무기 올리기는 나온다', () => {
  assert.equal(WEAPON_SLOTS, 4);
  const state = withMeta(quiet('pio', 19), { open: ['milkyway'] });
  Object.assign(state.cards.owned, { split: 2, firefly: 1, orbit: 1, meteor: 1 });
  const seen = sampleOffers(state, 60);
  assert.ok(!seen.has('milkyway'), '칸이 차면 전설도 안 나온다');
  assert.ok(seen.has('firefly') || seen.has('orbit') || seen.has('meteor'), '가진 무기 올리기는 나온다');
  for (let seed = 1; seed <= 20; seed++) {
    const chest = withMeta(quiet('pio', seed), { open: ['milkyway'] });
    Object.assign(chest.cards.owned, { split: 5, firefly: 5, orbit: 5, meteor: 5 });
    assert.ok(!chestRewards(chest, true).some(r => r.id === 'milkyway'));
  }
  // 하나를 비우면 다시 나온다
  const room = withMeta(quiet('pio', 19), { open: ['milkyway'] });
  Object.assign(room.cards.owned, { split: 2, firefly: 1, orbit: 1 });
  assert.ok(sampleOffers(room, 80).has('milkyway'));
});

// ───────────────────────── 봇 ─────────────────────────

test('봇 카드: 새 전설 > 새 무기 · 전설 올리기 > 무기 올리기 · 4·5단계 올리기는 진화 짝 장비 뒤 · 1~3단계 올리기는 예전처럼 짝 장비 앞', () => {
  const state = quiet('pio');
  const bot = createBot(STRATEGIES.balanced);
  const card = (id, extra = {}) => ({ id, kind: 'card', cat: ITEM_BY_ID[id]?.cat || 'gear', ...(ITEM_BY_ID[id]?.cat === 'weapon' ? { weapon: true } : {}), ...(ITEM_BY_ID[id]?.legend ? { legend: true } : {}), ...extra });
  state.cards.offer = [card('firefly'), card('milkyway')];
  assert.equal(bot.pickCard(state), 'milkyway', '새 전설이 먼저');
  Object.assign(state.cards.owned, { milkyway: 1, firefly: 1 });
  state.cards.offer = [card('firefly'), card('milkyway')];
  assert.equal(bot.pickCard(state), 'milkyway', '전설 올리기가 먼저');
  state.cards.owned.firefly = 3;
  state.cards.offer = [card('firefly'), card('bottle', { evoFor: 'firefly' })];
  assert.equal(bot.pickCard(state), 'bottle', '4단계 올리기보다 진화 짝 장비');
  state.cards.owned.firefly = 2;
  state.cards.offer = [card('bottle', { evoFor: 'firefly' }), card('firefly')];
  assert.equal(bot.pickCard(state), 'firefly', '3단계까지는 예전처럼 무기 올리기');
  state.cards.owned.firefly = 4;
  state.cards.offer = [card('wideLight'), card('firefly')];
  assert.equal(bot.pickCard(state), 'firefly', '그 밖의 카드보다는 5단계 올리기');
});

test('도담 봇: 불꽃 요새가 준비되면 멈춰 서서 세운다(좋은 봇 builder)', () => {
  const state = startNight({ seed: 33, firstNight: false, experiment: 'builder' });
  state.cards.owned.fireTower = 1;
  const bot = createBot(STRATEGIES.builder);
  let builds = 0;
  for (let i = 0; i < 60 * 60 && state.phase !== 'ended'; i++) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    else if (state.phase === 'chest') claimChest(state);
    stepNight(state, STEP, bot.input(state));
    builds += all(drainEvents(state), 'fireTowerBuild').length;
  }
  assert.ok(builds >= 2, `60초 동안 요새 ${builds}번`);
});

// ───────────────────────── 결정성 ─────────────────────────

test('결정성: 같은 시드·같은 봇이면 전설 셋 모두 같은 판(사건 줄·요약·그림 상태)', () => {
  const strategy = { pio: 'balanced', daol: 'threadLoop', dodam: 'builder' };
  for (const char of CHARS) {
    const runOnce = () => {
      const state = startNight({ seed: 404, firstNight: false, experiment: EXP[char] });
      withMeta(state, { open: [LEGENDS[char]] });
      state.cards.owned[LEGENDS[char]] = 3;
      const bot = createBot(STRATEGIES[strategy[char]]);
      const log = [];
      for (let i = 0; i < 60 * 30 && state.phase !== 'ended'; i++) {
        if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
        else if (state.phase === 'chest') claimChest(state);
        stepNight(state, STEP, bot.input(state));
        for (const e of drainEvents(state)) if (['legendFire', 'moonHaloSlam', 'fireTowerBuild', 'fireTowerShell', 'enemyKilled'].includes(e.type)) log.push(`${e.type}@${e.t.toFixed(4)}:${e.x ?? ''},${e.y ?? ''}`);
      }
      const s = runSummary(state);
      return JSON.stringify({ log, kills: s.kills, byCause: s.byCause, legend: state.legend });
    };
    const a = runOnce();
    assert.equal(a, runOnce(), `${char} 두 판이 같다`);
    assert.ok(a.includes('legendFire'), `${char} 전설이 쏜다`);
  }
});

// ───────────────────────── 캐릭터 특기(D4) ─────────────────────────

test('특기 도우미: metaMult·metaAdd는 meta가 없으면 1·0(옛 동작), 있으면 그 값', () => {
  const state = quiet('pio');
  assert.equal(metaMult(state, 'pioCooldown'), 1);
  assert.equal(metaAdd(state, 'pioExtra'), 0);
  withMeta(state, { mult: { pioCooldown: 0.8 }, add: { pioExtra: 2 } });
  assert.equal(metaMult(state, 'pioCooldown'), 0.8);
  assert.equal(metaAdd(state, 'pioExtra'), 2);
  assert.equal(metaMult(state, 'daolField'), 1, '없는 키는 1');
});

test('특기(피오): 연사 pioCooldown(빛탄·반딧불·별똥별 대기, 은하수 회전) · 멀리 쏘기 pioRange(빛탄 사거리·탄 수명, 반딧불 추적) · 부채살 pioExtra(빛탄 +1발, 2면 반딧불 +1마리)', () => {
  // 빛탄 연사 간격
  const interval = meta => {
    const state = quiet('pio');
    if (meta) withMeta(state, meta);
    placePlayer(state, 500, 1100);
    spawnEnemy(state, 'moth', 500, 950, { ...SOLID });
    state.player.fireCd = 0;
    const times = [];
    tick(state, 1.2, STOP, { noFire: false, onTick: (s, ev) => { times.push(...all(ev, 'shot').map(e => e.t)); return false; } });
    return (times[times.length - 1] - times[0]) / (times.length - 1);
  };
  assert.ok(near(interval(null), 1 / PLAYER.fireRate, 0.004));
  assert.ok(near(interval({ mult: { pioCooldown: 0.8 } }), 0.8 / PLAYER.fireRate, 0.004));
  // 반딧불·별똥별 대기
  const gaps = (meta, owned, type) => {
    const state = quiet('pio');
    if (meta) withMeta(state, meta);
    Object.assign(state.cards.owned, owned);
    placePlayer(state, 500, 1100);
    for (let i = 0; i < 4; i++) spawnEnemy(state, 'moth', 440 + i * 40, 950, { ...SOLID });
    const times = [];
    tick(state, 4, STOP, { onTick: (s, ev) => { times.push(...all(ev, type).map(e => e.t)); return false; } });
    return [...new Set(times)];
  };
  const fly = gaps({ mult: { pioCooldown: 0.8 } }, { firefly: 1 }, 'fireflies');
  assert.ok(near(fly[1] - fly[0], PIO_WEAPONS.firefly.interval[0] * 0.8, 2.5 * STEP));
  const meteor = gaps({ mult: { pioCooldown: 0.8 } }, { meteor: 1 }, 'meteorWarn');
  assert.ok(near(meteor[1] - meteor[0], PIO_WEAPONS.meteor.interval[0] * 0.8, 2.5 * STEP));
  // 은하수: 대기 ×0.8 → 회전이 1/0.8배 빠르다
  const spinState = withMeta(quiet('pio'), { mult: { pioCooldown: 0.8 } });
  spinState.cards.owned.milkyway = 1;
  tick(spinState, 1);
  assert.ok(near(spinState.legendFx.milkyTurn, (LEGEND.milkyway.spin / 0.8) * 1, 0.02));
  // 사거리: 300 떨어진 적은 기본 사거리(290) 밖, 멀리 쏘기 ×1.08이면 쏜다
  const range = meta => {
    const state = quiet('pio');
    if (meta) withMeta(state, meta);
    placePlayer(state, 500, 1100);
    spawnEnemy(state, 'moth', 500, 1100 - 6 - 300, { ...SOLID });
    return pioVolley(state);
  };
  assert.equal(range(null).length, 0, '기본 사거리 밖');
  const far = range({ mult: { pioRange: 1.08 } });
  assert.equal(far.length, 1);
  assert.ok(near(far[0].life + STEP, PLAYER.shotLife * 1.08, 1e-9), '탄 수명도 늘어 끝까지 닿는다(쏜 틱에 한 번 움직였다)');
  const seek = withMeta(quiet('pio'), { mult: { pioRange: 1.2 } });
  seek.cards.owned.firefly = 1;
  placePlayer(seek, 500, 1100);
  spawnEnemy(seek, 'moth', 500, 1100 - PIO_WEAPONS.firefly.seek - 30, { ...SOLID }); // 추적 범위 340 밖 370
  assert.ok(untilEvent(seek, 'fireflies', 1.5), '추적 범위 ×1.2면 날린다');
  const noSeek = quiet('pio');
  noSeek.cards.owned.firefly = 1;
  placePlayer(noSeek, 500, 1100);
  spawnEnemy(noSeek, 'moth', 500, 1100 - PIO_WEAPONS.firefly.seek - 30, { ...SOLID });
  assert.ok(!untilEvent(noSeek, 'fireflies', 1.5), '기본 추적 범위 밖이면 안 날린다');
  // 부채살: 빛탄 +1발(모든 단계), 2면 반딧불 +1마리
  for (const [level, base] of [[1, 1], [3, 5], [5, 7]]) {
    const state = withMeta(quiet('pio'), { add: { pioExtra: 1 } });
    state.cards.owned.split = level;
    placePlayer(state, 500, 1100);
    spawnEnemy(state, 'moth', 500, 950, { ...SOLID });
    assert.equal(pioVolley(state).length, base + 1, `${level}단계 빛탄 +1발`);
  }
  for (const [extra, count] of [[1, 2], [2, 3]]) {
    const state = withMeta(quiet('pio'), { add: { pioExtra: extra } });
    state.cards.owned.firefly = 1;
    placePlayer(state, 500, 1100);
    for (let i = 0; i < 4; i++) spawnEnemy(state, 'moth', 440 + i * 40, 950, { ...SOLID });
    assert.equal(untilEvent(state, 'fireflies', 2).count, count, `부채살 ${extra}: 반딧불 ${count}마리`);
  }
});

test('특기(다올): 긴 실 daolThread(빛실 시간) · 넓은 장판 daolField(장판·달무리 반경) · 장판 하나 더 daolExtra(최대 개수)', () => {
  const plain = quiet('daol');
  const long = withMeta(quiet('daol'), { mult: { daolThread: 1.24 } });
  assert.ok(near(threadLife(long), threadLife(plain) * 1.24));
  // 장판 반경: 같은 원이라도 장판(다각형·r)이 중심에서 ×daolField
  const field = meta => {
    const state = quiet('daol', 3);
    if (meta) withMeta(state, meta);
    const events = closeLoop(state, 500, 500, 70);
    return { ring: first(events, 'emberRing'), loop: state.thread.loops[0] };
  };
  const base = field(null);
  const wide = field({ mult: { daolField: 1.18 } });
  assert.ok(near(wide.loop.r, base.loop.r * 1.18, 1e-6), `장판 r ${wide.loop.r} / ${base.loop.r}`);
  const spread = loop => Math.max(...loop.poly.map(p => Math.hypot(p.x - loop.cx, p.y - loop.cy)));
  assert.ok(near(spread(wide.loop), spread(base.loop) * 1.18, 1e-6), '다각형도 넓어진다');
  const haloR = meta => {
    const state = quiet('daol', 3);
    if (meta) withMeta(state, meta);
    state.cards.owned.moonHalo = 1;
    spawnEnemy(state, 'moth', 600, 500, { ...SOLID, speed: 0 });
    closeLoop(state, 500, 500, 70);
    return state.legend.moonHalo[0].r;
  };
  assert.ok(Math.abs(haloR({ mult: { daolField: 1.18 } }) - haloR(null) * 1.18) <= 1, '달무리 반경도 넓어진다');
  // 장판 최대 개수: 기본 3(1단계 불 장판) → 장판 하나 더 2단계면 5
  const count = meta => {
    const state = quiet('daol', 5);
    if (meta) withMeta(state, meta);
    let max = 0;
    for (let i = 0; i < 6; i++) {
      closeLoop(state, 200 + (i % 3) * 300, 300 + Math.floor(i / 3) * 300, 60);
      for (const ring of state.thread.loops) ring.until = 1e9; // 시간으로 꺼지지 않게(개수 상한만 본다)
      max = Math.max(max, state.thread.loops.length);
    }
    return max;
  };
  assert.equal(count(null), WEAVER.fieldMax);
  assert.equal(count({ add: { daolExtra: 2 } }), WEAVER.fieldMax + 2);
});

test('특기(도담): 손빠름 dodamReady(멈춘 뒤 세우기·다시 세우기 대기·요새) · 튼튼한 설치 dodamLife(지속) · 하나 더 dodamExtra(포탑 +1, 2면 토템·지뢰 +1)', () => {
  const built = meta => {
    const state = quiet('dodam');
    if (meta) withMeta(state, meta);
    placePlayer(state, 500, 1150);
    state.builds.cds.turret = 0; // 처음부터 준비된 포탑(첫 준비 0.8초를 빼고 멈춘 뒤 세우기까지만 잰다)
    const placed = untilEvent(state, 'buildPlaced', 2);
    return { state, placed, turret: state.builds.turrets[0] };
  };
  const base = built(null);
  const fast = built({ mult: { dodamReady: 0.5 } });
  const still = BUILDER.still;
  assert.ok(near(base.placed.t, still.hold + still.charge, 3 * STEP), `기본 ${base.placed.t}`);
  assert.ok(near(fast.placed.t, (still.hold + still.charge) * 0.5, 3 * STEP), `손빠름 ${fast.placed.t}`);
  assert.ok(near(fast.state.builds.cds.turret, base.state.builds.cds.turret * 0.5, 1e-9), '다시 세우기 대기 ×0.5');
  const life = built({ mult: { dodamLife: 1.3 } });
  assert.ok(near(life.turret.until - life.placed.t, (base.turret.until - base.placed.t) * 1.3, 1e-9), '포탑 지속 ×1.3');
  // 요새: 멈춰 세우는 시간 × dodamReady, 수명 × dodamLife
  const tower = withMeta(quiet('dodam'), { mult: { dodamReady: 0.5, dodamLife: 1.3 } });
  Object.assign(tower.cards.owned, { turret: 0, fireTower: 1 });
  placePlayer(tower, 500, 1100);
  const raised = untilEvent(tower, 'fireTowerBuild', 2);
  assert.ok(near(raised.t, LEGEND.fireTower.still * 0.5, 2.5 * STEP));
  assert.ok(near(tower.legend.fireTower[0].life, LEGEND.fireTower.life[0] * 1.3));
  // 하나 더: 포탑 최대 3 → 4(1단계), 토템·지뢰는 2단계부터 +1
  const maxOf = (meta, kind, owned) => {
    const state = quiet('dodam');
    if (meta) withMeta(state, meta);
    Object.assign(state.cards.owned, { turret: 0, ...owned });
    let max = 0;
    for (let i = 0; i < 8; i++) {
      placePlayer(state, 150 + i * 100, kind === 'mine' ? 1100 : 900);
      state.builds.cds[kind] = 0;
      if (kind !== 'mine') state.builds.readyAt[kind] = state.t;
      tick(state, kind === 'mine' ? 0.1 : 1, kind === 'mine' ? { x: 1, y: 0 } : STOP);
      max = Math.max(max, state.builds[{ turret: 'turrets', totem: 'totems', mine: 'mines' }[kind]].length);
    }
    return max;
  };
  assert.equal(maxOf(null, 'turret', { turret: 1 }), BUILDER.turret.max[0]);
  assert.equal(maxOf({ add: { dodamExtra: 1 } }, 'turret', { turret: 1 }), BUILDER.turret.max[0] + 1);
  assert.equal(maxOf({ add: { dodamExtra: 1 } }, 'totem', { totem: 1 }), BUILDER.totem.max[0], '1단계는 토템 그대로');
  assert.equal(maxOf({ add: { dodamExtra: 2 } }, 'totem', { totem: 1 }), BUILDER.totem.max[0] + 1);
  assert.equal(maxOf({ add: { dodamExtra: 2 } }, 'mine', { mine: 1 }), BUILDER.mine.max[0] + 1);
});

// ───────────────────────── 성능 ─────────────────────────

test('성능: 적 200마리에서 전설 셋의 갱신 함수가 프레임당 0.5ms 아래(여러 번 잰 가운데 가장 빠른 묶음. 판 전체 시간은 다른 팀 작업과 섞여 흔들린다)', () => {
  const crowd = (char, owned) => {
    const state = quiet(char, 21);
    Object.assign(state.cards.owned, owned);
    placePlayer(state, 500, 700);
    for (let i = 0; i < 200; i++) spawnEnemy(state, 'moth', 60 + (i % 20) * 46, 220 + Math.floor(i / 20) * 96, { ...FROZEN, hp: 1e9, maxHp: 1e9 });
    state.grid.clear();
    for (const enemy of state.enemies) state.grid.insert(enemy);
    return state;
  };
  const best = fn => {
    let min = Infinity;
    for (let b = 0; b < 6; b++) {
      const t0 = process.hrtime.bigint();
      for (let i = 0; i < 120; i++) fn();
      min = Math.min(min, Number(process.hrtime.bigint() - t0) / 1e6 / 120);
    }
    return min;
  };
  const pio = crowd('pio', { milkyway: 5 });
  const milky = best(() => updateMilkyway(pio, STEP));
  const daol = crowd('daol', { moonHalo: 5 });
  assert.ok(triggerMoonHalo(daol, 500, 700, 120), '달무리가 뜬다');
  const halo = best(() => updateMoonHalo(daol, 0)); // 끄는 중(시간을 흘리지 않아 끌기만 거듭 잰다)
  const dodam = crowd('dodam', { turret: 0, fireTower: 5 });
  updateFireTower(dodam, STEP, LEGEND.fireTower.still);
  assert.equal(dodam.legend.fireTower.length, 1);
  const tower = best(() => updateFireTower(dodam, STEP, 0)); // 1.2초마다 쏘고 탄이 날아 터진다(120틱 = 2초 묶음)
  for (const [name, ms] of [['은하수', milky], ['달무리', halo], ['불꽃 요새', tower]]) assert.ok(ms < 0.5, `${name} ${ms.toFixed(4)}ms/프레임`);
});

// ───────────────────────── v0.21 3차(Core-W): 봉인을 풀면 약해지던 도담 · 피오 손맛 · 요새 자리 ─────────────────────────

// 레벨 n 창 하나를 연다(밀린 창 없이)
function openWindowAt(state, level) {
  state.level = level;
  state.cards.pendingLevels = 1;
  untilCards(state);
  const offer = state.cards.offer || [];
  state.cards.offer = null;
  state.cards.pendingLevels = 0;
  state.phase = 'playing';
  state.timeScale = 1;
  return offer;
}

test('새 무기 보장(레벨 2·3·4 창 한 장)은 무기를 freshWeaponOwnedMax(3)개 미만 가졌을 때만이다. 모든 캐릭터 같은 규칙', () => {
  assert.equal(ECONOMY.offer.freshWeaponOwnedMax, 3);
  let twoAlways = 0;
  let threeMissing = 0;
  for (let seed = 1; seed <= 30; seed++) {
    // 무기 둘(빛탄·반딧불): 레벨 3 창에 아직 없는 무기(회전 등불·별똥별)가 꼭 한 장
    const two = withMeta(quiet('pio', seed));
    Object.assign(two.cards.owned, { split: 1, firefly: 1 });
    if (openWindowAt(two, 3).some(card => card.cat === 'weapon' && card.isNew)) twoAlways++;
    // 무기 셋(+ 회전 등불): 레벨 4 창에도 별똥별이 늘 나오지는 않는다(보장이 없다)
    const three = withMeta(quiet('pio', seed));
    Object.assign(three.cards.owned, { split: 1, firefly: 1, orbit: 1 });
    if (!openWindowAt(three, 4).some(card => card.id === 'meteor')) threeMissing++;
  }
  assert.equal(twoAlways, 30, '셋 미만이면 늘 새 무기');
  assert.ok(threeMissing >= 10, `셋이면 보장 없음(30창 중 별똥별 없는 창 ${threeMissing})`);
  // 도담도 같다: 포탑·지뢰·토템을 가지면 레벨 4 창에 허수아비 보장이 없다
  let dodamMissing = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const state = withMeta(quiet('dodam', seed));
    Object.assign(state.cards.owned, { turret: 1, mine: 1, totem: 1 });
    if (!openWindowAt(state, 4).some(card => card.id === 'scarecrow')) dodamMissing++;
  }
  assert.ok(dodamMissing >= 5, `도담 셋: 허수아비 없는 창 ${dodamMissing}/20`);
});

test('토템 불씨: 토템 불 고리 반경 안 포탑은 쏘는 간격 × turretBoost, 밖 포탑은 그대로 · 포탑 boosted 표시(아트)', () => {
  const boost = BUILDER.totem.turretBoost;
  assert.ok(boost > 0 && boost < 1);
  const state = quiet('dodam');
  Object.assign(state.cards.owned, { turret: 1, totem: 1 });
  placePlayer(state, 500, 1360);
  state.builds.cds.turret = 1e9;
  state.builds.cds.totem = 1e9;
  const inside = { id: 801, x: 300, y: 700, until: 1e9, cd: 0, aim: 0 };
  const outside = { id: 802, x: 700, y: 700, until: 1e9, cd: 0, aim: 0 };
  state.builds.turrets.push(inside, outside);
  state.builds.totems.push({ id: 803, x: 300 + BUILDER.totem.radius[0] - 10, y: 700, until: 1e9, pulseAt: 1e9, evolved: false });
  spawnEnemy(state, 'moth', 300, 560, { ...SOLID });
  spawnEnemy(state, 'moth', 700, 560, { ...SOLID });
  const shots = { 801: [], 802: [] };
  tick(state, 2.5, STOP, { onTick: (s, ev) => { for (const e of all(ev, 'turretShot')) shots[e.id]?.push(e.t); return false; } });
  const gap = list => (list[list.length - 1] - list[0]) / (list.length - 1);
  assert.ok(near(gap(shots[801]), BUILDER.turret.fire[0] * boost, 2 * STEP), `불씨 포탑 간격 ${gap(shots[801]).toFixed(3)}`);
  assert.ok(near(gap(shots[802]), BUILDER.turret.fire[0], 2 * STEP), `보통 포탑 간격 ${gap(shots[802]).toFixed(3)}`);
  assert.equal(inside.boosted, true);
  assert.equal(outside.boosted, false);
});

test('토템 불씨: 토템 불 고리 안 포탑은 토템이 서 있는 동안 수명이 줄지 않는다(밖 포탑은 제 수명에 무너진다)', () => {
  const state = quiet('dodam');
  Object.assign(state.cards.owned, { turret: 1, totem: 1 });
  placePlayer(state, 500, 1360);
  state.builds.cds.turret = 1e9;
  state.builds.cds.totem = 1e9;
  const life = BUILDER.turret.life[0];
  const inside = { id: 811, x: 300, y: 700, until: state.t + 2, cd: 0, aim: 0 };
  const outside = { id: 812, x: 700, y: 700, until: state.t + 2, cd: 0, aim: 0 };
  state.builds.turrets.push(inside, outside);
  state.builds.totems.push({ id: 813, x: 330, y: 700, until: state.t + 1e9, pulseAt: 1e9, evolved: false });
  const gone = [];
  tick(state, 4, STOP, { onTick: (s, ev) => { gone.push(...all(ev, 'buildGone').map(e => e.id)); return false; } });
  assert.deepEqual(gone, [812], `무너진 포탑 ${gone}(수명 ${life}초짜리를 2초로 줄여 둠)`);
  assert.ok(state.builds.turrets.includes(inside));
  // 토템이 사라지면 다시 수명이 줄어 무너진다
  state.builds.totems.length = 0;
  const later = [];
  tick(state, 2.5, STOP, { onTick: (s, ev) => { later.push(...all(ev, 'buildGone').map(e => e.id)); return false; } });
  assert.ok(later.includes(811), '토템이 없으면 무너진다');
});

test('토템 불씨: 포탑을 품은 토템(불 고리 안에 포탑)은 수명이 줄지 않는다 · 포탑이 없는 토템은 제 수명에 꺼진다', () => {
  const state = quiet('dodam');
  Object.assign(state.cards.owned, { turret: 1, totem: 1 });
  placePlayer(state, 500, 1360);
  state.builds.cds.turret = 1e9;
  state.builds.cds.totem = 1e9;
  const guard = { id: 821, x: 300, y: 700, until: state.t + 2, pulseAt: 1e9, evolved: false };
  const lone = { id: 822, x: 700, y: 700, until: state.t + 2, pulseAt: 1e9, evolved: false };
  state.builds.totems.push(guard, lone);
  state.builds.turrets.push({ id: 823, x: 320, y: 690, until: state.t + 1e9, cd: 1e9, aim: 0 });
  const gone = [];
  tick(state, 4, STOP, { onTick: (s, ev) => { gone.push(...all(ev, 'buildGone').map(e => e.id)); return false; } });
  assert.deepEqual(gone, [822], `꺼진 토템 ${gone}`);
  assert.equal(guard.guarding, true, '아트: 포탑과 이어진 토템');
  assert.equal(state.builds.totems.includes(guard), true);
  // 포탑이 빠지면 다시 수명이 줄어 꺼진다
  state.builds.turrets.length = 0;
  const later = [];
  tick(state, 2.5, STOP, { onTick: (s, ev) => { later.push(...all(ev, 'buildGone').map(e => e.id)); return false; } });
  assert.ok(later.includes(821), '포탑이 없으면 꺼진다');
});

test('허수아비 구하기: 맞은 순간 허수아비가 준비돼 있으면 멈추지 않아도 도담 곁에 선다(쿨다운 처음부터) · 준비 안 됐거나 허수아비가 없으면 그대로', () => {
  const ready = () => {
    const state = quiet('dodam');
    Object.assign(state.cards.owned, { scarecrow: 1 });
    placePlayer(state, 500, 1360);
    state.builds.cds.turret = 1e9;
    state.builds.cds.mine = 1e9;
    state.builds.cds.scarecrow = 0.05;
    tick(state, 0.2, { x: 1, y: 0 }); // 걷는 동안 준비만 된다(멈춰야 선다)
    assert.equal(state.builds.scarecrows.length, 0);
    assert.notEqual(state.builds.readyAt.scarecrow, null);
    return state;
  };
  const state = ready();
  const hearts = state.player.hearts;
  assert.equal(hurtPlayer(state, 'moth'), true);
  const ev = tick(state, 2 * STEP, { x: 1, y: 0 });
  assert.equal(state.player.hearts, hearts - 1, '하트는 잃는다(방패가 아니다)');
  assert.equal(state.builds.scarecrows.length, 1, '걷는 중에도 섰다');
  const crow = state.builds.scarecrows[0];
  assert.ok(Math.hypot(crow.x - state.player.x, crow.y - state.player.y) < 40, '도담 곁');
  assert.equal(all(ev, 'scarecrowRescue').length, 1);
  assert.equal(all(ev, 'scarecrowPlaced').length, 1, '그림·소리는 보통 허수아비와 같은 사건도 받는다');
  assert.equal(state.builds.readyAt.scarecrow, null);
  assert.ok(near(state.builds.cds.scarecrow, BUILDER.scarecrow.every[0], 0.05), `쿨다운 ${state.builds.cds.scarecrow}`);
  assert.equal(state.stats.exp.scarecrowRescues, 1);
  assert.equal(state.stats.exp.stillBuilds, 0, '멈춰 세운 수에 넣지 않는다');
  // 무적 시간이 지나 다시 맞아도 허수아비가 준비되지 않았으면 서지 않는다
  tick(state, PLAYER.invulnerable + 0.1, { x: 1, y: 0 });
  assert.equal(hurtPlayer(state, 'moth'), true);
  tick(state, 2 * STEP, { x: 1, y: 0 });
  assert.equal(state.stats.exp.scarecrowRescues, 1, '쿨다운 중에는 없다');
  // 허수아비가 없는 도담은 맞아도 아무것도 서지 않는다
  const plain = quiet('dodam');
  placePlayer(plain, 500, 1360);
  assert.equal(hurtPlayer(plain, 'moth'), true);
  tick(plain, 2 * STEP, STOP);
  assert.equal(plain.builds.scarecrows.length, 0);
  assert.equal(plain.stats.exp.scarecrowRescues, 0);
});

test('허수아비 자리는 도담 곁 그대로다(떨어뜨려 세우면 봉인 둘 판이 더 약해졌다: QA·Core-W A/B)', () => {
  const state = quiet('dodam');
  Object.assign(state.cards.owned, { turret: 0, scarecrow: 1 });
  placePlayer(state, 500, 1100);
  for (let i = 0; i < 6; i++) spawnEnemy(state, 'moth', 300 + i * 20, 760, { ...SOLID });
  const placed = untilEvent(state, 'buildPlaced', 4);
  assert.equal(placed.kind, 'scarecrow');
  assert.ok(Math.hypot(placed.x - 500, placed.y - 1100) < 40, `곁(${placed.x}, ${placed.y})`);
});

test('피오 손맛: 빛탄 기본 연사 5발(QA 4.5에서 되돌림), 한 발 피해 6.3 → 초당 피해는 QA 값(4.5발 × 7)과 같다', () => {
  assert.equal(PLAYER.fireRate, 5);
  assert.ok(near(PLAYER.fireRate * PLAYER.shotDamage, 4.5 * 7, 1e-9));
  const state = quiet('pio');
  placePlayer(state, 500, 1100);
  spawnEnemy(state, 'moth', 500, 950, { ...SOLID });
  state.player.fireCd = 0;
  const times = [];
  tick(state, 1.2, STOP, { noFire: false, onTick: (s, ev) => { times.push(...all(ev, 'shot').map(e => e.t)); return false; } });
  assert.ok(times.length >= 6, `1.2초에 ${times.length}번`);
  assert.ok(near((times[times.length - 1] - times[0]) / (times.length - 1), 0.2, 0.004));
});

test('불꽃 요새 자리: 등대 몸에서 lighthouseClear 안이면 등대 바깥쪽으로 밀어 세운다(등대를 가리지 않게). 멀면 도담 뒤 그대로', () => {
  const clear = LEGEND.fireTower.lighthouseClear;
  assert.ok(clear > 90, '등대 고리(반경 90) 밖');
  for (const [dx, dy] of [[0, 30], [20, 40], [-50, -10], [0, 0]]) {
    const state = quiet('dodam');
    Object.assign(state.cards.owned, { turret: 0, fireTower: 1 });
    const lh = state.lighthouse;
    placePlayer(state, lh.x + dx, lh.y + dy);
    assert.ok(untilEvent(state, 'fireTowerBuild', 2.5), `(${dx}, ${dy}) 요새가 선다`);
    const tower = state.legend.fireTower[0];
    assert.ok(Math.hypot(tower.x - lh.x, tower.y - lh.y) >= clear - 1, `(${dx}, ${dy}) → 등대에서 ${Math.round(Math.hypot(tower.x - lh.x, tower.y - lh.y))}`);
  }
  const far = quiet('dodam');
  Object.assign(far.cards.owned, { turret: 0, fireTower: 1 });
  placePlayer(far, 500, 1200);
  untilEvent(far, 'fireTowerBuild', 2.5);
  assert.deepEqual([far.legend.fireTower[0].x, far.legend.fireTower[0].y], [500 + LEGEND.fireTower.offsetX, 1200 + LEGEND.fireTower.offsetY]);
});

