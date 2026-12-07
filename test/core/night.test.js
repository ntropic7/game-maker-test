// 한 판 전체: 결정성, 봇 완주·길이, 무입력 실패, 첫 판 안내 잠금 없음, 보스·누리·새벽, 저장.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, stepNight, drainEvents, chooseCard, claimChest, runSummary, STEP } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { spawnBoss } from '../../src/core/boss.js';
import { night, run, giveLine, clearWorld } from './helpers.js';
import { BOSS, TIMELINE, MISSION } from '../../src/core/config.js';
import { applyRun, defaultProfile, normalizeProfile, windowsLit, josa } from '../../src/save.js';

function playNight(strategy, seed, firstNight = false) {
  const state = startNight({ seed, firstNight });
  const bot = createBot(STRATEGIES[strategy]);
  let guard = 0;
  while (state.phase !== 'ended' && guard++ < 60 * 600) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    else if (state.phase === 'chest') claimChest(state); // v0.19 상자 창: 봇처럼 바로 받는다
    stepNight(state, STEP, bot.input(state));
    drainEvents(state);
  }
  return runSummary(state);
}

test('같은 시드·같은 입력이면 같은 판이 재현된다', () => {
  const a = playNight('balanced', 1234);
  const b = playNight('balanced', 1234);
  assert.deepEqual(a, b);
});

// 첫 판은 끝까지 가 보도록 너그럽고(균형 봇 85% 이상 목표), 이후 밤은 더 어렵다(균형 봇 약 70%, 소극 전략 50% 미만).
// v0.19 1탄: 보스가 4:30(첫 판)·5:00에 오고 보스전이 약 1~1.5분(QA 목표 60~90초)이라 판은 약 5~7분이다.
test('균형 봇은 첫 판을 거의 다 깨고, 이후 밤도 절반 이상 깨며, 판 길이는 약 5~7분이다', () => {
  const seeds = [11, 22, 33, 44, 55, 66];
  const first = seeds.map(seed => playNight('balanced', seed, true));
  const later = seeds.map(seed => playNight('balanced', seed, false));
  const firstWins = first.filter(r => r.result === 'dawn');
  const laterWins = later.filter(r => r.result === 'dawn');
  assert.ok(firstWins.length >= 5, `첫 판 승리 ${firstWins.length}/6`);
  assert.ok(laterWins.length >= 3, `이후 밤 승리 ${laterWins.length}/6`);
  for (const r of [...firstWins, ...laterWins]) assert.ok(r.time >= 270 && r.time <= 450, `판 길이 ${r.time}초`);
});

test('무입력은 새벽에 도달하지 못한다(자동 진행 없음)', () => {
  const state = startNight({ seed: 5, firstNight: false });
  let guard = 0;
  while (state.phase !== 'ended' && guard++ < 60 * 420) {
    if (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id);
    stepNight(state, STEP, { x: 0, y: 0 });
    drainEvents(state);
  }
  assert.notEqual(state.result, 'dawn');
});

test('첫 판 안내는 아무것도 안 해도 잠기지 않고 다음 단계로 넘어간다', () => {
  const state = startNight({ seed: 9, firstNight: true });
  const steps = [];
  run(state, 30, { x: 0, y: 0 }, e => { if (e.type === 'tutorial') steps.push(e.step); });
  assert.deepEqual(steps.slice(0, 4), ['moths', 'bori', 'second', 'toLighthouse']);
});

test('안내를 따르면 30초 안에 첫 처치·합류·폭발·카드가 나온다', () => {
  const state = startNight({ seed: 9, firstNight: true });
  const bot = createBot(STRATEGIES.balanced);
  let cardAt = null;
  while (state.t < 40 && state.phase !== 'ended') {
    if (state.phase === 'cards') {
      if (cardAt === null) cardAt = state.t;
      chooseCard(state, state.cards.offer[0].id);
    }
    stepNight(state, STEP, bot.input(state));
    drainEvents(state);
  }
  const s = runSummary(state);
  assert.ok(s.firstKillAt !== null && s.firstKillAt < 10, `첫 처치 ${s.firstKillAt}`);
  assert.ok(s.firstJoinAt !== null && s.firstJoinAt < 15, `첫 합류 ${s.firstJoinAt}`);
  assert.ok(s.firstBurstAt !== null && s.firstBurstAt < 30, `첫 폭발 ${s.firstBurstAt}`);
  assert.ok(cardAt !== null && cardAt < 30, `첫 카드 ${cardAt}`);
});

