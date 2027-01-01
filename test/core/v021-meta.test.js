// v0.21 판 밖 성장(Core-M): 훈련 곱·캐릭터 특기(§2.2·§2.2b), 무기 풀 거르기(봉인 §2.3), 일어서기(§2.6), 빛 조각(§2.1),
// 저장(§2.7 profile.meta·applyRun), growth.js(§10.3), 옛 동작 유지(§10.2). 봉인 상자·부엉이 둥지는 v021-seal.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, hudSnapshot, runSummary, chooseCard, claimChest, stepNight, drainEvents, STEP } from '../../src/core/sim.js';
import { META, ROAD, WEAPON_SEALS, PLAYER, BEACON, WEAVER } from '../../src/core/config.js';
import { ITEMS, ITEM_BY_ID, GEAR_STATS, WEAPON_SLOTS, gearMult, isWeaponOpen, metaMult, metaAdd, readyEvolutions, charWeapons, itemFor } from '../../src/core/items.js';
import { applyMeta, shardsFor } from '../../src/core/meta.js';
import { offerItemPool, chestRewards } from '../../src/core/lighthouse.js';
import { hurtPlayer } from '../../src/core/player.js';
import { addLight } from '../../src/core/run.js';
import { updateBeacon } from '../../src/core/beacon.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { damageEnemy } from '../../src/core/damage.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { GROWTH_COPY } from '../../src/core/growthCopy.js';
import { defaultProfile, normalizeProfile, applyRun, isUnlocked, planRun, recommendNight, FOUND_MONSTERS, MONSTER_NAMES } from '../../src/save.js';
import { achievementList, ACHIEVEMENTS } from '../../src/achievements.js';
import { metaFor, trainCost, buyTraining, weaponCost, canBuyWeapon, buyWeapon, evoState, buyEvo, affordableCount, forgeWeapons, shardsFor as growthShardsFor } from '../../src/growth.js';
import { KIT_SALE, KIT_WEAPONS, KIT_WEAPON_BY_ID, evoLeft, kitForgeIds } from '../../src/core/kit.js';
import { draftOptions, evoLimit } from '../../src/save.js';
import { run } from './helpers.js';
import { quietNight, untilCards, first, all } from './helpers12.js';

const pick = (obj, keys) => Object.fromEntries(keys.map(key => [key, obj[key]]));
const ALL_TRAIN_MAX = Object.fromEntries(META.train.map(item => [item.id, item.max]));
const WEAPON_IDS = ITEMS.filter(item => item.cat === 'weapon').map(item => item.id);

// 레벨업 창을 count번 열어(창 레벨 2·3·4를 돌려 새 무기 자리도 연다) 나온 카드 id를 모은다. 고르는 것은 첫 장.
function collectOffers(state, count) {
  const seen = new Set();
  for (let i = 0; i < count; i++) {
    state.level = 2 + (i % 3);
    state.cards.pendingLevels = 1;
    untilCards(state, 3);
    if (state.phase !== 'cards') break;
    for (const card of state.cards.offer) seen.add(card.id);
    chooseCard(state, state.cards.offer[0].id);
  }
  return seen;
}

// ── 옛 동작 유지(§10.2) ──
test('옛 동작: options.meta가 없으면 state.meta가 없고 모든 무기가 열리며 곱 1·더하기 0, 하트·등대·다시 뽑기·HUD 성장 칸도 옛 값', () => {
  for (const experiment of [null, 'weaver', 'builder', 'thread', 'graze']) {
    const state = startNight({ seed: 5, firstNight: false, experiment });
    assert.equal(state.meta, undefined, String(experiment));
    for (const id of WEAPON_IDS) assert.equal(isWeaponOpen(state, id), true, id);
    for (const key of ['damage', 'speed', 'cooldown', 'magnet', 'area', 'duration', 'light', 'pioCooldown', 'daolField', 'dodamLife']) assert.equal(metaMult(state, key), 1, key);
    for (const key of ['hearts', 'revives', 'pioExtra', 'daolExtra', 'dodamExtra']) assert.equal(metaAdd(state, key), 0, key);
    for (const key of ['damage', 'speed', 'cooldown', 'magnet']) assert.equal(gearMult(state, key), 1, key);
    assert.equal(state.player.maxHearts, experiment === 'builder' ? 6 : 5);
    assert.equal(state.lighthouse.maxHp, BEACON.hp);
    assert.equal(state.cards.rerolls, 2);
    const hud = hudSnapshot(state);
    assert.deepEqual([hud.seals, hud.revives], [[], 0]);
  }
  // meta: undefined는 키가 없는 판과 같다
  assert.equal(startNight({ seed: 5, firstNight: false, meta: undefined }).meta, undefined);
});

test('옛 동작: 성장 없는 판은 중간 보스를 쓰러뜨려도 봉인이 없고(난수도 안 쓴다) 중간 보스 수만 센다 · 마지막 하트에 그대로 쓰러진다', () => {
  const state = quietNight();
  const boss = spawnMidboss(state);
  const before = state.rng.state ?? JSON.stringify(state.rng);
  let chances = 0;
  const chance = state.rng.chance.bind(state.rng);
  state.rng.chance = p => { chances++; return chance(p); };
  damageEnemy(state, boss, 1e9, 'shot');
  const events = run(state, STEP);
  assert.equal(all(events, 'sealDrop').length, 0);
  assert.equal(state.lost.filter(item => item.seal).length, 0);
  assert.equal(chances, 0, '봉인 확률 난수 없음');
  assert.equal(runSummary(state).midbossKills, 1);
  assert.equal(runSummary(state).sealCash, 0, '봉인 대신 엽전은 성장 판만');
  assert.ok(before !== undefined);
  // 쓰러짐
  state.player.hearts = 1;
  state.player.inv = 0;
  hurtPlayer(state, 'moth');
  assert.equal(state.phase, 'fallen');
});

// ── 공통 훈련(§2.2) ──
test('훈련 표: 공통 9종(char null) + 캐릭터마다 특기 3종, 단계 수만큼 비용, 효과는 mult 또는 add 하나', () => {
  const common = META.train.filter(item => item.char === null);
  assert.deepEqual(common.map(item => item.id), ['heart', 'power', 'swift', 'haste', 'reach', 'study', 'beacon', 'reroll', 'revive']);
  for (const char of ['pio', 'daol', 'dodam']) assert.equal(META.train.filter(item => item.char === char).length, 3, char);
  for (const item of META.train) {
    assert.equal(item.cost.length, item.max, item.id);
    assert.ok(Boolean(item.mult) !== Boolean(item.add), `${item.id} 효과 하나`);
  }
  // 공통 훈련을 모두 올리는 값(v0.33)
  assert.equal(common.reduce((sum, item) => sum + item.cost.reduce((a, b) => a + b, 0), 0), 37250);
  // 공통 곱 키는 장비 배율 키와 같다(gearMult가 장비 × 훈련으로 곱한다)
  const gearKeys = new Set(Object.values(GEAR_STATS).map(stat => stat.key));
  for (const key of ['damage', 'speed', 'cooldown', 'magnet']) assert.ok(gearKeys.has(key), key);
});

