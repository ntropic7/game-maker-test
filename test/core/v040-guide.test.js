// v0.40 처음 겪는 공격의 안내(src/core/guide.js · src/guidePlay.js). 오너 테스트 #16
//   "보스가 액션할때 처음나오는 패턴은 어떻게 하라는 가이드는 있어야해. 뭐 상호작용이있는데 어떻게 하라는건지 모르니까."
// 안내는 글만 있으면 안 된다. 가리키는 곳으로 가면 정말 안 맞아야 한다: 보스를 세워 놓고 공격마다 해 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, chooseCard, drainEvents, startNight, stepNight } from '../../src/core/sim.js';
import { BOSSES, BOSS_SPECIAL } from '../../src/core/config.js';
import { spawnBoss } from '../../src/core/boss.js';
import { startDawn } from '../../src/core/lighthouse.js';
import { emberOpenIds } from '../../src/core/embers.js';
import { GUIDE, GUIDE_BOOK, guideFor, guideLive, guideOf, guideOpen, guideSpot, guideWatch } from '../../src/core/guide.js';
import { uiCodexView } from '../../src/ui/bag.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { callTwisters, twisterAt } from '../../src/core/twister.js';
import { voyBossSpawn } from '../../src/core/voyageBoss.js';
import { VOYAGE, VOYAGE_BOSS, VOYAGE_ROUTE } from '../../src/core/voyageTable.js';
import { createGuide } from '../../src/guidePlay.js';
import { LH, placePlayer, quietNight } from './helpers12.js';

const SEEDS = 5;
// 공격 → [보스, 단계, 그 공격을 부르는 법]
const LAND = {
  nova: ['kingBurr', 1, b => { b.novaCd = 0; }], roll: ['kingBurr', 1, b => { b.chargeCd = 0; }], spiral: ['kingBurr', 1, b => { b.phase2 = true; b.spiralCd = 0; }], leap: ['kingBurr', 1, b => { b.phase2 = true; b.leapCd = 0; }],
  rolls: ['kingBurr', 2, b => { b.spCd = 0; }], burrRain: ['kingBurr', 3, b => { b.spCd = 0; }], shadows: ['kingBurr', 4, b => { b.spCd = 0; }], thorns: ['kingBurr', 5, b => { b.spCd = 0; }],
  lash: ['queenSpider', 1, b => { b.pullCd = 0; }], swing: ['queenSpider', 2, b => { b.spCd = 0; }], pounce: ['queenSpider', 4, b => { b.spCd = 0; }], jail: ['queenSpider', 5, b => { b.spCd = 0; }],
  charge: ['beetle', 1, b => { b.chargeTimer = 0; }], ash: ['beetle', 1, b => { b.ashTimer = 0; }], wings: ['beetle', 2, b => { b.spCd = 0; }], starRows: ['beetle', 3, b => { b.spCd = 0; }], fireRun: ['beetle', 4, b => { b.spCd = 0; }], quake: ['beetle', 5, b => { b.spCd = 0; }],
};
const SEA = { slam: 'kingCrab', barrels: 'kingCrab', sweep: 'kingCrab', surge: 'kingCrab', dash: 'kingCrab', slap: 'kingOcto', pillars: 'kingOcto', spin: 'kingOcto', pass: 'imugi', spit: 'imugi', thunder: 'imugi', coil: 'imugi', beams: 'imugi' };
const NAME = { spin: 'whirl' };
const CDS = ['chargeCd', 'novaCd', 'spiralCd', 'pullCd', 'summonCd', 'fanCd', 'chargeTimer', 'ashTimer', 'spCd', 'leapCd'];

