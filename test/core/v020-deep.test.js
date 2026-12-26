// v0.20 깊은 밤(어려움, Core-N): 판 옵션 difficulty 'deep' → state.difficulty. 보통 적 체력 ×1.4(나방도 ×1.4)·속도 ×1.08(우두머리 포함),
// 나방 ×1.25, 빛갉이 무리 +1, 보스·중간 보스·해오라기 체력 ×1.3, 구조 목표 +10, 랭크 점수 ×1.1(100 상한). 첫 판(튜토리얼)은 언제나 보통.
// 캐릭터별 값(DIFFICULTY.deep.byChar): 도담은 빛갉이 추가 없음, 다올은 적·나방 체력이 조금 더 크다(v0.27 ×2.6. 옛 도담 나방 체력·적 속도 ×1 면제는 없앴다).
// 근거: docs/design/afterlight-roadmap-release.md §M2-3. 배율은 config DIFFICULTY, 도우미는 src/core/difficulty.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, hudSnapshot, runSummary, STEP } from '../../src/core/sim.js';
import { spawnEnemy, spawnElite, hpCurveScale } from '../../src/core/enemies.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { spawnBoss } from '../../src/core/boss.js';
import { spawnHeron } from '../../src/core/heron.js';
import { mothRate, bossArriveAt } from '../../src/core/director.js';
import { deepScale, isDeepNight, deepGnawerExtra, rescueGoalFor, rankScoreFor } from '../../src/core/difficulty.js';
import { DIFFICULTY, ENEMIES, ELITE, MIDBOSS, BOSS, HERON, TIMELINE, NIGHT_BEATS, MISSION, RANK } from '../../src/core/config.js';
import { run, night, clearWorld } from './helpers.js';
import { all } from './helpers12.js';
import { ferryNight } from './helpers13.js';

const DEEP = DIFFICULTY.deep;
const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

test('깊은 밤 옵션: createRun difficulty → state.difficulty · 첫 판은 언제나 보통 · 모르는 값은 보통 · HUD·요약 difficulty', () => {
  const deep = night({ difficulty: 'deep' });
  assert.equal(deep.difficulty, 'deep');
  assert.ok(isDeepNight(deep));
  assert.equal(hudSnapshot(deep).difficulty, 'deep');
  assert.equal(runSummary(deep).difficulty, 'deep');
  const normal = night();
  assert.equal(normal.difficulty, 'normal');
  assert.equal(hudSnapshot(normal).difficulty, 'normal');
  assert.equal(runSummary(normal).difficulty, 'normal');
  assert.equal(startNight({ seed: 1, firstNight: true, difficulty: 'deep' }).difficulty, 'normal', '첫 판(튜토리얼)은 언제나 보통');
  assert.equal(night({ difficulty: 'hard' }).difficulty, 'normal');
  assert.equal(night({ difficulty: 'deep', night: 'ferry', slot80: 'neoul' }).difficulty, 'deep', '나루 깊은 밤');
  assert.equal(night({ difficulty: 'deep', experiment: 'weaver' }).difficulty, 'deep', '다올 깊은 밤');
  assert.deepEqual(DIFFICULTY.ids, ['normal', 'deep']);
});

const DEEP_KEYS = ['enemyHp', 'mothHp', 'enemySpeed', 'mothRate', 'bossHp'];

