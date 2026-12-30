// v0.33 갯마을 보스 셋(core/shoreBoss.js 왕집게 · 왕문어, core/imugi.js 이무기)과 단계 특기(core/shoreSpecial.js). 화면은 실제 게임에서 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_SPECIAL, IMUGI, NIGHTS, SHORE_BOSS, STAGE_STEPS, TIDE } from '../../src/core/config.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { spawnBoss } from '../../src/core/boss.js';
import { killEnemy } from '../../src/core/damage.js';
import { inCone, setupMoves, addArc, addCone, addLane, addMover, addRing, arcAt, laneShare, updateMoves } from '../../src/core/bossMoves.js';
import { makeVillager } from '../../src/core/run.js';
import { STEP, drainEvents, hudSnapshot, runSummary, stepNight } from '../../src/core/sim.js';
import { wetAt } from '../../src/core/tideField.js';
import { placePlayer, quietNight } from './helpers12.js';

const KINDS = ['kingCrab', 'kingOcto', 'imugi'];
const OPEN = { x: 800, y: 1560 };

// 보스는 제 물때를 붙잡는다(tide.tideWant): 왕집게는 썰물의 갯벌, 왕문어와 이무기는 밀물의 바다. 체력이 끝없어 반쯤 다치지 않으므로 물은 뒤집히지 않는다
function fight(kind, step, { seed = 5, options = {}, at = null } = {}) {
  const state = quietNight({ seed, night: 'shore', firstNight: false, step, difficulty: step === 5 ? 'deep' : 'normal', experiment: 'bullets' });
  state.lighthouse.hp = state.lighthouse.maxHp = 1e6;
  if (kind === 'kingCrab') {
    Object.assign(state.tide, { phase: 'low', t: 0, dur: Infinity, level: 0 });
    state.sail.on = false;
  }
  let boss;
  if (kind === 'imugi') {
    spawnBoss(state);
    boss = state.boss;
    placePlayer(state, at ? at.x : state.lighthouse.x + 40, at ? at.y : state.lighthouse.y + 200);
  } else {
    placePlayer(state, at ? at.x : OPEN.x, at ? at.y : OPEN.y);
    boss = spawnMidboss(state, kind, options);
  }
  boss.hp = boss.maxHp = 1e9;
  drainEvents(state);
  return { state, boss };
}
function run(state, seconds, { each = null, stop = null, hearts = true } = {}) {
  const out = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    if (hearts) state.player.hearts = state.player.maxHearts;
    state.player.fireCd = 1e9;
    if (each) each(state);
    stepNight(state, STEP, { x: 0, y: 0 });
    out.push(...drainEvents(state));
    if (stop && out.some(stop)) break;
  }
  return out;
}
const specials = events => events.filter(e => e.type === 'bossSpecial').map(e => e.id);

test('갯마을의 막 보스는 왕집게 · 왕문어 · 이무기이고 과수원 특기와 하나도 겹치지 않는다', () => {
  assert.deepEqual(NIGHTS.shore.acts.map(act => act.boss), KINDS);
  assert.deepEqual(NIGHTS.shore.beats.midbosses.map(item => item.kind), KINDS.slice(0, 2));
  assert.equal(NIGHTS.shore.boss, 'imugi');
  const all = Object.values(BOSS_SPECIAL.byStep).flat();
  assert.equal(all.length, 24);
  assert.equal(new Set(all).size, 24);
  for (const id of all) assert.ok(BOSS_SPECIAL[id], `${id}의 수치가 있다`);
});

for (const kind of KINDS) {
  test(`${kind}: 1단계는 기본 공격만, 2~4단계는 그 단계의 특기, 5단계는 제 것 사이에 앞의 것을 끼운다`, () => {
    for (const { n } of STAGE_STEPS) {
      const { state, boss } = fight(kind, n);
      run(state, 6, { stop: () => boss.state !== 'enter' });
      const first = run(state, 6.5);
      const own = BOSS_SPECIAL.byStep[kind][n - 2];
      if (n === 1) {
        assert.deepEqual(specials([...first, ...run(state, 25)]), [], '1단계에는 특기가 없다');
        continue;
      }
      assert.deepEqual(specials(first).slice(0, 1), [own], `${n}단계 첫 특기`);
      const rest = specials(run(state, 42));
      assert.ok(rest.length >= 2, `${n}단계: 42초 동안 ${rest.length}번 더`);
      if (n < 5) assert.deepEqual([...new Set(rest)], [own], '다른 단계의 특기는 나오지 않는다');
      else {
        assert.equal(rest[0], BOSS_SPECIAL.byStep[kind][0]);
        assert.equal(rest[1], own);
      }
    }
  });
}

