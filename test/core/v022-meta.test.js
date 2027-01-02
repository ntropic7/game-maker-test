// v0.22 「빛을 잇는 밤」 Core-M: 대장간 강화 ★(설계 v022 §6·§12.1·§12.6), 판 기록 30판(§9·§12.5), 버전(GAME_VERSION, §12.4·§12.5).
// 저장 이전(옛 v0.21 저장에 meta.forge 없음) · ★ API(forgeCost·canForge·forgeWeapon·forgeWeapons·affordableCount) · 판 옵션 → state.meta.forge
// · 판 요약(version·forgeStars·trial) · 기록(applyRun 30판, runHistory 최신 먼저, 옛 항목 읽기).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startNight, runSummary } from '../../src/core/sim.js';
import { META, WEAPON_SEALS, GAME_VERSION } from '../../src/core/config.js';
import { defaultProfile, normalizeProfile, applyRun, SAVE_HISTORY_MAX } from '../../src/save.js';
import { metaFor, forgeCost, canForge, forgeWeapon, forgeWeapons, affordableCount, buyWeapon, runHistory } from '../../src/growth.js';
import { KIT_WEAPONS } from '../../src/core/kit.js';
import { draftOptions } from '../../src/save.js';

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

// 대장간이 열리고 엽전이 있는 프로필(전설 은하수와 위성 · 운석은 삼, v0.36)
function forgeProfile(shards = 2000) {
  const profile = defaultProfile();
  profile.runs = 3;
  profile.meta.shards = shards;
  profile.meta.buildings.forge = true;
  profile.meta.weapons.pio = { found: ['milkyway'], open: ['milkyway'] };
  profile.meta.arms = ['orbit', 'meteor'];
  return profile;
}