// v0.21(Core-R): 10분 판이라 구조 목표가 90으로 늘어 깊은 밤 더하기도 +10 → +15(설계 §3.4)
test('깊은 밤(5단계) 배율 표(v0.32): 체력 ×2.9 · 나방 체력 ×2.9 · 속도 ×1.14 · 나방 ×1.25 · 빛갉이 +1 · 보스 ×2.8 · 목표 +15 · 랭크 ×1.1 (보통 판은 모두 1·0) · 도담은 빛갉이 +0 · 다올은 체력 ×3.1', () => {
  const { byChar, ...base } = DEEP;
  // v0.22 QA 2차: 체력 곡선 ×1.25가 깊은 밤에도 곱해져 2.2 → 2.0, 다올 2.8 → 2.2. v0.27: 다 키우면 5단계가 4단계보다 쉬워서 2.0 → 2.4, 다올 2.6
  // v0.32: 1~5단계를 모두 다시 맞췄다(docs/qa/afterlight-v032-balance.md). 나방 수는 줄였다: 많으면 경험치가 늘어 오히려 쉽다
  assert.deepEqual(base, { name: '깊은 밤', enemyHp: 2.9, mothHp: 2.9, enemySpeed: 1.14, mothRate: 1.25, gnawerExtra: 1, bossHp: 2.8, goalAdd: 15 });
  // v0.20 PM: 도담은 깊은 밤에도 빛갉이를 더 보내지 않는다(나루 깊은 밤 도담 33% → 목표 안)
  // v0.21 QA 3차: 3차 도담은 면제 그대로 끝+깊은 밤 100%라 나방 체력·속도 면제를 없앴다. 다올은 2.2에서 90%라 체력 ×2.8
  assert.deepEqual(JSON.parse(JSON.stringify(byChar)), { dodam: { gnawerExtra: 0 }, daol: { enemyHp: 3.1, mothHp: 3.1 } });
  assert.equal(RANK.deepBonus, 1.1);
  for (const experiment of [null, 'weaver', 'builder']) {
    const normal = night({ experiment });
    for (const key of DEEP_KEYS) assert.equal(deepScale(normal, key), 1, `${experiment} ${key}`);
    assert.equal(deepGnawerExtra(normal), 0);
    const deep = night({ difficulty: 'deep', experiment });
    const own = experiment === 'builder' ? byChar.dodam : experiment === 'weaver' ? byChar.daol : {};
    for (const key of DEEP_KEYS) assert.equal(deepScale(deep, key), own[key] ?? DEEP[key], `${experiment} ${key}`);
    assert.equal(deepGnawerExtra(deep), own.gnawerExtra ?? 1);
  }
});

test('깊은 밤 적: 보통 적 체력 ×1.4·걷는 속도 ×1.08(종류마다, 나방 90초 성장 포함) · 우두머리도 같은 배율 · 직접 정한 체력은 그대로', () => {
  const normal = night();
  const deep = night({ difficulty: 'deep' });
  clearWorld(normal);
  clearWorld(deep);
  for (const kind of ['moth', 'biter', 'lump', 'gnawer', 'burr', 'apple', 'worm', 'owl']) {
    const a = spawnEnemy(normal, kind, 300, 300);
    const b = spawnEnemy(deep, kind, 300, 300);
    assert.equal(a.maxHp, ENEMIES[kind].hp, `${kind} 보통 체력`);
    const hpScale = kind === 'moth' ? DEEP.mothHp : DEEP.enemyHp;
    assert.ok(close(b.maxHp, ENEMIES[kind].hp * hpScale) && b.hp === b.maxHp, `${kind} 깊은 밤 체력 ${b.maxHp}`);
    assert.ok(close(b.speed, ENEMIES[kind].speed * DEEP.enemySpeed), `${kind} 속도 ${b.speed}`);
  }
  deep.t = 185; // 나방 90초마다 성장(v0.21 +6)도 함께 곱한다(10 + 2×6 = 22). v0.21 진행표 체력 곡선(hpCurveScale)도 곱한다
  assert.ok(close(spawnEnemy(deep, 'moth', 300, 300).maxHp, (ENEMIES.moth.hp + 2 * ENEMIES.moth.hpGrowthPer90s) * DEEP.mothHp * hpCurveScale(deep, 'moth')));
  // 도담 깊은 밤(QA 3차): 나방 체력·적 속도 면제가 없어져 기본 배율 그대로. 다올은 적·나방 체력 ×byChar.daol(2.8), 속도는 기본
  const dodam = night({ difficulty: 'deep', experiment: 'builder' });
  clearWorld(dodam);
  const moth = spawnEnemy(dodam, 'moth', 300, 300);
  const biter = spawnEnemy(dodam, 'biter', 300, 300);
  assert.ok(close(moth.maxHp, ENEMIES.moth.hp * DEEP.mothHp) && close(moth.speed, ENEMIES.moth.speed * DEEP.enemySpeed), `도담 나방 ${moth.maxHp}·${moth.speed}`);
  assert.ok(close(biter.maxHp, ENEMIES.biter.hp * DEEP.enemyHp) && close(biter.speed, ENEMIES.biter.speed * DEEP.enemySpeed));
  const daol = night({ difficulty: 'deep', experiment: 'weaver' });
  clearWorld(daol);
  const dMoth = spawnEnemy(daol, 'moth', 300, 300);
  const dBiter = spawnEnemy(daol, 'biter', 300, 300);
  assert.ok(close(dMoth.maxHp, ENEMIES.moth.hp * DEEP.byChar.daol.mothHp) && close(dBiter.maxHp, ENEMIES.biter.hp * DEEP.byChar.daol.enemyHp), `다올 ${dMoth.maxHp}·${dBiter.maxHp}`);
  assert.ok(close(dBiter.speed, ENEMIES.biter.speed * DEEP.enemySpeed));
  assert.equal(spawnEnemy(deep, 'biter', 300, 300, { hp: 80, maxHp: 80 }).maxHp, 80, '직접 정한 체력(가르치기 꼬리물이 등)은 그대로');
  const elite = spawnElite(deep, 'moth');
  assert.ok(close(elite.maxHp, ENEMIES.moth.hp * ELITE.hpMult.moth * DEEP.enemyHp * hpCurveScale(deep, 'moth')), `우두머리 ${elite.maxHp}`);
  assert.ok(close(elite.speed, ENEMIES.moth.speed * ELITE.speedMult * DEEP.enemySpeed));
  const eliteNormal = spawnElite(normal, 'moth');
  assert.equal(eliteNormal.maxHp, ENEMIES.moth.hp * ELITE.hpMult.moth);
});