function land(id, seed) {
  const [kind, step, call] = LAND[id];
  const state = quietNight({ seed, firstNight: false, night: 'orchard', step, difficulty: step === 5 ? 'deep' : 'normal', experiment: 'bullets' });
  state.lighthouse.hp = state.lighthouse.maxHp = 1e6;
  const { last } = BOSSES[kind];
  placePlayer(state, last ? LH.x + 40 : 800, last ? LH.y + 200 : 1500);
  if (last) spawnBoss(state);
  const boss = last ? state.boss : spawnMidboss(state, kind);
  boss.hp = boss.maxHp = 1e9;
  for (let i = 0; i < 300 && boss.state === 'enter'; i++) stepNight(state, STEP, { x: 0, y: 0 });
  if (last) Object.assign(boss, { x: LH.x - 120, y: LH.y + 60 });
  Object.assign(boss, { state: 'walk', timer: 0 });
  for (const key of CDS) if (key in boss || key === 'spCd' || key === 'leapCd') boss[key] = 99;
  const a = seed * 1.7;
  const d = 120 + (seed * 37) % 90;
  placePlayer(state, boss.x + Math.cos(a) * d, boss.y + Math.sin(a) * d);
  boss.spN = 0;
  call(boss);
  state.player.hearts = state.player.maxHearts = 1e6;
  drainEvents(state);
  return { state, hold: () => { for (const key of CDS) if (key in boss && boss.state !== 'walk') boss[key] = Math.max(boss[key], 50); } };
}
function sea(move, seed, step = 1) {
  const kind = SEA[move];
  const state = startNight({ seed, night: 'shore', step, difficulty: 'normal', firstNight: false, experiment: null, embers: { open: emberOpenIds(4) }, draft: {} });
  Object.assign(state.voyage.route, { phase: 'boss', until: 1e9, then: null, frontAt: 1e9, fryAt: 1e9, act: VOYAGE_ROUTE.findIndex(item => item.boss === kind) + 1 });
  state.act = state.voyage.route.act;
  state.embers.queue = [];
  state.draft.start = false;
  state.t = 100;
  const a = seed * 1.7;
  const d = 130 + (seed * 37) % 110;
  Object.assign(state.player, { x: VOYAGE.home.x + Math.cos(a) * d * 1.1, y: VOYAGE.home.y + Math.abs(Math.sin(a)) * d + 20, vx: 0, vy: 0, hearts: 1e6, maxHearts: 1e6 });
  const boss = voyBossSpawn(state, kind);
  boss.hp = boss.maxHp = 1e9;
  const hold = () => {
    boss.extraAt = boss.swimAt = 1e9;
    state.voyage.waveAt = 1e9;
    Object.assign(state.voyage.route, { t: 0, fryAt: 1e9, frontAt: 1e9 });
    for (const e of state.enemies) if (!e.midboss && !e.bossPart) e.dead = e.dissolved = true;
  };
  for (let i = 0; i < 180; i++) { hold(); stepNight(state, STEP, { x: 0, y: 0 }); if (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id); }
  for (const part of boss.part) part.dead = part.dissolved = true;
  state.hazards.length = state.enemyShots.length = boss.arms.length = boss.part.length = 0;
  state.moves = null;
  Object.assign(boss, { state: 'walk', timer: 0, sp: null, airborne: false, lane: null, deckAt: VOYAGE_BOSS[kind].deck.indexOf(move) });
  drainEvents(state);
  return { state, hold };
}
// 안내가 열린 뒤부터 그 공격이 끝날 때까지. follow = 가리키는 곳으로 간다(0.16초 늦은 손), 아니면 서 있는다
function play({ state, hold }, id, follow) {
  let g = null;
  let input = { x: 0, y: 0 };
  const hands = [];
  const hits = [];
  for (let i = 0; i < 10 / STEP; i++) {
    hold();
    state.player.fireCd = 1e9;
    state.player.inv = Math.min(state.player.inv, 0.4);
    for (const weapon of state.weapons || []) weapon.cd = 1e9;
    stepNight(state, STEP, follow ? input : { x: 0, y: 0 });
    if (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id);
    for (const e of drainEvents(state)) {
      if (e.type === 'playerHit' && g) hits.push(e.cause);
      if (!g && guideOf(state, e) === id) g = guideOpen(state, id, e);
    }
    if (!g) continue;
    if (!guideLive(state, g)) break;
    const spot = guideSpot(state, g);
    const dx = spot && spot.kind === 'go' ? spot.x - state.player.x : 0;
    const dy = spot && spot.kind === 'go' ? spot.y - state.player.y : 0;
    const d = Math.hypot(dx, dy);
    const ease = d > 5 ? Math.min(1, d / 64) / d : 0;
    hands.push({ at: state.t + 0.16, x: dx * ease, y: dy * ease });
    while (hands.length && hands[0].at <= state.t) input = hands.shift();
  }
  return { opened: Boolean(g), hits, g };
}

