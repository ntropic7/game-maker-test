// v0.27 불씨 능력(core/embers.js 뽑기 · 고르기, emberRun.js 매 틱, emberMult.js 배율). 오너 테스트 #7 "두세 판 하면 새로운 맛이 안 난다"
// → 한 판에 세 번, 셋 중 하나를 고른다. 숫자보다 움직이는 법이 달라지는 능력이다. 규칙만 본다(그림은 render/emberFx.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, stepNight, drainEvents, chooseCard, claimChest, hudSnapshot, runSummary, rerollCards, STEP } from '../../src/core/sim.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { killEnemy } from '../../src/core/damage.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { gearMult, LIGHT_LEVELS } from '../../src/core/items.js';
import { EMBER_LIST, EMBER_BY_ID, SHIP_PARTS, emberOpenIds, createEmbers, drawEmbers, gainPower, queueEmber } from '../../src/core/embers.js';
import { emberMult } from '../../src/core/emberMult.js';
import { hurtPlayer } from '../../src/core/player.js';
import { EMBER_POWERS, STAGE_STEPS } from '../../src/core/config.js';
import { quietNight, placePlayer, addLine, FROZEN } from './helpers12.js';

const OPEN = { x: 700, y: 1250 };
const HP = 1e6;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

function quiet(powers = [], options = {}) {
  const state = quietNight({ seed: 5, ...options });
  state.player.fireCd = 1e9;
  state.player.inv = 1e9;
  state.lighthouse.hp = 1e6;
  placePlayer(state, OPEN.x, OPEN.y);
  for (const id of powers) gainPower(state, id);
  drainEvents(state);
  return state;
}
function step(state, seconds, input = { x: 0, y: 0 }) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    state.player.fireCd = 1e9;
    stepNight(state, STEP, typeof input === 'function' ? input(state) : input);
    events.push(...drainEvents(state));
  }
  return events;
}
const dummy = (state, x, y, extra = {}) => spawnEnemy(state, 'moth', x, y, { ...FROZEN, hp: HP, maxHp: HP, ...extra });
const lost = enemy => HP - enemy.hp;
const count = (events, type, kind = null) => events.filter(e => e.type === type && (!kind || e.kind === kind)).length;

test('능력 목록: 열아홉. 이름 · 효과 한 줄이 있고(덧붙일 것이 있을 때만 둘째 줄), 단계로 여는 것은 단계 순서대로 늘어난다', () => {
  assert.equal(EMBER_LIST.length, 19); // v0.35 진주 목걸이는 물때와 함께 없어졌다
  assert.equal(new Set(EMBER_LIST.map(e => e.name)).size, 19);
  for (const item of EMBER_LIST) {
    assert.ok(item.line && typeof item.tip === 'string' && EMBER_POWERS[item.id], item.id);
    assert.ok(item.line.length <= 34 && item.tip.length <= 30, `${item.id} 글 길이`);
  }
  const open = [0, 1, 2, 3, 4, 5].map(n => emberOpenIds(n).length);
  for (let i = 1; i < 5; i++) assert.ok(open[i] > open[i - 1], `${i}단계를 깨면 새 능력`);
  assert.equal(open[4], 19);
  assert.equal(STAGE_STEPS.length, 5);
});

test('첫 창: 0.9초 뒤 세 장. 보스 능력은 아직 안 나오고, 지난 판에 본 것은 되도록 빠진다', () => {
  const avoid = ['trail', 'crowd', 'chain']; // 지난 판의 첫 창도 종류마다 한 장이었다
  for (let seed = 1; seed <= 12; seed++) {
    const state = quietNight({ seed, embers: { open: emberOpenIds(0), avoid } });
    step(state, 1.2);
    assert.equal(state.phase, 'cards', `시드 ${seed}`);
    assert.equal(state.cards.offerEmber, true);
    const ids = state.cards.offer.map(c => c.id.replace('ember:', ''));
    assert.equal(new Set(ids).size, 3);
    for (const id of ids) {
      assert.equal(EMBER_BY_ID[id].boss, null, id);
      assert.equal(EMBER_BY_ID[id].step, 0, `${id}은 아직 안 열렸다`);
    }
    // 처음부터 열린 것은 일곱, 셋을 빼도 넷이 남는다
    assert.ok(ids.every(id => !avoid.includes(id)), `지난 판 것 ${ids}`);
  }
});