test('특기마다: 가만히 서 있으면 맞고, 맞기 0.8초 전에 그 자리가 보인다', () => {
  const HURT = { sweep: ['clawSweep'], foam: ['bubble'], burrow: ['burrow'], hurl: ['claw'], clock: ['armClock'], ambush: ['ambush', 'armSlap'], inkstorm: ['armRise'], whirl: ['armWhirl'], wrap: ['wrap', 'crush'], thunder: ['bolt'], spouts: ['spout'], beams: ['beam'] };
  const report = [];
  for (const kind of KINDS) for (const n of [2, 3, 4, 5]) {
    const id = BOSS_SPECIAL.byStep[kind][n - 2];
    const { state, boss } = fight(kind, n);
    const spot = kind === 'imugi' ? { x: state.lighthouse.x + 150, y: state.lighthouse.y + 120 } : OPEN;
    const warned = {};
    let hit = null;
    let on = false;
    for (let i = 0; i < 26 / STEP && !hit; i++) {
      state.player.hearts = state.player.maxHearts;
      state.player.fireCd = 1e9;
      placePlayer(state, spot.x, spot.y);
      state.player.inv = on ? 0 : 1;
      stepNight(state, STEP, { x: 0, y: 0 });
      for (const e of drainEvents(state)) {
        if (e.type === 'bossSpecial') on = true;
        if (e.type === 'moveWarn' || e.type === 'telegraph') (warned[e.kind] ??= []).push(e.t);
        if (e.type === 'playerHit' && HURT[id].includes(e.cause)) hit = e;
      }
    }
    assert.ok(hit, `${kind} ${n}단계 ${id}: 26초를 서 있으면 맞는다`);
    const source = { armSlap: warned.ambush, crush: warned.wrap }[hit.cause] || warned[hit.cause];
    assert.ok(source && source.some(t => hit.t - t >= 0.8), `${id}: ${hit.cause}의 예고 ${source && (hit.t - source[0]).toFixed(2)}초`);
    report.push(`${id} ${hit.cause}`);
    assert.ok(boss.hp > 0);
  }
  assert.equal(report.length, 12);
});

test('왕집게: 내려친 집게는 박히고, 옆걸음 돌진은 갔던 길로 되돌아온다. 반쯤 다치면 두 번 친다', () => {
  const { state, boss } = fight('kingCrab', 1);
  const seen = run(state, 8, { stop: e => e.type === 'hazardImpact' && e.kind === 'clawSlam' });
  assert.ok(seen.some(e => e.type === 'crabClaw'));
  run(state, 0.1);
  assert.equal(boss.state, 'stuck');
  run(state, 12, { stop: e => e.type === 'crabDash' });
  assert.equal(boss.state, 'dash');
  const from = { x: boss.lane.x, y: boss.lane.y };
  const { len } = boss.lane;
  let far = 0;
  for (let i = 0; i < SHORE_BOSS.kingCrab.dashRun / STEP + 2; i++) {
    run(state, STEP);
    far = Math.max(far, Math.hypot(boss.x - from.x, boss.y - from.y));
  }
  assert.ok(far > len * 0.96, `끝까지 ${far.toFixed(0)} / ${len.toFixed(0)}`);
  assert.ok(Math.hypot(boss.x - from.x, boss.y - from.y) < 12, '제자리로');
  boss.maxHp = 100;
  boss.hp = 40;
  assert.ok(run(state, 0.1).some(e => e.type === 'midbossPhase2'));
  boss.slamCd = 0;
  boss.dashCd = 99;
  boss.leapCd = 99;
  boss.timer = 0;
  const claws = run(state, 4, { each: () => { boss.hp = 40; } }).filter(e => e.type === 'crabClaw');
  assert.ok(claws.length >= 2, `${claws.length}번`);
});