test('applyMeta: 공통 훈련 곱(피해·속도·대기·자석·빛)과 더하기(하트·등대·다시 뽑기·일어서기), 장비와 곱으로 쌓인다', () => {
  const state = quietNight({ meta: { char: 'pio', train: { heart: 3, power: 5, swift: 4, haste: 4, reach: 3, study: 4, beacon: 3, reroll: 2, revive: 1 } } });
  assert.deepEqual(pick(state.meta.mult, ['damage', 'speed', 'cooldown', 'magnet', 'light']), { damage: 1.65, speed: 1.16, cooldown: 0.8, magnet: 1.6, light: 1.32 });
  assert.deepEqual(pick(state.meta.add, ['hearts', 'beacon', 'rerolls', 'revives']), { hearts: 3, beacon: 36, rerolls: 2, revives: 1 });
  assert.deepEqual([state.player.maxHearts, state.player.hearts], [8, 8]);
  assert.deepEqual([state.lighthouse.maxHp, state.lighthouse.hp], [BEACON.hp + 36, BEACON.hp + 36]);
  updateBeacon(state, STEP);
  assert.equal(state.lighthouse.maxHp, BEACON.hp + 36, '매 틱 최대치 갱신(beaconMax)도 훈련을 더한다');
  assert.equal(state.cards.rerolls, 4);
  assert.equal(state.meta.revives, 1);
  assert.equal(hudSnapshot(state).revives, 1);
  // 장비 × 훈련
  assert.equal(gearMult(state, 'damage'), 1.65);
  state.cards.owned.flint = 2;
  assert.ok(Math.abs(gearMult(state, 'damage') - 1.65 * 1.2) < 1e-12);
  assert.equal(gearMult(state, 'area'), 1, '훈련 없는 장비 키는 그대로');
  // 이동 속도: 오른쪽으로 1초 걸으면 185 × 1.16에 붙는다
  state.player.x = 300;
  run(state, 1, { x: 1, y: 0 });
  assert.ok(Math.abs(state.player.vx - PLAYER.speed * 1.16) < 1, `vx ${state.player.vx}`);
  // 얻는 빛 × 1.32
  const light = state.light;
  addLight(state, 10, 'test');
  assert.ok(Math.abs(state.light - light - 13.2) < 1e-9);
});

test('캐릭터 특기(§2.2b): 그 판 캐릭터 것만 mult·add에 들어가고 다른 캐릭터 특기는 1·0 — items.metaMult·metaAdd로 읽는다', () => {
  const train = { pioRate: 4, pioReach: 3, pioExtra: 2, daolThread: 4, daolField: 3, daolExtra: 2, dodamReady: 4, dodamLife: 3, dodamExtra: 2 };
  const read = state => ({
    pioCooldown: metaMult(state, 'pioCooldown'), pioRange: metaMult(state, 'pioRange'), pioExtra: metaAdd(state, 'pioExtra'),
    daolThread: metaMult(state, 'daolThread'), daolField: metaMult(state, 'daolField'), daolExtra: metaAdd(state, 'daolExtra'),
    dodamReady: metaMult(state, 'dodamReady'), dodamLife: metaMult(state, 'dodamLife'), dodamExtra: metaAdd(state, 'dodamExtra'),
  });
  const base = { pioCooldown: 1, pioRange: 1, pioExtra: 0, daolThread: 1, daolField: 1, daolExtra: 0, dodamReady: 1, dodamLife: 1, dodamExtra: 0 };
  const pio = startNight({ seed: 1, firstNight: false, meta: { char: 'pio', train } });
  assert.deepEqual(read(pio), { ...base, pioCooldown: 0.8, pioRange: 1.24, pioExtra: 2 });
  const daol = startNight({ seed: 1, firstNight: false, experiment: 'weaver', meta: { char: 'daol', train } });
  assert.deepEqual(read(daol), { ...base, daolThread: 1.32, daolField: 1.18, daolExtra: 2 });
  const dodam = startNight({ seed: 1, firstNight: false, experiment: 'builder', meta: { char: 'dodam', train } });
  assert.deepEqual(read(dodam), { ...base, dodamReady: 0.76, dodamLife: 1.3, dodamExtra: 2 });
  // 판 캐릭터가 meta.char보다 먼저다(다른 캐릭터 프로필 조각이 와도 그 판 특기만)
  assert.equal(startNight({ seed: 1, firstNight: false, experiment: 'weaver', meta: { char: 'pio', train } }).meta.char, 'daol');
  // 특기는 공통 곱을 건드리지 않는다
  assert.deepEqual(pick(pio.meta.mult, ['damage', 'cooldown']), { damage: 1, cooldown: 1 });
  // 잘못된 단계는 0~최대로 다듬는다
  const clamp = startNight({ seed: 1, firstNight: false, meta: { train: { pioRate: 99, power: -3, heart: 'x' } } });
  assert.deepEqual(pick(clamp.meta.train, ['pioRate', 'power', 'heart']), { pioRate: 4, power: 0, heart: 0 });
});

// ── 무기 풀 거르기(§2.3) ──
test('무기 풀: 봉인된 무기는 레벨업 창(새 무기 자리 포함)에 안 나오고, 푼 무기는 나온다', () => {
  const locked = quietNight({ meta: { char: 'pio', train: {} } });
  assert.deepEqual(locked.meta.open.sort(), ['firefly', 'split']);
  assert.deepEqual(locked.meta.sealQueue, ['orbit', 'meteor']);
  assert.equal(locked.meta.legendSeal, 'milkyway');
  assert.equal(isWeaponOpen(locked, 'orbit'), false);
  assert.ok(!offerItemPool(locked).some(entry => ['orbit', 'meteor'].includes(entry.item.id)));
  const seen = collectOffers(locked, 30);
  assert.ok(!seen.has('orbit') && !seen.has('meteor'), [...seen].join(','));
  assert.ok(seen.has('firefly'), '처음 열린 무기는 나온다');
  const open = quietNight({ meta: { char: 'pio', train: {}, found: ['orbit'], open: ['orbit'] } });
  assert.equal(isWeaponOpen(open, 'orbit'), true);
  assert.deepEqual(open.meta.sealQueue, ['meteor'], '푼 봉인은 다시 떨어지지 않는다');
  const seenOpen = collectOffers(open, 30);
  assert.ok(seenOpen.has('orbit') && !seenOpen.has('meteor'), [...seenOpen].join(','));
  // 다올·도담도 같은 규칙(처음 열린 두 무기만)
  const daol = quietNight({ experiment: 'weaver', meta: { char: 'daol', train: {} } });
  assert.ok(!offerItemPool(daol).some(entry => ['iceField', 'zapField'].includes(entry.item.id)));
  const dodam = quietNight({ experiment: 'builder', meta: { char: 'dodam', train: {} } });
  assert.ok(!offerItemPool(dodam).some(entry => ['totem', 'scarecrow'].includes(entry.item.id)));
  assert.ok(offerItemPool(dodam).some(entry => entry.item.id === 'mine'));
});