test('보스 뒤 창: 그 보스의 능력이 꼭 하나(하나만) 들어가고, 가진 것 · 지나친 것은 다시 나오지 않는다', () => {
  for (const [boss, kinds] of [['kingBurr', ['kingBurr']], ['queenSpider', ['kingBurr', 'queenSpider']]]) {
    for (let seed = 1; seed <= 20; seed++) {
      const state = quiet(['trail'], { seed });
      state.embers = { ...state.embers, open: emberOpenIds(0), queue: [], offers: [['trail', 'chain', 'posts']], kinds: [...kinds] };
      queueEmber(state, boss);
      const ids = drawEmbers(state).map(e => e.id);
      assert.equal(ids.length, 3);
      assert.equal(ids.filter(id => EMBER_BY_ID[id].boss === boss).length, 1, `${boss} ${ids}`);
      assert.ok(!ids.includes('trail') && !ids.includes('chain') && !ids.includes('posts'), `지나친 것 ${ids}`);
    }
  }
});

test('고르기: 능력이 켜지고 요약과 HUD에 남는다. 다시 뽑기는 다른 세 장을 준다', () => {
  const state = quietNight({ seed: 9, embers: { open: emberOpenIds(4) } });
  step(state, 1.2);
  const first = state.cards.offer.map(c => c.id);
  state.cards.rerolls = 1;
  assert.equal(rerollCards(state), true);
  const again = state.cards.offer.map(c => c.id);
  assert.ok(again.every(id => !first.includes(id)), `${first} → ${again}`);
  const pick = again[1].replace('ember:', '');
  chooseCard(state, again[1]);
  assert.deepEqual(state.embers.powers, [pick]);
  assert.ok(drainEvents(state).some(e => e.type === 'emberPicked' && e.id === pick));
  assert.deepEqual(hudSnapshot(state).embers.powers.map(p => p.id), [pick]);
  assert.deepEqual(runSummary(state).embers.powers, [pick]);
  step(state, 2);
  assert.notEqual(state.cards.offerEmber, true, '첫 창은 한 번');
});

test('능력이 없는 판 · 첫 판: 창이 열리지 않는다', () => {
  for (const options of [{ embers: null }, { firstNight: true, embers: { open: emberOpenIds(0) } }]) {
    const state = startNight({ seed: 5, firstNight: false, event: null, ...options });
    let seen = false;
    for (let i = 0; i < 60 * 4; i++) {
      stepNight(state, STEP, { x: 0, y: 0 });
      seen = seen || Boolean(state.cards.offerEmber);
    }
    assert.equal(seen, false);
  }
  assert.equal(createEmbers({ open: ['없는 것'] }, false).queue.length, 0);
});

test('배율 능력: 긴 줄의 힘(최대 +60%) · 가벼운 발(줄이 빌 때만) · 욕심쟁이 등불 · 빠른 등대 · 등롱 포대', () => {
  const crowd = quiet(['crowd']);
  addLine(crowd, 10);
  assert.ok(near(emberMult(crowd, 'damage'), 1.3));
  assert.ok(near(gearMult(crowd, 'damage') / gearMult(quiet(), 'damage'), 1.3));
  addLine(crowd, 40);
  assert.ok(near(emberMult(crowd, 'damage'), 1.6));
  const solo = quiet(['solo']);
  assert.ok(near(emberMult(solo, 'damage'), 1.4) && near(emberMult(solo, 'speed'), 1.15));
  addLine(solo, 1);
  assert.equal(emberMult(solo, 'damage'), 1);
  assert.equal(emberMult(solo, 'speed'), 1);
  const greed = quiet(['greed']);
  assert.ok(near(emberMult(greed, 'mote'), 1.6) && near(emberMult(greed, 'crowdRate'), 1.12));
  assert.ok(near(emberMult(quiet(['quick']), 'recharge'), 0.5));
  assert.ok(near(emberMult(quiet(['posts']), 'lantern'), 2));
});

