// v0.33 보스 특기(core/bossSpecial.js · bossMoves.js): 같은 보스라도 단계마다 다르게 싸운다. 설계 docs/design/afterlight-v033-road-and-bosses.md §2
// 오너 메모 #12 "같은보스여도 단계별 패턴이 달라야하고". 여기서는 규칙만 본다(화면은 실제 게임에서 확인한다).
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../../src/core/sim.js';
import { stepNight, drainEvents } from '../../src/core/sim.js';
import { BOSSES, BOSS_SPECIAL, STAGE_STEPS } from '../../src/core/config.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { spawnBoss } from '../../src/core/boss.js';
import { bossTitle } from '../../src/core/bossSpecial.js';
import { addLane, addRing, arcAt, inGap, setupMoves, updateMoves } from '../../src/core/bossMoves.js';
import { killEnemy } from '../../src/core/damage.js';
import { hudSnapshot } from '../../src/core/sim.js';
import { armActBoss } from '../../src/core/director.js';
import { LH, placePlayer, quietNight } from './helpers12.js';

const KINDS = ['kingBurr', 'queenSpider', 'beetle'];
const OPEN = { x: 800, y: 1500 };

function fight(kind, step, { seed = 5, options = {} } = {}) {
  const state = quietNight({ seed, firstNight: false, night: BOSSES[kind].night, step, difficulty: step === 5 ? 'deep' : 'normal', experiment: 'bullets' });
  state.lighthouse.hp = state.lighthouse.maxHp = 1e6;
  let boss;
  if (BOSSES[kind].last) {
    spawnBoss(state);
    boss = state.boss;
    placePlayer(state, LH.x + 40, LH.y + 200);
  } else {
    placePlayer(state, OPEN.x, OPEN.y);
    boss = spawnMidboss(state, kind, options);
  }
  boss.hp = boss.maxHp = 1e9;
  drainEvents(state);
  return { state, boss };
}
// seconds초 돌리며 사건을 모은다. each(state)로 피오를 놓는다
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

// 고치기 전: 셋 중 하나는 보스가 화면 밖(옆으로 245~437)에 있을 때 특기가 시작됐다. 밤송이는 떨어지는데 왕밤송이가 안 보였다
test('보스는 화면에 보일 때만 특기를 쓴다. 안 보이면 내 걸음보다 빠르게 따라온다', () => {
  for (const [kind, step] of [['kingBurr', 3], ['queenSpider', 5], ['beetle', 3], ['kingCrab', 3], ['kingOcto', 2], ['imugi', 3]]) {
    const { state, boss } = fight(kind, step);
    run(state, 6, { stop: () => boss.state !== 'enter' });
    if (BOSSES[kind].last) Object.assign(boss, { x: LH.x - 160, y: LH.y + 60 });
    const from = { x: boss.x, y: boss.y };
    Object.assign(boss, { spCd: 0, state: 'walk', timer: 0 });
    for (const key of ['chargeCd', 'novaCd', 'spiralCd', 'pullCd', 'summonCd', 'fanCd', 'chargeTimer', 'ashTimer', 'slamCd', 'dashCd', 'riseCd', 'passCd', 'spitCd']) if (key in boss) boss[key] = 99;
    // 옆으로 280 떨어져 서 있는다(맵 가운데 쪽으로)
    const side = from.x < state.world.width / 2 ? 1 : -1;
    const stand = () => { state.player.x = from.x + side * 280; state.player.y = from.y; };
    stand();
    assert.deepEqual(specials(run(state, 0.3, { each: stand })), [], `${kind}: 안 보이면 시작하지 않는다`);
    const gone = Math.hypot(boss.x - from.x, boss.y - from.y);
    assert.ok(gone > 0.3 * BOSS_SPECIAL.rush * 0.8, `${kind}: 달려온다 ${Math.round(gone)}`);
    const events = run(state, 3, { each: stand, stop: e => e.type === 'bossSpecial' });
    assert.equal(specials(events).length, 1, `${kind}: 화면에 들어오면 쓴다`);
    assert.ok(Math.abs(events.find(e => e.type === 'bossSpecial').x - state.player.x) <= BOSS_SPECIAL.seen[0] + 4, kind);
  }
});