test('왕문어: 솟은 다리가 그 순간의 내 쪽으로 쓰러지고, 반쯤 다치면 부채꼴을 한 번 더 친다', () => {
  const { state, boss } = fight('kingOcto', 1);
  run(state, 8, { stop: e => e.type === 'octoRise' });
  assert.equal(boss.arms.length, SHORE_BOSS.kingOcto.riseCount);
  assert.equal(state.hazards.filter(h => h.kind === 'armRise').length, boss.arms.length);
  run(state, 2, { stop: e => e.type === 'moveWarn' && e.kind === 'armSlap' });
  assert.equal(state.moves.lanes.length, boss.arms.length);
  for (const lane of state.moves.lanes) {
    const a = Math.atan2(state.player.y - lane.y, state.player.x - lane.x);
    assert.ok(Math.abs(Math.atan2(Math.sin(a - lane.a), Math.cos(a - lane.a))) < 0.12, '나를 겨눈다');
  }
  boss.phase2 = true;
  boss.riseCd = 99;
  boss.fanCd = 0;
  const fans = run(state, 9).filter(e => e.type === 'octoFan');
  assert.deepEqual(fans.slice(0, 2).map(e => e.n), [3, 4]);
});

const ISLE = { x: 800, y: 1010 }; // 등대 섬 위(마른 땅)
const SEA = { x: 560, y: 860 }; // 등대 섬 앞바다
function passOver(at) {
  const { state, boss } = fight('imugi', 1, { at });
  run(state, 14, { stop: e => e.type === 'imugiSink' });
  assert.ok(boss.airborne);
  placePlayer(state, at.x, at.y);
  run(state, 1, { stop: e => e.type === 'moveWarn' && e.kind === 'imugiPass' });
  const [lane] = state.moves.lanes;
  assert.ok(lane.go - state.t > 1.1);
  const folk = makeVillager(state, state.player.x, state.player.y + 6);
  folk.status = 'line';
  state.line.push(folk);
  const seen = run(state, 3.2, { stop: e => e.type === 'imugiSurface' });
  assert.ok(seen.some(e => e.type === 'imugiPass'));
  assert.ok(seen.some(e => e.type === 'playerHit' && e.cause === 'imugiPass'));
  assert.equal(boss.airborne, false);
  const d = Math.hypot(boss.x - boss.home.x, boss.y - boss.home.y);
  assert.ok(d < 365, `싸움터 안 ${d.toFixed(0)}`);
  assert.equal(state.moves.lanes.length, 0);
  assert.ok(Math.hypot(boss.x - state.player.x, boss.y - state.player.y) < IMUGI.near + 40, '나와 가까운 자리로 솟는다');
  return { state, boss, seen };
}

test('이무기: 잠겼다가 머리부터 꼬리까지 지나가며 줄을 끊는다. 지나가는 동안만 맞고, 마른 땅으로 꾀면 얹혀서 크게 다친다', () => {
  const { state, boss, seen } = passOver(ISLE);
  assert.equal(state.sail.on, false);
  assert.ok(seen.some(e => e.type === 'villagerDropped'));
  assert.equal(wetAt(state, boss.x, boss.y), false);
  assert.equal(boss.state, 'stun');
  assert.ok(boss.timer > 2);
});

test('이무기: 물이 찬 자리에 솟으면 얹히지 않고 그대로 헤엄친다. 배에 앉은 사람은 놓치지 않는다', () => {
  const { state, boss, seen } = passOver(SEA);
  assert.ok(state.sail.on);
  assert.equal(seen.filter(e => e.type === 'villagerDropped').length, 0);
  assert.ok(wetAt(state, boss.x, boss.y));
  assert.equal(boss.state, 'recover');
});