test('보스 여섯의 공격은 하나도 빠짐없이 안내가 있다', () => {
  const moves = [...Object.values(BOSS_SPECIAL.byStep).flat()];
  for (const spec of Object.values(VOYAGE_BOSS)) moves.push(...spec.deck, ...spec.deck2);
  assert.ok(moves.length > 50);
  assert.deepEqual([...new Set(moves)].filter(move => !GUIDE[NAME[move] || move]), []);
  // 기본 공격
  for (const id of ['nova', 'roll', 'spiral', 'leap', 'fan', 'lash', 'brood', 'charge', 'ash', 'stone', 'stun']) assert.ok(GUIDE[id], id);
});

test('안내는 두 줄: 무엇이 오나(~니다), 어떻게 하나(~하세요). 폰에서 한눈에 읽히게 짧다', () => {
  for (const [id, { what, order }] of Object.entries(GUIDE)) {
    assert.match(what, /니다$/, id);
    assert.match(order, /세요$/, id);
    assert.ok(what.length <= 22, `${id}: ${what} (${what.length})`);
    assert.ok(order.length <= 18, `${id}: ${order} (${order.length})`);
  }
});

test('과수원 보스: 가리키는 곳으로 가면 맞지 않고, 서 있으면 맞는다', () => {
  for (const id of Object.keys(LAND)) {
    let hurt = 0;
    let still = 0;
    let opened = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const go = play(land(id, seed), id, true);
      opened += go.opened;
      hurt += go.hits.length > 0;
      still += play(land(id, seed), id, false).hits.length > 0;
    }
    assert.ok(opened >= 3, `${id}: 안내가 열린 판 ${opened}`); // 앞에 석등이 있는 돌진은 "석등 뒤에 서서"(stone)가 대신 열린다
    assert.equal(hurt, 0, `${id}: 안내대로 갔는데 맞은 판 ${hurt}`);
    assert.ok(still >= 2, `${id}: 서 있어도 안 맞으면 안내할 까닭이 없다(${still})`);
  }
});

