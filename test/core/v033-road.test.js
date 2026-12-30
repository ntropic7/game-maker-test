// v0.33 마을을 잇는 길(설계 docs/design/afterlight-v033-road-and-bosses.md §1). 오너 메모 #12
// "스테이지는 1스테이지를 깨면 2스테이지를 할수있는 그런식으로" · "스테이지를 끝까지 가면 그뒤 다음단계를 가는 방식"
// 규칙: 마을을 차례로 모두 깨면 다음 단계가 열린다. 이미 깬 밤은 언제나 다시 할 수 있다. 마을 수(config ROAD)가 늘어도 같은 규칙이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { META, NIGHTS, ROAD, ROAD_LATER, STAGE_STEPS, STEP_MAX } from '../../src/core/config.js';
import { deepScale } from '../../src/core/difficulty.js';
import { drainEvents, startNight, stepNight } from '../../src/core/sim.js';
import { defaultProfile, normalizeProfile, applyRun, emberOptions, isUnlocked, planRun, recommendNight, roadNext, selectNight, stepCleared, stepFirstBonus, stepHeroBonus, stepHeroes, stepOpen, stepTop, stepUnlocked } from '../../src/save.js';
import { EMBER_LIST } from '../../src/core/embers.js';
import { raidQuest } from '../../src/core/raid.js';
import { MONSTER_NAMES } from '../../src/save.js';

const run = (night, step, extra = {}) => ({ result: 'dawn', time: 580, banked: 120, night, step, character: 'pio', maxLine: 9, maxBurstKills: 9, named: [], golds: 0, dazzling: 0, maxK: 0, goldLog: [], bankLog: [], evolved: [], goldGifts: [], wicks: 0, event: null, tipsNew: [], kinds: {}, deathCause: null, ...extra });
const fresh = () => ({ ...defaultProfile(), tutorialDone: true });
const ORDER = STAGE_STEPS.flatMap(step => ROAD.map(night => ({ night, step: step.n })));

test('길의 순서: 한 단계의 마을을 차례로 모두 깨야 다음 단계가 열리고, 새로 열린 칸이 골라져 있다', () => {
  let profile = fresh();
  assert.deepEqual(roadNext(profile), ORDER[0]);
  ORDER.forEach((node, i) => {
    // 길에서 앞에 있는 칸까지만 열려 있다
    ORDER.forEach((other, k) => assert.equal(stepUnlocked(profile, other.night, other.step), k <= i, `${node.night} ${node.step} 앞에서 ${other.night} ${other.step}`));
    const lost = applyRun(profile, run(node.night, node.step, { result: 'fallen' }));
    assert.equal(lost.stepUp, null, '지면 그대로');
    assert.deepEqual(roadNext(lost.profile), node);
    const won = applyRun(profile, run(node.night, node.step));
    const next = ORDER[i + 1] || null;
    assert.deepEqual([won.stepUp.night, won.stepUp.cleared], [node.night, node.step]);
    assert.deepEqual(won.stepUp.opened, next);
    if (next) assert.deepEqual([won.profile.night, won.profile.steps[next.night].sel], [next.night, next.step], '새로 열린 칸이 골라져 있다');
    assert.deepEqual(won.unlockedNow, next && next.step === 1 ? { id: next.night, name: NIGHTS[next.night].name } : null, '마을이 처음 열릴 때만 알린다');
    assert.equal(applyRun(won.profile, run(node.night, node.step)).stepUp, null, '깬 칸을 또 깨도 그대로');
    profile = won.profile;
  });
  assert.equal(roadNext(profile), null, '모든 밤을 깼다');
  assert.equal(stepTop(profile), STEP_MAX);
});

