// v0.27 스테이지 단계(config STAGE_STEPS, core/stepRules.js · difficulty.js, save.js). 오너 테스트 #7
// "같은 스테이지를 클리어하고 난 뒤 또 하게 되면 어떻게 달라지는 지점이 있어야 할까 … 스테이지별 어떤 단계를 만들어서 조절해야 하나"
// → 단계마다 판의 규칙이 하나씩 다르고, 깨면 다음 단계와 새 불씨 능력이 열린다. 규칙과 저장만 본다(그림은 render/stepFx.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, stepNight, drainEvents, chooseCard, claimChest, runSummary, STEP } from '../../src/core/sim.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { mothRate, armActBoss } from '../../src/core/director.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { deepScale, rescueGoalFor, stepInfo } from '../../src/core/difficulty.js';
import { windNow } from '../../src/core/stepRules.js';
import { emberOpenIds } from '../../src/core/embers.js';
import { shardsFor } from '../../src/core/meta.js';
import { STAGE_STEPS, STEP_WIND, STEP_STAR, STEP_DIM, DIFFICULTY, MISSION, ENEMIES } from '../../src/core/config.js';
import { defaultProfile, normalizeProfile, applyRun, stepOpen, stepCleared, emberOptions, planRun } from '../../src/save.js';
import { quietNight, placePlayer, FROZEN } from './helpers12.js';

const OPEN = { x: 700, y: 1000 };
const HP = 1e6;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

function quiet(stepN, options = {}) {
  const state = quietNight({ seed: 5, step: stepN, difficulty: stepN === 5 ? 'deep' : 'normal', ...options });
  state.player.fireCd = 1e9;
  placePlayer(state, OPEN.x, OPEN.y);
  drainEvents(state);
  return state;
}
function step(state, seconds, input = { x: 0, y: 0 }, stop = null) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    state.player.fireCd = 1e9;
    stepNight(state, STEP, typeof input === 'function' ? input(state) : input);
    const fresh = drainEvents(state);
    events.push(...fresh);
    if (stop && stop(state, fresh)) break;
  }
  return events;
}
const has = type => (state, events) => events.some(e => e.type === type);
const dummy = (state, x, y, extra = {}) => spawnEnemy(state, 'moth', x, y, { ...FROZEN, hp: HP, maxHp: HP, ...extra });

test('단계 다섯: 1단계는 규칙이 없고 2~5단계는 규칙이 하나씩. 적 체력 · 보스 체력 · 구조 목표가 단계마다 오른다', () => {
  assert.deepEqual(STAGE_STEPS.map(s => s.n), [1, 2, 3, 4, 5]);
  assert.equal(STAGE_STEPS[0].rule, '');
  for (const s of STAGE_STEPS.slice(1)) assert.ok(s.rule.length > 5 && s.rule.length <= 28, s.rule);
  const states = [1, 2, 3, 4, 5].map(n => quiet(n));
  const row = f => states.map(f);
  for (const key of ['mothHp', 'bossHp']) {
    const list = row(s => deepScale(s, key));
    assert.equal(list[0], 1);
    for (let i = 1; i < 4; i++) assert.ok(list[i] > list[i - 1], `${key} ${list}`);
    assert.equal(list[4], DIFFICULTY.deep[key]);
  }
  const goals = row(s => rescueGoalFor(s));
  assert.equal(goals[0], MISSION.goal);
  for (let i = 1; i < 5; i++) assert.ok(goals[i] >= goals[i - 1], `목표 ${goals}`);
  assert.ok(near(spawnMidboss(quiet(3)).maxHp, ENEMIES.kingBurr.hp * STAGE_STEPS[2].scale.bossHp));
});