// 3단계부터는 보스 곁에 다른 적도 있다. 보스의 공격만 보고 고르던 때는 4, 5단계에서 여섯 번에 한 번꼴로 박쥐나 멧돼지가 달려올 붉은 길 안을 "여기"라고 가리켰다
test('갈 곳은 다른 적의 붉은 자리가 아니다: 박쥐와 멧돼지가 지나갈 길, 별똥별, 메뚜기가 내려앉을 자리', () => {
  let tried = 0;
  for (const id of ['nova', 'roll', 'rolls', 'lash', 'thorns']) for (let seed = 1; seed <= 4; seed++) {
    const { state } = land(id, seed);
    let g = null;
    for (let i = 0; i < 8 / STEP && !g; i++) {
      stepNight(state, STEP, { x: 0, y: 0 });
      for (const e of drainEvents(state)) if (!g && guideOf(state, e) === id) g = guideOpen(state, id, e);
    }
    assert.ok(g, `${id} 씨앗 ${seed}: 안내가 열린다`);
    const { x, y } = guideSpot(state, g);
    const look = () => guideSpot(state, guideOpen(state, id, { dur: 1 }));
    const off = spot => Math.hypot(spot.x - x, spot.y - y);
    const calm = { stepRun: state.stepRun, foes: state.enemies.length, hazards: state.hazards.length };
    // 박쥐 떼의 길: 3초 뒤에 날아들어도 지금 붉게 보인다
    const a = seed * 0.9;
    state.stepRun = { ...calm.stepRun, lanes: [{ x, y, angle: a, w: 131, len: 1120, from: state.t, go: state.t + 3, until: state.t + 5 }] };
    const bat = look();
    assert.ok(Math.abs((bat.x - x) * Math.sin(a) - (bat.y - y) * Math.cos(a)) > 131 / 2, `${id} 씨앗 ${seed}: 박쥐의 길 밖`);
    state.stepRun = calm.stepRun;
    // 멧돼지의 길
    state.enemies.push({ kind: 'boar', phase: 'aim', t: 0.1, x: x - Math.cos(a) * 150, y: y - Math.sin(a) * 150, angle: a, radius: 15 });
    const boar = look();
    assert.ok(Math.abs((boar.x - x) * Math.sin(a) - (boar.y - y) * Math.cos(a)) > 15, `${id} 씨앗 ${seed}: 멧돼지의 길 밖`);
    state.enemies.length = calm.foes;
    // 별똥별
    state.hazards.push({ kind: 'skyStar', x, y, r: 48, dur: 1.15, t: 0 });
    assert.ok(off(look()) > 48, `${id} 씨앗 ${seed}: 별똥별의 원 밖`);
    state.hazards.length = calm.hazards;
    // 메뚜기가 내려앉을 자리
    state.enemies.push({ kind: 'hopper', phase: 'crouch', t: 0, x: x + 90, y, tx: x, ty: y, radius: 12 });
    assert.ok(off(look()) > 12, `${id} 씨앗 ${seed}: 메뚜기가 내려앉을 자리 밖`);
    state.enemies.length = calm.foes;
    tried += 1;
  }
  assert.equal(tried, 20);
  // 이무기의 빛줄기 둘 사이(머리 바로 아래)도 별이 떨어질 데는 비켜서 가리킨다
  for (let seed = 1; seed <= 4; seed++) {
    const { state, hold } = sea('beams', seed, 3);
    let g = null;
    for (let i = 0; i < 8 / STEP && !g; i++) {
      hold();
      stepNight(state, STEP, { x: 0, y: 0 });
      if (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id);
      for (const e of drainEvents(state)) if (!g && guideOf(state, e) === 'beams') g = guideOpen(state, 'beams', e);
    }
    assert.ok(g, `beams 씨앗 ${seed}: 안내가 열린다`);
    state.hazards.length = 0;
    const { x, y } = guideSpot(state, g);
    state.hazards.push({ kind: 'skyStar', x, y, r: 48, dur: 1.15, t: 0 });
    const spot = guideSpot(state, guideOpen(state, 'beams', { dur: 1 }));
    assert.ok(Math.hypot(spot.x - x, spot.y - y) > 48, `beams 씨앗 ${seed}: 별똥별의 원 밖`);
    assert.equal(spot.x, g.boss.x);
  }
});

