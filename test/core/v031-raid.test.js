// v0.31 등대 습격(core/raid.js)과 넓은 마을(config WORLD · ZONES). 오너 테스트 #10
// "맵은 좀더 크게하면 좋을것같고" · "등대를 지켜야겠다라는 생각이 든적은 없긴한데 1스테이지라 1스테이지부터 빡셀필욘 없다고 보고, … 첫 스테이지의 다른 단계에서 조정이 되면 될듯하네".
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepNight, drainEvents, hudSnapshot, runSummary, STEP } from '../../src/core/sim.js';
import { beatAt } from '../../src/core/director.js';
import { raidOn } from '../../src/core/raid.js';
import { objectiveFor } from '../../src/core/objective.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { ACTS, BEACON, CLUSTER, EVENTS, LANTERNS, MISSION, NIGHTS, NIGHT_BEATS, PLAYER, RAID, WORLD, ZONES } from '../../src/core/config.js';
import { night } from './helpers.js';
import { quietNight, placePlayer } from './helpers12.js';

const LH = WORLD.lighthouse;
// 장면은 도는데 다른 적은 없는 판: 습격만 본다
function raidNight(step, t = 0) {
  const state = quietNight({ seed: 9, step });
  state.director.quiet = false;
  Object.assign(state.director.beat, { nextGnawerAt: 1e9, nextBurrAt: 1e9, nextAppleAt: 1e9, nextOwlAt: 1e9, nextSpiderAt: 1e9, nextWispAt: 1e9, nextBoarAt: 1e9, elitesDone: 99, midbossWarned: true, midbossSpawned: true });
  state.wave.index = 99;
  state.player.fireCd = 1e9;
  state.player.inv = 1e9;
  state.lost.length = 0;
  state.t = t;
  placePlayer(state, LH.x + 420, LH.y + 700);
  drainEvents(state);
  return state;
}
function run(state, seconds, stop = null) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    state.player.fireCd = 1e9;
    stepNight(state, STEP, { x: 0, y: 0 });
    const fresh = drainEvents(state);
    events.push(...fresh);
    if (stop && stop(fresh, state)) break;
  }
  return events;
}
const find = (events, type) => events.find(e => e.type === type);
const bugs = state => state.enemies.filter(e => e.raid && !e.dead);

test('1단계에는 습격이 없고, 2단계부터 단계마다 떼가 커진다', () => {
  const calm = raidNight(1, RAID.at[0] - RAID.warn - 0.1);
  assert.equal(find(run(calm, 12), 'raidWarn'), undefined);
  assert.equal(raidOn(calm), false);
  for (const list of RAID.counts) assert.ok(list[0] < list[1] && list[1] < list[2], `뒤로 갈수록 많다 ${list}`);
  assert.ok(RAID.counts[0][0] <= 6, '2단계 첫 습격은 가볍게');
  assert.ok(RAID.counts.at(-1)[2] > RAID.counts[0][2]);
  // 보스 · 물결 · 판 중 사건과 겹치지 않는 시각
  for (const at of RAID.at) {
    for (const boss of [170, 400, 540]) assert.ok(at + 30 < boss || at > boss + 30, `습격 ${at} · 보스 ${boss}`);
    assert.ok(at + 20 < EVENTS.startAt || at > EVENTS.startAt + EVENTS.grandkids.duration + 10, `습격 ${at} · 사건`);
    for (const act of ACTS) assert.ok(Math.abs(at - act.at) > 25, `습격 ${at} · 막 시작 ${act.at}`);
  }
});

