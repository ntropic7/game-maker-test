// 속성마다 다른 진화(core/traits.js · kit.js EL_MOLD)
// v0.33 오너 메모 #12 "지금은 무기 진화 시 속성에 따라 색칠? 이런 것만 바뀌는 것 같아. 조금 더 기능적으로라도 바꿔 주고, 이름도 수식어를 다르게"
// v0.36 오너 테스트 #13 "아직도 속성별 무슨차이인지 크게 와닿지도 않음": 때린 자리에 물건이 남는 대신, 맞은 적의 몸에 바로 보이는 일이 일어난다.
// ① 이름 앞에 붙는 말 ② 무기가 움직이는 법 ③ 맞은 적에게 일어나는 일(감전 · 불 · 빙결 · 중독 · 날아감 · 시한폭탄), 셋이 속성마다 다르다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepNight, drainEvents, STEP } from '../../src/core/sim.js';
import { ELEMENT_SPEC, EL_MOLD, EVO_SPEC, KIT_ELEMENTS, KIT_WEAPONS, elMold, evoSpec } from '../../src/core/kit.js';
import { applyFuse } from '../../src/core/fuse.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { damageEnemy } from '../../src/core/damage.js';
import { benchRun } from '../../scripts/weapon-bench.mjs';
import { quietNight, placePlayer, FROZEN } from './helpers12.js';

const HP = 1e6;
const OPEN = { x: 700, y: 1250 };
const HERE = { x: OPEN.x + 260, y: OPEN.y }; // 때리는 자리
// 다올에게 진화한 대검을 쥐여 놓고 무기는 쉬게 한 뒤, 맞은 것처럼 피해만 넣는다
function scene(el) {
  const state = quietNight({ seed: 5, experiment: 'weaver', draft: { open: null } });
  state.director.openingDone = 99;
  state.draft.start = false;
  state.player.fireCd = 1e9;
  state.player.inv = 1e9;
  placePlayer(state, OPEN.x, OPEN.y);
  Object.assign(state.cards.owned, { swatter: 5, [el]: 3 });
  applyFuse(state, 'swatter', el);
  state.draft.fusing = null;
  state.hitStop = 0;
  state.cards.owned.swatter = 0;
  drainEvents(state);
  return state;
}
function step(state, seconds, each = null) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    stepNight(state, STEP, { x: 0, y: 0 });
    const now = drainEvents(state);
    events.push(...now);
    if (each) each(state, now);
  }
  return events;
}
const still = (state, x, y, extra = {}) => spawnEnemy(state, 'moth', x, y, { ...FROZEN, hp: HP, maxHp: HP, ...extra });
const hit = (state, enemy, amount = 300) => damageEnemy(state, enemy, amount, 'swatter', 0, 0, 0);
const lost = enemy => HP - enemy.hp;
const of = (events, type) => events.filter(e => e.type === type);

test('무기 서른일곱 × 속성 여섯: 번개는 더 자주, 얼음은 더 크게, 바람은 더 멀리. 수치가 실제로 다르다', () => {
  for (const def of KIT_WEAPONS) {
    for (const el of KIT_ELEMENTS) {
      const state = { draft: { fused: { [def.id]: { el: el.id, plus: 0 } } } };
      const base = EVO_SPEC[def.id];
      if (['turret', 'totem', 'scarecrow'].includes(def.id)) { // 도담 설치물 셋은 evoForms.js가 배수를 바로 곱한다
        for (const [kind, k] of Object.entries(EL_MOLD[el.id])) assert.equal(elMold(state, def.id, kind), k);
        continue;
      }
      const spec = evoSpec(state, def.id);
      for (const value of Object.values(spec)) assert.ok(Number.isFinite(value), `${el.name} ${def.name}: ${JSON.stringify(spec)}`);
      const changed = Object.keys(spec).filter(key => spec[key] !== base[key]);
      if (['thunder', 'frost', 'gust'].includes(el.id)) assert.ok(changed.length > 0, `${el.name} ${def.name}: 카드에 적힌 대로 달라져야 한다`);
      else if (el.id !== 'venom') assert.deepEqual(changed, []);
    }
  }
});

// 걸을 수 있는 적(밀리거나 날아간다). still = 못 박힌 적
const loose = (state, x, y, extra = {}) => spawnEnemy(state, 'moth', x, y, { speed: 0, hp: HP, maxHp: HP, ...extra });