test('무기 풀: 상자 보상·진화 제안에도 봉인된 무기는 없다(가진 것으로 만들어도)', () => {
  const state = quietNight({ meta: { char: 'pio', train: {} } });
  state.cards.owned.orbit = 1;
  for (let i = 0; i < 30; i++) assert.ok(!chestRewards(state, true).some(reward => reward.id === 'orbit'));
  state.cards.owned.orbit = ITEM_BY_ID.orbit.max;
  state.cards.owned.bigEmber = 1;
  assert.ok(!readyEvolutions(state).some(evo => evo.weapon === 'orbit'), '봉인된 무기 진화 없음');
  const open = quietNight({ meta: { char: 'pio', train: {}, found: ['orbit'], open: ['orbit'] } });
  open.cards.owned.orbit = ITEM_BY_ID.orbit.max;
  open.cards.owned.bigEmber = 1;
  assert.ok(readyEvolutions(open).some(evo => evo.weapon === 'orbit'), '푼 무기는 진화한다');
});

// 전설 무기(ITEMS legend: true)는 Core-W가 더한다. 아직 없으면 건너뛴다(병합 뒤 자동으로 검사된다).
const LEGEND = ITEMS.find(item => item.cat === 'weapon' && item.legend) || null;
test('전설 무기 무게: 레벨업 카드 ×0.5, 상자 ×1.5(같은 단계의 보통 무기와 비교)', { skip: LEGEND ? false : 'ITEMS에 전설 무기가 아직 없다(Core-W 병합 뒤 검사)' }, () => {
  const char = LEGEND.chars[0];
  const experiment = char === 'daol' ? 'weaver' : char === 'dodam' ? 'builder' : null;
  const def = WEAPON_SEALS[char];
  const state = quietNight({ experiment, meta: { char, train: {}, found: def.seals.map(s => s.id), open: def.seals.map(s => s.id) } });
  const pool = offerItemPool(state);
  const legend = pool.find(entry => entry.item.id === LEGEND.id);
  const plain = pool.find(entry => entry.item.cat === 'weapon' && !entry.item.legend && !(state.cards.owned[entry.item.id] > 0));
  assert.ok(legend && plain);
  assert.ok(Math.abs(legend.weight - plain.weight * META.legend.card) < 1e-9);
});

const FIVE = ['pio', 'daol', 'dodam'].find(char => charWeapons(char).length > WEAPON_SLOTS) || null;
test('무기 칸 4개: 무기를 4종 가지면 새 무기는 안 나오고 가진 무기의 다음 단계만', { skip: FIVE ? false : '캐릭터 무기가 아직 4개 이하(Core-W 전설 병합 뒤 검사)' }, () => {
  const experiment = FIVE === 'daol' ? 'weaver' : FIVE === 'dodam' ? 'builder' : null;
  const state = quietNight({ experiment });
  const weapons = charWeapons(FIVE).slice(0, WEAPON_SLOTS);
  for (const item of weapons) state.cards.owned[item.id] = 1;
  const pool = offerItemPool(state);
  assert.ok(pool.filter(entry => entry.item.cat === 'weapon').every(entry => state.cards.owned[entry.item.id] > 0));
});

// ── 일어서기(§2.6) ──
test('일어서기: revive 훈련이 있으면 마지막 하트를 잃는 순간 하트 2·3초 무적·둘레 밀어내기(revive 사건), 한 판에 한 번', () => {
  const state = quietNight({ meta: { char: 'pio', train: { revive: 1 } } });
  state.player.fireCd = 1e9;
  const moth = spawnEnemy(state, 'moth', state.player.x + 60, state.player.y, { speed: 0, scripted: true, hp: 999, maxHp: 999 });
  const far = spawnEnemy(state, 'moth', state.player.x + 400, state.player.y, { speed: 0, scripted: true, hp: 999, maxHp: 999 });
  state.player.hearts = 1;
  state.events.length = 0;
  assert.equal(hurtPlayer(state, 'moth'), true);
  const events = state.events.splice(0);
  const hit = events.findIndex(e => e.type === 'playerHit');
  const revive = events.findIndex(e => e.type === 'revive');
  assert.ok(hit >= 0 && revive > hit, events.map(e => e.type).join(','));
  assert.equal(events[hit].hearts, 0);
  assert.deepEqual(pick(events[revive], ['r', 'hearts', 'cause']), { r: META.revive.pushR, hearts: 2, cause: 'moth' });
  assert.ok(!events.some(e => e.type === 'fallen'));
  assert.equal(state.phase, 'playing');
  assert.equal(state.player.hearts, 2);
  assert.equal(state.player.inv, META.revive.invuln);
  assert.ok(moth.kvx > 0, '둘레 적을 밀어낸다');
  assert.equal(far.kvx || 0, 0, '먼 적은 그대로');
  assert.equal(state.meta.revives, 0);
  assert.equal(hudSnapshot(state).revives, 0);
  assert.ok(!state.tip, 'v0.28: 안내 줄 없이 화면 연출만(글이 비면 띄우지 않는다)');
  assert.equal(runSummary(state).revived, 1);
  assert.equal(hurtPlayer(state, 'moth'), false, '3초 무적');
  // 두 번째로 마지막 하트를 잃으면 쓰러진다
  state.player.inv = 0;
  hurtPlayer(state, 'moth');
  state.player.inv = 0;
  hurtPlayer(state, 'moth');
  assert.equal(state.phase, 'fallen');
  assert.equal(runSummary(state).revived, 1);
});

test('일어서기: 훈련 0이면 쓰러지고, 잔칫상 목도리가 먼저 막는다(목도리 → 일어서기 순서)', () => {
  const none = quietNight({ meta: { char: 'pio', train: {} } });
  none.player.hearts = 1;
  hurtPlayer(none, 'moth');
  assert.equal(none.phase, 'fallen');
  const scarf = quietNight({ meta: { char: 'pio', train: { revive: 1 } } });
  scarf.player.hearts = 1;
  scarf.player.guard = true;
  hurtPlayer(scarf, 'moth');
  assert.deepEqual([scarf.player.hearts, scarf.player.guard, scarf.meta.revives], [1, false, 1], '목도리가 대신 막는다');
});