test('첫 판은 언제나 1단계. 고요한 밤에는 돌풍 · 별똥별 · 저절로 꺼지는 등대가 없다', () => {
  assert.equal(startNight({ seed: 1, firstNight: true, step: 4 }).step, 1);
  const state = quiet(1);
  state.player.inv = 1e9;
  const events = step(state, 60);
  assert.equal(events.filter(e => /^(wind|star)/.test(e.type)).length, 0);
  assert.equal(state.lighthouse.hp, state.lighthouse.maxHp);
});

test('2단계 바람: 예고가 먼저 오고, 부는 동안 나와 나방이 함께 밀린다. 나방이 더 밀리고 보스는 버틴다', () => {
  const state = quiet(2);
  state.player.inv = 1e9;
  const warn = step(state, STEP_WIND.first + 2, { x: 0, y: 0 }, has('windWarn'));
  const w = warn.find(e => e.type === 'windWarn');
  assert.ok(w, '예고');
  assert.ok(near(Math.hypot(w.dx, w.dy), 1, 1e-9));
  assert.equal(windNow(state).warn, true);
  const at = { x: state.player.x, y: state.player.y };
  step(state, STEP_WIND.warn - 0.1);
  assert.ok(Math.hypot(state.player.x - at.x, state.player.y - at.y) < 1, '예고 동안에는 안 밀린다');
  step(state, 1, { x: 0, y: 0 }, has('windStart'));
  const from = { x: state.player.x, y: state.player.y };
  const moth = dummy(state, OPEN.x - 60, OPEN.y - 60);
  const boss = spawnMidboss(state);
  boss.state = 'walk';
  boss.speed = 0;
  boss.timer = 99;
  const b0 = { x: boss.x, y: boss.y };
  const m0 = { x: moth.x, y: moth.y };
  step(state, 3);
  const push = (o, o0) => (o.x - o0.x) * w.dx + (o.y - o0.y) * w.dy;
  const me = push(state.player, from);
  const it = push(moth, m0);
  assert.ok(me > STEP_WIND.player * 1.5, `나 ${me.toFixed(0)}`);
  assert.ok(it > me * 1.5, `나방 ${it.toFixed(0)}`);
  assert.ok(Math.abs(push(boss, b0)) < 12, '보스는 버틴다');
  assert.ok(step(state, 6).some(e => e.type === 'windEnd'));
  assert.equal(windNow(state), null);
});

test('2단계 바람: 맞서 걸으면 이겨 낼 수 있다(걷는 속도가 더 빠르다)', () => {
  const state = quiet(2);
  state.player.inv = 1e9;
  step(state, STEP_WIND.first + 4, { x: 0, y: 0 }, has('windStart'));
  const w = windNow(state);
  const from = { x: state.player.x, y: state.player.y };
  step(state, 2, { x: -w.dx, y: -w.dy });
  assert.ok((state.player.x - from.x) * w.dx + (state.player.y - from.y) * w.dy < -100);
});

test('3단계 별똥별: 빨간 원 예고 뒤에 떨어지고, 원 안의 적이 크게 다치며 빛 방울이 남는다. 비키면 나는 안 맞는다', () => {
  const state = quiet(3);
  const fall = step(state, STEP_STAR.first + 3, { x: 0, y: 0 }, has('starFall')).filter(e => e.type === 'starFall');
  assert.equal(fall.length, STEP_STAR.count[0]);
  assert.ok(Math.hypot(fall[0].x - state.player.x, fall[0].y - state.player.y) < 40, '하나는 나를 노린다');
  assert.ok(fall[0].dur >= 1.2, '피할 시간');
  const enemy = dummy(state, fall[1].x + 10, fall[1].y); // 나에게 닿지 않게 둘째 별 자리에
  const hearts = state.player.hearts;
  const motes = state.pickups.length;
  // 다른 별이 떨어질 쪽의 반대로 비켜 원 밖에서 선다
  const away = Math.atan2(OPEN.y - fall[1].y, OPEN.x - fall[1].x);
  const dodge = s => (Math.hypot(s.player.x - fall[0].x, s.player.y - fall[0].y) < STEP_STAR.r + 45 ? { x: Math.cos(away), y: Math.sin(away) } : { x: 0, y: 0 });
  const land = step(state, fall[0].dur + 0.3, dodge, has('starHit'));
  assert.ok(land.some(e => e.type === 'starHit'));
  step(state, 0.4, dodge);
  assert.equal(state.player.hearts, hearts, '비켰다');
  assert.ok(HP - enemy.hp > ENEMIES.moth.hp * 2, `적 피해 ${(HP - enemy.hp).toFixed(0)}`);
  assert.ok(state.pickups.length > motes);
});

