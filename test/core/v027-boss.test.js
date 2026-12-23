// v0.27 보스(오너 테스트 #7 "보스몹이 주는 멋있음, 웅장함은 안 느껴진다"): 내려찍기(bossLeap.js) · 순식간에 녹지 않기(damage.soakBoss) ·
// 등대 불씨 되찾기(emberState.js)와 그 뒤에 열리는 능력 창. 그림과 연출은 render/bossStage.js라 여기서는 규칙과 사건만 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepNight, drainEvents, chooseCard, claimChest, STEP } from '../../src/core/sim.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { spawnBoss } from '../../src/core/boss.js';
import { damageEnemy, damageBoss, killEnemy } from '../../src/core/damage.js';
import { emberOpenIds, EMBER_BY_ID } from '../../src/core/embers.js';
import { EMBER_CARD_HOLD } from '../../src/core/emberState.js';
import { LEAP, BOSS_SOAK, BOSS } from '../../src/core/config.js';
import { night, clearWorld } from './helpers.js';
import { quietNight, placePlayer } from './helpers12.js';

const SPOT = { x: 480, y: 900 };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

function arena(options = {}) {
  const state = quietNight({ seed: 5, ...options });
  state.player.fireCd = 1e9;
  state.lighthouse.hp = 1e6;
  placePlayer(state, SPOT.x, SPOT.y);
  drainEvents(state);
  return state;
}
// 세 막 보스 가운데 하나를 피오 옆에 세운다(체력은 최대의 share)
function boss(state, kind, share, dx = 150) {
  let b;
  if (kind === 'beetle') {
    spawnBoss(state);
    b = state.boss;
    b.state = 'walk';
  } else {
    b = spawnMidboss(state, kind);
    b.state = 'walk';
    b.holdX = SPOT.x + dx;
    b.holdY = SPOT.y;
  }
  b.x = SPOT.x + dx;
  b.y = SPOT.y;
  b.timer = 0.2;
  b.hp = b.maxHp * share;
  return b;
}
function step(state, seconds, input = { x: 0, y: 0 }, each = null) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    stepNight(state, STEP, typeof input === 'function' ? input(state) : input);
    const fresh = drainEvents(state);
    events.push(...fresh);
    if (each && each(state, fresh)) break;
  }
  return events;
}
const has = type => (state, events) => events.some(e => e.type === type);

for (const kind of ['kingBurr', 'queenSpider', 'beetle']) {
  test(`내려찍기(${kind}): 체력 절반 아래에서 웅크림 → 뛰어오름 → 쿵. 뜬 동안에는 맞지 않는다`, () => {
    const state = arena();
    state.player.inv = 1e9;
    const b = boss(state, kind, 0.45);
    const crouch = step(state, 20, { x: 0, y: 0 }, has('bossLeap'));
    const at = crouch.find(e => e.type === 'bossLeap');
    assert.ok(at, '20초 안에 뛴다');
    assert.equal(at.kind, kind);
    const t0 = state.t;
    step(state, LEAP.crouch + 0.2, { x: 0, y: 0 }, has('bossLeapUp'));
    assert.equal(b.airborne, true, '떠올랐다');
    const hp = b.hp;
    if (kind === 'beetle') assert.equal(damageBoss(state, 500, 'shot'), 0);
    else damageEnemy(state, b, 500, 'shot');
    assert.equal(b.hp, hp, '허공에서는 다치지 않는다');
    const land = step(state, LEAP.air + LEAP.drop + 0.4, { x: 0, y: 0 }, has('bossSlam'));
    const slam = land.find(e => e.type === 'bossSlam');
    assert.ok(slam, '떨어졌다');
    assert.ok(near(state.t - t0, LEAP.crouch + LEAP.air + LEAP.drop, 0.12), `걸린 시간 ${(state.t - t0).toFixed(2)}`);
    assert.equal(slam.r, LEAP.r);
    assert.equal(b.airborne, false);
    if (kind === 'beetle') assert.ok(damageBoss(state, 50, 'shot') > 0);
    else {
      damageEnemy(state, b, 50, 'shot');
      assert.ok(b.hp < hp, '내려앉으면 다시 맞는다');
    }
  });
}

test('내려찍기: 체력이 절반보다 많으면 뛰지 않는다', () => {
  const state = arena();
  state.player.inv = 1e9;
  boss(state, 'kingBurr', 0.9);
  assert.equal(step(state, 14).filter(e => e.type === 'bossLeap').length, 0);
});

test('내려찍기: 가만히 서 있으면 하트를 잃고, 예고 원 밖으로 걸으면 안 맞는다', () => {
  const run = walk => {
    const state = arena();
    boss(state, 'kingBurr', 0.45);
    state.player.inv = 1e9;
    step(state, 20, { x: 0, y: 0 }, has('bossLeapUp'));
    state.player.inv = 0;
    state.hazards.length = 0;
    const mb = state.enemies.find(e => e.midboss);
    const hearts = state.player.hearts;
    step(state, LEAP.air + LEAP.drop + 0.1, s => {
      s.enemies.forEach(e => { if (!e.midboss) e.dead = true; });
      return walk && mb.state === 'leapDrop' ? { x: -1, y: 0 } : { x: 0, y: 0 };
    }, has('bossSlam'));
    step(state, 0.05);
    return hearts - state.player.hearts;
  };
  assert.equal(run(false), 1);
  assert.equal(run(true), 0);
});