// ── 빛 조각(§2.1) ──
test('엽전(shards): 항목별 parts와 합계(주민·시간·처치·중간 보스·보스·새벽·첫 판), 깊은 밤 ×2.5, 봉인 대신(sealCash) +30, 옛 요약', () => {
  // 첫 판 6분에 쓰러짐: 주민 40 · 360초 · 처치 600 · 중간 보스 1 · 첫 판 → 40 + 30 + 5 + 20 + 30 = 125(12초 · 110마리 · 중간 보스 20. v0.37: 떼가 두 배로 늘어 60마리에 하나이던 것을 110마리로)
  const firstRun = shardsFor({ result: 'fallen', banked: 40, time: 360, kills: 600, midbossKills: 1, bossDefeatedAt: null, firstNight: true, difficulty: 'normal' });
  assert.deepEqual(firstRun, { total: 125, parts: [
    { id: 'villagers', n: 40, amount: 40 }, { id: 'time', n: 360, amount: 30 }, { id: 'kills', n: 600, amount: 5 },
    { id: 'midboss', n: 1, amount: 20 }, { id: 'first', n: 1, amount: 30 },
  ] });
  // 10분 새벽: 주민 90 · 600초 · 처치 1500 · 중간 보스 2 · 보스 · 새벽 → 90 + 50 + 13 + 40 + 60 + 50 = 303
  const dawn = { result: 'dawn', banked: 90, time: 600, kills: 1500, midbossKills: 2, bossDefeatedAt: 560, firstNight: false, difficulty: 'normal' };
  assert.equal(shardsFor(dawn).total, 303);
  assert.deepEqual(shardsFor(dawn).parts.map(part => part.id), ['villagers', 'time', 'kills', 'midboss', 'boss', 'dawn']);
  // 깊은 밤 ×2.5(내림, v0.32): 757, deep 몫 454
  const deep = shardsFor({ ...dawn, difficulty: 'deep' });
  assert.equal(deep.total, 757);
  assert.deepEqual(deep.parts.at(-1), { id: 'deep', n: 2.5, amount: 454 });
  // 그 캐릭터 봉인을 다 찾아 중간 보스가 봉인 대신 준 몫
  assert.deepEqual(shardsFor({ ...dawn, sealCash: 2 }).parts.find(part => part.id === 'sealCash'), { id: 'sealCash', n: 2, amount: 60 });
  // 옛 요약(중간 보스 수 없음)은 처치 시각으로 1마리, 빈 요약은 0
  assert.equal(shardsFor({ result: 'fallen', banked: 0, time: 0, kills: 0, midbossDefeatedAt: 170 }).total, 20);
  assert.deepEqual(shardsFor({}), { total: 0, parts: [] });
  assert.deepEqual(shardsFor(null), { total: 0, parts: [] });
  // 결과 화면 항목 이름은 GROWTH_COPY에 모두 있다
  for (const id of ['villagers', 'time', 'kills', 'midboss', 'sealCash', 'boss', 'dawn', 'first', 'deep', 'stepFirst']) assert.ok(GROWTH_COPY.result.parts[id], id);
  // growth.js도 같은 함수를 내보낸다
  assert.equal(growthShardsFor, shardsFor);
});

test('엽전: sim 요약의 shards는 shardsFor(요약)과 같다(봇 한 판 2분, 깊은 밤 성장 판)', () => {
  const state = startNight({ seed: 9, firstNight: false, difficulty: 'deep', meta: { char: 'pio', train: { power: 2 } } });
  const bot = createBot(STRATEGIES.balanced);
  for (let i = 0; i < 120 * 60 && state.phase !== 'ended'; i++) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    else if (state.phase === 'chest') claimChest(state);
    stepNight(state, STEP, bot.input(state));
    drainEvents(state);
  }
  const summary = runSummary(state);
  assert.ok(summary.shards.total > 0);
  assert.deepEqual(summary.shards, shardsFor(summary));
  assert.equal(summary.shards.parts.at(-1).id, 'deep');
});

// ── 저장(§2.7) ──
const OLD_V020 = Object.freeze({
  version: 1, runs: 14, clears: 9, tutorialDone: true, totalRescued: 612, windows: 16,
  met: { bori: true, dodam: true, rang: true, nuri: true, neoul: true },
  records: { fastestDawn: 290, maxLine: 16, maxBurstKills: 70, goldReturns: 4, maxK: 60 },
  settings: { music: true, sfx: true, shake: true, vibrate: true },
  history: [], unlocked: { ferry: true }, nights: { orchard: { runs: 10, clears: 7 }, ferry: { runs: 4, clears: 2 } },
  achievements: { firstDawn: true, ferryDawn: true },
});

test('저장 정규화: 새 프로필 meta 기본값 · 옛 저장(v0.20)은 마을 식구 = totalRescued, 엽전·훈련 0, 봉인 잠김, 훈련장·망루는 기록으로 연다(대장간은 모루)', () => {
  const fresh = defaultProfile().meta;
  assert.deepEqual(pick(fresh, ['shards', 'earnedTotal', 'spentTotal', 'people']), { shards: 0, earnedTotal: 0, spentTotal: 0, people: 0 });
  assert.deepEqual(Object.keys(fresh.train), META.train.map(item => item.id));
  assert.ok(Object.values(fresh.train).every(level => level === 0));
  assert.deepEqual(fresh.weapons, { pio: { found: [], open: [] }, daol: { found: [], open: [] }, dodam: { found: [], open: [] } });
  assert.deepEqual(fresh.buildings, { training: false, forge: false, tower: false });
  assert.deepEqual(fresh.seen, {});
  const old = normalizeProfile(JSON.parse(JSON.stringify(OLD_V020))).meta;
  assert.equal(old.people, 612);
  assert.deepEqual([old.shards, old.earnedTotal, old.spentTotal], [0, 0, 0]);
  assert.ok(Object.values(old.train).every(level => level === 0));
  assert.deepEqual(old.weapons.pio, { found: [], open: [] });
  assert.deepEqual(old.buildings, { training: true, forge: false, tower: true }, '판을 했으면 훈련장, 새벽을 봤으면 망루');
  // 성장 판의 판 옵션: 봉인 무기 잠김(처음 열린 무기 둘)
  const state = startNight({ seed: 2, firstNight: false, meta: metaFor(OLD_V020, 'pio') });
  assert.deepEqual(state.meta.open.sort(), ['firefly', 'split']);
});

