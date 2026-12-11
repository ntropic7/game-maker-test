// v0.22 「빛을 잇는 밤」 Core-M: 대장간 강화 ★(설계 v022 §6·§12.1·§12.6), 판 기록 30판(§9·§12.5), 버전(GAME_VERSION, §12.4·§12.5).
// 저장 이전(옛 v0.21 저장에 meta.forge 없음) · ★ API(forgeCost·canForge·forgeWeapon·forgeWeapons·affordableCount) · 판 옵션 → state.meta.forge
// · 판 요약(version·forgeStars·trial) · 기록(applyRun 30판, runHistory 최신 먼저, 옛 항목 읽기).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startNight, runSummary } from '../../src/core/sim.js';
import { META, WEAPON_SEALS, GAME_VERSION } from '../../src/core/config.js';
import { defaultProfile, normalizeProfile, applyRun, SAVE_HISTORY_MAX } from '../../src/save.js';
import { metaFor, forgeCost, canForge, forgeWeapon, forgeWeapons, affordableCount, unsealWeapon, runHistory } from '../../src/growth.js';

const pick = (obj, keys) => Object.fromEntries(keys.map(key => [key, obj[key]]));

// 한 판 요약(필드는 sim 요약과 같은 이름). extra로 덮어쓴다
function summaryOf(extra = {}) {
  return {
    result: 'fallen', time: 420, banked: 44, kills: 650, level: 14, maxLine: 9, maxBurstKills: 18, named: [], golds: 1, dazzling: 0, maxK: 14,
    goldLog: [], bankLog: [], evolved: [], goldGifts: [], event: null, tipsNew: [], deathCause: 'boar', firstNight: false, night: 'orchard',
    difficulty: 'normal', character: 'pio', act: 2, heartsLost: 6, kinds: { moth: 400 }, evolutions: [{ id: 'split', card: 'evo:split', t: 300, via: 'chest' }],
    weapons: { split: 4, firefly: 2 }, items: { split: 4, firefly: 2, flint: 1 }, byCause: { shot: 500, firefly: 150 }, seals: ['orbit'],
    mission: { rescued: 44, goal: 60 }, rank: { grade: 'B', score: 64.5, goal: 60, parts: [{ id: 'rescue', label: '구조', max: 35, score: 17.1, note: '44명' }] },
    ...extra,
  };
}

// 대장간이 열리고 엽전이 있는 프로필(피오 봉인 회전 등불·전설 은하수는 풂)
function forgeProfile(shards = 2000) {
  const profile = defaultProfile();
  profile.runs = 3;
  profile.meta.shards = shards;
  profile.meta.buildings.forge = true;
  profile.meta.weapons.pio = { found: ['orbit', 'meteor', 'milkyway'], open: ['orbit', 'milkyway'] };
  return profile;
}