// ── 버전 ──
test('버전: GAME_VERSION = 0.40.1이고 package.json·package-lock·기록 복사(main.js getLog)가 같은 값을 쓴다', () => {
  assert.equal(GAME_VERSION, '0.40.1');
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.version, GAME_VERSION);
  const lock = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'));
  assert.equal(lock.version, GAME_VERSION);
  const main = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8');
  assert.ok(/getLog: \(\) => JSON\.stringify\(\{ game: 'afterlight-caravan', version: GAME_VERSION,/.test(main), 'getLog가 GAME_VERSION을 쓴다');
  assert.ok(!main.includes("'0.20.0'"), '옛 판 글자가 남지 않았다');
});

// ── 저장 이전 ──
test('저장 이전: 옛 v0.21 저장(meta.forge 없음)은 ★ 없이 시작하고, 캐릭터마다 있던 ★는 무기 하나에 하나로 합친다(높은 쪽) · 망가진 ★는 다듬는다', () => {
  const fresh = defaultProfile().meta;
  assert.deepEqual(fresh.forge, {});
  const v021 = JSON.parse(JSON.stringify(defaultProfile()));
  delete v021.meta.forge;
  v021.runs = 6;
  v021.history = [{ at: 1765000000000, result: 'dawn', time: 590, banked: 88, maxLine: 14, maxBurstKills: 40, golds: 2, event: 'market', night: 'orchard', weapons: { split: 3 } }];
  const migrated = normalizeProfile(v021);
  assert.deepEqual(migrated.meta.forge, {});
  assert.deepEqual(migrated.history, v021.history, '옛 기록은 그대로');
  const raw = JSON.parse(JSON.stringify(defaultProfile()));
  raw.meta.forge = { pio: { split: 3, firefly: 9, orbit: '2', meteor: -1, milkyway: 2.7, nope: 3 }, daol: 'bad', dodam: { mine: 2, turret: 5, landmine: 1 } };
  const meta = normalizeProfile(raw).meta;
  assert.deepEqual(meta.forge, { split: 3, firefly: META.forge.max, orbit: 2, milkyway: 2, landmine: 2, turret: 5 }, '이름이 바뀐 지뢰(mine)도 옮긴다');
  assert.equal(meta.refund, 0);
  // 저장 왕복에서 그대로
  assert.deepEqual(normalizeProfile(JSON.parse(JSON.stringify({ ...raw, meta }))).meta.forge, meta.forge);
});

test('저장 이전(v0.28): 풀어 둔 무기 값과 없어진 무기의 ★ 값은 엽전으로 돌려주고, 다시 읽어도 두 번 돌려주지 않는다', () => {
  const raw = JSON.parse(JSON.stringify(defaultProfile()));
  raw.meta.shards = 50;
  raw.meta.spentTotal = 900;
  raw.meta.weapons = { pio: { found: ['orbit', 'meteor'], open: ['orbit'] }, daol: { found: ['iceField'], open: ['iceField'] }, dodam: { found: [], open: [] } };
  raw.meta.forge = { pio: { orbit: 1 }, daol: { iceField: 2 }, dodam: {} };
  const cost = (char, id) => WEAPON_SEALS[char].seals.find(seal => seal.id === id).cost;
  const back = cost('pio', 'orbit') + cost('daol', 'iceField') + META.forge.refund[0] + META.forge.refund[1]; // 옛 값으로(그때 낸 만큼)
  const { meta } = normalizeProfile(raw);
  assert.deepEqual(pick(meta, ['shards', 'refund', 'spentTotal']), { shards: 50 + back, refund: back, spentTotal: 900 - back });
  assert.deepEqual([meta.pool, meta.forge], [['orbit', 'meteor'], { orbit: 1 }], '찾아 둔 것은 만나 본 무기로, 위성 ★는 그대로');
  assert.deepEqual(meta.weapons.pio, { found: [], open: [] });
  const again = normalizeProfile(JSON.parse(JSON.stringify({ ...raw, meta }))).meta;
  assert.deepEqual(pick(again, ['shards', 'refund', 'pool']), pick(meta, ['shards', 'refund', 'pool']));
});

// ── ★ API ──
test('forgeCost: ★마다 200·400·800·1500·2500, 전설 × 1.5 · 아직 안 열린 무기·다른 캐릭터 무기·최대면 null', () => {
  const profile = forgeProfile();
  assert.deepEqual(META.forge.costs, [200, 400, 800, 1500, 2500]);
  assert.equal(forgeCost(profile, 'pio', 'split'), 200, '기본 무기');
  assert.equal(forgeCost(profile, 'daol', 'orbit'), 200, '사 둔 무기');
  assert.equal(forgeCost(profile, 'pio', 'meteor'), 200, '상자로 찾아 연 무기');
  assert.equal(forgeCost(profile, 'pio', 'milkyway'), 300, '푼 전설 × 1.5');
  assert.equal(forgeCost(profile, 'daol', 'moonHalo'), null, '아직 안 푼 전설');
  assert.equal(forgeCost(profile, 'pio', 'bubble'), null, '아직 안 열린 무기');
  for (const id of ['silk', 'orbit', 'turret']) assert.equal(forgeCost(profile, 'pio', id), null, '다른 캐릭터 무기');
  assert.equal(forgeCost(profile, 'zed', 'split'), null, '모르는 캐릭터');
  profile.meta.forge = { split: 2, milkyway: 4 };
  assert.equal(forgeCost(profile, 'pio', 'split'), 800);
  assert.equal(forgeCost(profile, 'pio', 'milkyway'), 3750, '★5 전설 2500 × 1.5');
  profile.meta.forge.split = 5;
  assert.equal(forgeCost(profile, 'pio', 'split'), null, '최대');
  // 전설 ★1~5 합: (200+400+800+1500+2500) × 1.5
  let legend = forgeProfile(100000);
  let spent = 0;
  for (let i = 0; i < META.forge.max; i++) {
    const r = forgeWeapon(legend, 'pio', 'milkyway');
    assert.ok(r.ok, r.reason);
    spent += r.cost;
    legend = r.profile;
  }
  assert.equal(spent, 8100);
});

test('forgeWeapon: ★ 하나 올리고 엽전을 쓴다(v0.39 무기마다 주인이 하나라 다른 캐릭터의 목록에는 없다) · 대장간 닫힘(locked)·안 열림(sealed)·최대(max)·모자람(shards)·모르는 무기(unknown) · 받은 프로필은 그대로', () => {
  const profile = forgeProfile(500);
  const frozen = JSON.stringify(profile);
  const one = forgeWeapon(profile, 'pio', 'meteor');
  assert.deepEqual(pick(one, ['ok', 'star', 'cost', 'reason']), { ok: true, star: 1, cost: 200, reason: null });
  assert.deepEqual(pick(one.profile.meta, ['shards', 'spentTotal']), { shards: 300, spentTotal: 200 });
  assert.deepEqual(one.profile.meta.forge, { meteor: 1 });
  for (const char of ['daol', 'dodam']) assert.equal(forgeWeapons(one.profile, char).some(item => item.id === 'meteor'), false, `${char}의 대장간에는 피오 무기가 없다`);
  assert.equal(JSON.stringify(profile), frozen, '원본 그대로');
  const short = forgeWeapon(one.profile, 'pio', 'meteor');
  assert.deepEqual(pick(short, ['ok', 'star', 'cost', 'reason']), { ok: false, star: 1, cost: 400, reason: 'shards' });
  assert.equal(short.profile, one.profile, '못 하면 받은 프로필 그대로');
  assert.equal(canForge(one.profile, 'pio', 'meteor'), false);
  assert.equal(canForge(one.profile, 'pio', 'firefly'), true, '200은 남았다');
  assert.deepEqual(pick(forgeWeapon(profile, 'pio', 'bubble'), ['ok', 'reason']), { ok: false, reason: 'sealed' });
  assert.deepEqual(pick(forgeWeapon(profile, 'pio', 'silk'), ['ok', 'reason']), { ok: false, reason: 'unknown' });
  assert.deepEqual(pick(forgeWeapon(profile, 'zed', 'split'), ['ok', 'reason', 'star']), { ok: false, reason: 'unknown', star: 0 });
  const closed = forgeProfile();
  closed.meta.buildings.forge = false;
  assert.deepEqual(pick(forgeWeapon(closed, 'pio', 'split'), ['ok', 'reason', 'cost']), { ok: false, reason: 'locked', cost: 200 }, '대장간이 닫히면 값은 보이지만 못 벼린다');
  const maxed = forgeProfile();
  maxed.meta.forge = { split: 5 };
  assert.deepEqual(pick(forgeWeapon(maxed, 'pio', 'split'), ['ok', 'reason', 'star', 'cost']), { ok: false, reason: 'max', star: 5, cost: null });
});

test('forgeWeapons에 star·forgeCost·canForge가 있고, affordableCount(마을 점)가 벼릴 수 있는 무기를 함께 센다(함께 쓰는 무기는 한 번)', () => {
  const profile = forgeProfile(300);
  profile.meta.forge = { split: 2 };
  const by = Object.fromEntries(forgeWeapons(profile, 'pio').map(item => [item.id, [item.state, item.star, item.forgeCost, item.canForge]]));
  assert.deepEqual([by.split, by.firefly, by.meteor, by.bubble, by.milkyway], [['open', 2, 800, false], ['open', 0, 200, true], ['open', 0, 200, true], ['sale', 0, null, false], ['open', 0, 300, true]]);
  // 엽전 300: 훈련(첫 단계 ≤ 300) + 벼릴 수 있는 무기(처음부터 있는 것 + 산 위성 · 운석 + 은하수, 탄환은 800이라 못 벼림) + 살 수 있는 무기(300 이하)
  const cheap = META.train.filter(item => item.cost[0] <= 300).length;
  const mine = KIT_WEAPONS.filter(def => (!def.price || ['orbit', 'meteor'].includes(def.id)) && def.id !== 'split').length;
  const sale = KIT_WEAPONS.filter(def => def.price && def.price <= 300).length;
  assert.equal(affordableCount(profile), cheap + mine + 1 + sale);
  profile.meta.buildings.forge = false;
  assert.equal(affordableCount(profile), cheap, '대장간이 닫히면 사기 · 강화는 세지 않는다');
});

test('판 옵션: metaFor가 ★(stars)를 싣고, applyMeta가 그 판에서 쓸 수 있는 무기의 ★만 state.meta.forge에 둔다(대장간이 닫혀 있으면 null)', () => {
  const profile = forgeProfile();
  profile.meta.forge = { split: 3, orbit: 1, meteor: 2, silk: 5, moonHalo: 2, turret: 4 };
  const meta = metaFor(profile, 'pio');
  assert.deepEqual(meta.stars, profile.meta.forge);
  assert.equal(meta.forge, true);
  const state = startNight({ seed: 3, firstNight: false, meta, draft: draftOptions(profile) });
  assert.equal(state.meta.forgeOpen, true);
  assert.deepEqual(state.meta.forge, { split: 3, meteor: 2 }, '다른 캐릭터 무기 ★는 판에 쓰지 않는다');
  const daol = startNight({ seed: 3, firstNight: false, experiment: 'weaver', meta: metaFor(profile, 'daol'), draft: draftOptions(profile) });
  assert.deepEqual(daol.meta.forge, { silk: 5, orbit: 1 }, '다올은 다올 무기의 ★만, 안 푼 전설은 뺀다');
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
  profile.meta.forge = { split: 2 };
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

test('사기와 강화는 따로다: 산 무기와 전설은 ★0에서 시작하고, 사야 벼릴 수 있다', () => {
  const profile = forgeProfile(4000);
  profile.meta.weapons.pio.open = [];
  assert.equal(canForge(profile, 'pio', 'milkyway'), false);
  const opened = buyWeapon(profile, 'pio', 'milkyway').profile;
  assert.deepEqual(pick(forgeWeapons(opened, 'pio').at(-1), ['id', 'state', 'star', 'canForge']), { id: 'milkyway', state: 'open', star: 0, canForge: true });
  assert.equal(WEAPON_SEALS.pio.seals.at(-1).legend, true);
  assert.equal(canForge(profile, 'daol', 'gong'), false);
  const gong = buyWeapon(profile, 'daol', 'gong').profile;
  assert.deepEqual(pick(forgeWeapons(gong, 'daol').find(item => item.id === 'gong'), ['state', 'star', 'canForge']), { state: 'open', star: 0, canForge: true });
});