test('습격: 6초 예고 → 화면 밖에서 떼가 나와 등대로 온다 → 다 잡으면 등대 앞에 상자, 등대 체력이 찬다', () => {
  const state = raidNight(2, RAID.at[0] - RAID.warn - 0.1);
  placePlayer(state, LH.x, LH.y + 200); // 등대 곁에 있어도 눈앞에서 솟아나지 않는다
  const before = run(state, 1);
  const warn = find(before, 'raidWarn');
  assert.ok(warn && warn.round === 1 && warn.dur === RAID.warn);
  assert.equal(raidOn(state), true);
  assert.equal(objectiveFor(state).key, 'raid');
  assert.equal(hudSnapshot(state).quest, null, '아직 벌레가 없다');
  const start = run(state, RAID.warn, fresh => find(fresh, 'raidStart'));
  assert.equal(find(start, 'raidStart').count, RAID.counts[0][0]);
  assert.equal(bugs(state).length, RAID.counts[0][0]);
  for (const bug of bugs(state)) assert.ok(Math.abs(bug.x - state.player.x) > 250 || Math.abs(bug.y - state.player.y) > 380, `화면 밖 ${Math.round(bug.x)},${Math.round(bug.y)}`);
  const quest = hudSnapshot(state).quest;
  assert.deepEqual([quest.id, quest.done, quest.total, quest.left, quest.tone], ['raid', 0, RAID.counts[0][0], null, 'danger']);
  // 10초쯤이면 등대에 닿아 갉는다(2단계의 돌풍이 불면 잠깐 밀려났다가 다시 온다)
  let gnawed = false;
  run(state, 12, () => { gnawed ||= bugs(state).some(e => e.state === 'gnaw'); return false; });
  assert.ok(gnawed, '갉는다');
  const hurt = state.lighthouse.hp;
  assert.ok(hurt < state.lighthouse.maxHp);
  for (const bug of bugs(state)) { bug.dead = true; }
  const done = run(state, 0.2);
  assert.ok(find(done, 'raidWin'));
  const chest = find(done, 'chestDropped');
  assert.ok(chest && Math.hypot(chest.x - LH.x, chest.y - LH.y) < 160, '등대 앞 상자');
  assert.ok(state.lighthouse.hp > hurt, '등대가 회복한다');
  assert.equal(raidOn(state), false);
  // 오너가 보내 주는 판 기록에 남는다: 언제 · 몇 마리 · 그때 주인공이 등대에서 얼마나 멀리 있었나 · 막는 데 걸린 초 · 깎인 등대 체력
  const { raids } = runSummary(state);
  assert.deepEqual([raids.come, raids.won, raids.log.length], [1, 1, 1]);
  const [note] = raids.log;
  assert.deepEqual([note.at, note.n], [Math.round(RAID.at[0]), RAID.counts[0][0]]);
  assert.ok(note.away > 100 && note.away < 260, `등대 곁에 있었다 ${note.away}`);
  assert.ok(note.dur >= 11 && note.dur <= 13 && note.lost > 0, JSON.stringify(note));
});

test('놔두면 등대가 꺼진다: 첫 습격은 닿고 나서 20초 넘게 버티고, 60초 안에 진다', () => {
  const state = raidNight(2, RAID.at[0] - 0.1);
  run(state, 0.2);
  state.raid.startAt = state.t; // 예고는 건너뛴다
  const events = run(state, 90, fresh => find(fresh, 'lighthouseOut'));
  const from = find(events, 'gnawStart').t;
  const out = find(events, 'lighthouseOut');
  assert.ok(out, '등대가 꺼진다');
  assert.ok(out.t - from > 20 && out.t - from < 60, `${(out.t - from).toFixed(1)}초(등대 체력 ${BEACON.hp})`);
  assert.equal(state.result, 'fallen');
});