test('유리 등불: 공격력 +60%, 최대 하트 3개로 준다', () => {
  const state = quiet();
  state.player.maxHearts = 5;
  state.player.hearts = 5;
  gainPower(state, 'glass');
  assert.equal(state.player.maxHearts, 3);
  assert.equal(state.player.hearts, 3);
  assert.ok(near(emberMult(state, 'damage'), 1.6));
});

test('불 발자국: 걸은 자리에 불길이 남아 뒤따르는 적을 태운다. 서 있으면 늘지 않는다', () => {
  const state = quiet(['trail']);
  step(state, 0.5);
  assert.equal(state.embers.trail.length, 0);
  const behind = dummy(state, OPEN.x + 40, OPEN.y);
  step(state, 1.2, { x: 1, y: 0 });
  assert.ok(state.embers.trail.length >= 5);
  assert.ok(lost(behind) > 0);
  step(state, EMBER_POWERS.trail.life + 0.2);
  assert.equal(state.embers.trail.length, 0, '불길은 꺼진다');
});

test('연쇄 폭발: 처치한 자리가 가끔 터져 둘레가 함께 다친다', () => {
  const state = quiet(['chain']);
  const around = dummy(state, OPEN.x + 150, OPEN.y);
  let blasts = 0;
  for (let i = 0; i < 60; i++) {
    killEnemy(state, dummy(state, OPEN.x + 130, OPEN.y), 'shot');
    blasts += count(step(state, 0.15), 'emberBlast', 'chain');
  }
  assert.ok(blasts >= 4 && blasts <= 24, `60마리에 ${blasts}번`);
  assert.ok(lost(around) > 0);
});

test('등롱 포대: 켜진 등롱이 가까운 적에게 불덩이를 쏜다', () => {
  const state = quiet(['posts']);
  const lantern = state.lanterns[0];
  lantern.lit = true;
  lantern.litUntil = state.t + 60;
  const enemy = dummy(state, lantern.x + 120, lantern.y);
  const events = step(state, 3);
  assert.ok(count(events, 'emberBlast', 'posts') >= 2);
  assert.ok(lost(enemy) > 0);
});

test('걷는 등대: 맡긴 뒤 한동안 내 둘레가 되풀이해 터진다. 많이 맡길수록 오래간다', () => {
  const run = n => {
    const state = quiet(['walker']);
    const enemy = dummy(state, OPEN.x + 90, OPEN.y);
    step(state, 0.1);
    state.stats.banks += 1;
    state.stats.bankLog.push({ n });
    const events = step(state, 14);
    assert.ok(count(events, 'emberBlast', 'walker') >= 6);
    assert.ok(lost(enemy) > 0);
    return events.find(e => e.type === 'emberWalk').dur;
  };
  assert.ok(run(10) > run(1));
});

test('레벨업 폭죽: 레벨이 오르면 폭죽이 쏟아진다', () => {
  const state = quiet(['popup']);
  for (let i = 0; i < 12; i++) dummy(state, OPEN.x + Math.cos(i) * 150, OPEN.y + Math.sin(i) * 150);
  step(state, 0.1);
  state.level += 1;
  assert.ok(count(step(state, 2), 'emberBlast', 'popup') >= EMBER_POWERS.popup.count);
  // 끝 레벨에 닿은 뒤에도 빛을 한 레벨만큼 더 모으면 터진다(마지막 보스전에서 멎지 않게)
  const last = LIGHT_LEVELS.length;
  state.level = last + 1;
  state.light = LIGHT_LEVELS[last - 1];
  step(state, 2); // 끝 레벨로 오르며 터지는 것은 흘려보낸다
  assert.equal(count(step(state, 2), 'emberBlast', 'popup'), 0);
  state.light += LIGHT_LEVELS[last - 1] - LIGHT_LEVELS[last - 2];
  assert.ok(count(step(state, 2), 'emberBlast', 'popup') >= EMBER_POWERS.popup.count);
});