test('저장 정규화: 망가진 meta를 안전하게(음수·소수·최대 넘는 훈련·모르는 봉인·다른 캐릭터 봉인, 푼 무기는 찾은 무기)', () => {
  const raw = { ...JSON.parse(JSON.stringify(OLD_V020)), meta: {
    shards: -40, earnedTotal: 12.7, spentTotal: 'x', people: 3,
    train: { heart: 9, power: 2, pioRate: 2.9, nope: 3 },
    weapons: { pio: { found: ['meteor', 'iceField', 'orbit', 'orbit', 7], open: ['milkyway'] }, daol: 'bad' },
    buildings: { forge: 1 }, seen: { village: 1, intro: 0 },
  } };
  const meta = normalizeProfile(raw).meta;
  assert.deepEqual(pick(meta, ['shards', 'earnedTotal', 'spentTotal', 'people']), { shards: 0, earnedTotal: 12, spentTotal: 0, people: 3 });
  assert.deepEqual(pick(meta.train, ['heart', 'power', 'pioRate']), { heart: 3, power: 2, pioRate: 2 });
  assert.equal('nope' in meta.train, false);
  assert.deepEqual(meta.weapons.pio, { found: ['milkyway'], open: ['milkyway'] }, 'v0.28: 캐릭터 칸에는 전설만 남고, 푼 전설은 찾은 전설');
  assert.deepEqual(meta.pool, ['orbit', 'meteor'], '상자로 찾은 무기는 pool(없어진 iceField·숫자는 뺀다). v0.36부터 대장간에서 반값');
  assert.ok(['orbit', 'meteor', 'spray', 'top'].every(id => meta.arms.includes(id)), 'v0.36 옛 저장에서 쓰던 무기는 산 것으로 잇는다(뺏지 않는다)');
  assert.deepEqual(meta.weapons.daol, { found: [], open: [] });
  assert.deepEqual(meta.buildings, { training: true, forge: true, tower: true });
  assert.deepEqual(meta.seen, { village: true, intro: false });
  // 저장 왕복에서 그대로
  assert.deepEqual(normalizeProfile(JSON.parse(JSON.stringify({ ...raw, meta }))).meta, meta);
});

test('applyRun → growth: 빛 조각(요약 shards)·마을 사람·찾은 봉인(그 캐릭터 표만)·건물 열림, 프로필에 쌓인다', () => {
  const summaryOf = extra => ({ result: 'fallen', time: 360, banked: 40, kills: 600, maxLine: 8, maxBurstKills: 10, named: [], golds: 0, dazzling: 0, maxK: 0, goldLog: [], bankLog: [], evolved: [], goldGifts: [], event: null, tipsNew: [], deathCause: 'moth', firstNight: true, night: 'orchard', character: 'pio', level: 9, heartsLost: 5, kinds: {}, evolutions: [], midbossKills: 1, ...extra });
  const first = summaryOf({ seals: ['hoop', 'iceField', 'moonHalo'] });
  first.shards = shardsFor(first);
  const r1 = applyRun(defaultProfile(), first);
  // 엽전 공식(12초 · 110마리 · 중간 보스 20): 40 + 30 + 5 + 20 + 첫 판 30 = 125
  assert.deepEqual(r1.growth, { shards: 125, parts: first.shards.parts, people: 40, newSeals: ['hoop'], opened: ['training'], balance: 125, peopleTotal: 40 });
  assert.equal(r1.profile.meta.buildings.forge, false, '봉인을 찾아도 대장간은 모루를 구해야 열린다(발견 기록은 남는다)');
  assert.deepEqual(pick(r1.profile.meta, ['shards', 'earnedTotal', 'people']), { shards: 125, earnedTotal: 125, people: 40 });
  assert.deepEqual(r1.profile.meta.pool, ['hoop'], 'v0.28: 무기 상자의 무기는 세 캐릭터가 함께 쓰는 pool에 든다');
  assert.deepEqual(r1.profile.meta.weapons, { pio: { found: [], open: [] }, daol: { found: [], open: [] }, dodam: { found: [], open: [] } }, '다른 캐릭터 전설은 기록하지 않는다');
  // 둘째 판: 새벽(망루 열림), 이미 찾은 봉인은 새것이 아니다. 요약에 shards가 없으면 같은 계산으로 센다
  const second = summaryOf({ result: 'dawn', firstNight: false, banked: 90, time: 600, kills: 1500, midbossKills: 2, bossDefeatedAt: 560, seals: ['hoop', 'meteor', 'milkyway'], moruRescued: true, named: ['moru'] });
  const r2 = applyRun(r1.profile, second);
  assert.equal(r2.growth.shards, 603); // 90 + 50 + 13 + 40 + 60 + 50 + 1단계 첫 클리어 300
  assert.deepEqual(r2.growth.newSeals, ['meteor', 'milkyway']);
  assert.deepEqual(r2.growth.opened, ['forge', 'tower'], '모루를 맡긴 판에 대장간, 새벽에 망루');
  assert.equal(r2.profile.met.moru, true);
  assert.ok(r2.lines.changes.includes('대장장이 모루'), r2.lines.changes);
  assert.deepEqual(pick(r2.profile.meta, ['shards', 'earnedTotal', 'people']), { shards: 728, earnedTotal: 728, people: 130 });
  assert.deepEqual([r2.profile.meta.pool, r2.profile.meta.weapons.pio.found], [['hoop', 'meteor'], ['milkyway']], '무기는 pool, 전설은 그 캐릭터');
  // 옛 요약(성장 필드 없음)도 깨지지 않는다
  const r3 = applyRun(r2.profile, summaryOf({ seals: undefined, midbossKills: undefined, character: undefined, moruRescued: undefined }));
  assert.deepEqual(r3.growth.newSeals, []);
  assert.deepEqual(r3.growth.opened, []);
});

test('도감: 새 적 5종(밤거미·새끼 거미·도깨비불·멧돼지·왕거미)이 MONSTER_NAMES·FOUND_MONSTERS에 있고 처치하면 켜진다', () => {
  for (const id of ['spider', 'spiderling', 'wisp', 'boar', 'queenSpider']) {
    assert.ok(FOUND_MONSTERS.includes(id), id);
    assert.equal(MONSTER_NAMES[id], GROWTH_COPY.enemies[id]);
  }
  assert.deepEqual(FOUND_MONSTERS.slice(0, 11), ['moth', 'biter', 'lump', 'gnawer', 'burr', 'apple', 'worm', 'owl', 'elite', 'kingBurr', 'beetle'], '옛 칸 순서 그대로');
  const p = defaultProfile();
  assert.equal(p.found.monsters.queenSpider, false);
  const r = applyRun(p, { result: 'fallen', time: 400, banked: 30, maxLine: 5, maxBurstKills: 3, named: [], kinds: { queenSpider: 1, wisp: 4 }, character: 'pio', firstNight: true, night: 'orchard' });
  assert.equal(r.profile.found.monsters.queenSpider, true);
  assert.ok(r.found.newly.some(item => item.id === 'wisp' && item.name === '도깨비불'));
});