test('깊은 밤 보스: 중간 보스 왕밤송이·장수풍뎅이·해오라기 체력 ×1.3', () => {
  const deep = night({ difficulty: 'deep' });
  clearWorld(deep);
  deep.t = 165;
  assert.ok(close(spawnMidboss(deep).maxHp, ENEMIES.kingBurr.hp * DEEP.bossHp));
  const normal = night();
  clearWorld(normal);
  normal.t = 165;
  assert.equal(spawnMidboss(normal).maxHp, ENEMIES.kingBurr.hp);
  deep.t = 300;
  spawnBoss(deep);
  assert.ok(close(deep.boss.maxHp, BOSS.hp * TIMELINE.laterNightBossHp * DEEP.bossHp), `장수풍뎅이 ${deep.boss.maxHp}`);
  normal.t = 300;
  spawnBoss(normal);
  assert.equal(normal.boss.maxHp, BOSS.hp * TIMELINE.laterNightBossHp);
  for (const firstVisit of [true, false]) {
    const ferry = ferryNight({ difficulty: 'deep', firstVisit });
    clearWorld(ferry);
    ferry.t = 300;
    spawnHeron(ferry);
    const scale = firstVisit ? 1 : (ferry.night.laterBossHp ?? TIMELINE.laterNightBossHp);
    assert.ok(close(ferry.boss.maxHp, HERON.hp * scale * DEEP.bossHp), `해오라기(첫 방문 ${firstVisit}) ${ferry.boss.maxHp}`);
  }
  // v0.21(Core-R): 첫 판 중간 보스 체력 완화(firstNightHp)는 없앴다(첫 판도 1분 뒤로는 보통 판)
  assert.equal(MIDBOSS.firstNightHp, undefined);
});

test('깊은 밤 나방 ×1.25(같은 시각·같은 밤) · 빛갉이 무리마다 +1 · 장면 시각은 보통과 같다', () => {
  for (const options of [{}, { night: 'ferry', slot80: 'neoul', event: null }]) {
    const normal = night(options);
    const deep = night({ ...options, difficulty: 'deep' });
    for (const t of [10, 90, 200, 280]) {
      normal.t = t;
      deep.t = t;
      assert.ok(close(mothRate(deep), mothRate(normal) * DEEP.mothRate), `${options.night || 'orchard'} ${t}초`);
    }
    assert.equal(bossArriveAt(deep), bossArriveAt(normal));
    assert.deepEqual(deep.director.marks, normal.director.marks);
  }
  // 빛갉이 무리: 장면만 도는 밤에서 첫 세 무리
  const counts = difficulty => {
    const state = night({ seed: 5, difficulty });
    clearWorld(state);
    state.director.quiet = false;
    Object.assign(state.director.beat, { nextBurrAt: 1e9, nextAppleAt: 1e9, nextOwlAt: 1e9, elitesDone: 99, midbossWarned: true, midbossSpawned: true });
    state.wave.index = 99;
    state.raid = { stage: 'idle', round: 9, startAt: 0, angles: [], total: 0 }; // v0.31 등대 습격이 오면 보통 무리가 쉬므로 끈다
    state.player.inv = 1e9;
    state.player.fireCd = 1e9;
    state.lighthouse.hp = 1e6;
    const events = [];
    // v0.21: 빛갉이 무리는 1:50부터(옛 0:50) → 세 무리를 보려면 약 2:55까지
    run(state, 175, { x: 0, y: 0 }, e => events.push(e));
    return all(events, 'gnawerGroup').map(g => g.count);
  };
  const normalCounts = counts('normal');
  assert.deepEqual(normalCounts.slice(0, 3), NIGHT_BEATS.gnawers.counts.slice(0, 3));
  assert.deepEqual(counts('deep').slice(0, 3), normalCounts.slice(0, 3).map(n => n + DEEP.gnawerExtra));
  assert.ok(STEP > 0);
});

