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
  while (state.phase !== 'ended' && guard++ < 60 * 1000) { // v0.21: 10분 판(+ 새벽이 막혀 길어지는 판)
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

// v0.21(Core-R): 판은 10분 3막(보스 9:00)이고 첫 판도 1분 뒤로는 보통 판이다(설계 §3.5). 성장 체계 없는 판(모든 무기 열림·훈련 없음)에서
// 좋은 봇 새벽 35~55%가 대리 목표다(scripts/balance.mjs --suite=v021, 20시드). 여기서는 적은 시드로 "끝까지 갈 수 있다 · 막을 넘는다 · 판 길이"만 본다.
// (v0.19: 첫 판 85% 이상·이후 밤 약 70%·판 5~7분)
// v0.21 3차(Core-W): QA 밸런스(빛탄 피해 10 → 7) 뒤 성장 없는 피오 새벽은 약 5~20%다(meta-sim --stages=none 20시드: QA 값 4.5발×7 20%,
// 3차 5발×6.3 5% · ×6.5 20% · ×6.6 15%). 그래서 "8판 가운데 새벽 2판"은 시드 운이 됐다(같은 8판이 QA 값 3판, 5발×6.3~7.0 0~1판).
// 새벽 비율은 meta-sim이 20시드로 재고, 여기서는 새벽이 없으면 절반 이상이 3막(7:20)까지 가는지로 "끝까지 갈 수 있다"를 본다.
// 새벽 사건 자체가 오는지는 v019-robust(죽지 않는 판은 끝까지 간다)가 본다.
// v0.22 QA 2차(docs/qa/afterlight-v022-balance.md): 머금기·껍데기를 합친 뒤 성장 없이 새벽 5/8 → 밸런스(체력 곡선 ×1.25, 보스 체력, 기본 피해 0.76) 뒤 2/8.
// 막은 보스가 쓰러져야 넘어가서(설계 §3.1) 보스전이 길면 뒤 장면이 함께 밀린다. 성장 없는 판의 새벽은 보스전이 길어 12~13분까지 간다
// (좋은 봇 성장 0 새벽 판 중앙 약 10:40). 그래서 새벽 판 길이 상한을 12분 → 13분으로 넓혔다.
test('균형 봇: 첫 판·이후 판 모두 대개 2막을 넘고, 새벽이 오거나 절반 이상이 3막까지 가며, 새벽 판 길이는 약 9~13분이다', () => {
  // v0.27: 이후 판을 4판 → 8판으로. 4판은 씨앗 운이 컸다(같은 8판: v0.26 3막 5판 · 새벽 1판, v0.27 3막 4판 · 새벽 1판인데
  // 앞의 넷만 보면 3판과 1판이라 똑같은 난이도가 통과와 실패로 갈렸다)
  const seeds = [11, 22, 33, 44];
  const later = [...seeds, 55, 66, 77, 88];
  const runs = [...seeds.map(seed => playNight('balanced', seed, true)), ...later.map(seed => playNight('balanced', seed, false))];
  const wins = runs.filter(r => r.result === 'dawn');
  const deep = runs.filter(r => r.act >= 3);
  assert.ok(wins.length >= 1 || deep.length >= runs.length / 2, `새벽 ${wins.length}/${runs.length} · 3막 ${deep.length}/${runs.length}`);
  // QA 3차 제안: 성장 없는 판은 새벽이 드물어야 한다(설계 §3.6 성장 0 ≤ 15%). 절반을 넘게 새벽이면 너무 쉬워진 것
  assert.ok(wins.length <= runs.length / 2, `성장 없이 새벽 ${wins.length}/${runs.length}: 너무 쉽다`);
  assert.ok(runs.filter(r => r.act >= 2).length >= runs.length - 1, `2막 도달 ${runs.map(r => r.act)}`);
  for (const r of wins) assert.ok(r.time >= 540 && r.time <= 780, `판 길이 ${r.time}초`);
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
  // v0.22: 장수풍뎅이는 3막 시작 + 1:40. 막이 명목대로 넘어온 판(3막 7:20)으로 둔다
  state.act = 3;
  state.director.actStarts[2] = 220;
  state.director.actStarts[3] = 440;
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
  assert.ok(lines.changes.includes('합류'));
  assert.equal(lines.hook, '과수원 서쪽에 아직 누군가 남아 있습니다');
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