test('옛 안개 나루 저장: 열림 · 기록 · 과제 칸은 버리고 과수원에서 이어진다', () => {
  const profile = normalizeProfile(JSON.parse(JSON.stringify(OLD_V020)));
  assert.equal('unlocked' in profile, false);
  assert.deepEqual(Object.keys(profile.nights), [...ROAD]);
  assert.equal(profile.nights.orchard.clears, 7);
  assert.equal(isUnlocked(profile, 'ferry'), false);
  assert.equal(isUnlocked(profile, 'orchard'), true);
  assert.equal(planRun(profile, 'ferry').night, 'orchard');
  assert.deepEqual(profile.achievements, { firstDawn: true });
  assert.ok(ROAD.includes(recommendNight(profile)));
  const after = applyRun(profile, { result: 'dawn', time: 600, banked: 90, maxLine: 9, maxBurstKills: 20, named: [], character: 'pio', night: 'orchard', kinds: {} });
  const listed = achievementList(after.profile);
  assert.equal(after.achievements.total, listed.length);
  assert.ok(after.achievements.done <= after.achievements.total);
});

// ── growth.js(§10.3) ──
test('growth.metaFor → startNight(meta): 훈련 단계, 이미 산 무기는 상자로 나오지 않고 푼 전설이 열린다(그 캐릭터 것만)', () => {
  const profile = defaultProfile();
  Object.assign(profile.meta.train, { power: 2, daolField: 1 });
  profile.meta.weapons.pio = { found: ['milkyway'], open: ['milkyway'] };
  profile.meta.arms = ['bubble'];
  profile.meta.pool = ['pong'];
  const meta = metaFor(profile, 'pio');
  // v0.22: 대장간 ★(stars)도 싣는다(설계 v022 §6)
  assert.deepEqual(meta, { char: 'pio', train: { ...profile.meta.train }, found: ['milkyway'], open: ['milkyway'], seen: ['pong'], forge: false, stars: {} }, 'seen = 상자로 만나 본 무기(v0.36)');
  const state = startNight({ seed: 4, firstNight: false, meta, draft: draftOptions(profile) });
  assert.ok(state.meta.open.includes('milkyway'), '푼 전설');
  const sale = KIT_SALE.filter(id => !KIT_WEAPON_BY_ID[id].chars || KIT_WEAPON_BY_ID[id].chars.includes('pio'));
  assert.deepEqual([...state.meta.sealQueue].sort(), sale.filter(id => id !== 'bubble').sort(), '상자에는 이 캐릭터가 아직 안 산 무기만 든다');
  assert.equal(state.meta.sealQueue.at(-1), 'pong', '이미 만나 본 무기는 맨 뒤');
  assert.equal(state.meta.legendSeal, null, '푼 전설은 보스가 떨구지 않는다');
  assert.equal(metaMult(state, 'damage'), 1.26);
  assert.equal(metaMult(state, 'daolField'), 1, '다른 캐릭터 특기는 반영하지 않는다');
  assert.deepEqual(metaFor(profile, 'nobody').char, 'pio', '모르는 캐릭터는 피오');
  assert.deepEqual(metaFor(null, 'daol'), { char: 'daol', train: defaultProfile().meta.train, found: [], open: [], seen: [], forge: false, stars: {} });
  const daol = startNight({ seed: 4, firstNight: false, experiment: 'weaver', meta: metaFor(profile, 'daol'), draft: draftOptions(profile) });
  assert.equal(daol.meta.legendSeal, 'moonHalo', '다올의 전설은 아직이다');
  // v0.22: 판 안 대장간이 열렸나는 forgeOpen, forge는 ★ 객체(닫혀 있으면 null)
  assert.deepEqual([state.meta.forgeOpen, state.meta.forge], [false, null]);
  profile.meta.buildings.forge = true;
  const opened = startNight({ seed: 4, firstNight: false, meta: metaFor(profile, 'pio') }).meta;
  assert.deepEqual([opened.forgeOpen, opened.forge], [true, {}]);
});

test('growth.trainCost·buyTraining: 공통·특기 모두, 훈련장 잠김·모자람·최대·모르는 id, 받은 프로필은 그대로(순수)', () => {
  const closed = defaultProfile();
  closed.meta.shards = 2000;
  assert.deepEqual(pick(buyTraining(closed, 'power'), ['ok', 'reason', 'cost']), { ok: false, reason: 'locked', cost: 300 }, '첫 판 전에는 훈련장이 닫혀 있다');
  const profile = defaultProfile();
  profile.runs = 1;
  profile.meta.shards = 1900;
  const frozen = JSON.stringify(profile);
  assert.equal(trainCost(profile, 'power'), 300);
  assert.equal(trainCost(profile, 'pioExtra'), 1500);
  assert.equal(trainCost(profile, 'nope'), null);
  const a = buyTraining(profile, 'power');
  assert.deepEqual(pick(a, ['ok', 'cost', 'level']), { ok: true, cost: 300, level: 1 });
  assert.deepEqual(pick(a.profile.meta, ['shards', 'spentTotal']), { shards: 1600, spentTotal: 300 });
  assert.equal(trainCost(a.profile, 'power'), 600);
  const b = buyTraining(a.profile, 'dodamExtra');
  assert.deepEqual(pick(b, ['ok', 'cost']), { ok: true, cost: 1500 });
  assert.equal(b.profile.meta.train.dodamExtra, 1);
  const short = buyTraining(b.profile, 'dodamExtra');
  assert.deepEqual(pick(short, ['ok', 'cost', 'reason']), { ok: false, cost: 3500, reason: 'shards' });
  assert.equal(short.profile, b.profile, '못 사면 받은 프로필 그대로');
  const maxed = defaultProfile();
  maxed.runs = 1;
  maxed.meta.shards = 9999;
  maxed.meta.train.revive = 1;
  assert.equal(trainCost(maxed, 'revive'), null);
  assert.deepEqual(pick(buyTraining(maxed, 'revive'), ['ok', 'reason']), { ok: false, reason: 'max' });
  assert.deepEqual(pick(buyTraining(maxed, 'nope'), ['ok', 'reason']), { ok: false, reason: 'unknown' });
  assert.equal(JSON.stringify(profile), frozen, '원본 프로필은 바뀌지 않는다');
  // 모든 훈련을 끝까지(공통 37,250 + 특기 세 캐릭터)
  let all = defaultProfile();
  all.runs = 1;
  all.meta.shards = 100000;
  for (const item of META.train) for (let i = 0; i < item.max; i++) all = buyTraining(all, item.id).profile;
  assert.deepEqual(all.meta.train, ALL_TRAIN_MAX);
  assert.equal(all.meta.spentTotal, META.train.reduce((sum, item) => sum + item.cost.reduce((a, b) => a + b, 0), 0));
});