test('보스 능력은 단계를 처음 깬 마을에서 한 번 열리고, 첫 클리어 엽전은 칸마다 따로 받는다', () => {
  let profile = fresh();
  const powers = [];
  for (const node of ORDER) {
    const won = applyRun(profile, run(node.night, node.step));
    const first = node.night === ROAD[0];
    assert.equal(won.stepUp.embers.length > 0, first && node.step < STEP_MAX, `${node.night} ${node.step} 보스 능력 ${won.stepUp.embers}`);
    assert.equal(won.stepUp.weapons, undefined, '무기는 단계가 아니라 엽전으로 연다(v0.36)');
    powers.push(...won.stepUp.embers);
    const bonus = won.growth.parts.find(part => part.id === 'stepFirst');
    assert.equal(bonus.amount, META.shards.stepFirst[node.night][node.step - 1]);
    assert.equal(bonus.amount, stepFirstBonus(node.night, node.step));
    assert.equal(applyRun(won.profile, run(node.night, node.step)).growth.parts.some(part => part.id === 'stepFirst'), false, '두 번째부터는 없다');
    profile = won.profile;
  }
  assert.equal(new Set(powers).size, powers.length, '같은 능력이 두 번 열리지 않는다');
  assert.equal(emberOptions(profile).open.length, EMBER_LIST.length, '끝까지 깨면 모든 능력이 열려 있다');
  for (const night of ROAD) assert.deepEqual([...META.shards.stepFirst[night]].sort((a, b) => a - b), [...META.shards.stepFirst[night]], '뒤로 갈수록 많다');
});

test('저장 잇기: 옛 저장(과수원만 있던 때)의 깬 단계는 그대로 남고, 다음에 할 칸이 골라져 있다', () => {
  const old = extra => normalizeProfile({ version: 1, runs: 20, tutorialDone: true, ...extra });
  assert.deepEqual(roadNext(old({})), ORDER[0]);
  const owner = old({ steps: { orchard: { best: 2, sel: 3 } }, nights: { orchard: { runs: 16, clears: 7 } } });
  assert.equal(stepCleared(owner, 'orchard'), 2);
  const next = roadNext(owner);
  assert.deepEqual([owner.night, owner.steps[owner.night].sel], [next.night, next.step], '다음 칸이 골라져 있다');
  for (const n of [1, 2]) assert.ok(stepUnlocked(owner, 'orchard', n), '깬 단계는 언제나 다시 할 수 있다');
  assert.equal(planRun(owner).night, next.night);
  assert.equal(recommendNight(owner), next.night);
  // 단계가 없던 저장: 새벽을 맞은 적이 있으면 1단계, 깊은 밤을 깼으면 4단계까지 깬 것으로 친다
  assert.equal(stepCleared(old({ nights: { orchard: { runs: 16, clears: 7 } } }), 'orchard'), 1);
  assert.equal(stepCleared(old({ deep: { orchard: { runs: 3, clears: 1 } } }), 'orchard'), 5);
});

test('망가진 저장: 없는 마을 · 안 열린 칸은 고를 수 없고, 고르기도 막는다', () => {
  const odd = normalizeProfile({ version: 1, runs: 3, tutorialDone: true, night: 'ferry', steps: { orchard: { best: 1, sel: 9 }, ferry: { best: 5, sel: 5 } } });
  assert.ok(ROAD.includes(odd.night));
  assert.deepEqual(Object.keys(odd.steps).sort(), [...ROAD].sort(), '없는 마을의 기록은 버린다');
  for (const night of ROAD) assert.ok(stepUnlocked(odd, night, odd.steps[night].sel) || !isUnlocked(odd, night), night);
  const before = JSON.stringify([odd.night, odd.steps]);
  selectNight(odd, 'ferry', 1);
  selectNight(odd, 'orchard', 5);
  assert.equal(JSON.stringify([odd.night, odd.steps]), before, '안 열린 칸을 고르면 그대로');
  selectNight(odd, 'orchard', 1);
  assert.deepEqual([odd.night, odd.steps.orchard.sel], ['orchard', 1]);
  assert.ok(stepOpen(odd, 'orchard') >= 1);
});

