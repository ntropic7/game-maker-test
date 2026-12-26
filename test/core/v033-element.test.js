// v0.33 속성마다 다른 진화(core/traits.js · kit.js EL_MOLD). 오너 메모 #12
// "지금은 무기 진화 시 속성에 따라 색칠? 이런 것만 바뀌는 것 같아. 조금 더 기능적으로라도 바꿔 주고, 이름도 수식어를 다르게"
// ① 이름 앞에 붙는 말 ② 무기가 움직이는 법 ③ 때린 자리에 남는 것, 셋이 속성마다 다르다.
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
// 진화한 파리채(거인의 손)를 쥐여 놓고 무기는 쉬게 한 뒤, 맞은 것처럼 피해만 넣는다
function scene(el) {
  const state = quietNight({ seed: 5, draft: { open: null } });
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

test('무기 28종 × 속성 6종: 번개는 더 자주, 얼음은 더 크게, 바람은 더 멀리. 수치가 실제로 다르다', () => {
  for (const def of KIT_WEAPONS) {
    for (const el of KIT_ELEMENTS) {
      const state = { draft: { fused: { [def.id]: { el: el.id, plus: 0 } } } };
      const base = EVO_SPEC[def.id];
      if (!base) { // 캐릭터 기본 무기(광선 · 박격포 · 장승 · 로봇)는 evoForms.js가 배수를 바로 곱한다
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

test('벼락: 맞은 적 말고 둘레의 다른 적에게 세 번 떨어진다. 큰 적을 때렸으면 그 적부터', () => {
  const state = scene('thunder');
  const target = still(state, HERE.x, HERE.y);
  const around = [[150, 0], [-140, 40], [20, 160]].map(([x, y]) => still(state, HERE.x + x, HERE.y + y));
  const far = still(state, HERE.x + 420, HERE.y);
  step(state, STEP);
  hit(state, target);
  assert.equal(of(step(state, 0.5), 'traitBolt').length, ELEMENT_SPEC.thunder.trait.bolts);
  for (const enemy of around) assert.ok(lost(enemy) > 0);
  assert.equal(lost(far), 0);
  const big = scene('thunder');
  const boss = still(big, HERE.x, HERE.y, { elite: true });
  step(big, STEP);
  hit(big, boss);
  const bolts = of(step(big, 0.5), 'traitBolt');
  assert.ok(bolts.length >= 1 && Math.abs(bolts[0].x - boss.x) < 2);
});

test('화염: 때린 자리가 몇 초 동안 타고, 나중에 들어온 적도 탄다', () => {
  const state = scene('flame');
  const target = still(state, HERE.x, HERE.y);
  step(state, STEP);
  hit(state, target);
  assert.equal(of(step(state, 0.2), 'traitFire').length, 1);
  const late = still(state, HERE.x + 40, HERE.y + 10);
  step(state, 1.5);
  assert.ok(lost(late) > 0, '맞은 적이 없어도 불 위에 서면 다친다');
  step(state, 3);
  assert.equal(state.elems.fires.length, 0);
});

test('얼음: 때린 자리를 둘러싸고 기둥이 솟아 적이 지나가지 못하고, 깨지면서 한 번 더 친다', () => {
  const state = scene('frost');
  const { trait } = ELEMENT_SPEC.frost;
  const target = still(state, HERE.x, HERE.y);
  step(state, STEP);
  hit(state, target);
  const events = step(state, 0.6);
  assert.equal(of(events, 'traitSpikes').length, 1);
  assert.equal(state.elems.spikes.length, trait.spikes);
  const spike = state.elems.spikes[0];
  const near = still(state, spike.x + 3, spike.y);
  step(state, 0.4);
  assert.ok(Math.hypot(near.x - spike.x, near.y - spike.y) >= spike.r * 0.95, '기둥 안에 서 있지 못한다');
  const before = lost(near);
  const after = step(state, 2.2);
  assert.equal(of(after, 'traitShatter').length, trait.spikes);
  assert.ok(lost(near) > before, '깨질 때 다친다');
  assert.equal(state.elems.spikes.length, 0);
});

test('독: 독구름이 다음 떼로 옮겨 간다', () => {
  const state = scene('venom');
  const target = still(state, HERE.x, HERE.y);
  const pack = Array.from({ length: 6 }, (_, i) => still(state, HERE.x + 210 + (i % 3) * 18, HERE.y - 20 + Math.floor(i / 3) * 24));
  step(state, STEP);
  hit(state, target);
  step(state, 0.3);
  assert.equal(state.elems.clouds.length, 1);
  step(state, 3.4);
  assert.ok(state.elems.clouds[0].x > HERE.x + 130, `${state.elems.clouds[0].x - HERE.x}만큼 갔다`);
  assert.ok(pack.every(enemy => lost(enemy) > 0));
});

test('바람: 회오리가 적을 끌고 간다', () => {
  const state = scene('gust');
  const target = still(state, HERE.x, HERE.y);
  for (let i = 0; i < 5; i++) still(state, HERE.x + 260 + i * 14, HERE.y + (i % 2) * 20);
  const loose = spawnEnemy(state, 'moth', HERE.x + 40, HERE.y + 30, { speed: 0, scripted: true, hp: HP, maxHp: HP });
  step(state, STEP);
  const x0 = loose.x;
  hit(state, target);
  step(state, 1.6);
  assert.ok(loose.x > x0 + 50, `끌려간 거리 ${Math.round(loose.x - x0)}`);
});

test('폭발: 잠시 뒤 같은 자리가 더 크게 터지고 적이 바깥으로 밀린다', () => {
  const state = scene('blast');
  const { trait } = ELEMENT_SPEC.blast;
  const target = still(state, HERE.x, HERE.y);
  const loose = spawnEnemy(state, 'moth', HERE.x + 70, HERE.y, { speed: 0, scripted: true, hp: HP, maxHp: HP });
  step(state, STEP);
  hit(state, target);
  const early = step(state, trait.delay - 0.1);
  assert.equal(of(early, 'traitBoom').length, 0);
  assert.equal(lost(loose), 0);
  const x0 = loose.x;
  assert.equal(of(step(state, 0.4), 'traitBoom').length, 1);
  assert.ok(lost(loose) > 0 && loose.x > x0 + 6);
});

test('한 무기의 특기는 every초에 하나: 떼를 한꺼번에 때려도 화면이 이펙트로 덮이지 않는다', () => {
  for (const [el, type] of [['flame', 'traitFire'], ['frost', 'traitSpikes'], ['venom', 'traitCloud'], ['gust', 'traitGust'], ['blast', 'traitQuake']]) {
    const state = scene(el);
    const pack = Array.from({ length: 24 }, (_, i) => still(state, HERE.x + (i % 6) * 26, HERE.y + Math.floor(i / 6) * 26));
    step(state, STEP);
    const events = step(state, 6, s => { for (const enemy of pack) if (!enemy.dead) damageEnemy(s, enemy, 5, 'swatter', 0, 0, 0); });
    const n = of(events, type).length;
    assert.ok(n >= 2 && n <= Math.ceil(6 / ELEMENT_SPEC[el].trait.every) + 1, `${el}: ${n}번`);
  }
});

test('같은 무기라도 속성이 다르면 남기는 것이 다르다(판을 실제로 돌려 본다)', () => {
  const marks = { thunder: 'traitBolt', flame: 'traitFire', frost: 'traitSpikes', venom: 'traitCloud', gust: 'traitGust', blast: 'traitBoom' };
  for (const id of ['top', 'split', 'cart']) {
    for (const [el, type] of Object.entries(marks)) {
      const seen = new Set();
      benchRun({ weapon: id, fused: el, seconds: 4, hp: 900, watch: (state, events) => { for (const e of events) if (e.type.startsWith('trait')) seen.add(e.type); } });
      assert.ok(seen.has(type), `${el} ${id}: ${[...seen]}`);
      for (const [other, mark] of Object.entries(marks)) if (other !== el) assert.ok(!seen.has(mark), `${el} ${id}에 ${mark}`);
    }
  }
});