test('growth 무기 사기(v0.36 오너 테스트 #13 "무기언락자체도 돈으로"): 값 · 못 사는 까닭 · 산 무기는 다음 판부터 카드에 나온다', () => {
  const profile = defaultProfile();
  assert.equal(weaponCost(profile, 'daol', 'hoop'), KIT_WEAPON_BY_ID.hoop.price);
  for (const id of ['swatter', 'split', 'silk', 'bubble', 'iceField', 'nope']) assert.equal(weaponCost(profile, 'daol', id), null, `${id}: 파는 무기가 아니다(처음부터 있는 무기 · 다른 캐릭터 무기 · 없는 무기)`);
  const price = KIT_WEAPON_BY_ID.hoop.price;
  profile.meta.shards = price + 50;
  assert.equal(canBuyWeapon(profile, 'daol', 'hoop'), false, '대장간이 닫혀 있다(모루를 아직 못 구함)');
  assert.deepEqual(pick(buyWeapon(profile, 'daol', 'hoop'), ['ok', 'reason', 'cost']), { ok: false, reason: 'locked', cost: price });
  profile.meta.buildings.forge = true;
  assert.equal(canBuyWeapon(profile, 'daol', 'hoop'), true);
  const frozen = JSON.stringify(profile);
  const done = buyWeapon(profile, 'daol', 'hoop');
  assert.deepEqual(pick(done, ['ok', 'cost']), { ok: true, cost: price });
  assert.deepEqual(pick(done.profile.meta, ['shards', 'spentTotal', 'arms']), { shards: 50, spentTotal: price, arms: ['hoop'] });
  assert.equal(JSON.stringify(profile), frozen, '받은 프로필은 그대로');
  assert.deepEqual(pick(buyWeapon(done.profile, 'daol', 'hoop'), ['ok', 'reason']), { ok: false, reason: 'open' }, '이미 샀다');
  assert.deepEqual(pick(buyWeapon(done.profile, 'pio', 'hoop'), ['ok', 'reason']), { ok: false, reason: 'unknown' }, '다올의 무기는 피오가 살 수 없다');
  assert.deepEqual(pick(buyWeapon(done.profile, 'daol', 'flail'), ['ok', 'reason']), { ok: false, reason: 'shards' });
  assert.deepEqual(pick(buyWeapon(done.profile, 'zed', 'flail'), ['ok', 'reason', 'cost']), { ok: false, reason: 'unknown', cost: null });
  assert.ok(!draftOptions(profile).open.includes('hoop') && draftOptions(done.profile).open.includes('hoop'), '판에 나오는 무기가 는다');
  assert.deepEqual(normalizeProfile(JSON.parse(JSON.stringify(done.profile))).meta.arms, ['hoop'], '저장 왕복');
});

test('growth 무기 상자로 만나 본 무기는 반값이다: 판에서 써 보고 마음에 들면 산다', () => {
  const profile = defaultProfile();
  profile.meta.buildings.forge = true;
  profile.meta.shards = 5000;
  const full = weaponCost(profile, 'pio', 'meteor');
  profile.meta.pool = ['meteor'];
  assert.equal(weaponCost(profile, 'pio', 'meteor'), Math.round((full * META.weaponFound) / 10) * 10);
  const row = forgeWeapons(profile, 'pio').find(item => item.id === 'meteor');
  assert.deepEqual(pick(row, ['state', 'cost', 'full', 'canBuy']), { state: 'sale', cost: full / 2, full, canBuy: true });
  assert.equal(buyWeapon(profile, 'pio', 'meteor').profile.meta.shards, 5000 - full / 2);
});

test('growth 전설(v0.36): 마지막 보스의 상자를 찾아야 살 수 있고, 그 캐릭터만 쓴다', () => {
  assert.equal(weaponCost(defaultProfile(), 'pio', 'milkyway'), 3000);
  assert.equal(weaponCost(defaultProfile(), 'dodam', 'fireTower'), 3000);
  assert.equal(weaponCost(defaultProfile(), 'pio', 'moonHalo'), null, '다른 캐릭터의 전설');
  const profile = defaultProfile();
  profile.meta.shards = 3050;
  profile.meta.buildings.forge = true;
  assert.deepEqual(pick(buyWeapon(profile, 'pio', 'milkyway'), ['ok', 'reason']), { ok: false, reason: 'notFound' });
  profile.meta.weapons.pio.found = ['milkyway'];
  const done = buyWeapon(profile, 'pio', 'milkyway');
  assert.deepEqual(pick(done, ['ok', 'cost']), { ok: true, cost: 3000 });
  assert.deepEqual(done.profile.meta.weapons.pio, { found: ['milkyway'], open: ['milkyway'] });
  assert.deepEqual(pick(done.profile.meta, ['shards', 'spentTotal', 'arms']), { shards: 50, spentTotal: 3000, arms: [] });
  assert.equal(canBuyWeapon(done.profile, 'pio', 'milkyway'), false, '이미 샀다');
  const state = startNight({ seed: 6, firstNight: false, meta: metaFor(done.profile, 'pio'), draft: draftOptions(done.profile) });
  assert.equal(isWeaponOpen(state, 'milkyway'), true);
  const locked = startNight({ seed: 6, firstNight: false, meta: metaFor(profile, 'pio'), draft: draftOptions(profile) });
  assert.equal(isWeaponOpen(locked, 'milkyway'), false);
});

