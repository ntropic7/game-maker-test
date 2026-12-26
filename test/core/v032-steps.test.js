// v0.32 단계마다 다른 컨셉과 패널티(오너 테스트 #11 "1단계 2단계 차이를 못느끼겠어. 똑같은데? … 2단계가 오히려 더 쉽게 깼다" ·
// "뭔가의 패널티 그리고 컨셉등 단계마다 적용되어야 할거야"). 새 몹 넷(stepMobs · stepPacks) · 별 조각(stepRules) · 달라진 보스(stepBoss) · 회복 인원 · 등대 갉기 한도.
// 규칙만 본다. 그림은 render/nightBeasts.js · stepFx.js, 재미와 난이도는 오너 테스트로만 안다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepNight, drainEvents, runSummary, STEP } from '../../src/core/sim.js';
import { hurtPlayer } from '../../src/core/player.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { killEnemy } from '../../src/core/damage.js';
import { spawnBoss } from '../../src/core/boss.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { startBank } from '../../src/core/lighthouse.js';
import { dropFire } from '../../src/core/stepBoss.js';
import { spawnStarbug } from '../../src/core/stepPacks.js';
import { BEACON, ENEMIES, PLAYER, STAGE_STEPS, STEP_BOSS, STEP_PACKS, STEP_STAR } from '../../src/core/config.js';
import { MOTE_VALUES } from '../../src/core/items.js';
import { FOUND_MONSTERS, MONSTER_NAMES } from '../../src/save.js';
import { quietNight, placePlayer, addVillager, LH, FROZEN } from './helpers12.js';

const OPEN = { x: 700, y: 1000 };
function quiet(n, options = {}) {
  const state = quietNight({ seed: 5, step: n, difficulty: n === 5 ? 'deep' : 'normal', ...options });
  state.player.fireCd = 1e9;
  placePlayer(state, OPEN.x, OPEN.y);
  drainEvents(state);
  return state;
}
function step(state, seconds, { input = { x: 0, y: 0 }, stop = null, tough = false } = {}) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    state.player.fireCd = 1e9;
    if (tough) state.player.hearts = state.player.maxHearts;
    stepNight(state, STEP, typeof input === 'function' ? input(state) : input);
    const fresh = drainEvents(state);
    events.push(...fresh);
    if (stop && fresh.some(e => e.type === stop)) break;
  }
  return events;
}
const kindsOf = state => new Set(state.enemies.filter(e => !e.dead).map(e => e.kind));
// 새 몹 떼만 다시 켠다(다른 생성은 그대로 멈춰 있다)
const packsOn = state => { step(state, STEP); state.director.quiet = false; };

test('2~5단계마다 새로 나오는 것 한 줄과 패널티 한 줄이 있고, 하트가 차는 데 필요한 사람이 늘다가 5단계에서는 차지 않는다', () => {
  assert.equal(STAGE_STEPS[0].penalty, '');
  for (const s of STAGE_STEPS.slice(1)) {
    assert.ok(s.rule.length > 5 && s.rule.length <= 28, `${s.n}단계 규칙: ${s.rule}`);
    assert.ok(s.penalty.length > 5 && s.penalty.length <= 26, `${s.n}단계 패널티: ${s.penalty}`);
  }
  assert.equal(new Set(STAGE_STEPS.slice(1).map(s => s.penalty)).size, 4, '패널티는 단계마다 다르다');
  const heals = STAGE_STEPS.map(s => s.healMin);
  for (let i = 1; i < 4; i++) assert.ok(heals[i] > heals[i - 1], `회복 인원 ${heals}`);
  assert.equal(heals[4], 0);
  // 새 몹은 이름과 경험치가 있고 도감에 든다
  for (const s of STAGE_STEPS.filter(item => item.mob)) {
    assert.ok(MONSTER_NAMES[s.mob], s.mob);
    assert.ok(MOTE_VALUES[s.mob] > 0, s.mob);
    assert.ok(FOUND_MONSTERS.includes(s.mob), s.mob);
  }
});

test('맡기기 회복: 단계의 인원보다 적으면 하트가 차지 않고, 채우면 찬다. 5단계는 아무리 많아도 차지 않는다', () => {
  const heal = (n, people) => {
    const state = quiet(n);
    placePlayer(state, LH.x, LH.y + 60);
    state.player.hearts = 1;
    state.lighthouse.charge = 1;
    for (let i = 0; i < people; i++) addVillager(state);
    startBank(state);
    step(state, 3);
    return state.player.hearts - 1;
  };
  assert.ok(heal(1, 3) >= 1, '1단계 3명');
  for (const s of STAGE_STEPS.slice(1, 4)) {
    assert.equal(heal(s.n, s.healMin - 1), 0, `${s.n}단계 ${s.healMin - 1}명`);
    assert.ok(heal(s.n, s.healMin) >= 1, `${s.n}단계 ${s.healMin}명`);
  }
  assert.equal(heal(5, 12), 0, '5단계 12명');
});