test('장수풍뎅이의 붉은 길은 정말 맞는 자리다: 석등에 막히면 석등까지, 아니면 몸이 멎는 끝까지', () => {
  const seen = { stopped: 0, hit: 0, spared: 0 };
  for (let seed = 1; seed <= 90; seed++) {
    const roll = n => ((Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
    const { state } = land('ash', seed);
    const { boss } = state;
    const at = roll(1) * Math.PI * 2;
    Object.assign(boss, { x: LH.x + Math.cos(at) * (90 + roll(2) * 250), y: LH.y + Math.sin(at) * (90 + roll(2) * 250), state: 'walk', timer: 0, chargeTimer: 0, ashTimer: 99, spCd: 99 });
    const to = roll(3) * Math.PI * 2;
    placePlayer(state, boss.x + Math.cos(to) * 200, boss.y + Math.sin(to) * 200);
    state.player.hearts = state.player.maxHearts = 1e6;
    drainEvents(state);
    stepNight(state, STEP, { x: 0, y: 0 });
    const lane = drainEvents(state).find(e => e.type === 'telegraph' && e.kind === 'charge');
    if (!lane) continue;
    // 붉은 길 안팎의 아무 데나 서 있어 본다
    const along = -20 + roll(4) * (lane.length + 170);
    const side = (roll(5) - 0.5) * 260;
    const spot = { x: lane.x + lane.dirX * along - lane.dirY * side, y: lane.y + lane.dirY * along + lane.dirX * side };
    let hit = false;
    let stun = false;
    for (let i = 0; i < 4 / STEP && (boss.state === 'telegraph' || boss.state === 'charge'); i++) {
      placePlayer(state, spot.x, spot.y);
      stepNight(state, STEP, { x: 0, y: 0 });
      for (const e of drainEvents(state)) {
        if (e.type === 'playerHit' && e.cause === 'charge') hit = true;
        if (e.type === 'bossStun') stun = true;
      }
    }
    assert.equal(stun, boss.runLength < boss.chargeLength, `씨앗 ${seed}: 석등에 막힌다던 돌진만 기절한다`);
    const out = Math.max(Math.abs(side) - lane.width / 2, along - lane.length); // 붉은 길 밖으로 나온 거리
    if (hit && along > 0) assert.ok(out < 12, `씨앗 ${seed}: 붉은 길에서 ${out.toFixed(0)} 떨어져 있었는데 맞았다`);
    if (!hit) assert.ok(out > -40, `씨앗 ${seed}: 붉은 길 한가운데(${out.toFixed(0)})인데 안 맞았다`);
    seen.stopped += stun;
    seen.hit += hit;
    seen.spared += !hit;
  }
  assert.ok(seen.stopped >= 10 && seen.hit >= 15 && seen.spared >= 15, JSON.stringify(seen));
});

test('갯마을 보스: 가리키는 곳으로 배를 몰면 맞지 않는다', () => {
  let still = 0;
  for (const move of Object.keys(SEA)) {
    const id = NAME[move] || move;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const go = play(sea(move, seed), id, true);
      assert.ok(go.opened, `${id} 씨앗 ${seed}: 안내가 열린다`);
      assert.deepEqual(go.hits, [], `${id} 씨앗 ${seed}: 안내대로 갔는데 맞았다`);
      still += play(sea(move, seed), id, false).hits.length > 0;
    }
  }
  assert.ok(still > SEEDS * 13 * 0.55, `서 있으면 맞은 판 ${still}/${SEEDS * 13}`);
});

test('회오리는 붉은 길 밖, 큰 파도는 하얀 물길이나 거북 뒤를 가리킨다', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const state = quietNight({ seed, firstNight: false, night: 'orchard', step: 2, difficulty: 'normal' });
    placePlayer(state, 700, 1300);
    stepNight(state, STEP, { x: 0, y: 0 });
    drainEvents(state);
    callTwisters(state, state.stepRun, 0, -1, 1.6);
    const [aim] = drainEvents(state).filter(e => guideOf(state, e) === 'twister');
    assert.ok(aim, '회오리의 예고가 안내를 연다');
    // 내 자리를 지나가는 길 위에 선다
    const tw = state.stepRun.twisters[seed % state.stepRun.twisters.length];
    const on = twisterAt(tw, 420, {});
    placePlayer(state, on.x, on.y);
    const g = guideOpen(state, 'twister', aim);
    const spot = guideSpot(state, g);
    let near = Infinity;
    for (const w of state.stepRun.twisters) for (let s = 0; s < w.len; s += 6) { const at = twisterAt(w, s, {}); near = Math.min(near, Math.hypot(at.x - spot.x, at.y - spot.y)); }
    assert.ok(near > 22 + 9, `씨앗 ${seed}: 가리킨 곳이 회오리의 길에서 ${near.toFixed(0)}`);
  }
  for (let seed = 1; seed <= 6; seed++) {
    const hurt = [];
    for (const follow of [true, false]) {
      const made = sea('slam', seed, 2);
      const { state } = made;
      const boss = state.director.midboss;
      Object.assign(boss, { x: -900, y: -900 }); // 파도만 본다
      state.director.midboss = null;
      state.enemies.length = 0;
      Object.assign(state.voyage.route, { phase: 'sail', until: 1e9 });
      state.voyage.boss = null;
      const hold = () => { Object.assign(state.voyage.route, { t: 0, fryAt: 1e9, frontAt: 1e9 }); for (const e of state.enemies) e.dead = e.dissolved = true; state.hazards.length = 0; };
      state.voyage.wave = null;
      state.voyage.waveAt = state.t;
      const run = play({ state, hold }, 'wave', follow);
      assert.ok(run.opened, `씨앗 ${seed}: 파도의 안내가 열린다`);
      hurt.push(run.hits.filter(cause => cause === 'bigWave').length);
    }
    assert.equal(hurt[0], 0, `씨앗 ${seed}: 안내대로 갔는데 파도에 맞았다`);
  }
});