test('3단계 별똥별: 가만히 서 있으면 맞는다', () => {
  const state = quiet(3);
  state.player.hearts = 5;
  step(state, STEP_STAR.first + 6, { x: 0, y: 0 }, has('starHit'));
  step(state, 0.1);
  assert.equal(state.player.hearts, 4);
});

test('4단계 꺼져 가는 밤: 등대 불빛이 저절로 줄고 바닥에서 멈춘다. 어두울수록 나방이 더 몰려온다', () => {
  const state = quiet(4);
  state.player.inv = 1e9;
  const from = state.lighthouse.hp;
  step(state, 20);
  assert.ok(near(from - state.lighthouse.hp, STEP_DIM.drain * 20, 0.05), `${from} → ${state.lighthouse.hp}`);
  const bright = mothRate(Object.assign(state, {}));
  state.lighthouse.hp = state.lighthouse.maxHp * STEP_DIM.floor + 0.2;
  const events = step(state, 6);
  assert.ok(near(state.lighthouse.hp, state.lighthouse.maxHp * STEP_DIM.floor, 1e-6), '저절로는 꺼지지 않는다');
  assert.notEqual(state.phase, 'ended');
  assert.ok(events.some(e => e.type === 'lighthouseLow'));
  assert.ok(mothRate(state) > bright * 1.15);
});

test('5단계 붉은 달: 막 보스가 나오자마자 분노한다. 옛 깊은 밤의 배율을 그대로 쓴다', () => {
  const state = quiet(5);
  state.player.inv = 1e9;
  assert.equal(stepInfo(state).id, 'moon');
  assert.equal(deepScale(state, 'enemyHp'), DIFFICULTY.deep.enemyHp);
  const mb = spawnMidboss(state);
  armActBoss(state, mb);
  state.lighthouse.hp = 1e6;
  const events = step(state, 4);
  assert.ok(events.some(e => e.type === 'bossEnrage'));
  assert.equal(state.actBoss.enraged, true);
});

// 실제 요약에 결과만 바꿔 넣는다
const dawn = (stepN, extra = {}) => ({ ...runSummary(startNight({ seed: 3, firstNight: false, event: null, step: stepN, difficulty: stepN === 5 ? 'deep' : 'normal' })), result: 'dawn', time: 600, level: 20, rescued: 95, banked: 95, kills: 900, ...extra });

test('저장: 단계를 깨면 다음 단계가 열리고 골라진다. 진 판 · 이미 깬 단계는 바뀌지 않는다', () => {
  let profile = { ...defaultProfile(), tutorialDone: true };
  assert.equal(stepOpen(profile), 1);
  let result = applyRun(profile, dawn(1, { result: 'heart' }));
  assert.equal(result.stepUp, null);
  assert.equal(stepOpen(result.profile), 1);
  for (let n = 1; n <= 5; n++) {
    result = applyRun(profile, dawn(n));
    profile = result.profile;
    assert.equal(stepCleared(profile), n);
    assert.equal(stepOpen(profile), Math.min(5, n + 1));
    assert.equal(profile.steps.orchard.sel, Math.min(5, n + 1));
    assert.equal(result.stepUp.cleared, n);
    assert.equal(result.stepUp.opened, n < 5 ? n + 1 : null);
    // 새 불씨 능력: 1 · 2 · 3 · 4단계를 깰 때마다
    assert.equal(result.stepUp.embers.length > 0, n < 5, `${n}단계 새 능력 ${result.stepUp.embers}`);
  }
  assert.equal(applyRun(profile, dawn(2)).stepUp, null, '깬 단계를 또 깨도 그대로');
  assert.equal(emberOptions(profile).open.length, 16);
});