// ── 버전 ──
test('버전: GAME_VERSION = 0.25.0이고 package.json·package-lock·기록 복사(main.js getLog)가 같은 값을 쓴다', () => {
  assert.equal(GAME_VERSION, '0.25.0');
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.version, GAME_VERSION);
  const lock = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'));
  assert.equal(lock.version, GAME_VERSION);
  const main = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8');
  assert.ok(/getLog: \(\) => JSON\.stringify\(\{ game: 'afterlight-caravan', version: GAME_VERSION,/.test(main), 'getLog가 GAME_VERSION을 쓴다');
  assert.ok(!main.includes("'0.20.0'"), '옛 판 글자가 남지 않았다');
});

// ── 저장 이전 ──
test('저장 이전: 옛 v0.21 저장(meta.forge 없음)은 세 캐릭터 빈 ★(모두 0)로 시작하고, 망가진 ★는 다듬는다(0~5 정수, 그 캐릭터 무기만)', () => {
  const fresh = defaultProfile().meta;
  assert.deepEqual(fresh.forge, { pio: {}, daol: {}, dodam: {} });
  const v021 = JSON.parse(JSON.stringify(defaultProfile()));
  delete v021.meta.forge;
  v021.runs = 6;
  v021.history = [{ at: 1765000000000, result: 'dawn', time: 590, banked: 88, maxLine: 14, maxBurstKills: 40, golds: 2, event: 'market', night: 'orchard', weapons: { split: 3 } }];
  const migrated = normalizeProfile(v021);
  assert.deepEqual(migrated.meta.forge, { pio: {}, daol: {}, dodam: {} });
  assert.deepEqual(migrated.history, v021.history, '옛 기록은 그대로');
  const raw = JSON.parse(JSON.stringify(defaultProfile()));
  raw.meta.forge = { pio: { split: 3, firefly: 9, orbit: '2', meteor: -1, milkyway: 2.7, silk: 4, nope: 3 }, daol: 'bad', dodam: { mine: 0, turret: 5 } };
  const meta = normalizeProfile(raw).meta;
  assert.deepEqual(meta.forge, { pio: { split: 3, firefly: META.forge.max, orbit: 2, milkyway: 2 }, daol: {}, dodam: { turret: 5 } });
  // 저장 왕복에서 그대로
  assert.deepEqual(normalizeProfile(JSON.parse(JSON.stringify({ ...raw, meta }))).meta.forge, meta.forge);
});

// ── ★ API ──
test('forgeCost: ★마다 60·100·160·240·340, 전설 × 1.5 · 안 풀린 봉인·다른 캐릭터 무기·최대면 null', () => {
  const profile = forgeProfile();
  assert.deepEqual(META.forge.costs, [60, 100, 160, 240, 340]);
  assert.equal(forgeCost(profile, 'pio', 'split'), 60, '처음 무기');
  assert.equal(forgeCost(profile, 'pio', 'orbit'), 60, '푼 봉인');
  assert.equal(forgeCost(profile, 'pio', 'milkyway'), 90, '푼 전설 × 1.5');
  assert.equal(forgeCost(profile, 'pio', 'meteor'), null, '찾았지만 안 풂');
  assert.equal(forgeCost(profile, 'pio', 'silk'), null, '다른 캐릭터 무기');
  assert.equal(forgeCost(profile, 'zed', 'split'), null, '모르는 캐릭터');
  profile.meta.forge.pio = { split: 2, milkyway: 4 };
  assert.equal(forgeCost(profile, 'pio', 'split'), 160);
  assert.equal(forgeCost(profile, 'pio', 'milkyway'), 510, '★5 전설 340 × 1.5');
  profile.meta.forge.pio.split = 5;
  assert.equal(forgeCost(profile, 'pio', 'split'), null, '최대');
  // 전설 ★1~5 합: (60+100+160+240+340) × 1.5
  let legend = forgeProfile(100000);
  let spent = 0;
  for (let i = 0; i < META.forge.max; i++) {
    const r = forgeWeapon(legend, 'pio', 'milkyway');
    assert.ok(r.ok, r.reason);
    spent += r.cost;
    legend = r.profile;
  }
  assert.equal(spent, 1350);
});

test('forgeWeapon: ★ 하나 올리고 엽전을 쓴다 · 대장간 닫힘(locked)·안 풀림(sealed)·최대(max)·모자람(shards)·모르는 무기(unknown) · 받은 프로필은 그대로', () => {
  const profile = forgeProfile(150);
  const frozen = JSON.stringify(profile);
  const one = forgeWeapon(profile, 'pio', 'split');
  assert.deepEqual(pick(one, ['ok', 'star', 'cost', 'reason']), { ok: true, star: 1, cost: 60, reason: null });
  assert.deepEqual(pick(one.profile.meta, ['shards', 'spentTotal']), { shards: 90, spentTotal: 60 });
  assert.deepEqual(one.profile.meta.forge.pio, { split: 1 });
  assert.equal(JSON.stringify(profile), frozen, '원본 그대로');
  const short = forgeWeapon(one.profile, 'pio', 'split');
  assert.deepEqual(pick(short, ['ok', 'star', 'cost', 'reason']), { ok: false, star: 1, cost: 100, reason: 'shards' });
  assert.equal(short.profile, one.profile, '못 하면 받은 프로필 그대로');
  assert.equal(canForge(one.profile, 'pio', 'split'), false);
  assert.equal(canForge(one.profile, 'pio', 'firefly'), true, '60이 남았다');
  assert.deepEqual(pick(forgeWeapon(profile, 'pio', 'meteor'), ['ok', 'reason']), { ok: false, reason: 'sealed' });
  assert.deepEqual(pick(forgeWeapon(profile, 'pio', 'silk'), ['ok', 'reason']), { ok: false, reason: 'unknown' });
  assert.deepEqual(pick(forgeWeapon(profile, 'zed', 'split'), ['ok', 'reason', 'star']), { ok: false, reason: 'unknown', star: 0 });
  const closed = forgeProfile();
  closed.meta.buildings.forge = false;
  assert.deepEqual(pick(forgeWeapon(closed, 'pio', 'split'), ['ok', 'reason', 'cost']), { ok: false, reason: 'locked', cost: 60 }, '대장간이 닫히면 값은 보이지만 못 벼린다');
  const maxed = forgeProfile();
  maxed.meta.forge.pio = { split: 5 };
  assert.deepEqual(pick(forgeWeapon(maxed, 'pio', 'split'), ['ok', 'reason', 'star', 'cost']), { ok: false, reason: 'max', star: 5, cost: null });
});

test('forgeWeapons에 star·forgeCost·canForge가 더해지고, affordableCount(마을 점)가 벼릴 수 있는 무기를 함께 센다', () => {
  const profile = forgeProfile(100);
  profile.meta.forge.pio = { split: 2 };
  const list = forgeWeapons(profile, 'pio');
  assert.deepEqual(list.map(item => [item.id, item.state, item.star, item.forgeCost, item.canForge]), [
    ['split', 'start', 2, 160, false],
    ['firefly', 'start', 0, 60, true],
    ['orbit', 'open', 0, 60, true],
    ['meteor', 'found', 0, null, false],
    ['milkyway', 'open', 0, 90, true],
  ]);
  assert.ok(list.every(item => 'canUnseal' in item && 'cost' in item), 'v0.21 칸은 그대로');
  // 엽전 100: 훈련(첫 단계 ≤ 100) + 풀 수 있는 봉인(별똥별 140 → 못 풂) + 벼릴 수 있는 무기(피오 3 + 다올 2 + 도담 2, 처음 무기 60)
  const cheap = META.train.filter(item => item.cost[0] <= 100).length;
  assert.equal(affordableCount(profile), cheap + 3 + 2 + 2);
  profile.meta.buildings.forge = false;
  assert.equal(affordableCount(profile), cheap, '대장간이 닫히면 해방·강화는 세지 않는다');
});

test('판 옵션: metaFor가 그 캐릭터 ★(stars)를 싣고, applyMeta가 열린 무기의 ★만 state.meta.forge에 둔다(대장간이 닫혀 있으면 null)', () => {
  const profile = forgeProfile();
  profile.meta.forge = { pio: { split: 3, orbit: 1, meteor: 2 }, daol: { silk: 5 }, dodam: {} };
  const meta = metaFor(profile, 'pio');
  assert.deepEqual(meta.stars, { split: 3, orbit: 1, meteor: 2 });
  assert.equal(meta.forge, true);
  const state = startNight({ seed: 3, firstNight: false, meta });
  assert.equal(state.meta.forgeOpen, true);
  assert.deepEqual(state.meta.forge, { split: 3, orbit: 1 }, '안 풀린 별똥별 ★는 판에 쓰지 않는다');
  const daol = startNight({ seed: 3, firstNight: false, experiment: 'weaver', meta: metaFor(profile, 'daol') });
  assert.deepEqual(daol.meta.forge, { silk: 5 }, '그 판 캐릭터 것만');
  // 대장간이 닫힌 프로필: forge null(★도 대장간에서만 사므로 없다), 옛 판 옵션(forge 불)도 그대로 받는다
  const closed = startNight({ seed: 3, firstNight: false, meta: { char: 'pio', train: {}, forge: false } });
  assert.deepEqual([closed.meta.forgeOpen, closed.meta.forge], [false, null]);
  const legacy = startNight({ seed: 3, firstNight: false, meta: { char: 'pio', train: {}, forge: true } });
  assert.deepEqual([legacy.meta.forgeOpen, legacy.meta.forge], [true, {}]);
  // ★ 객체를 forge로 넘겨도 받는다(열린 것으로 본다)
  const direct = startNight({ seed: 3, firstNight: false, meta: { char: 'pio', train: {}, forge: { split: 9 } } });
  assert.deepEqual([direct.meta.forgeOpen, direct.meta.forge], [true, { split: META.forge.max }]);
  assert.equal(startNight({ seed: 3, firstNight: false }).meta, undefined, '성장 없는 판은 그대로');
});

test('판 요약: version(GAME_VERSION) · forgeStars(그 판 ★) · trial({ weapon, level } | null, state.trial이 있을 때)', () => {
  const profile = forgeProfile();
  profile.meta.forge.pio = { split: 2 };
  const state = startNight({ seed: 5, firstNight: false, meta: metaFor(profile, 'pio') });
  const summary = runSummary(state);
  assert.equal(summary.version, GAME_VERSION);
  assert.deepEqual(summary.forgeStars, { split: 2 });
  assert.equal(summary.trial, null);
  // 시험 칸(Core-W가 state.trial을 둔다): 단계는 카드 단계 표
  state.trial = { weapon: 'orbit' };
  state.cards.owned.orbit = 3;
  assert.deepEqual(runSummary(state).trial, { weapon: 'orbit', level: 3 });
  const plain = runSummary(startNight({ seed: 5, firstNight: false }));
  assert.deepEqual([plain.version, plain.forgeStars, plain.trial], [GAME_VERSION, {}, null]);
});

// ── 판 기록 ──
test('판 기록: applyRun이 결과 화면을 다시 열 만큼 남기고(새 칸 없으면 null), 30판까지만 둔다', () => {
  assert.equal(SAVE_HISTORY_MAX, 30);
  const first = applyRun(defaultProfile(), summaryOf({
    trial: { weapon: 'orbit', level: 2 }, captives: { freed: 5, banked: 4, named: ['rang'] }, shells: { closed: 2, broken: 1, cracked: 1 },
    infusion: { count: 3, time: 21.5, kills: 140 }, acts: { at: [null, 0, 230, null], bossKilledAt: [228, null, null] }, version: GAME_VERSION,
  }));
  const entry = first.profile.history.at(-1);
  assert.deepEqual(pick(entry, ['char', 'result', 'time', 'act', 'rescued', 'goal', 'kills', 'level', 'deathCause', 'golds', 'night', 'difficulty', 'version']),
    { char: 'pio', result: 'fallen', time: 420, act: 2, rescued: 44, goal: 60, kills: 650, level: 14, deathCause: 'boar', golds: 1, night: 'orchard', difficulty: 'normal', version: GAME_VERSION });
  assert.deepEqual(entry.rank, { grade: 'B', score: 64.5, parts: [{ id: 'rescue', label: '구조', max: 35, score: 17.1, note: '44명' }] });
  assert.equal(entry.shards.total, first.growth.shards, '받은 엽전과 같다');
  assert.ok(Array.isArray(entry.shards.parts) && entry.shards.parts.length > 0);
  assert.deepEqual(pick(entry, ['weapons', 'items', 'byCause', 'seals']), { weapons: { split: 4, firefly: 2 }, items: { split: 4, firefly: 2, flint: 1 }, byCause: { shot: 500, firefly: 150 }, seals: ['orbit'] });
  assert.deepEqual(entry.evolutions, [{ id: 'split', card: 'evo:split', t: 300, via: 'chest' }]);
  assert.deepEqual(pick(entry, ['trial', 'captives', 'shells', 'infusion', 'bossKilledAt']), {
    trial: { weapon: 'orbit', level: 2 }, captives: { freed: 5, banked: 4, named: ['rang'] }, shells: { closed: 2, broken: 1, cracked: 1 },
    infusion: { count: 3, time: 21.5, kills: 140 }, bossKilledAt: [228, null, null],
  });
  assert.ok(Number.isFinite(entry.at));
  // 새 칸이 없는 요약(Core-A·Core-W 병합 전)은 빈칸
  const bare = applyRun(defaultProfile(), summaryOf()).profile.history.at(-1);
  assert.deepEqual(pick(bare, ['trial', 'captives', 'shells', 'infusion', 'bossKilledAt']), { trial: null, captives: null, shells: null, infusion: null, bossKilledAt: null });
  // 기록은 요약과 떨어진 사본(요약을 나중에 고쳐도 기록이 바뀌지 않는다)
  const summary = summaryOf();
  const copied = applyRun(defaultProfile(), summary).profile.history.at(-1);
  summary.byCause.shot = 1;
  assert.equal(copied.byCause.shot, 500);
  // 35판 → 마지막 30판
  let profile = defaultProfile();
  for (let i = 0; i < 35; i++) profile = applyRun(profile, summaryOf({ time: 100 + i })).profile;
  assert.equal(profile.history.length, 30);
  assert.deepEqual([profile.history[0].time, profile.history.at(-1).time], [105, 134]);
  assert.equal(normalizeProfile(JSON.parse(JSON.stringify(profile))).history.length, 30, '저장 왕복도 30판');
});

test('runHistory: 최근 30판을 최신 먼저(판 번호 n), 옛 항목은 있는 칸만 읽는다(rescued ← banked, 캐릭터 ← 옛 실험 id)', () => {
  const old = defaultProfile();
  old.runs = 3;
  old.history = [
    { at: 1765000000000, result: 'fallen', time: 300, banked: 30, maxLine: 8, maxBurstKills: 10, golds: 0, event: null, night: 'orchard' },
    { at: 1765000100000, result: 'dawn', time: 560, banked: 90, maxLine: 12, maxBurstKills: 30, golds: 2, event: 'market', night: 'orchard', experiment: 'weaver', verb: { loops: 40 } },
  ];
  let profile = applyRun(old, summaryOf({ character: 'dodam', time: 480 })).profile;
  const list = runHistory(profile);
  assert.deepEqual(list.map(item => [item.n, item.char, item.result, item.time, item.rescued]), [[4, 'dodam', 'fallen', 480, 44], [3, 'daol', 'dawn', 560, 90], [2, 'pio', 'fallen', 300, 30]]);
  assert.equal(list[2].rank, undefined, '옛 항목에 없는 칸은 없다');
  assert.deepEqual(list[1].verb, { loops: 40 }, '옛 칸은 그대로');
  list[0].time = 1;
  assert.equal(runHistory(profile)[0].time, 480, '사본이라 고쳐도 기록은 그대로');
  for (let i = 0; i < 40; i++) profile = applyRun(profile, summaryOf({ time: 1000 + i })).profile;
  const long = runHistory(profile);
  assert.equal(long.length, 30);
  assert.deepEqual([long[0].time, long.at(-1).time], [1039, 1010]);
  assert.equal(long[0].n, profile.runs);
  assert.deepEqual(runHistory(null), []);
});

test('해방과 강화는 따로다: 봉인을 풀면 ★0에서 시작하고, 풀어야 벼릴 수 있다(WEAPON_SEALS 순서·전설 포함)', () => {
  const profile = forgeProfile(1000);
  profile.meta.weapons.pio.open = [];
  assert.equal(canForge(profile, 'pio', 'orbit'), false);
  const opened = unsealWeapon(profile, 'pio', 'orbit').profile;
  assert.deepEqual(pick(forgeWeapons(opened, 'pio')[2], ['id', 'state', 'star', 'canForge']), { id: 'orbit', state: 'open', star: 0, canForge: true });
  assert.equal(WEAPON_SEALS.pio.seals.at(-1).legend, true);
});