// ── 언제 열리고 얼마나 느려지나 ──
const memory = (seen = {}) => { const map = new Map([['afterlight-guide-v1', JSON.stringify({ v: 1, seen, owed: {}, on: true })]]); return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), map }; };
function player(store, more = {}) {
  const log = [];
  const guide = createGuide({ store, allowed: () => true, held: () => false, onOpen: view => log.push(view), onSettle: () => log.push('settle'), onClose: () => log.push('close'), ...more });
  return { guide, log };
}
const novaNight = () => {
  const made = land('nova', 2);
  for (let i = 0; i < 400; i++) {
    made.hold();
    stepNight(made.state, STEP, { x: 0, y: 0 });
    const event = drainEvents(made.state).find(e => guideOf(made.state, e) === 'nova');
    if (event) return { ...made, event };
  }
  throw new Error('가시 터뜨리기가 나오지 않았다');
};

test('처음 나온 공격에서만 시간이 느려지고, 같은 공격이 또 나오면 조용하다', () => {
  const store = memory({ aim: 1 }); // 금색 테두리는 이미 안다
  const { guide, log } = player(store);
  const { state, event } = novaNight();
  guide.offer(state, event);
  assert.equal(log[0].order, GUIDE.nova.order);
  let pace = 1;
  for (let i = 0; i < 60; i++) pace = guide.tick(1 / 60, state, false);
  assert.ok(pace < 0.12, `읽는 동안 시간이 거의 선다(${pace})`);
  assert.ok(guide.busy());
  assert.equal(guide.view().spot.kind, 'go');
  for (let i = 0; i < 180; i++) pace = guide.tick(1 / 60, state, false);
  assert.ok(pace > 0.98 && !guide.busy(), `읽고 나면 제 빠르기로 돌아온다(${pace})`);
  assert.ok(log.includes('settle'));
  // 다시 켠 게임에서도 기억한다
  const again = player(store);
  again.guide.offer(state, event);
  assert.deepEqual(again.log, []);
  assert.equal(again.guide.tick(1 / 60, state, false), 1);
});

test('읽는 사이에 쓰러지거나 날이 새면 안내를 거두고, 시간은 바로 제 빠르기로 흐른다', () => {
  for (const phase of ['fallen', 'dawn']) {
    const { guide, log } = player(memory({ aim: 1 }));
    const { state, event } = novaNight();
    guide.offer(state, event);
    for (let i = 0; i < 30; i++) guide.tick(1 / 60, state, false);
    assert.ok(guide.busy());
    state.phase = phase;
    assert.equal(guide.tick(1 / 60, state, true), 1, phase);
    assert.ok(!guide.busy() && !guide.view());
    assert.equal(log.at(-1), 'close');
    guide.offer(state, event);
    assert.equal(guide.tick(1 / 60, state, true), 1);
  }
});

test('안내를 보고도 그 공격에 맞으면 다음에 한 번 더 알려 준다(느려지지 않고, 모두 세 번까지)', () => {
  const { guide, log } = player(memory({ aim: 1 }));
  const views = () => log.filter(item => item.order);
  for (let n = 1; n <= 4; n++) { // 네 판
    guide.reset();
    const { state, event } = novaNight();
    guide.offer(state, event);
    assert.equal(views().length, Math.min(3, n), `${n}번째 판`);
    if (n <= 3) assert.equal(views()[n - 1].first, n === 1);
    const pace = [];
    for (let i = 0; i < 20; i++) pace.push(guide.tick(1 / 60, state, false));
    if (n > 1) assert.ok(Math.min(...pace) > 0.9, '두 번째부터는 느려지지 않는다');
    guide.offer(state, { type: 'playerHit', cause: 'spine' });
  }
  const calm = player(memory()); // 안 맞았으면 다시 나오지 않는다
  for (let n = 1; n <= 3; n++) {
    calm.guide.reset();
    const { state, event } = novaNight();
    calm.guide.offer(state, event);
    calm.guide.offer(state, { type: 'playerHit', cause: 'charge' });
  }
  assert.equal(calm.log.filter(item => item.order).length, 1);
  assert.ok(guideFor('nova', 'spine') && !guideFor('nova', 'charge'));
});