test('막 보스 체력: 한꺼번에 큰 피해가 몰려도 초당 정해진 만큼을 넘는 몫은 5분의 1만 깎인다', () => {
  const state = arena();
  const mb = boss(state, 'kingBurr', 1);
  const full = mb.maxHp;
  damageEnemy(state, mb, full * 0.5, 'shot');
  const cap = BOSS_SOAK.perSec * BOSS_SOAK.burst;
  assert.ok(near((full - mb.hp) / full, cap + (0.5 - cap) * BOSS_SOAK.over, 1e-6), `깎인 몫 ${((full - mb.hp) / full).toFixed(3)}`);
  // 등대 폭발은 세지 않는다: 주민을 많이 맡긴 큰 한 방은 그대로 들어간다
  const before = mb.hp;
  damageEnemy(state, mb, full * 0.2, 'burst');
  assert.ok(near(before - mb.hp, full * 0.2, 1e-6));
});

test('막 보스 체력: 기절한 장수풍뎅이와 막이 없는 밤은 줄이지 않는다', () => {
  const state = arena();
  const b = boss(state, 'beetle', 1);
  b.state = 'stun';
  const dealt = damageBoss(state, b.maxHp * 0.2, 'shot');
  assert.ok(near(dealt, b.maxHp * 0.2 * BOSS.stunMultiplier, 1e-6));
  const first = quietNight({ seed: 5, firstNight: true });
  if (!first.night.acts) {
    const mb = spawnMidboss(first);
    mb.state = 'walk';
    const hp = mb.hp;
    damageEnemy(first, mb, mb.maxHp * 0.5, 'shot');
    assert.ok(near(hp - mb.hp, mb.maxHp * 0.5, 1e-6));
  }
});

// 진행자를 켠 밤을 첫 보스 직전으로 옮긴다
function actNight(embers) {
  const state = night({ seed: 5, event: null, embers });
  clearWorld(state);
  state.line.length = 0;
  state.director.quiet = false;
  state.director.namedDone = { dodam: true, rang: true };
  state.player.fireCd = 1e9;
  state.player.inv = 1e9;
  state.lighthouse.hp = 1e6;
  drainEvents(state);
  return state;
}
const pickAny = state => {
  state.lighthouse.hp = 1e6;
  if (state.phase === 'chest') claimChest(state);
  if (state.phase === 'cards') chooseCard(state, (state.cards.offer.find(c => c.id !== 'firework') || state.cards.offer[0]).id);
  return { x: 0, y: 0 };
};

test('불씨 되찾기: 왕밤송이를 쓰러뜨리면 불씨 1/3, 날아오는 것을 본 뒤 왕밤송이 능력이 든 창이 열린다', () => {
  const state = actNight({ open: emberOpenIds(0) });
  step(state, 3, pickAny);
  assert.equal(state.embers.powers.length, 1, '시작하자마자 첫 능력');
  state.t = 165;
  step(state, 12, pickAny, s => s.enemies.some(e => e.midboss && e.state !== 'enter'));
  const mb = state.enemies.find(e => e.midboss);
  assert.equal(mb.kind, 'kingBurr');
  state.lost.length = 0;
  killEnemy(state, mb, 'shot');
  const killedAt = state.t;
  const events = [...drainEvents(state)];
  const gained = () => events.find(e => e.type === 'emberGained');
  if (!gained()) events.push(...step(state, 0.2));
  assert.deepEqual([gained().n, gained().kind], [1, 'kingBurr']);
  assert.equal(state.embers.got, 1);
  step(state, 8, s => { s.lighthouse.hp = 1e6; if (s.phase === 'chest') claimChest(s); return { x: 0, y: 0 }; }, s => s.phase === 'cards');
  assert.equal(state.phase, 'cards');
  assert.ok(state.t - killedAt >= EMBER_CARD_HOLD - 0.05, `창까지 ${(state.t - killedAt).toFixed(2)}초`);
  // 레벨업 창이 먼저 밀려 있을 수 있다: 능력 창이 나올 때까지 고른다
  for (let i = 0; i < 40 && !state.cards.offerEmber; i++) {
    pickAny(state);
    step(state, 0.4);
  }
  assert.equal(state.cards.offerEmber, true, '능력 창');
  assert.equal(state.cards.offer.length, 3);
  assert.ok(state.cards.offer.some(c => EMBER_BY_ID[c.id.replace(/^ember:/, '')]?.boss === 'kingBurr'), '왕밤송이 능력이 꼭 하나');
});

test('불씨 능력이 없는 판(옛 테스트)은 막 보스 뒤에 예전처럼 막 선물이 온다', () => {
  const state = actNight(null);
  state.t = 165;
  step(state, 12, pickAny, s => s.enemies.some(e => e.midboss && e.state !== 'enter'));
  const mb = state.enemies.find(e => e.midboss);
  killEnemy(state, mb, 'shot');
  step(state, 6, s => { s.lighthouse.hp = 1e6; if (s.phase === 'chest') claimChest(s); return { x: 0, y: 0 }; }, s => s.phase === 'cards');
  assert.equal(state.phase, 'cards');
  assert.ok(!state.cards.offerEmber);
  assert.equal(state.embers.got, 1, '되찾은 불씨 수는 센다');
});