test('물때: 막 보스는 제 물때를 붙잡고, 반쯤 다치면 물이 번갈아 드나든다. 마지막 보스가 쓰러지면 물이 멈춘다', () => {
  for (const kind of KINDS) {
    const { state, boss } = fight(kind, 1);
    const home = kind === 'kingCrab' ? 'low' : 'high';
    const away = home === 'low' ? 'high' : 'low';
    run(state, 25);
    assert.equal(state.tide.phase, home, `${kind}: 25초가 지나도 그대로다`);
    assert.equal(hudSnapshot(state).tide.left, null, '언제 돌아서는지 정해지지 않았다');
    const hold = s => { boss.hp = 0.45e9; if (s.player.hearts < 3) s.player.hearts = 3; };
    const seen = run(state, TIDE.fight.high + TIDE.fight.low + 1, { each: hold }).filter(e => e.type === 'tidePhase').map(e => [e.phase, e.t]);
    const at = phase => seen.find(item => item[0] === phase)[1];
    const [outWay, backWay] = home === 'low' ? ['warn', 'ebb'] : ['ebb', 'warn'];
    assert.ok(at(outWay) < at(away) && at(away) < at(backWay), `${kind}: ${seen.map(item => item[0])}`);
    assert.ok(Math.abs(at(backWay) - at(outWay) - TIDE.fight[away]) < 0.1, '제 물때가 아닌 쪽에 머무는 시간');
    if (kind !== 'imugi') continue;
    const before = state.tide.phase;
    boss.hp = 0;
    run(state, 20);
    assert.ok(state.tide.phase === before || state.tide.phase === 'high' || state.tide.phase === 'low');
    const calm = state.tide.phase;
    run(state, 30);
    assert.equal(state.tide.phase, calm, '누리를 데려가는 동안 물이 바뀌지 않는다');
  }
});

test('물때: 왕집게는 물마루에 휘청이고, 왕문어와 이무기는 물이 다 빠지면 얹혀 힘이 빠진다', () => {
  const hurt = boss => () => { boss.hp = 0.45e9; };
  const crab = fight('kingCrab', 1);
  const mud = s => placePlayer(s, 460, 1530); // 둘레 230이 모두 갯벌인 자리
  run(crab.state, 10, { each: mud }); // 왕집게가 내 곁으로 걸어온다
  const wave = run(crab.state, 12, { each: s => { hurt(crab.boss)(); mud(s); }, stop: e => e.type === 'tideBoss' });
  assert.ok(wave.some(e => e.type === 'tideBoss' && e.id === crab.boss.id));
  assert.equal(crab.state.tide.phase, 'wave');
  run(crab.state, 0.05);
  assert.equal(crab.boss.state, 'walk', '하던 공격을 놓는다');
  for (const kind of ['kingOcto', 'imugi']) {
    const { state, boss } = fight(kind, 1);
    run(state, 4);
    run(state, 6, { each: hurt(boss), stop: e => e.type === 'tidePhase' && e.phase === 'ebb' });
    assert.equal(state.tide.phase, 'ebb');
    const seen = run(state, TIDE.ebb + 5, { each: hurt(boss), stop: e => (e.type === 'bossStun' && e.by === 'tide') || (e.type === 'tideBoss' && e.id === boss.id) });
    assert.ok(seen.some(e => (kind === 'imugi' ? e.type === 'bossStun' && e.by === 'tide' : e.type === 'tideBoss' && e.id === boss.id)), kind);
  }
});

test('특기 도중 보스가 쓰러지거나 경직되면 바닥의 모양이 모두 사라진다', () => {
  const left = state => state.hazards.filter(h => !h.resolved).length + (state.moves ? Object.values(state.moves).reduce((n, list) => n + list.length, 0) : 0);
  for (const kind of KINDS) for (const n of [2, 3, 4, 5]) {
    const { state, boss } = fight(kind, n);
    run(state, 14, { stop: e => e.type === 'moveWarn' });
    assert.ok(left(state) > 0, `${kind} ${n}`);
    if (kind === 'imugi') boss.hp = 0;
    else killEnemy(state, boss, 'burst');
    run(state, 0.1);
    assert.equal(left(state), 0, `${kind} ${n}`);
  }
});

// ───────── 모양 ─────────
const bare = () => {
  const { state, boss } = fight('kingCrab', 1);
  boss.x = boss.holdX = 200;
  boss.y = boss.holdY = 300;
  state.moves = setupMoves();
  return { state, boss };
};
function hits(state, seconds) {
  let n = 0;
  for (let i = 0; i < seconds / STEP; i++) {
    state.t += STEP;
    state.player.inv = 0;
    state.player.hearts = 3;
    updateMoves(state, STEP);
    n += drainEvents(state).filter(e => e.type === 'playerHit').length;
  }
  return n;
}

test('부채꼴: 안에 있으면 한 번 맞고, 옆이나 밖은 안전하다', () => {
  for (const [a, r, want] of [[0, 150, 1], [0.95, 150, 1], [1.4, 150, 0], [Math.PI, 150, 0], [0, 330, 0]]) {
    const { state, boss } = bare();
    placePlayer(state, OPEN.x + Math.cos(a) * r, OPEN.y + Math.sin(a) * r);
    const cone = addCone(state, boss.id, 'clawSweep', OPEN.x, OPEN.y, 0, 1, 0, 280, 0.5);
    assert.equal(inCone(cone, state.player.x, state.player.y, 7) ? 1 : 0, want);
    assert.equal(hits(state, 1), want, `각 ${a} 거리 ${r}`);
  }
});