test('다른 것을 읽는 중이거나 진화하는 순간에는 기다리고, 꺼 두면 뜨지 않는다', () => {
  const { state, event } = novaNight();
  let busy = true;
  const held = player(memory(), { held: () => busy });
  held.guide.offer(state, event);
  held.guide.tick(1 / 60, state, false);
  assert.deepEqual(held.log, [], '진화하는 순간에는 열지 않는다');
  busy = false;
  held.guide.tick(1 / 60, state, false);
  assert.equal(held.log[0].id, 'nova', '끝나면 바로 연다');
  const off = player(memory());
  off.guide.setOn(false);
  off.guide.offer(state, event);
  off.guide.tick(1 / 60, state, false);
  assert.deepEqual(off.log, []);
  const night = player(memory(), { allowed: () => false });
  night.guide.offer(state, event);
  assert.deepEqual(night.log, [], '시험장 · 자동 플레이에서는 뜨지 않는다');
});

test('알 · 석등 · 떨어진 별은 눈에 띄면 알려 준다', () => {
  const state = quietNight({ seed: 3, firstNight: false, night: 'orchard', step: 3, difficulty: 'normal' });
  placePlayer(state, 700, 1300);
  stepNight(state, STEP, { x: 0, y: 0 });
  assert.equal(guideWatch(state), null);
  state.stepRun.pieces = [{ x: 800, y: 1300 }];
  assert.equal(guideWatch(state), 'pieceLand');
  const g = guideOpen(state, 'pieceLand', null);
  assert.deepEqual({ x: guideSpot(state, g).x, y: guideSpot(state, g).y }, { x: 800, y: 1300 });
});

test('도감의 보스 칸: 안내가 있는 보스 공격은 모두 어느 한 보스의 칸에 있고, 겪은 공격만 글로 보인다', () => {
  const ids = Object.values(GUIDE_BOOK).flat();
  assert.equal(new Set(ids).size, ids.length, '한 공격은 한 보스의 것');
  const shared = ['red', 'aim', 'star', 'twister', 'pieceLand', 'pieceSea', 'wave']; // 하늘이 하는 일과 화면의 약속
  assert.deepEqual([...ids, ...shared].sort(), Object.keys(GUIDE).sort());
  const profile = { found: { monsters: { kingBurr: 1, imugi: 1 } } };
  const view = uiCodexView(profile, { guided: { roll: 1, nova: 2 } });
  const row = view.slice(view.indexOf('data-meet="kingBurr"'), view.indexOf('</details>'));
  assert.match(row, /공격과 피하는 법 <small>2\/8<\/small>/);
  for (const id of ['roll', 'nova']) assert.ok(row.includes(GUIDE[id].what) && row.includes(GUIDE[id].order), id);
  assert.ok(!row.includes(GUIDE.leap.what), '못 본 공격은 적지 않는다');
  assert.equal(view.split('cx-moves').length - 1, 1, '겪은 공격이 없는 보스에는 칸이 없다');
});

test('첫 보스가 곁에 오면 금색 테두리가 무엇인지 한 번 알려 주고, 보스가 공격하면 그 안내로 바로 바뀐다', () => {
  const { state, event } = novaNight();
  const mb = state.director.midboss;
  mb.state = 'walk';
  assert.equal(guideWatch(state), 'aim');
  assert.notEqual(guideWatch(state, { aim: 1 }), 'aim');
  const p = player(memory());
  p.guide.tick(1 / 60, state, false);
  assert.equal(p.log[0].id, 'aim');
  for (let i = 0; i < 300 && p.guide.busy(); i++) p.guide.tick(1 / 60, state, false);
  mb.state = 'novaCharge';
  p.guide.offer(state, event);
  p.guide.tick(1 / 60, state, false);
  assert.deepEqual(p.log.filter(item => item.order).map(item => item.id), ['aim', 'nova']);
  Object.assign(mb, { state: 'walk', x: state.player.x + 900 });
  assert.equal(guideWatch(state), null, '멀리 있으면 아직 알리지 않는다');
});