test('보스는 3:40에 나타나고, 돌등에 박으면 기절해 3배 피해를 받는다', () => {
  const state = night();
  clearWorld(state);
  state.t = TIMELINE.bossArrive - 0.1;
  state.director.bossWarned = true;
  run(state, 0.2);
  assert.ok(state.boss, '보스 등장');
  run(state, 4); // 입장
  const boss = state.boss;
  // 피오를 돌등 바로 뒤에 세워 돌진이 돌등에 막히게 한다.
  const stone = state.stones[2];
  boss.x = stone.x;
  boss.y = stone.y - 200;
  state.player.x = stone.x;
  state.player.y = stone.y + 60;
  boss.state = 'walk';
  boss.chargeTimer = 0;
  let stunned = false;
  run(state, BOSS.chargeTelegraph + 1, { x: 0, y: 0 }, e => { if (e.type === 'bossStun') stunned = true; });
  assert.ok(stunned, '돌등 충돌 기절');
  assert.equal(boss.state, 'stun');
  const before = boss.hp;
  state.shots.length = 0;
  state.shots.push({ x: boss.x, y: boss.y - 30, vx: 0, vy: 0, life: 1, damage: 10, from: 'pio', r: 5 });
  run(state, 0.05);
  assert.equal(Math.round(before - boss.hp), 10 * BOSS.stunMultiplier);
});

test('보스를 쓰러뜨리면 누리가 줄 맨 앞에 서고, 등대에 데려가면 새벽이 온다', () => {
  const state = night();
  clearWorld(state);
  spawnBoss(state);
  state.boss.state = 'walk';
  state.boss.hp = 0;
  const events = run(state, 0.1);
  assert.ok(events.some(e => e.type === 'bossDefeated'));
  assert.equal(state.line[0].named, 'nuri');
  state.stats.banked = MISSION.goal; // v0.20 새벽 조건: 구조 목표를 채운 뒤(못 채웠을 때는 v020-mission 테스트)
  state.player.x = state.lighthouse.x;
  state.player.y = state.lighthouse.y + 30;
  run(state, 6);
  assert.equal(state.phase, 'ended');
  assert.equal(state.result, 'dawn');
  const summary = runSummary(state);
  assert.ok(summary.named.includes('nuri'));
});

test('판 결과는 마을 기억으로 남고 숫자 영구 강화나 자리 비움 수입은 없다', () => {
  const profile = defaultProfile();
  const summary = { result: 'dawn', time: 280, banked: 30, maxLine: 9, maxBurstKills: 45, named: ['bori', 'dodam', 'nuri'] };
  const { profile: next, lines } = applyRun(profile, summary);
  assert.equal(next.totalRescued, 30);
  assert.equal(next.clears, 1);
  assert.equal(next.records.fastestDawn, 280);
  assert.ok(next.met.dodam && next.met.nuri && !next.met.rang);
  assert.ok(lines.changes.includes('마을에 왔어요'));
  assert.match(lines.hook, /북소리/);
  assert.equal(windowsLit(30), 12);
  assert.ok(!('materials' in next) && !('lastSeenAt' in next), '재화·자리 비움 시각 없음');
  assert.deepEqual(normalizeProfile({ version: 99 }), defaultProfile());
  assert.equal(josa('누리', '이', '가'), '가');
  assert.equal(josa('도담', '이', '가'), '이');
});

test('줄이 길수록 꼬리물이가 더 많이 노린다', () => {
  const counts = [];
  for (const n of [2, 10]) {
    const state = night({ seed: 77 });
    clearWorld(state);
    state.director.nextBiterAt = 0;
    state.line.length = 0;
    giveLine(state, n);
    state.cards.owned.knot = 1; // 한 명씩만 떨어져 줄 길이가 크게 줄지 않게
    state.t = 60;
    let spawned = 0;
    run(state, 40, { x: 0, y: 0 }, e => { if (e.type === 'enemySpawned' && e.kind === 'biter') spawned++; });
    counts.push(spawned);
  }
  assert.ok(counts[1] > counts[0], `2명 ${counts[0]} / 10명 ${counts[1]}`);
});