test('긴 몸: 꼬리가 다 지나갈 때까지 아프다 · 되돌아오는 띠: 갔다가 온다', () => {
  const { state, boss } = bare();
  placePlayer(state, OPEN.x, OPEN.y + 200);
  const lane = addLane(state, boss.id, 'imugiPass', OPEN.x - 300, OPEN.y, 0, 600, 40, 0.2, 1, { tail: 300 });
  assert.ok(Math.abs(lane.end - lane.go - 1.5) < 1e-6);
  assert.equal(hits(state, 0.2 + 0.75), 0); // 머리가 450에 있다
  placePlayer(state, OPEN.x, OPEN.y); // 몸통 한가운데로 들어선다
  assert.equal(hits(state, 0.05), 1);
  assert.deepEqual([0, 0.44, 0.5, 0.56, 1].map(u => Math.round(laneShare({ back: true }, u) * 100)), [0, 100, 100, 100, 0]);
});

test('도는 다리와 좁아지는 고리: 함께 돌거나 틈으로 나가면 맞지 않는다', () => {
  const spin = bare();
  placePlayer(spin.state, OPEN.x + 150, OPEN.y);
  addLane(spin.state, spin.boss.id, 'armWhirl', OPEN.x, OPEN.y, Math.PI / 2, 300, 20, 0.2, 4, { spin: -0.6, r0: 40 });
  assert.equal(hits(spin.state, 4), 1, '서 있으면 다리가 훑고 간다');
  for (const [inside, want] of [[true, 1], [false, 0]]) {
    const { state, boss } = bare();
    placePlayer(state, OPEN.x + (inside ? 100 : 330), OPEN.y);
    addRing(state, boss.id, 'wrap', OPEN.x, OPEN.y, { r0: 285, r1: 66, speed: -76, band: 44, gap: 0.52 }, [Math.PI], 0.2, 0.1);
    assert.equal(hits(state, 3.4), want);
  }
});

test('떠도는 것: 거품은 부딪히면 터지고 물기둥은 나를 따라온다 · 던진 집게는 내 자리를 돌아 보스에게 돌아온다', () => {
  const { state, boss } = bare();
  placePlayer(state, OPEN.x, OPEN.y);
  addMover(state, boss.id, 'bubble', OPEN.x - 100, OPEN.y, 0, 100, 25, 0.2, 5);
  assert.equal(hits(state, 1.6), 1);
  assert.equal(state.moves.movers.length, 0);
  const spout = addMover(state, boss.id, 'spout', OPEN.x - 200, OPEN.y - 200, 0, 90, 30, 0.2, 6, 0.9);
  assert.equal(hits(state, 1.2), 0);
  assert.ok(spout.a > 0.6, '고개를 내 쪽으로 돌린다');
  assert.equal(hits(state, 5), 1);
  const arc = addArc(state, boss.id, 'claw', 500, 500, 150, Math.PI, Math.PI * 3, 30, 1, 2, { R2: 100, rot: 0 });
  const ends = [0, 0.5, 1].map(u => arcAt(arc, u, {}));
  assert.ok(Math.abs(ends[0].x - 350) < 1e-6 && Math.abs(ends[1].x - 650) < 1e-6 && Math.abs(ends[2].x - 350) < 1e-6);
});

test('갯마을 1막 보스가 나타난 시각과 쓰러진 시각이 판 기록에 남는다(결과 화면 "왕집게 3:18")', () => {
  const { state, boss } = fight('kingCrab', 1);
  run(state, 1);
  assert.ok(state.stats.midbossAt >= 0 && state.stats.midbossDefeatedAt === null, JSON.stringify([state.stats.midbossAt, state.stats.midbossDefeatedAt]));
  killEnemy(state, boss, 'burst');
  run(state, 0.2);
  const sum = runSummary(state);
  assert.ok(sum.midbossDefeatedAt > sum.midbossAt, JSON.stringify([sum.midbossAt, sum.midbossDefeatedAt]));
});