test('빛 구슬: 잡은 나방이 가끔 빛 구슬로 변해 적에게 날아가 터진다', () => {
  const state = quiet(['friend']);
  const target = dummy(state, OPEN.x + 160, OPEN.y);
  let friends = 0;
  let blasts = 0;
  for (let i = 0; i < 70; i++) {
    killEnemy(state, dummy(state, OPEN.x - 100, OPEN.y), 'shot');
    const events = step(state, 0.12);
    friends += count(events, 'emberFriend');
    blasts += count(events, 'emberBlast', 'friend');
  }
  assert.ok(friends >= 3, `친구 ${friends}`);
  assert.ok(blasts >= 1);
  assert.ok(lost(target) > 0);
  assert.ok(state.embers.friends.length <= EMBER_POWERS.friend.max);
});

test('모닥불: 멈춰 서면 불 고리가 자라고, 걸으면 줄어든다', () => {
  const state = quiet(['stand']);
  const enemy = dummy(state, OPEN.x + 110, OPEN.y);
  step(state, 1);
  const early = state.embers.fire.r;
  step(state, 2.5);
  assert.ok(state.embers.fire.r > early && early > 0);
  assert.ok(lost(enemy) > 0);
  step(state, 1.2, { x: 1, y: 0 });
  assert.equal(state.embers.fire.r, 0);
});

test('빛 화살: 6초마다, 그리고 맞을 때 화살이 사방으로 나간다', () => {
  const state = quiet(['spikes']);
  const ring = Array.from({ length: 10 }, (_, i) => dummy(state, OPEN.x + Math.cos(i * 0.628) * 120, OPEN.y - 12 + Math.sin(i * 0.628) * 120));
  const timed = step(state, 8);
  assert.equal(count(timed, 'emberSpikes'), 2, '첫 1.5초와 그 6초 뒤');
  assert.ok(ring.filter(e => lost(e) > 0).length >= 5);
  state.player.inv = 0;
  state.player.hearts = state.player.maxHearts = 5;
  hurtPlayer(state, OPEN.x + 10, OPEN.y);
  const hurt = step(state, 0.2).find(e => e.type === 'emberSpikes');
  assert.equal(hurt?.n, EMBER_POWERS.spikes.hurtCount);
});

test('불덩이: 화면 안을 튕겨 다니며 부딪힌 적을 때리고 밀어낸다', () => {
  const state = quiet(['roller']);
  const crowd = [];
  for (let x = -150; x <= 150; x += 50) for (let y = -200; y <= 200; y += 50) crowd.push(dummy(state, OPEN.x + x, OPEN.y + y));
  const events = step(state, 5);
  assert.ok(count(events, 'emberBounce') >= 3);
  assert.ok(crowd.filter(e => lost(e) > 0).length >= 8);
  const ball = state.embers.roller;
  assert.ok(Math.abs(ball.x - state.player.x) <= EMBER_POWERS.roller.halfW + 40 && Math.abs(ball.y - state.player.y) <= EMBER_POWERS.roller.halfH + 40, '화면 안');
});

test('끈끈이: 지나간 자리의 적은 느려지고 피해를 30% 더 받는다', () => {
  const state = quiet(['webs']);
  step(state, 1.5, { x: 1, y: 0 });
  assert.ok(state.embers.webs.length >= 2);
  const web = state.embers.webs[0];
  const caught = dummy(state, web.x, web.y);
  const free = dummy(state, web.x, web.y + 300);
  step(state, 0.2);
  assert.ok(caught.snaredUntil > state.t - 0.01);
  assert.ok(!(free.snaredUntil > 0));
});