test('번개: 맞은 적이 감전되어 굳고, 벼락이 옆 적에서 그 옆 적으로 줄줄이 튄다. 닿지 않는 곳의 적은 맞지 않는다', () => {
  const state = scene('thunder');
  const { fuse } = ELEMENT_SPEC.thunder;
  const target = still(state, HERE.x, HERE.y);
  const row = [1, 2, 3].map(i => still(state, HERE.x + i * fuse.reach * 0.75, HERE.y));
  const far = still(state, HERE.x + 3 * fuse.reach * 0.75 + fuse.reach * 1.6, HERE.y);
  step(state, STEP);
  hit(state, target);
  const chains = of(step(state, 0.1), 'elChain');
  assert.equal(chains.length, 1);
  assert.equal(chains[0].points.length, 1 + row.length, '맞은 적에서 시작해 셋을 잇는다');
  for (const enemy of [target, ...row]) assert.ok(lost(enemy) > 0 && enemy.zapUntil > state.t && enemy.stun > 0);
  assert.equal(lost(far), 0);
  // 옆에 아무도 없으면 하늘에서 그 적에게 한 번 더 내리친다
  const alone = scene('thunder');
  const only = still(alone, HERE.x, HERE.y);
  step(alone, STEP);
  hit(alone, only, 100);
  assert.equal(of(step(alone, 0.1), 'elChain').length, 1);
  assert.ok(lost(only) > 100);
});

test('화염: 맞은 적의 몸에 불이 붙어 계속 타고, 쓰러지면 터져서 옆 적에게 옮아 붙는다', () => {
  const state = scene('flame');
  const target = still(state, HERE.x, HERE.y);
  step(state, STEP);
  hit(state, target);
  step(state, 0.1);
  const first = lost(target);
  assert.ok(target.fire && target.burnUntil > state.t);
  step(state, 1.2);
  assert.ok(lost(target) > first + 10, '맞은 뒤에도 탄다');
  const next = scene('flame');
  const weak = still(next, HERE.x, HERE.y, { hp: 200, maxHp: 200 });
  const side = still(next, HERE.x + 40, HERE.y);
  const away = still(next, HERE.x + 260, HERE.y);
  step(next, STEP);
  hit(next, weak);
  const events = step(next, 0.4);
  assert.ok(weak.dead && of(events, 'elBurst').length >= 1);
  assert.ok(lost(side) > 0 && side.fire, '터진 불이 옆 적에게 옮는다');
  assert.equal(lost(away), 0);
});

test('얼음: 닿자마자 통째로 얼고, 다음 한 방에 더 아프게 맞고 깨지며 파편이 옆 적도 얼린다', () => {
  const state = scene('frost');
  const { fuse } = ELEMENT_SPEC.frost;
  const target = still(state, HERE.x, HERE.y, { hp: 5000, maxHp: 5000 });
  const side = still(state, HERE.x + 50, HERE.y);
  step(state, STEP);
  hit(state, target);
  assert.equal(of(step(state, 0.2), 'elFreeze').length, 1);
  assert.ok(target.frozenUntil > state.t && target.stun > 0.5);
  assert.equal(lost(side), 0, '아직 깨지지 않았다');
  const before = target.hp;
  hit(state, target, 300);
  const events = step(state, 0.1);
  assert.ok(before - target.hp >= 300 * fuse.shatter * 0.99, `깨지는 한 방은 ${fuse.shatter}배`);
  assert.equal(of(events, 'elShatter').length, 1);
  assert.ok(lost(side) > 0 && side.frozenUntil > state.t, '파편에 맞은 적도 언다');
});

test('독: 맞을수록 깊이 중독되고, 쓰러진 자리에 독구름이 남아 나중에 들어온 적도 다친다', () => {
  const state = scene('venom');
  const target = still(state, HERE.x, HERE.y, { hp: 5000, maxHp: 5000 });
  step(state, STEP);
  hit(state, target);
  step(state, 0.3);
  assert.equal(target.venom.n, 1);
  hit(state, target);
  step(state, 0.3);
  assert.equal(target.venom.n, 2, '겹으로 쌓인다');
  const now = target.hp;
  step(state, 1);
  assert.ok(target.hp < now, '맞지 않아도 녹는다');
  const weak = still(state, HERE.x + 250, HERE.y, { hp: 200, maxHp: 200 });
  step(state, STEP);
  hit(state, weak);
  const events = step(state, 0.3);
  assert.ok(weak.dead);
  assert.equal(of(events, 'elCloud').length, 1);
  const late = still(state, HERE.x + 260, HERE.y + 10);
  step(state, 0.8);
  assert.ok(lost(late) > 0, '구름에 들어온 적');
});