test('새 몹 떼: 1단계에는 없고, 2단계는 메뚜기 · 4단계는 박쥐가 온다', () => {
  for (const [n, kind, event] of [[1, null, null], [2, 'hopper', 'hopperPack'], [4, 'bat', 'batWarn']]) {
    const state = quiet(n);
    packsOn(state);
    state.t = STEP_PACKS.first - 0.5;
    const events = step(state, 3, { tough: true });
    const kinds = kindsOf(state);
    if (!kind) { for (const other of ['hopper', 'bat', 'starbug']) assert.ok(!kinds.has(other), `1단계 ${other}`); continue; }
    assert.ok(kinds.has(kind), `${n}단계 ${kind}`);
    const first = events.find(e => e.type === event);
    assert.ok(first, event);
    assert.ok(state.enemies.filter(e => e.kind === kind).length >= STEP_PACKS[kind].counts[0][1] - 1, '한 떼');
  }
});

test('메뚜기: 웅크리는 동안 내려앉을 자리가 정해지고, 떠 있는 동안은 닿아도 아프지 않다', () => {
  const state = quiet(2);
  const bug = spawnEnemy(state, 'hopper', OPEN.x - 60, OPEN.y);
  step(state, ENEMIES.hopper.sit + 0.05);
  assert.equal(bug.phase, 'crouch');
  const spot = [bug.tx, bug.ty];
  // 비켜선다: 정해진 자리는 따라오지 않는다
  step(state, 0.3, { input: { x: 0, y: 1 } });
  assert.deepEqual([bug.tx, bug.ty], spot);
  while (bug.phase !== 'air') step(state, STEP);
  bug.x = state.player.x;
  bug.y = state.player.y;
  const hearts = state.player.hearts;
  bug.fx = bug.tx = state.player.x;
  bug.fy = bug.ty = state.player.y;
  step(state, 0.1);
  assert.equal(state.player.hearts, hearts, '떠 있는 동안');
  step(state, 1);
  assert.equal(state.player.hearts, hearts - 1, '내려앉으면 다친다');
});

test('박쥐: 길을 먼저 보여 준 뒤에 날아들고, 옆으로 비키면 맞지 않는다', () => {
  const state = quiet(4);
  packsOn(state);
  state.t = STEP_PACKS.first - 0.1;
  const [warn] = step(state, 1, { stop: 'batWarn' }).filter(e => e.type === 'batWarn');
  assert.ok(warn.dur >= 1, `예고 ${warn.dur}초`);
  assert.ok(state.enemies.every(e => e.kind !== 'bat' || e.phase === 'wait'));
  assert.equal(state.stepRun.lanes.length, 1);
  const lane = state.stepRun.lanes[0];
  // 길과 직각으로 걸어 나간다
  const side = { x: -Math.sin(lane.angle), y: Math.cos(lane.angle) };
  const hearts = state.player.hearts;
  step(state, warn.dur + 1.5, { input: s => (Math.abs((s.player.x - lane.x) * side.x + (s.player.y - lane.y) * side.y) < lane.w ? side : { x: 0, y: 0 }) });
  assert.equal(state.player.hearts, hearts);
});

test('별 조각: 내가 주우면 둘레의 벌레가 다치고, 두면 나방이 먹고 별벌레가 된다', () => {
  const pick = quiet(3);
  step(pick, 0.1);
  const mob = spawnEnemy(pick, 'moth', OPEN.x + 90, OPEN.y, { ...FROZEN, hp: 9999, maxHp: 9999 });
  pick.stepRun.pieces = [{ x: OPEN.x + 20, y: OPEN.y, at: pick.t, until: pick.t + 9 }];
  const got = step(pick, 0.2).find(e => e.type === 'starPick');
  assert.ok(got && got.r === STEP_STAR.piece.burst);
  assert.ok(mob.hp < 9999, '둘레의 벌레');
  assert.equal(pick.stepRun.pieces.length, 0);

  const leave = quiet(3);
  step(leave, 0.1);
  leave.stepRun.pieces = [{ x: OPEN.x + 300, y: OPEN.y, at: leave.t, until: leave.t + 9 }];
  spawnEnemy(leave, 'moth', OPEN.x + 380, OPEN.y);
  const eaten = step(leave, 6, { stop: 'starEat', tough: true }).find(e => e.type === 'starEat');
  assert.ok(eaten, '나방이 먹는다');
  assert.ok(kindsOf(leave).has('starbug'));
});

test('별벌레는 멀리서 내 자리로 별을 부르고, 그 별은 예고 뒤에 떨어진다', () => {
  const state = quiet(3);
  spawnStarbug(state, OPEN.x + 220, OPEN.y);
  const events = step(state, 4, { stop: 'starFall' });
  assert.ok(events.some(e => e.type === 'starbugCall'));
  const fall = events.find(e => e.type === 'starFall');
  assert.ok(fall.dur >= 1, `예고 ${fall.dur}초`);
  assert.ok(Math.hypot(fall.x - state.player.x, fall.y - state.player.y) < 60);
});