test('저장 잇기: 단계가 없던 옛 저장은 새벽을 맞은 적이 있으면 2단계가 열려 있고, 깊은 밤을 깼으면 모두 열려 있다', () => {
  const raw = extra => ({ version: 1, runs: 20, tutorialDone: true, ...extra });
  assert.equal(stepOpen(normalizeProfile(raw({}))), 1);
  const cleared = normalizeProfile(raw({ nights: { orchard: { runs: 16, clears: 7 } } }));
  assert.equal(stepCleared(cleared), 1);
  assert.equal(stepOpen(cleared), 2);
  assert.equal(cleared.steps.orchard.sel, 2, '새로 열린 단계가 골라져 있다');
  assert.equal(stepOpen(normalizeProfile(raw({ deep: { orchard: { runs: 3, clears: 1 } } }))), 5);
  const odd = normalizeProfile(raw({ steps: { orchard: { best: 2, sel: 9 } } }));
  assert.deepEqual(odd.steps.orchard, { best: 2, sel: 3 }, '열리지 않은 단계는 고를 수 없다');
  assert.equal(emberOptions({ ...defaultProfile(), tutorialDone: false }), null, '첫 판에는 능력이 없다');
  assert.ok(planRun(cleared));
});

test('봇으로 단계마다 90초: 같은 시드면 같은 판이고, 단계가 요약에 남는다', () => {
  for (const n of [2, 3, 4, 5]) {
    const play = () => {
      const state = startNight({ seed: 31, firstNight: false, event: null, step: n, difficulty: n === 5 ? 'deep' : 'normal', embers: { open: emberOpenIds(n - 1) } });
      const bot = createBot(STRATEGIES.balanced);
      for (let i = 0; i < 60 * 90 && state.phase !== 'ended'; i++) {
        state.player.inv = 1;
        if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
        else if (state.phase === 'chest') claimChest(state);
        stepNight(state, STEP, bot.input(state));
        drainEvents(state);
      }
      const summary = runSummary(state);
      assert.equal(summary.step, n);
      return JSON.stringify([summary.kills, Math.round(state.player.x * 1000), Math.round(state.lighthouse.hp * 1000), state.enemies.length]);
    };
    assert.equal(play(), play(), `${n}단계`);
  }
});

// 판 요약(runSummary)이 단계를 넘기지 않아 2~4단계를 깨도 엽전이 1단계와 같았다. 화면에 뜨는 것도 저장되는 것도 이 요약의 엽전이다
test('엽전: 단계가 오를수록 판 요약의 엽전이 더 많고, 밖에서 다시 센 값과 같다. 욕심쟁이 등불을 들면 1.5배', () => {
  const totals = STAGE_STEPS.map(info => {
    const state = quiet(info.n);
    Object.assign(state.stats, { banked: 100, kills: 3000 });
    const summary = runSummary(state);
    assert.deepEqual(summary.shards, shardsFor(summary), `${info.n}단계`);
    return summary.shards.total;
  });
  assert.ok(totals[0] > 100);
  STAGE_STEPS.forEach((info, i) => assert.equal(totals[i], Math.floor(totals[0] * info.shards), `${info.n}단계`));
  const greedy = quiet(2, { embers: { open: ['greed'] } });
  Object.assign(greedy.stats, { banked: 100, kills: 3000 });
  greedy.embers.powers.push('greed');
  const summary = runSummary(greedy);
  assert.equal(summary.shards.total, Math.floor(totals[1] * 1.5));
  assert.equal(summary.shards.parts.at(-1).id, 'greed');
  assert.deepEqual(summary.shards, shardsFor(summary));
});