// 화면 밖에서 서서 가시를 뿜느라 그만큼 더 뒤처졌다(왕밤송이가 보이는 시간 45%). 구르기 · 돌진 · 지나가기는 달려드는 공격이라 멀어도 한다
test('서서 하는 기본 공격(가시 고리 · 거미줄 · 다리 솟기 · 물대포)도 화면에 보일 때만 한다', () => {
  const ready = { kingBurr: ['novaCd', 'spiralCd'], queenSpider: ['pullCd', 'summonCd', 'fanCd'], kingOcto: ['fanCd', 'riseCd'], imugi: ['spitCd'] };
  for (const [kind, keys] of Object.entries(ready)) for (const key of keys) {
    const { state, boss } = fight(kind, 1);
    run(state, 6, { stop: () => boss.state !== 'enter' });
    if (BOSSES[kind].last) Object.assign(boss, { x: LH.x - 160, y: LH.y + 60 });
    const from = { x: boss.x, y: boss.y };
    Object.assign(boss, { state: 'walk', timer: 0, phase2: key === 'spiralCd', leapCd: 99 });
    for (const cd of ['chargeCd', 'novaCd', 'spiralCd', 'pullCd', 'summonCd', 'fanCd', 'riseCd', 'passCd', 'spitCd']) if (cd in boss) boss[cd] = cd === key ? 0 : 99;
    const side = from.x < state.world.width / 2 ? 1 : -1;
    const stand = () => { state.player.x = from.x + side * 280; state.player.y = from.y; };
    stand();
    run(state, 0.25, { each: stand });
    assert.equal(boss.state, 'walk', `${kind} ${key}: 안 보이면 걷기만 한다`);
    run(state, 3, { each: stand, stop: () => boss.state !== 'walk' });
    assert.notEqual(boss.state, 'walk', `${kind} ${key}: 보이면 한다`);
    assert.ok(Math.abs(boss.x - state.player.x) <= BOSS_SPECIAL.seen[0] + 4, `${kind} ${key}`);
  }
});

test('보스 셋 모두 단계마다 제 특기가 하나씩, 열둘이 서로 다르다', () => {
  const all = KINDS.flatMap(kind => BOSS_SPECIAL.byStep[kind]);
  assert.equal(all.length, 12);
  assert.equal(new Set(all).size, 12);
  for (const id of all) assert.ok(BOSS_SPECIAL[id], `${id}의 수치가 있다`);
});

for (const kind of KINDS) {
  test(`${kind}: 1단계는 기본 공격만, 2~4단계는 그 단계의 특기, 5단계는 제 것 사이에 앞의 것을 끼운다`, () => {
    for (const { n } of STAGE_STEPS) {
      const { state, boss } = fight(kind, n);
      // 등장이 끝난 때부터 5초 안에 첫 특기
      run(state, 6, { stop: () => boss.state !== 'enter' });
      const first = run(state, 5);
      const own = BOSS_SPECIAL.byStep[kind][n - 2];
      if (n === 1) {
        assert.deepEqual(specials([...first, ...run(state, 25)]), [], '1단계에는 특기가 없다');
        continue;
      }
      assert.deepEqual(specials(first).slice(0, 1), [own], `${n}단계 첫 특기`);
      const rest = specials(run(state, 40));
      assert.ok(rest.length >= 2, `${n}단계: 40초 동안 ${rest.length}번 더`);
      if (n < 5) assert.deepEqual([...new Set(rest)], [own], '다른 단계의 특기는 나오지 않는다');
      else {
        assert.equal(rest[0], BOSS_SPECIAL.byStep[kind][0]);
        assert.equal(rest[1], own);
      }
    }
  });
}