// 과수원 5단계의 마지막 싸움: 장수풍뎅이 곁에 왕밤송이가 함께 선다(boss.js enterPhase2)
test('두 보스가 함께 있으면 안내는 그 공격을 하는 보스에게 붙는다', () => {
  const state = quietNight({ seed: 3, firstNight: false, night: 'orchard', step: 5, difficulty: 'deep', experiment: 'bullets' });
  spawnBoss(state);
  const beetle = state.boss;
  const burr = spawnMidboss(state, 'kingBurr', { guest: true, hpScale: 0.5 });
  Object.assign(beetle, { state: 'stun', timer: 2 });
  Object.assign(burr, { state: 'walk', timer: 0 });
  const stun = guideOpen(state, 'stun', { type: 'bossStun', dur: 2 });
  assert.equal(stun.boss, beetle, '기절한 것은 장수풍뎅이다');
  assert.ok(guideLive(state, stun));
  guideSpot(state, stun);
  assert.deepEqual(stun.spot.spots.map(spot => spot.x), [beetle.x], '때릴 곳도 장수풍뎅이다');
  for (const id of GUIDE_BOOK.beetle) assert.equal(guideOpen(state, id).boss, beetle, id);
  for (const id of ['roll', 'nova', 'spiral', 'thorns']) assert.equal(guideOpen(state, id).boss, burr, id);
  // 내리찍기는 둘 다 한다: 사건의 id로 가른다
  assert.equal(guideOpen(state, 'leap', { type: 'bossLeap', id: burr.id, dur: 1 }).boss, burr);
  assert.equal(guideOpen(state, 'leap', { type: 'bossLeap', id: beetle.id, dur: 1 }).boss, beetle);
  // 함께 온 왕밤송이가 쓰러져도 장수풍뎅이의 안내는 이어진다
  burr.dead = true;
  assert.ok(guideLive(state, stun));
  assert.equal(guideOpen(state, 'roll').boss, beetle, '하나만 남으면 남은 보스');
});

test('날이 새면 적의 예고가 하나도 남지 않는다: 이긴 화면에서는 때가 멎어, 남은 것이 그대로 굳어 보인다', () => {
  const land5 = quietNight({ seed: 3, firstNight: false, night: 'orchard', step: 5, difficulty: 'deep', experiment: 'bullets' });
  land5.stepRun = Object.assign(land5.stepRun || {}, { lanes: [{ x: LH.x, y: LH.y, angle: 1, w: 90, len: 900, from: land5.t, go: land5.t + 1, until: land5.t + 3 }] });
  land5.enemyShots.push({ id: 1, x: LH.x, y: LH.y + 90, vx: 0, vy: 90, r: 7, life: 3 });
  land5.hazards.push({ id: 2, x: LH.x, y: LH.y, r: 50, t: 0, dur: 1 });
  startDawn(land5);
  assert.deepEqual([land5.stepRun.lanes.length, land5.enemyShots.length, land5.hazards.length, land5.moves], [0, 0, 0, null]);
  assert.ok(land5.enemies.every(enemy => enemy.dead));
  const sea5 = startNight({ seed: 3, night: 'shore', step: 5, difficulty: 'deep', firstNight: false, experiment: null, embers: { open: emberOpenIds(4) }, draft: {} });
  sea5.voyage.pods = [{ angle: 0, x: 0, y: 0, len: 900, from: 0, go: 1, pass: 0, goal: null }];
  sea5.voyage.wave = { id: 9, y: 0, go: 0, holes: [], hit: false, on: true };
  startDawn(sea5);
  assert.deepEqual([sea5.voyage.pods.length, sea5.voyage.wave], [0, null]);
  for (let i = 0; i < 4 / STEP && sea5.phase !== 'ended'; i++) stepNight(sea5, STEP, { x: 0, y: 0 });
  assert.equal(sea5.phase, 'ended');
});