test('종이비행기: 세 대가 머리 위를 돌다가 가까운 적을 들이받는다', () => {
  const state = quiet(['brood']);
  const enemy = dummy(state, OPEN.x + 90, OPEN.y);
  const events = step(state, 4);
  assert.equal(state.embers.brood.length, 3);
  assert.ok(count(events, 'emberBite') >= 4);
  assert.ok(lost(enemy) > 0);
});

// v0.33 갯마을 보스의 능력
test('파도타기: 달릴수록 빨라지고, 멈추면 달린 만큼 큰 물결이 적을 밀어낸다. 잠깐 걷다 멈추면 터지지 않는다', () => {
  const state = quiet(['surf']);
  step(state, 0.3, { x: 1, y: 0 });
  assert.equal(count(step(state, 0.4), 'emberBlast', 'surf'), 0, '짧게 걸으면 그냥 멈춘다');
  step(state, 0.4, { x: 1, y: 0 });
  const slow = Math.hypot(state.player.vx, state.player.vy);
  step(state, 2.4, s => ({ x: Math.cos(s.t), y: Math.sin(s.t) }));
  const fast = Math.hypot(state.player.vx, state.player.vy);
  assert.ok(fast > slow * 1.15, `${slow} → ${fast}`);
  const enemy = dummy(state, state.player.x + 70, state.player.y);
  const wave = step(state, 0.5).find(e => e.type === 'emberBlast' && e.kind === 'surf');
  assert.ok(wave && wave.r > 150, `${wave?.r}`);
  assert.ok(lost(enemy) > 0);
  assert.equal(state.embers.surf.k, 0);
});

test('물방울 방패: 하트 대신 방패가 터지고, 20초 뒤에 다시 생긴다', () => {
  const state = quiet(['guard']);
  step(state, 0.1);
  const hearts = state.player.hearts;
  state.player.inv = 0;
  assert.equal(hurtPlayer(state, 'moth'), true);
  assert.equal(state.player.hearts, hearts);
  assert.equal(state.stats.heartsLost, 0);
  const events = step(state, 0.2);
  assert.equal(count(events, 'emberBlast', 'guard'), 1);
  state.player.inv = 0;
  hurtPlayer(state, 'moth');
  assert.equal(state.player.hearts, hearts - 1, '방패가 없는 동안은 다친다');
  assert.equal(count(step(state, EMBER_POWERS.guard.every), 'emberGuard'), 1);
  assert.equal(state.embers.guard.up, true);
});

test('물 소용돌이: 흩어진 적을 한곳으로 모은다. 보스는 끌려오지 않는다', () => {
  const state = quiet(['swirl']);
  const crowd = Array.from({ length: 8 }, (_, i) => dummy(state, OPEN.x + 120 + Math.cos(i * 0.785) * 84, OPEN.y + Math.sin(i * 0.785) * 84, { frozen: false }));
  const spread = () => {
    const cx = crowd.reduce((n, e) => n + e.x, 0) / crowd.length;
    const cy = crowd.reduce((n, e) => n + e.y, 0) / crowd.length;
    return crowd.reduce((n, e) => n + Math.hypot(e.x - cx, e.y - cy), 0) / crowd.length;
  };
  const before = spread();
  const events = step(state, EMBER_POWERS.swirl.first + EMBER_POWERS.swirl.dur + 0.1);
  assert.equal(count(events, 'emberSwirl'), 1);
  assert.ok(spread() < before * 0.7, `${before} → ${spread()}`);
  assert.ok(crowd.filter(e => lost(e) > 0).length >= 4);
  // 둘러싸였을 때 내 발밑으로 끌어오지 않는다
  const around = quiet(['swirl']);
  for (let i = 0; i < 12; i++) dummy(around, OPEN.x + Math.cos(i * 0.52) * 90, OPEN.y + Math.sin(i * 0.52) * 90, { frozen: false });
  step(around, EMBER_POWERS.swirl.first + 0.1);
  assert.equal(around.embers.swirl.on, true);
  assert.ok(Math.hypot(around.embers.swirl.x - around.player.x, around.embers.swirl.y - around.player.y) >= EMBER_POWERS.swirl.away - 1);
});