test('바람: 맞은 적이 멀리 날아가 다른 적을 들이받고, 받힌 적도 다친다. 큰 적은 거의 밀리지 않는다', () => {
  const state = scene('gust');
  const target = loose(state, HERE.x, HERE.y);
  const wall = still(state, HERE.x + 90, HERE.y);
  const heavy = loose(state, HERE.x, HERE.y + 220, { radius: 26 });
  step(state, STEP);
  hit(state, target);
  hit(state, heavy);
  const events = step(state, 0.5);
  assert.ok(target.x > HERE.x + 45, `날아간 거리 ${Math.round(target.x - HERE.x)}`);
  assert.ok(of(events, 'elCrash').length >= 1 && lost(wall) > 0, '들이받힌 적이 다친다');
  const free = scene('gust');
  const alone = loose(free, HERE.x, HERE.y);
  step(free, STEP);
  hit(free, alone);
  step(free, 0.6);
  assert.ok(alone.x - HERE.x > 110, `앞이 비면 더 멀리 간다(${Math.round(alone.x - HERE.x)})`);
  assert.ok(Math.hypot(heavy.x - HERE.x, heavy.y - HERE.y - 220) < (alone.x - HERE.x) * 0.6, '큰 적은 덜 날아간다');
});

test('폭발: 맞은 자리가 잠시 뒤 터지고, 그 폭발에 쓰러진 적도 이어서 터진다', () => {
  const state = scene('blast');
  const { fuse } = ELEMENT_SPEC.blast;
  const target = still(state, HERE.x, HERE.y, { hp: 420, maxHp: 420 });
  const weak = still(state, HERE.x + 60, HERE.y, { hp: 20, maxHp: 20 });
  const beyond = still(state, HERE.x + 60 + fuse.r * 0.5, HERE.y);
  step(state, STEP);
  hit(state, target);
  const early = step(state, fuse.delay - 0.06);
  assert.equal(of(early, 'elBoom').length, 0, '바로 터지지 않는다');
  assert.ok(!weak.dead && target.fuseEnd > state.t);
  const booms = of(step(state, 0.6), 'elBoom');
  assert.equal(booms[0].gen, 0);
  assert.ok(weak.dead);
  assert.ok(booms.some(e => e.gen === 1), '쓰러진 적이 이어서 터진다');
  assert.ok(lost(beyond) > 0);
});

test('떼를 쉬지 않고 때려도 화면이 이펙트로 덮이지 않는다: 남는 것마다 수의 위가 있다(오너 테스트 #10 "너무 정신없어")', () => {
  for (const { id: el } of KIT_ELEMENTS) {
    const state = scene(el);
    const { fuse } = ELEMENT_SPEC[el];
    const pack = Array.from({ length: 30 }, (_, i) => loose(state, HERE.x + (i % 6) * 26, HERE.y + Math.floor(i / 6) * 26, { hp: 900, maxHp: 900 }));
    step(state, STEP);
    let chains = 0;
    const seconds = 4;
    step(state, seconds, (s, events) => {
      chains += of(events, 'elChain').length;
      const { elems } = s;
      assert.ok(elems.clouds.length <= ELEMENT_SPEC.venom.fuse.clouds && elems.marks.length <= 18 && elems.flung.length <= ELEMENT_SPEC.gust.fuse.max, `${el}: ${elems.clouds.length} · ${elems.marks.length} · ${elems.flung.length}`);
      for (const enemy of pack) if (!enemy.dead) damageEnemy(s, enemy, 5, 'swatter', 0, 0, 0);
    });
    if (el === 'thunder') assert.ok(chains >= 4 && chains <= Math.ceil(seconds / fuse.every) * fuse.chains, `벼락 ${chains}줄`);
  }
});

test('속성이 준 피해는 다시 속성을 부르지 않는다: 한 번 때리면 벼락도 한 번', () => {
  const state = scene('thunder');
  const pack = Array.from({ length: 8 }, (_, i) => still(state, HERE.x + (i % 4) * 60, HERE.y + Math.floor(i / 4) * 60));
  step(state, STEP);
  hit(state, pack[0]);
  assert.equal(of(step(state, 1.5), 'elChain').length, 1);
});

test('같은 무기라도 속성이 다르면 일어나는 일이 다르다(판을 실제로 돌려 본다)', () => {
  const marks = { thunder: 'elChain', flame: 'elBurst', frost: 'elShatter', venom: 'elCloud', gust: 'elCrash', blast: 'elBoom' };
  for (const id of ['top', 'split', 'cart', 'swatter']) {
    for (const [el, type] of Object.entries(marks)) {
      const seen = new Set();
      benchRun({ weapon: id, fused: el, seconds: 4, hp: 900, watch: (state, events) => { for (const e of events) seen.add(e.type); } });
      assert.ok(seen.has(type), `${el} ${id}: ${type}이 없다`);
      for (const [other, mark] of Object.entries(marks)) if (other !== el) assert.ok(!seen.has(mark), `${el} ${id}에 ${mark}`);
    }
  }
});