test('캐릭터마다 깬 밤: 이미 깬 밤을 다른 캐릭터로 처음 깨면 작은 보너스를 한 번 받는다', () => {
  const part = (won, id) => won.growth.parts.find(item => item.id === id);
  const one = applyRun(fresh(), run('orchard', 1));
  assert.deepEqual(stepHeroes(one.profile, 'orchard', 1), ['pio']);
  assert.equal(one.heroUp, null, '그 밤을 처음 깬 판은 첫 클리어 보너스만 받는다');
  assert.ok(part(one, 'stepFirst') && !part(one, 'heroFirst'));
  const lost = applyRun(one.profile, run('orchard', 1, { character: 'daol', result: 'fallen' }));
  assert.deepEqual(stepHeroes(lost.profile, 'orchard', 1), ['pio'], '지면 그대로');
  const two = applyRun(lost.profile, run('orchard', 1, { character: 'daol' }));
  assert.deepEqual(two.heroUp, { night: 'orchard', step: 1, char: 'daol', bonus: stepHeroBonus('orchard', 1) });
  assert.equal(part(two, 'heroFirst').amount, stepHeroBonus('orchard', 1));
  assert.ok(!part(two, 'stepFirst'));
  assert.equal(two.growth.shards, two.growth.parts.reduce((sum, item) => sum + item.amount, 0), '항목을 더하면 받은 엽전이다');
  const again = applyRun(two.profile, run('orchard', 1, { character: 'daol' }));
  assert.equal(again.heroUp, null);
  assert.ok(!part(again, 'heroFirst'), '두 번째부터는 없다');
  assert.deepEqual(stepHeroes(again.profile, 'orchard', 1), ['pio', 'daol']);
  assert.deepEqual(stepHeroes(again.profile, 'shore', 1), [], '마을마다 따로');
  assert.deepEqual(normalizeProfile(JSON.parse(JSON.stringify(again.profile))).steps, again.profile.steps, '저장했다 열어도 같다');
  // 첫 클리어보다 작고 단계가 오를수록 크다
  for (const night of ROAD) {
    const list = STAGE_STEPS.map(step => stepHeroBonus(night, step.n));
    assert.ok(list.every((n, i) => n > 0 && n < stepFirstBonus(night, i + 1) && (!i || n > list[i - 1])), `${night} ${list}`);
  }
});

test('저장 잇기: 누구로 깼는지 적지 않던 저장은 남아 있는 판 기록에서 찾는다', () => {
  const night = (char, step, result = 'dawn', extra = {}) => ({ at: 1, result, char, night: 'orchard', step, ...extra });
  const old = normalizeProfile({ version: 1, runs: 9, tutorialDone: true, steps: { orchard: { best: 2, sel: 2 } }, history: [night('dodam', 1), night('pio', 2), night('daol', 2, 'fallen'), night('pio', 4)] });
  assert.deepEqual(stepHeroes(old, 'orchard', 1), ['dodam']);
  assert.deepEqual(stepHeroes(old, 'orchard', 2), ['pio']);
  assert.deepEqual(stepHeroes(old, 'orchard', 4), [], '깬 단계보다 높은 칸은 적지 않는다');
  const odd = normalizeProfile({ version: 1, runs: 9, tutorialDone: true, steps: { orchard: { best: 2, sel: 2, by: { pio: [2, 2, 9, 'x', 1], daol: 'x', nobody: [1] } } } });
  assert.deepEqual(odd.steps.orchard.by, { pio: [1, 2], daol: [], dodam: [] }, '망가진 목록은 다듬는다');
});