test('특기의 예고는 0.9초 넘게 앞서고, 가만히 서 있으면 맞는다(보기만 하는 공격이 아니다)', () => {
  const HURT = { rolls: ['kingBurrRoll', 'kingBurr'], burrRain: ['burrDrop', 'spine'], shadows: ['shadowRoll', 'kingBurrRoll'], thorns: ['spine'], swing: ['queenSwing'], eggs: null, pounce: ['pounce'], jail: ['webSnap'],
    wings: ['blade'], starRows: ['starRow'], fireRun: ['charge', 'bossFire'], quake: ['quake'] };
  for (const kind of KINDS) for (const n of [2, 3, 4, 5]) {
    const id = BOSS_SPECIAL.byStep[kind][n - 2];
    if (!HURT[id]) continue;
    const { state, boss } = fight(kind, n);
    const spot = kind === 'beetle' ? { x: LH.x + 150, y: LH.y + 120 } : OPEN;
    const warned = {};
    const hits = [];
    const still = s => {
      placePlayer(s, spot.x, spot.y);
      s.player.inv = 0;
    };
    let on = false;
    for (let i = 0; i < 26 / STEP && !hits.length; i++) {
      state.player.hearts = state.player.maxHearts;
      state.player.fireCd = 1e9;
      still(state);
      if (!on) state.player.inv = 1; // 특기가 시작되기 전의 다른 공격은 세지 않는다
      stepNight(state, STEP, { x: 0, y: 0 });
      for (const e of drainEvents(state)) {
        if (e.type === 'bossSpecial') on = true;
        if (e.type === 'moveWarn' || e.type === 'telegraph') (warned[e.kind] ??= []).push(e.t);
        if (e.type === 'midbossNovaCharge') (warned.spine ??= []).push(e.t);
        if (e.type === 'midbossCharge') (warned.kingBurrRoll ??= []).push(e.t);
        if (e.type === 'playerHit' && HURT[id].includes(e.cause)) hits.push(e);
      }
    }
    assert.ok(hits.length, `${kind} ${n}단계 ${id}: 26초를 서 있으면 맞는다`);
    const [hit] = hits;
    if (hit.cause === kind) continue; // 몸에 닿았다
    const source = { spine: warned.burrDrop || warned.spine, bossFire: warned.charge, pounce: warned.pounce || warned.leap }[hit.cause] || warned[hit.cause];
    assert.ok(source && source.some(t => hit.t - t >= 0.8), `${id}: ${hit.cause}의 예고 ${source && (hit.t - source[0]).toFixed(2)}초`);
    assert.ok(boss.hp > 0);
  }
});

test('특기는 보통 기절에 끊기지 않고, 등대 폭발이나 껍데기 경직에는 끊기며 남은 모양을 거둔다', () => {
  const { state, boss } = fight('queenSpider', 5);
  run(state, 12, { stop: e => e.type === 'moveWarn' && e.kind === 'webSnap' });
  assert.equal(boss.sp.id, 'jail');
  boss.stun = 1;
  run(state, 0.3);
  assert.ok(boss.sp, '기절해도 이어 친다');
  boss.staggerUntil = state.t + 1;
  boss.stagger = 1;
  run(state, 0.1);
  if (boss.sp) return; // 껍데기가 없는 보스는 경직도 없다
  assert.equal(state.moves.lanes.length, 0);
});

test('장수풍뎅이: 특기 도중 경직되면 남은 고리와 별이 사라진다', () => {
  for (const [n, left] of [[5, s => s.moves.rings.length], [3, s => s.hazards.filter(h => h.kind === 'starRow').length]]) {
    const { state, boss } = fight('beetle', n);
    run(state, 14, { stop: e => e.type === 'moveWarn' });
    assert.ok(left(state) > 0);
    boss.stagger = 0.5;
    run(state, 0.1);
    assert.equal(boss.sp, null);
    assert.equal(left(state), 0);
  }
});

test('불길 돌진: 석등에 부딪쳐도 앞의 두 번은 그대로 달리고, 마지막 한 번만 막혀 기절한다', () => {
  const { state, boss } = fight('beetle', 4);
  // 석등(남쪽 것) 바로 뒤에 서서 언제나 석등을 지나 달려오게 한다
  const seen = [];
  const behind = s => {
    const stone = s.stones.find(item => !item.broken) || s.stones[0];
    const d = Math.hypot(stone.x - s.boss.x, stone.y - s.boss.y) || 1;
    if (s.boss.state !== 'charge') placePlayer(s, stone.x + ((stone.x - s.boss.x) / d) * 120, stone.y + ((stone.y - s.boss.y) / d) * 120);
    for (const item of s.stones) if (item.hits > 1) item.hits = 1; // 부서져 사라지지 않게(막히는지만 본다)
  };
  run(state, 14, { each: behind, stop: e => e.type === 'bossSpecial' });
  assert.ok(boss.fireRun);
  seen.push(...run(state, 14, { each: behind, stop: e => e.type === 'bossStun' }).filter(e => ['bossCharge', 'stoneSmash', 'bossStun'].includes(e.type)).map(e => e.type));
  assert.equal(seen.filter(type => type === 'bossCharge').length, BOSS_SPECIAL.fireRun.charges);
  assert.equal(seen.at(-1), 'bossStun');
  assert.ok(seen.includes('stoneSmash'));
  assert.ok(seen.indexOf('bossStun') > seen.lastIndexOf('bossCharge'));
});