test('능력 처치는 em- 이름으로 센다(무기 원인과 섞이지 않게)', () => {
  const state = quiet(['trail', 'brood', 'spikes']);
  for (let i = 0; i < 30; i++) spawnEnemy(state, 'moth', OPEN.x + Math.cos(i) * 80, OPEN.y + Math.sin(i) * 80, { ...FROZEN, hp: 3, maxHp: 3 });
  step(state, 6, s => ({ x: Math.cos(s.t * 2), y: Math.sin(s.t * 2) }));
  const causes = Object.keys(state.stats.byCause).filter(key => key.startsWith('em-'));
  assert.ok(causes.length >= 1, `${Object.keys(state.stats.byCause)}`);
});

test('봇 한 판(셋 모두 켠 판): 같은 시드면 같은 판이고, 능력마다 오류 없이 돈다', () => {
  const play = (powers, seed) => {
    const state = startNight({ seed, firstNight: false, event: null, embers: { open: emberOpenIds(4) } });
    state.t = 200;
    for (const id of powers) gainPower(state, id);
    const bot = createBot(STRATEGIES.balanced);
    for (let i = 0; i < 60 * 20 && state.phase !== 'ended'; i++) {
      state.player.inv = 1;
      if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
      else if (state.phase === 'chest') claimChest(state);
      stepNight(state, STEP, bot.input(state));
      drainEvents(state);
    }
    return JSON.stringify([state.stats.kills, state.stats.byCause, Math.round(state.player.x * 1000), state.embers.powers]);
  };
  const ids = EMBER_LIST.map(e => e.id);
  for (let i = 0; i < ids.length; i += 4) {
    const set = ids.slice(i, i + 4);
    assert.equal(play(set, 21 + i), play(set, 21 + i), set.join());
  }
});

test('v0.39 한 창의 세 장은 종류가 모두 다르다: 보스 능력(공격 · 몸 · 마을)도 거북 장비(공격 · 배 · 등대)도(오너 테스트 #15 "한종류씩 세종류만")', () => {
  for (const item of EMBER_LIST) assert.ok(['hit', 'self', 'home'].includes(item.kind), item.id);
  const spread = list => new Set(list.map(item => item.kind)).size;
  for (const [kinds, boss] of [[['kingBurr'], 'kingBurr'], [['kingBurr', 'queenSpider'], 'queenSpider']]) for (const cleared of [0, 2, 4]) for (let seed = 1; seed <= 20; seed++) {
    const state = quiet([], { seed });
    state.embers = { ...state.embers, open: emberOpenIds(cleared), queue: [], offers: [], kinds: [...kinds] };
    queueEmber(state, boss);
    const offer = drawEmbers(state);
    assert.equal(spread(offer), 3, offer.map(item => `${item.id}:${item.kind}`).join(' '));
  }
  // 바다에서는 다섯 번 고른다. 고른 것은 빠지고, 남은 종류가 셋이면 늘 셋이 나온다
  for (let seed = 1; seed <= 20; seed++) {
    const state = quietNight({ seed, night: 'shore', draft: { open: null }, embers: { open: emberOpenIds(0) } });
    for (let n = 0; n < 5; n++) {
      state.embers.queue = [{ from: null }];
      const offer = drawEmbers(state);
      const left = spread(SHIP_PARTS.filter(item => !state.embers.powers.includes(item.id)));
      assert.deepEqual([offer.length, spread(offer)], [3, left], offer.map(item => `${item.id}:${item.kind}`).join(' '));
      if (n < 3) assert.equal(left, 3, '세 번째 창까지는 어느 종류도 바닥나지 않는다');
      state.embers.offers.push(offer.map(item => item.id));
      state.embers.powers.push(offer[seed % 3].id);
    }
  }
});
