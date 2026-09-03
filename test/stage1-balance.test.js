import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, createProfile, startRun, setMove, activateDash, stepGame,
  chooseRoute, chooseTactic, chooseUpgrade, RUN_CONDITIONS, CONVOY_TACTICS
} from '../src/game.js';

const preferred = ['vital', 'haste', 'orbit', 'trailguard', 'twin', 'pierce'];

function moveToward(state, target) {
  return setMove(state, target.x - state.player.x, target.y - state.player.y);
}

function scriptedRescuer(routeId, familyFirst = 'family-a', tacticId = 'compact', conditionId = 'crosswind', maxMs = 360000) {
  let state = startRun(createGame(createProfile(0), 0), 0, { guide: true, seed: 73129, conditionId });
  for (let elapsed = 0; elapsed < maxMs && !['gear', 'complete', 'gameover'].includes(state.phase); elapsed += 50) {
    if (state.phase === 'upgrade') {
      const id = preferred.find(choice => state.pendingChoices.includes(choice)) || state.pendingChoices[0];
      state = chooseUpgrade(state, id);
      continue;
    }
    if (state.phase === 'route') {
      state = chooseRoute(state, routeId);
      continue;
    }
    if (state.phase === 'tactic') {
      state = chooseTactic(state, tacticId);
      continue;
    }
    let target;
    if (state.act <= 2 && state.signals.length) {
      target = [...state.signals].sort((a, b) =>
        Math.hypot(a.x - state.player.x, a.y - state.player.y) -
        Math.hypot(b.x - state.player.x, b.y - state.player.y))[0];
    } else if (state.act <= 2 && state.carried) {
      target = { x: 0.5, y: 0.52 };
    } else if (state.act === 3) {
      const preferredSite = !state.familyFirst ? state.rescueSites.find(item => item.id === familyFirst && !item.complete) : null;
      const site = preferredSite || state.rescueSites.find(item => !item.complete);
      target = site || { x: 0.5, y: 0.52 };
    } else if (state.act === 4 && !state.bossUnlocked) {
      target = state.rescueSites.find(site => !site.complete) || { x: 0.5, y: 0.52 };
    } else {
      const boss = state.enemies.find(enemy => enemy.type === 'boss');
      const angle = elapsed / 1500;
      target = boss ? { x: 0.5 + Math.cos(angle) * 0.3, y: 0.55 + Math.sin(angle) * 0.28 } : { x: 0.5, y: 0.52 };
      if (boss && ['windup', 'rakewindup'].includes(boss.mode) && !state.dashCooldownMs) {
        // 경고선을 읽는 플레이어처럼 잠긴 공격 방향의 직각으로 질주한다.
        state = activateDash(setMove(state, -boss.targetY, boss.targetX));
      }
    }
    const fire = state.hazards.find(item => item.age >= item.warnMs && Math.hypot(item.x - state.player.x, item.y - state.player.y) < item.radius + .045);
    if (fire) {
      target = { x: state.player.x + (state.player.x - fire.x) * 3, y: state.player.y + (state.player.y - fire.y) * 3 };
      if (!state.dashCooldownMs) state = activateDash(moveToward(state, target));
    }
    const threat = state.enemies.find(enemy => ['cutter', 'spitter', 'boss'].includes(enemy.type));
    if (threat && !state.dashCooldownMs && Math.hypot(threat.x - state.player.x, threat.y - state.player.y) < 0.22) state = activateDash(state);
    state = stepGame(moveToward(state, target), 50);
  }
  return state;
}

test('3가지 밤×2개 경로×2개 구조 우선순위×3개 호송 방식의 36조합이 모두 완료 가능하다', () => {
  const results = RUN_CONDITIONS.flatMap(condition => ['safe', 'bold'].flatMap(route =>
    ['family-a', 'family-b'].flatMap(family => CONVOY_TACTICS.map(tactic =>
      ({ state: scriptedRescuer(route, family, tactic.id, condition.id), key: `${condition.id}/${route}/${family}/${tactic.id}` })))));
  assert.equal(results.length, 36);
  for (const { state: result, key } of results) {
    const failure = [...result.events].reverse().find(event => event.type === 'run_failed');
    assert.notEqual(result.phase, 'gameover', `${key}: ${failure?.source || 'unknown'} at ${result.runMs}`);
    assert.ok(['gear', 'complete'].includes(result.phase), `${key}: ${result.phase}`);
    assert.equal(result.bossDefeated, true, key);
    assert.ok(result.profile.rescued.includes('누리'), key);
    // 직선 최단 경로를 아는 자동 플레이는 사람보다 훨씬 빠르므로 70초 미만의 즉시 소모만 차단한다.
    assert.ok(result.runMs > 70000, `${key}: scripted run was only ${result.runMs}ms`);
    assert.ok(result.runMs < 360000, key);
  }
  const states = results.map(item => item.state);
  assert.deepEqual(new Set(states.map(result => result.conditionId)), new Set(RUN_CONDITIONS.map(item => item.id)));
  assert.deepEqual(new Set(states.map(result => result.tacticId)), new Set(CONVOY_TACTICS.map(item => item.id)));
  assert.deepEqual(new Set(states.map(result => result.routeChoice)), new Set(['safe', 'bold']));
  assert.deepEqual(new Set(states.map(result => result.familyFirst)), new Set(['family-a', 'family-b']));
});

test('무입력은 실패하며 경로·가족·보스를 자동으로 건너뛰지 못한다', () => {
  let state = startRun(createGame(createProfile(0), 0), 0, { guide: false });
  for (let elapsed = 0; elapsed < 360000 && state.phase === 'playing'; elapsed += 50) state = stepGame(state, 50);
  assert.equal(state.phase, 'gameover');
  assert.equal(state.act, 1);
  assert.equal(state.routeChoice, null);
  assert.equal(state.bossSpawned, false);
});
