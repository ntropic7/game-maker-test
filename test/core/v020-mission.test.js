// v0.20 구조 목표(새벽 조건)와 판 랭크. 설계: docs/design/afterlight-v020-mission.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { run, night, clearWorld } from './helpers.js';
import { startNight, hudSnapshot, runSummary } from '../../src/core/sim.js';
import { spawnBoss } from '../../src/core/boss.js';
import { MISSION, RANK } from '../../src/core/config.js';
import { missionGoal, computeRank } from '../../src/core/mission.js';

function bossDownWithNuri(state) {
  clearWorld(state);
  spawnBoss(state);
  state.boss.state = 'walk';
  state.boss.hp = 0;
  run(state, 0.1);
  assert.equal(state.line[0].named, 'nuri');
}

function walkToLighthouse(state, seconds = 6) {
  state.player.x = state.lighthouse.x;
  state.player.y = state.lighthouse.y + 30;
  return run(state, seconds);
}

test('구조 목표: 첫 판 30명, 그 뒤 50명. HUD mission에 맡긴 수·목표·남은 수가 실린다', () => {
  assert.equal(missionGoal(startNight({ seed: 1, firstNight: true })), MISSION.firstNightGoal);
  const state = night();
  assert.equal(missionGoal(state), MISSION.goal);
  state.stats.banked = 12;
  assert.deepEqual(hudSnapshot(state).mission, { rescued: 12, goal: MISSION.goal, done: false, waiting: false, need: MISSION.goal - 12 });
});

test('누리를 데려와도 구조 목표가 모자라면 새벽이 미뤄지고(dawnBlocked) 밤이 이어진다 → 목표를 채우는 맡기기에서 새벽', () => {
  const state = night();
  bossDownWithNuri(state);
  state.stats.banked = 10;
  const events = walkToLighthouse(state);
  const blocked = events.find(e => e.type === 'dawnBlocked');
  assert.ok(blocked, 'dawnBlocked');
  // 누리와 함께 줄에 선 주민(보스 우리에서 풀려난 주민 포함)까지 더한 뒤 남은 수
  assert.equal(blocked.need, MISSION.goal - state.stats.banked, '맡긴 뒤 남은 수');
  assert.ok(state.stats.banked > 10 && state.stats.banked < MISSION.goal);
  assert.equal(state.phase, 'playing');
  assert.ok(state.dawnBlocked && hudSnapshot(state).mission.waiting);
  // 기다리는 동안에도 주민 무리가 다시 나오고(10초) 나방이 온다
  state.director.refills = [];
  state.director.mothCarry = 0;
  run(state, MISSION.blockedRefill + 2);
  assert.ok(state.lost.length > 0, '주민 무리가 다시 나온다');
  assert.ok(state.enemies.some(e => e.kind === 'moth'), '나방이 온다');
  // 모자란 만큼 줄에 세워 맡기면 새벽
  state.enemies.length = 0;
  state.stats.banked = MISSION.goal - 2;
  state.line.push({ id: 9901, x: state.player.x, y: state.player.y + 18, variant: 0, named: null, status: 'line', fireCd: 1, joining: false });
  state.line.push({ id: 9902, x: state.player.x, y: state.player.y + 36, variant: 1, named: null, status: 'line', fireCd: 1, joining: false });
  state.player.x = state.lighthouse.x + 300;
  run(state, 0.2);
  const after = walkToLighthouse(state);
  assert.ok(after.some(e => e.type === 'missionDone'), '목표 달성 알림');
  assert.ok(after.some(e => e.type === 'dawn'), '새벽');
  assert.equal(state.result, 'dawn');
  assert.equal(runSummary(state).dawnBlockedAt !== null, true);
});

test('목표를 이미 채웠으면 누리를 데려오는 맡기기에서 바로 새벽(예전과 같음)', () => {
  const state = night();
  bossDownWithNuri(state);
  state.stats.banked = MISSION.goal;
  const events = walkToLighthouse(state);
  assert.ok(!events.some(e => e.type === 'dawnBlocked'));
  assert.equal(state.result, 'dawn');
});

test('랭크: 항목 6개(합 100점) → 등급. 새벽을 못 맞으면 B가 상한, 등대가 꺼지면 등대 0점', () => {
  const state = night();
  state.stats.banked = RANK.rescueFull;
  // v0.21(Core-R): 10분 판 랭크 수치(금빛 1번 2.5점·레벨 14부터)에 맞춰 "흠 없는 판"을 만든다(옛 금빛 3번·레벨 15)
  state.stats.golds = Math.ceil(15 / RANK.goldEach);
  state.stats.heartsLost = 0;
  state.level = RANK.levelFrom + 10;
  state.stats.evolutions = [{ id: 'orbit' }, { id: 'meteor' }];
  state.result = 'dawn';
  const perfect = computeRank(state);
  assert.deepEqual(perfect.parts.map(p => p.id), ['rescue', 'dawn', 'gold', 'beacon', 'safe', 'growth']);
  assert.equal(perfect.parts.reduce((sum, p) => sum + p.max, 0), 100);
  assert.equal(perfect.grade, 'S');
  state.result = 'fallen';
  assert.equal(computeRank(state).grade, 'B', '새벽 못 맞음 → 최대 B');
  state.stats.deathCause = 'lighthouse';
  assert.equal(computeRank(state).parts.find(p => p.id === 'beacon').score, 0);
  const empty = computeRank(night());
  assert.equal(empty.grade, 'D');
});