test('구조 목표(rescueGoalFor, mission.missionGoal이 쓸 값): 과수원 90 · 나루 MISSION.ferryGoal(50) · 깊은 밤 +15 · 첫 판 60(깊은 밤 없음)', () => {
  assert.deepEqual([MISSION.goal, MISSION.firstNightGoal, MISSION.ferryGoal, DEEP.goalAdd], [90, 60, 50, 15], 'v0.21 10분 판 목표(설계 §3.4)');
  assert.equal(rescueGoalFor(night()), MISSION.goal);
  assert.equal(rescueGoalFor(night({ difficulty: 'deep' })), MISSION.goal + DEEP.goalAdd);
  assert.equal(rescueGoalFor(ferryNight()), MISSION.ferryGoal);
  assert.equal(rescueGoalFor(ferryNight({ difficulty: 'deep' })), MISSION.ferryGoal + DEEP.goalAdd);
  assert.equal(rescueGoalFor(startNight({ seed: 1, firstNight: true, difficulty: 'deep' })), MISSION.firstNightGoal);
});

test('랭크 점수(rankScoreFor, mission.computeRank가 쓸 값): 보통은 항목 합 반올림 그대로 · 깊은 밤 ×1.1 반올림, 100 상한', () => {
  const normal = night();
  const deep = night({ difficulty: 'deep' });
  for (const raw of [0, 12.4, 54.5, 68.2, 81.6, 90.9, 100]) assert.equal(rankScoreFor(normal, raw), Math.round(raw), `보통 ${raw}`);
  assert.equal(rankScoreFor(deep, 50), 55);
  assert.equal(rankScoreFor(deep, 68.2), 75, '68.2 × 1.1 = 75.02 → A 문턱');
  assert.equal(rankScoreFor(deep, 95), 100, '100 상한');
  assert.equal(rankScoreFor(deep, 0), 0);
});

// PM 연결 계약(mission.js는 Core-N 파일이 아니다): missionGoal은 rescueGoalFor를, computeRank 점수는 rankScoreFor를 쓴다.
// 연결 전에는 나루·깊은 밤 목표가 50 그대로라 todo로 둔다. PM이 mission.js 두 줄을 바꾸면 통과한다(그때 todo를 지운다).
test('PM 연결: missionGoal(state) = rescueGoalFor(state) · computeRank 점수 = rankScoreFor(항목 합)', async () => {
  const { missionGoal, computeRank } = await import('../../src/core/mission.js');
  for (const state of [night(), night({ difficulty: 'deep' }), ferryNight(), ferryNight({ difficulty: 'deep' }), startNight({ seed: 1, firstNight: true })]) {
    assert.equal(missionGoal(state), rescueGoalFor(state), `${state.night.id} ${state.difficulty}`);
  }
  const deep = night({ difficulty: 'deep' });
  deep.stats.banked = 70;
  deep.stats.golds = 2;
  deep.level = 12;
  deep.result = 'dawn';
  const rank = computeRank(deep);
  assert.equal(rank.score, rankScoreFor(deep, rank.parts.reduce((sum, part) => sum + part.score, 0)));
  assert.equal(rank.goal, MISSION.goal + DIFFICULTY.deep.goalAdd);
});