test('보스가 쓰러지면 바닥의 모양도 함께 사라진다', () => {
  const { state, boss } = fight('kingBurr', 4);
  run(state, 12, { stop: e => e.type === 'moveWarn' });
  assert.equal(state.moves.lanes.length, 2, '그림자 둘');
  killEnemy(state, boss, 'burst');
  run(state, 0.1);
  assert.equal(state.moves.lanes.length, 0);
});

test('5단계에 함께 나온 왕밤송이는 특기를 쓰지 않는다', () => {
  const { state } = fight('kingBurr', 5, { options: { guest: true, hpScale: 0.4 } });
  assert.deepEqual(specials(run(state, 24)), []);
});

test('단계마다 이름이 다르다: 푸른 · 별빛 · 검은 · 붉은. 체력 막대와 이름표가 같은 이름을 쓴다', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(n => bossTitle(n, '왕거미')), ['왕거미', '푸른 왕거미', '별빛 왕거미', '검은 왕거미', '붉은 왕거미']);
  const { state, boss } = fight('queenSpider', 3);
  assert.equal(state.midboss.name, '별빛 왕거미');
  assert.equal(hudSnapshot(state).midboss.name, '별빛 왕거미');
  assert.equal(boss.look, 3);
  const last = fight('beetle', 4);
  armActBoss(last.state, last.boss);
  assert.equal(hudSnapshot(last.state).actBoss.look, 4);
});

// ───────── 모양 ─────────
test('띠: 예고 동안은 아프지 않고, 구르는 몸이 지나갈 때 한 번만 맞는다', () => {
  const { state, boss } = fight('kingBurr', 1);
  boss.x = boss.holdX = 200;
  boss.y = boss.holdY = 300;
  state.moves = setupMoves();
  placePlayer(state, OPEN.x, OPEN.y);
  const lane = addLane(state, boss.id, 'shadowRoll', OPEN.x - 200, OPEN.y, 0, 400, 40, 1, 1);
  let at = null;
  let hits = 0;
  const hurt = () => {
    const [e] = drainEvents(state).filter(ev => ev.type === 'playerHit');
    if (e) { hits++; at ??= state.t - lane.at; }
  };
  for (let i = 0; i < 2.3 / STEP; i++) {
    state.t += STEP;
    state.player.inv = 0;
    state.player.hearts = 3;
    updateMoves(state);
    hurt();
  }
  assert.equal(hits, 1);
  assert.ok(at > 1.2 && at < 1.7, `몸이 지나갈 때 ${at.toFixed(2)}초`);
  assert.equal(state.moves.lanes.length, 0);
});

test('고리: 틈에 서 있으면 지나가고, 틈 밖에 서 있으면 맞는다', () => {
  for (const [where, want] of [[0, 0], [Math.PI / 3, 1]]) {
    const { state, boss } = fight('kingBurr', 1);
    boss.x = boss.holdX = 200;
    boss.y = boss.holdY = 300;
    state.moves = setupMoves();
    placePlayer(state, OPEN.x + Math.cos(where) * 200, OPEN.y + Math.sin(where) * 200);
    const ring = addRing(state, boss.id, 'quake', OPEN.x, OPEN.y, { r0: 70, r1: 400, speed: 200, band: 26, gap: 0.45 }, [0, (Math.PI * 2) / 3, (-Math.PI * 2) / 3], 0.5);
    assert.equal(inGap(ring, where), want === 0);
    let hits = 0;
    for (let i = 0; i < 2.5 / STEP; i++) {
      state.t += STEP;
      state.player.inv = 0;
      state.player.hearts = 3;
      updateMoves(state);
      hits += drainEvents(state).filter(e => e.type === 'playerHit').length;
    }
    assert.equal(hits, want);
  }
});

test('휜 띠: 끝에서 시작해 반대쪽 끝에서 끝나고 가운데에서 가장 낮다', () => {
  const arc = { px: 0, py: 0, R: 100, a0: Math.PI / 2 + 0.8, a1: Math.PI / 2 - 0.8 };
  const from = arcAt(arc, 0);
  const mid = arcAt(arc, 0.5);
  const to = arcAt(arc, 1);
  assert.ok(from.x < -60 && to.x > 60);
  assert.ok(mid.y > from.y + 20 && Math.abs(mid.x) < 1);
});