// v0.34 갯벌을 걷는 때가 줄어 한 판에 여는 조개가 열하나쯤이다(전에는 열여섯). 그래서 5단계의 몫(TIDE.moonHeal)을 0.35에서 0.7로 올렸다: 한 판에 하나가 안 되는 것은 그대로다
test('조개의 하트: 등대가 하트를 주지 않는 5단계에는 다른 단계보다 적게 나오고(한 판에 하나가 안 된다), 나머지 하트 자리에서는 진주가 나온다', () => {
  const draws = 1500;
  const open = step => {
    const state = startNight({ seed: 5, firstNight: false, night: 'shore', step, difficulty: step === 5 ? 'deep' : 'normal' });
    state.director.quiet = true;
    state.player.inv = 1e9;
    const seen = {};
    for (let i = 0; i < draws; i++) {
      const shell = state.tide.shells[0];
      shell.open = false;
      state.tide.phase = 'low';
      Object.assign(state.tide, { t: 0, level: 0 });
      Object.assign(state.player, { x: shell.x, y: shell.y, vx: 0, vy: 0 });
      stepNight(state, 1 / 60, { x: 0, y: 0 });
      if (state.phase === 'cards') state.phase = 'playing';
      for (const e of drainEvents(state)) if (e.type === 'shellOpen') seen[e.drop] = (seen[e.drop] || 0) + 1;
    }
    return seen;
  };
  const calm = open(1);
  const moon = open(5);
  const share = (seen, kind) => seen[kind] / draws;
  assert.ok(Math.abs(share(calm, 'heal') - 0.09) < 0.025 && Math.abs(share(calm, 'pearl') - 0.43) < 0.05, JSON.stringify(calm));
  assert.ok(moon.heal > 0 && moon.heal < calm.heal && moon.pearl > calm.pearl, JSON.stringify([calm, moon]));
  assert.ok(share(moon, 'heal') * 11 < 1, `한 판에 ${(share(moon, 'heal') * 11).toFixed(1)}개`);
});

test('같은 단계라도 뒤 마을은 몹 체력이 다를 수 있다(ROAD_LATER). 보스 체력과 속도 · 수는 같다', () => {
  for (const { n } of STAGE_STEPS) for (const [i, night] of ROAD.entries()) {
    const state = startNight({ seed: 3, firstNight: false, night, step: n, difficulty: n === 5 ? 'deep' : 'normal' });
    const first = startNight({ seed: 3, firstNight: false, night: ROAD[0], step: n, difficulty: n === 5 ? 'deep' : 'normal' });
    for (const key of ['mothHp', 'enemyHp']) assert.ok(Math.abs(deepScale(state, key) / deepScale(first, key) - (1 + (ROAD_LATER[n - 1] - 1) * i)) < 1e-9, `${night} ${n} ${key}`);
    for (const key of ['bossHp', 'enemySpeed', 'mothRate']) assert.equal(deepScale(state, key), deepScale(first, key), `${night} ${n} ${key}`);
  }
});

test('길에 있는 마을은 막 보스와 몹의 작은 그림이 제 것이다(막 막대 · "보스 등장!" 알림에서 왕관이나 나방으로 떨어지지 않는다)', async () => {
  const { uiIconOr } = await import('../../src/ui/bag.js');
  const { icon } = await import('../../src/ui/icons.js');
  const { vnGate } = await import('../../src/ui/villageNames.js');
  const { SHORE_LOOKS } = await import('../../src/core/config.js');
  for (const night of ROAD) for (const { n } of NIGHTS[night].acts) {
    const kind = vnGate(night, n);
    assert.notEqual(uiIconOr(kind, 'crown'), icon('crown'), `${night} ${n}막 ${kind}`);
  }
  for (const look of Object.values(SHORE_LOOKS)) assert.notEqual(uiIconOr(look, 'moth'), icon('moth'), look);
});

test('등대 습격 칸의 이름은 그 마을에서 등대를 갉는 몹이다(알림은 "불가사리 떼"인데 칸은 "등대벌레"였다)', () => {
  for (const id of ROAD) {
    const state = startNight({ seed: 5, firstNight: false, night: id, step: 2 });
    state.raid = { stage: 'on', total: 6, round: 0 };
    assert.equal(raidQuest(state).title, MONSTER_NAMES[NIGHTS[id].looks?.gnawer || 'gnawer'], id);
  }
});