test('보스: 왕밤송이는 2단계부터 세 번 이어 구르고, 왕거미는 3단계부터 알을 낳는다', () => {
  const rolls = n => {
    const state = quiet(n);
    const mb = spawnMidboss(state, 'kingBurr');
    let count = 0;
    let last = '';
    for (let i = 0; i < 60 / STEP && count < 6; i++) {
      state.player.hearts = state.player.maxHearts;
      state.player.fireCd = 1e9;
      const a = i * 0.004;
      placePlayer(state, mb.x + Math.cos(a) * 200, mb.y + Math.sin(a) * 200);
      stepNight(state, STEP, { x: 0, y: 0 });
      drainEvents(state);
      if (mb.state === 'roll' && last !== 'roll') count++;
      if (last === 'recover' && count) break;
      last = mb.state;
    }
    return count;
  };
  assert.equal(rolls(1), 1);
  assert.equal(rolls(2), STEP_BOSS.rolls.count);

  const eggs = n => {
    const state = quiet(n);
    const queen = spawnMidboss(state, 'queenSpider');
    for (let i = 0; i < 45 / STEP; i++) {
      state.player.hearts = state.player.maxHearts;
      state.player.fireCd = 1e9;
      placePlayer(state, queen.x + 230, queen.y);
      stepNight(state, STEP, { x: 0, y: 0 });
      const events = drainEvents(state);
      if (events.some(e => e.type === 'eggHatch')) return 'hatch';
    }
    return kindsOf(state).has('spiderEgg') ? 'egg' : 'none';
  };
  assert.equal(eggs(2), 'none');
  assert.equal(eggs(3), 'hatch');
});

test('장수풍뎅이의 불: 잠깐 뒤부터 아프고, 시간이 지나면 꺼진다', () => {
  const state = quiet(4);
  dropFire(state, OPEN.x + 200, OPEN.y);
  const hearts = state.player.hearts;
  step(state, 1);
  assert.equal(state.player.hearts, hearts, '떨어져 있으면 괜찮다');
  placePlayer(state, OPEN.x + 200, OPEN.y);
  step(state, 0.1);
  assert.equal(state.player.hearts, hearts - 1);
  placePlayer(state, OPEN.x, OPEN.y);
  step(state, STEP_BOSS.fire.life);
  assert.equal(state.fires.length, 0);
});

test('5단계 마지막 싸움: 장수풍뎅이가 반쯤 다치면 왕밤송이가 함께 나와 남는다. 4단계에는 없다', () => {
  const duo = n => {
    const state = quiet(n);
    spawnBoss(state);
    placePlayer(state, LH.x, LH.y + 330);
    step(state, 4, { tough: true });
    state.boss.hp = state.boss.maxHp * 0.45;
    const events = step(state, 5, { tough: true });
    return { state, events, guest: state.enemies.find(e => e.guest && !e.dead) };
  };
  assert.equal(duo(4).guest, undefined);
  const { state, events, guest } = duo(5);
  assert.ok(events.some(e => e.type === 'midbossSpawn' && e.guest));
  assert.ok(guest && guest.kind === 'kingBurr', '5초 뒤에도 남아 있다');
  // 쓰러뜨리면 보통 상자 하나뿐이고, 등대 불을 또 되찾지는 않는다. 싸움은 장수풍뎅이를 잡아야 끝난다
  const embers = state.embers ? state.embers.got : 0;
  killEnemy(state, guest, 'burst');
  const after = step(state, 0.2, { tough: true });
  assert.ok(after.some(e => e.type === 'guestKilled'));
  assert.ok(!after.some(e => e.type === 'midbossKilled'));
  assert.equal(state.embers ? state.embers.got : 0, embers);
  assert.ok(state.boss && state.boss.state !== 'dead');
});

test('등대는 벌레가 몇 마리 붙어도 초당 정해진 만큼까지만 깎인다(돌아올 틈)', () => {
  const state = quiet(2);
  for (let i = 0; i < 12; i++) spawnEnemy(state, 'gnawer', LH.x + Math.cos(i) * 40, LH.y + Math.sin(i) * 40, { hp: 1e6, maxHp: 1e6 });
  step(state, 1);
  const before = state.lighthouse.hp;
  step(state, 3);
  const lost = before - state.lighthouse.hp;
  assert.ok(lost > 1 && lost <= BEACON.gnawMax * 3 + 0.05, `3초에 ${lost.toFixed(2)}`);
  assert.ok(BEACON.hp / BEACON.gnawMax > 30, '다 찬 등대는 30초 넘게 버틴다');
  assert.ok(PLAYER.speed * 30 > 2200, '그 사이 마을 끝에서도 돌아온다');
});

test('판 기록에 언제 무엇에 맞았는지 남는다(다음 난이도는 오너 기록으로 맞춘다)', () => {
  const state = quiet(3);
  assert.deepEqual(runSummary(state).hurtLog, []);
  hurtPlayer(state, 'skyStar');
  hurtPlayer(state, 'moth'); // 방금 맞았으면 무적이라 세지 않는다
  assert.deepEqual(runSummary(state).hurtLog, [[Math.round(state.t), 'skyStar']]);
  assert.equal(runSummary(state).heartsLost, 1);
});