test('growth 진화 횟수(v0.36 오너 테스트 #13 "진화개수정해놓고 돈으로 진화제한해제 비싸게"): 처음 두 번 → 세 번 → 네 번 → 제한 없음, 갈수록 비싸다', () => {
  let profile = defaultProfile();
  assert.deepEqual(evoState(profile), { max: 2, next: 3, cost: META.evo.costs[0], canBuy: false });
  assert.deepEqual(pick(buyEvo(profile), ['ok', 'reason']), { ok: false, reason: 'locked' });
  profile.meta.buildings.forge = true;
  assert.deepEqual(pick(buyEvo(profile), ['ok', 'reason']), { ok: false, reason: 'shards' });
  profile.meta.shards = 100000;
  const seen = [];
  for (let i = 0; i < META.evo.costs.length; i++) {
    const r = buyEvo(profile);
    assert.ok(r.ok);
    assert.equal(r.cost, META.evo.costs[i]);
    if (i) assert.ok(META.evo.costs[i] > META.evo.costs[i - 1] * 2, '한 번 더 살 때마다 두 배 넘게 비싸다');
    profile = r.profile;
    seen.push(evoState(profile).max);
  }
  assert.deepEqual(seen, [3, 4, null], '마지막에는 제한이 없다');
  assert.equal(evoLimit(profile), Infinity);
  assert.deepEqual(evoState(profile), { max: null, next: null, cost: null, canBuy: false });
  assert.deepEqual(pick(buyEvo(profile), ['ok', 'reason']), { ok: false, reason: 'max' });
  assert.equal(profile.meta.spentTotal, META.evo.costs.reduce((a, b) => a + b, 0));
  const start = p => evoLeft(startNight({ seed: 6, firstNight: false, meta: metaFor(p, 'pio'), draft: draftOptions(p) }));
  assert.deepEqual([start(defaultProfile()), start(profile)], [2, Infinity], '판에 그대로 실린다');
  assert.equal(normalizeProfile(JSON.parse(JSON.stringify(profile))).meta.evo, 3, '저장 왕복');
});

test('growth 옛 저장(v0.35까지): 그때 쓰던 무기는 모두 산 것으로 잇고, 단계로 열리던 무기는 깬 만큼만. 새로 시작한 저장은 아무것도 사지 않았다', () => {
  const old = steps => {
    const raw = JSON.parse(JSON.stringify(defaultProfile()));
    delete raw.meta.arms;
    delete raw.meta.evo;
    raw.runs = 8;
    raw.steps = steps;
    return normalizeProfile(raw).meta;
  };
  const none = old({ orchard: { best: 0, sel: 1 } }).arms;
  assert.ok(['spray', 'top', 'orbit', 'gong', 'pong', 'twin', 'kite', 'scarecrow', 'cart'].every(id => none.includes(id)), '처음부터 나오던 무기');
  assert.ok(!['hoop', 'flail', 'bubble', 'meteor'].some(id => none.includes(id)));
  assert.ok(old({ orchard: { best: 1, sel: 2 } }).arms.includes('hoop'));
  const fresh = ['ringshot', 'flamer', 'lamp']; // v0.39에 새로 생긴 무기: 옛 저장이 가졌을 리 없다
  assert.deepEqual(old({ orchard: { best: 3, sel: 4 } }).arms, KIT_SALE.filter(id => !fresh.includes(id)), '3단계까지 깬 저장은 그때 있던 것 모두');
  assert.equal(old({ orchard: { best: 3, sel: 4 } }).evo, 0, '진화 횟수는 새로 생긴 규칙이라 처음부터');
  assert.deepEqual(defaultProfile().meta.arms, []);
  const again = normalizeProfile(JSON.parse(JSON.stringify({ ...defaultProfile(), runs: 8, meta: { ...defaultProfile().meta, arms: ['top'] } }))).meta.arms;
  assert.deepEqual(again, ['top'], '새 칸이 있으면 그대로 읽는다(다시 읽어도 늘지 않는다)');
});

test('growth.affordableCount(훈련 + 살 수 있는 무기 + 벼릴 수 있는 무기 + 진화 횟수) · forgeWeapons(열림 · 파는 중 · 모름)', () => {
  const profile = defaultProfile();
  assert.equal(affordableCount(profile), 0);
  profile.meta.shards = 250;
  assert.equal(affordableCount(profile), 0, '훈련장이 닫혀 있으면 0');
  profile.runs = 1;
  // 250으로 살 수 있는 것: 끌림 200 · 등대 돌보기 250
  assert.equal(affordableCount(profile), 2);
  profile.meta.shards = 3000;
  profile.meta.weapons.daol.found = ['moonHalo'];
  const cheap = META.train.filter(item => item.cost[0] <= 3000).length;
  assert.equal(affordableCount(profile), cheap, '대장간이 닫혀 있으면 무기는 세지 않는다');
  profile.meta.buildings.forge = true;
  // ★도 사기도 무기마다 하나: 무기 37(벼리거나 산다) + 찾은 달무리 + 진화 횟수
  assert.equal(affordableCount(profile), cheap + KIT_WEAPONS.length + 1 + 1);
  const list = forgeWeapons(profile, 'daol');
  assert.deepEqual(list.map(item => item.id), kitForgeIds('daol'), '기본 무기 → 자기 무기 → 전설');
  assert.deepEqual(list.filter(item => item.group === 'own').map(item => item.id), KIT_WEAPONS.filter(def => def.chars.includes('daol')).map(def => def.id));
  assert.deepEqual(list.filter(item => item.state === 'sale' && !item.legend).map(item => item.id).sort(), KIT_SALE.filter(id => KIT_WEAPON_BY_ID[id].chars.includes('daol')).sort());
  assert.deepEqual(pick(list.at(-1), ['id', 'state', 'cost', 'legend', 'canBuy']), { id: 'moonHalo', state: 'sale', cost: 3000, legend: true, canBuy: true });
  assert.equal(forgeWeapons(profile, 'pio').at(-1).state, 'unknown', '못 찾은 전설');
  const opened = buyWeapon(profile, 'daol', 'moonHalo').profile;
  assert.equal(forgeWeapons(opened, 'daol').at(-1).state, 'open');
});

test('성장 판 재현: 같은 시드·같은 meta면 판이 똑같다(결정적)', () => {
  const play = () => {
    const state = startNight({ seed: 17, firstNight: false, meta: { char: 'pio', train: { power: 3, study: 2, revive: 1 } } });
    const bot = createBot(STRATEGIES.balanced);
    for (let i = 0; i < 90 * 60 && state.phase !== 'ended'; i++) {
      if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
      else if (state.phase === 'chest') claimChest(state);
      stepNight(state, STEP, bot.input(state));
      drainEvents(state);
    }
    return JSON.stringify(runSummary(state));
  };
  assert.equal(play(), play());
});

test('itemsHud 무기 칸: 봉인된 무기는 sealed, 전설은 legend 표시(가방이 잠금을 그린다)', () => {
  const state = quietNight({ meta: { char: 'pio', train: {} } });
  const weapons = hudSnapshot(state).items.weapons;
  assert.deepEqual(weapons.filter(item => item.sealed).map(item => item.id).sort(), ['meteor', 'orbit', ...(LEGEND && itemFor(LEGEND, 'pio') ? [LEGEND.id] : [])].sort());
  assert.ok(weapons.every(item => typeof item.legend === 'boolean'));
  const plain = hudSnapshot(quietNight()).items.weapons;
  assert.ok(plain.every(item => item.sealed === false), '성장 없는 판은 잠금 없음');
  assert.ok(WEAVER.speedScale > 0);
});
