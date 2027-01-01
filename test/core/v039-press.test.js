// v0.39 난이도. 오너 테스트 #15 "내가아이템강화등 하나도 안했는데 2스테이지 2단계를 그냥 아무위기없이 클리어하는건 아닌듯".
// 까닭은 셋이었다: 센 적이 잡는 족족 다시 채워져 무기를 키워도 등대가 덜 깎이지 않았고, 사람 셋이면 하트가 찼고, 강화 한 칸이 약했다.
// 몇 판에 몇 번 지는지는 봇으로 잰다(docs/qa/afterlight-v039-balance.md). 여기서는 그 셋이 되돌아가지 않게 지킨다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, chooseCard, drainEvents, startNight, stepNight } from '../../src/core/sim.js';
import { META, STAGE_STEPS } from '../../src/core/config.js';
import { VOYAGE, VOYAGE_FOES, VOYAGE_PRESS } from '../../src/core/voyageTable.js';
import { voySpawn } from '../../src/core/voyage.js';
import { voyThreat } from '../../src/core/voyageRoute.js';
import { healFor, healMinAt, healMinOf } from '../../src/core/difficulty.js';
import { emberOpenIds } from '../../src/core/embers.js';
import { GROWTH_COPY } from '../../src/core/growthCopy.js';
import { uiStepHeal } from '../../src/ui/meta.js';

const { home } = VOYAGE;
const sea = ({ seed = 42, step = 1, character = null, ...rest } = {}) => startNight({ seed, night: 'shore', step, difficulty: step === 5 ? 'deep' : 'normal', firstNight: false, experiment: character, embers: { open: emberOpenIds(4) }, draft: {}, ...rest });
const strong = foe => !foe.boss && VOYAGE_FOES[foe.voy]?.cost > 0; // 작은 물고기(fry)와 떼의 벌레는 세지 않는다

// 첫 바다 50초 동안 나온 센 적의 세기를 모두 더한다. kill = 나오는 족족 잡는다
function called(seed, kill) {
  const state = sea({ seed, step: 2 });
  const seen = new Map();
  for (let i = 0; i < 50 / STEP && state.phase !== 'ended'; i++) {
    state.player.hearts = state.player.maxHearts;
    state.lighthouse.hp = state.lighthouse.maxHp;
    state.player.fireCd = 1e8;
    if (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id);
    stepNight(state, STEP, { x: 0, y: 0 });
    drainEvents(state);
    for (const foe of state.enemies) if (strong(foe) && !seen.has(foe.id)) { seen.set(foe.id, VOYAGE_FOES[foe.voy].cost); if (kill) foe.hp = 0; }
    if (kill) state.enemies = state.enemies.filter(foe => !strong(foe));
  }
  return [...seen.values()].reduce((sum, cost) => sum + cost, 0);
}

test('센 적은 정해진 빠르기로 온다: 나오는 족족 잡아도 그만큼 더 몰려오지 않아서, 무기가 세면 바다가 한가해진다', () => {
  for (const seed of [3, 11]) {
    const slow = called(seed, false);
    const fast = called(seed, true);
    assert.ok(slow > 4, `가만두어도 온다(${slow})`);
    const limit = (50 / VOYAGE_PRESS.rest[0]) * 1.5;
    assert.ok(fast <= limit, `모두 잡으면 ${fast.toFixed(1)}, 정해진 빠르기 ${limit.toFixed(1)}`);
  }
  // 못 잡으면 쌓이지만 끝없이 쌓이지는 않는다
  const state = sea({ step: 2 });
  for (let i = 0; i < 40 / STEP; i++) { state.player.hearts = state.player.maxHearts; state.lighthouse.hp = state.lighthouse.maxHp; state.player.fireCd = 1e8; if (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id); stepNight(state, STEP, { x: 0, y: 0 }); drainEvents(state); }
  assert.ok(voyThreat(state) < 9);
});

test('하트는 사람을 많이 태워 와야 찬다: 바다는 7명부터 시작해 단계마다 늘고, 5단계는 차지 않는다', () => {
  assert.deepEqual(STAGE_STEPS.map(s => healMinAt('orchard', s.n)), STAGE_STEPS.map(s => s.healMin));
  assert.deepEqual(STAGE_STEPS.map(s => healMinAt('shore', s.n)), [...VOYAGE.healMin]);
  for (const { n } of STAGE_STEPS) {
    const state = sea({ step: n });
    const need = healMinOf(state);
    assert.equal(need, VOYAGE.healMin[n - 1]);
    if (!need) { assert.equal(healFor(state, 20), 0); continue; }
    assert.equal(healFor(state, need - 1), 0, `${n}단계 ${need - 1}명`);
    assert.equal(healFor(state, need), 1, `${n}단계 ${need}명`);
    assert.ok(healFor(state, need + 4) > 1, '더 태우면 더 찬다');
  }
  // 몇 명이 필요한지는 마을과 단계에 맞게 말한다
  assert.equal(uiStepHeal(1, 'orchard'), '');
  assert.equal(uiStepHeal(1, 'shore'), `주민 ${VOYAGE.healMin[0]}명부터 하트 회복`);
  assert.equal(uiStepHeal(2, 'orchard'), `주민 ${STAGE_STEPS[1].healMin}명부터 하트 회복`);
  assert.equal(uiStepHeal(5, 'shore'), '');
});

test('강화 한 칸이 보인다: 상점에 적힌 숫자가 판의 숫자와 같고, 「공격력」은 등대 불빛에도 든다', () => {
  for (const item of META.train) {
    const text = GROWTH_COPY.train[item.id].line;
    const amount = item.mult ? Math.abs(Math.round(item.per * 100)) : item.per;
    if (item.id === 'revive' || GROWTH_COPY.train[item.id].levels) continue;
    assert.ok(text.includes(String(amount)), `${item.id}: ${text} · ${amount}`);
  }
  const burn = power => {
    const state = sea({ step: 1, meta: { char: 'pio', train: { power } } });
    Object.assign(state.voyage.route, { phase: 'calm', until: 1e9, then: null });
    state.draft.start = false;
    state.t = 100;
    state.player.fireCd = 1e9;
    Object.assign(state.player, { x: home.x, y: home.y + 150, vx: 0, vy: 0 });
    Object.assign(state.voyage.beam, { on: 1, a: Math.PI / 2 });
    const foe = voySpawn(state, 'crab', home.x, home.y + 170, { fireAt: 1e9, hp: 1e6, maxHp: 1e6, side: 1 });
    for (let i = 0; i < 1.5 / STEP; i++) { state.player.hearts = state.player.maxHearts; state.player.fireCd = 1e9; foe.x = home.x; foe.y = home.y + 170; stepNight(state, STEP, { x: 0, y: 0 }); }
    return 1e6 - foe.hp;
  };
  const base = burn(0);
  const grown = burn(5);
  assert.ok(base > 0, '불빛에 닿은 적은 탄다');
  assert.ok(Math.abs(grown / base - (1 + 5 * META.train.find(item => item.id === 'power').per)) < 0.06, `${(grown / base).toFixed(2)}배`);
});