test('보스가 살아 있는 동안은 기다리고, 큰 벌레가 섞인 뒤쪽 습격도 상자는 하나다', () => {
  const state = raidNight(2, RAID.at[0] - RAID.warn - 0.1);
  spawnMidboss(state, 'kingBurr');
  assert.equal(find(run(state, 3), 'raidWarn'), undefined);
  const late = raidNight(3);
  late.act = 2;
  late.director.actStarts[2] = 220;
  late.t = beatAt(late, RAID.at[1]) - RAID.warn - 0.05;
  late.raid = { stage: 'idle', round: 1, startAt: 0, angles: [], total: 0 };
  run(late, RAID.warn + 0.5);
  const chiefs = bugs(late).filter(e => e.elite);
  assert.equal(chiefs.length, RAID.bigs[1]);
  assert.ok(chiefs[0].maxHp > bugs(late).find(e => !e.elite).maxHp * 4);
  for (const bug of bugs(late)) bug.dead = true;
  const events = run(late, 0.2);
  assert.equal(events.filter(e => e.type === 'chestDropped').length, 1, '큰 벌레는 따로 상자를 주지 않는다');
  assert.equal(find(events, 'chestDropped').gold, RAID.gold[1]);
});

test('넓은 마을: 여덟 구역이 맵 안에 고르게 있고, 옛 마을의 자리는 등대에서 본 그대로다', () => {
  assert.ok(WORLD.width * WORLD.height > 2 * 1000 * 1400, '두 배 넘게 넓다');
  assert.equal(ZONES.length, 8);
  assert.equal(new Set(ZONES.map(zone => zone.place)).size, 8, '구역마다 눈에 띄는 것이 다르다');
  assert.equal(ZONES.filter(zone => zone.place === 'market').length, 1, '장날이 열리는 장터');
  for (const zone of ZONES) for (const p of [zone, zone.far]) {
    assert.ok(p.x > 60 && p.x < WORLD.width - 60 && p.y > 100 && p.y < WORLD.height - 60, `${zone.id} ${p.x},${p.y}`);
    assert.ok(Math.hypot(p.x - LH.x, p.y - LH.y) > 380, '등대 코앞은 아니다');
  }
  for (const zone of ZONES) assert.ok(Math.hypot(zone.far.x - LH.x, zone.far.y - LH.y) > Math.hypot(zone.x - LH.x, zone.y - LH.y), '먼 자리가 더 멀다');
  assert.deepEqual([PLAYER.startX - LH.x, PLAYER.startY - LH.y], [0, 300]);
  assert.ok(LANTERNS.posts.length >= 10);
  for (const p of LANTERNS.posts) for (const zone of ZONES) assert.ok(Math.hypot(p.x - zone.x, p.y - zone.y) > 60, `등롱 ${p.x},${p.y} · ${zone.id}`);
  // 멀어진 만큼 한 무리가 커졌다: 목표를 채우는 데 드는 무리 수가 옛 맵보다 많지 않다
  assert.ok(MISSION.goal / ((CLUSTER.minSize + CLUSTER.maxSize) / 2) <= 90 / 3);
});

test('넓은 마을에서도 등대벌레는 옛날과 같은 거리에서 온다(맵 끝이 아니라 raidBox 가장자리)', () => {
  const box = NIGHTS.orchard.raidBox;
  assert.deepEqual([box.x, box.y], [500, 700]);
  const state = night({ seed: 3, step: 1 });
  Object.assign(state.director.beat, { nextGnawerAt: 0 });
  state.t = NIGHT_BEATS.gnawers.from;
  const events = run(state, 0.1);
  const group = find(events, 'gnawerGroup');
  assert.ok(group);
  for (const e of events.filter(item => item.type === 'enemySpawned' && item.kind === 'gnawer')) assert.ok(Math.abs(e.x - LH.x) >= box.x || Math.abs(e.y - LH.y) >= box.y);
});

test('같은 시드면 습격도 같다', () => {
  const once = () => {
    const state = raidNight(3, RAID.at[0] - RAID.warn - 0.05);
    return run(state, 14).filter(e => e.type.startsWith('raid') || e.type === 'enemySpawned').map(e => `${e.type}${Math.round(e.x || 0)},${Math.round(e.y || 0)}`).join('|');
  };
  const a = once();
  assert.ok(a.includes('raidStart'), a.slice(0, 200));
  assert.equal(a, once());
});
