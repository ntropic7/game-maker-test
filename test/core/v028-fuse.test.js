// v0.28 진화(core/fuse.js) · 무기(core/tools.js) · 속성(core/elements.js). 오너 테스트 #8
// "진화는 무조건 한 개만인가?" → 어떤 무기든 어떤 속성과도 합치고, 한 판에 여러 번. "진화했는데 무기가 더 약해진 것 같다" → 세기는 v028-bench가 지킨다.
// 규칙만 본다(진행자를 멈춘 조용한 밤).
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepNight, drainEvents, chooseCard, declineFuse, hudSnapshot, runSummary, STEP } from '../../src/core/sim.js';
import { FUSE_SPEC, TOOL_SPEC, KIT_ELEMENTS, KIT_EVOLVED, KIT_WEAPONS, kitFor, draftPower, fusedName } from '../../src/core/kit.js';
import { applyFuse, fuseChoices, fusePairs, nextFuse } from '../../src/core/fuse.js';
import { kitCard, kitFuseCard, kitLevelOf, kitLevelUp } from '../../src/core/kitDraft.js';
import { objectiveFor } from '../../src/core/objective.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { damageEnemy } from '../../src/core/damage.js';
import { quietNight, placePlayer, addLine, FROZEN, LH } from './helpers12.js';
import { uiKitItemInfo } from '../../src/ui/kitBag.js';

const EXP = { pio: null, daol: 'weaver', dodam: 'builder' };
const HP = 1e6;
const OPEN = { x: 700, y: 1250 };
// v0.39 무기마다 주인이 있다: 일섬 · 태엽 · 백호는 다올의 것이라 다올이 기본이다
function quiet(char = 'daol', { at = OPEN, ...options } = {}) {
  const state = quietNight({ seed: 5, experiment: EXP[char], draft: { open: null }, ...options });
  state.director.openingDone = 99;
  state.draft.start = false;
  if (char === 'daol') state.practice = { kind: 'weaver', phase: 'done', x: 0, y: 0, r: 0, ax: 0, ay: 0, bx: 0, by: 0, ids: [], left: 0, count: 0, startedAt: 0, slowUntil: -1, endedAt: 0 };
  state.player.fireCd = 1e9;
  state.player.inv = 1e9;
  state.lighthouse.hp = state.lighthouse.maxHp;
  placePlayer(state, at.x, at.y);
  drainEvents(state);
  return state;
}
function step(state, seconds, input = { x: 0, y: 0 }, each = null) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    if (each) each(state);
    stepNight(state, STEP, typeof input === 'function' ? input(state) : input);
    events.push(...drainEvents(state));
  }
  return events;
}
const dummy = (state, x, y, extra = {}) => spawnEnemy(state, 'moth', x, y, { ...FROZEN, hp: HP, maxHp: HP, ...extra });
const lost = enemy => HP - enemy.hp;
const ring = (state, n, r) => Array.from({ length: n }, (_, i) => dummy(state, state.player.x + Math.cos((i / n) * Math.PI * 2) * r, state.player.y + Math.sin((i / n) * Math.PI * 2) * r));
const has = (events, type) => events.some(e => e.type === type);

// ───────── 진화 ─────────
test('짝이 정해져 있지 않다: 5단계 무기면 어떤 것이든 3단계 속성 어떤 것과도 합칠 수 있다(세 캐릭터, 무기 37 × 속성 6 = 222)', () => {
  let pairs = 0;
  const names = new Set();
  for (const def of KIT_WEAPONS) {
    const char = def.chars ? def.chars[0] : 'pio';
    for (const el of KIT_ELEMENTS) {
      const state = quiet(char);
      state.cards.owned[def.id] = 5;
      state.cards.owned[el.id] = 3;
      assert.ok(fusePairs(state).some(pair => pair.weapon === def.id && pair.el === el.id), `${def.id} + ${el.id}`);
      assert.equal(applyFuse(state, def.id, el.id), true);
      assert.deepEqual([state.cards.owned[el.id], state.draft.fused[def.id].el], [0, el.id], '속성 칸이 빈다');
      names.add(fusedName(def.id, el.id));
      pairs++;
    }
  }
  assert.equal(pairs, 222);
  assert.equal(names.size, 222, 'v0.33 속성마다 이름이 다르다(벼락 토네이도 · 얼음 토네이도)');
  const state = quiet();
  Object.assign(state.cards.owned, { swatter: 4, flame: 3 });
  assert.deepEqual(fusePairs(state), [], '무기 4단계는 아직');
  Object.assign(state.cards.owned, { swatter: 5, flame: 2 });
  assert.deepEqual(fusePairs(state), [], '속성 2단계는 아직');
  assert.equal(applyFuse(state, 'swatter', 'flame'), false);
});

test('준비되면 한 번 알리고(fuseReady · 목표 줄), 등대 원에 들어가면 혼자여도 창이 열린다. 고르면 그 자리에서 진화', () => {
  const state = quiet();
  Object.assign(state.cards.owned, { swatter: 5, flame: 2 });
  assert.equal(nextFuse(state), null);
  state.cards.pendingLevels = 1;
  step(state, 2, { x: 0, y: 0 });
  assert.equal(state.phase, 'cards');
  state.cards.offer[0] = { ...state.cards.offer[0], id: 'flame', kind: 'card', cat: 'element', kit: true, level: 3, was: 2 };
  chooseCard(state, 'flame');
  const ready = drainEvents(state).filter(e => e.type === 'fuseReady');
  assert.deepEqual(ready.map(e => [e.weapon, e.el]), [['swatter', 'flame']]);
  assert.equal(objectiveFor(state).key, 'fuse:swatter:flame');
  assert.equal(step(state, 1).filter(e => e.type === 'fuseReady').length, 0, '한 번만');
  assert.equal(state.phase, 'playing', '등대 밖에서는 열리지 않는다');
  placePlayer(state, LH.x, LH.y + 60);
  const events = step(state, 1);
  assert.equal(state.phase, 'cards');
  assert.equal(state.cards.offerKit, 'fuse');
  assert.deepEqual(state.cards.offer.map(card => [card.id, card.name]), [['fuse:swatter:flame', '화염 일섬']]);
  assert.ok(!has(events, 'bankStart'), '주민이 없어도 된다');
  chooseCard(state, 'fuse:swatter:flame');
  assert.ok(has(drainEvents(state), 'fused'));
  assert.equal(hudSnapshot(state).items.weapons.find(item => item.id === 'swatter').name, '화염 일섬');
  assert.deepEqual(runSummary(state).fusions.map(item => [item.weapon, item.el, item.name]), [['swatter', 'flame', '화염 일섬']]);
});

test('"나중에": 원 밖으로 나갔다 다시 들어올 때까지 묻지 않는다', () => {
  const state = quiet('daol', { at: { x: LH.x, y: LH.y + 60 } });
  Object.assign(state.cards.owned, { swatter: 5, flame: 3 });
  state.draft.readyAt = state.t;
  step(state, 1);
  assert.equal(state.cards.offerKit, 'fuse');
  assert.equal(declineFuse(state), true);
  assert.equal(state.phase, 'playing');
  step(state, 2);
  assert.equal(state.phase, 'playing', '원 안에 서 있어도 다시 묻지 않는다');
  placePlayer(state, OPEN.x, OPEN.y);
  step(state, 0.5);
  placePlayer(state, LH.x, LH.y + 60);
  step(state, 1);
  assert.equal(state.cards.offerKit, 'fuse', '다시 들어오면 묻는다');
});

test('한 판에 여러 번: 속성 칸이 비어 다음 무기를 진화시킨다. 창에는 셋까지, 무기와 속성이 되도록 안 겹치게', () => {
  const state = quiet();
  Object.assign(state.cards.owned, { swatter: 5, gong: 5, silk: 5, flame: 3, frost: 3 });
  const picks = fuseChoices(state);
  assert.equal(picks.length, 3);
  assert.equal(new Set(picks.map(pair => pair.weapon)).size, 3, '무기 셋이 다 다르다');
  assert.equal(new Set(picks.map(pair => pair.el)).size, 2);
  for (const [weapon, el] of [['swatter', 'flame'], ['gong', 'frost']]) assert.equal(applyFuse(state, weapon, el), true);
  state.cards.owned.thunder = 3;
  assert.equal(applyFuse(state, 'silk', 'thunder'), true, '셋째');
  assert.deepEqual(state.draft.fusions.map(item => `${item.weapon}:${item.el}`), ['swatter:flame', 'gong:frost', 'silk:thunder']);
  assert.deepEqual(fusePairs(state), []);
});

test('진화 카드: 새 모습이 하는 일 · 속성이 하는 일 · 공격력 몇 배. 가방 설명도 같은 숫자고, 진화한 뒤 단계가 오르면 함께 오른다', () => {
  for (const [char, exp] of Object.entries(EXP)) {
    for (const def of KIT_WEAPONS.filter(item => kitFor(item, char))) {
      const el = KIT_ELEMENTS[KIT_WEAPONS.indexOf(def) % KIT_ELEMENTS.length];
      const state = quietNight({ seed: 5, experiment: exp, draft: { open: null } });
      state.cards.owned[def.id] = 5;
      state.cards.owned[el.id] = 3;
      const hud = () => hudSnapshot(state).items.weapons.find(item => item.id === def.id);
      const info = () => uiKitItemInfo(hud()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      // 진화하기 전: 무엇이 되는지 이름과 하는 일이 미리 보인다(그림은 든 속성의 색)
      assert.deepEqual(hud().into, { weapon: def.id, name: fusedName(def.id, el.id), el: el.id });
      assert.ok(info().includes(`진화 ${fusedName(def.id, el.id)} ${KIT_EVOLVED[def.id].what}`), info());
      const card = kitFuseCard(state, { weapon: def.id, el: el.id });
      applyFuse(state, def.id, el.id);
      assert.deepEqual(card.line.split(' · '), [KIT_EVOLVED[def.id].what, el.fused]);
      assert.equal(card.gain, `공격력 ${FUSE_SPEC.times[def.id]}배`);
      assert.equal(hud().into, null);
      for (const plus of [0, 2]) {
        state.draft.fused[def.id].plus = plus;
        const told = Number(/진화 공격력 ([\d.]+)배/.exec(info())[1]);
        assert.ok(Math.abs(told - FUSE_SPEC.times[def.id] * (1 + FUSE_SPEC.perLevel * plus)) < 0.06, `${card.name} +${plus}: ${info()}`);
        assert.doesNotMatch(info(), /undefined|NaN/);
      }
    }
  }
});

test('무기 카드에는 진화하면 무엇이 되는지 붙는다. 속성 카드에는 바로 진화할 무기가 있을 때만', () => {
  const state = quiet();
  assert.deepEqual(kitCard(state, 'coil').into, { weapon: 'coil', name: '용', el: 'flame' }, '속성이 없으면 어울리는 색으로');
  state.cards.owned.frost = 1;
  assert.equal(kitCard(state, 'coil').into.el, 'frost', '든 속성이 있으면 그 색으로');
  state.cards.owned.frost = 2;
  assert.equal(kitCard(state, 'frost').into, undefined);
  state.cards.owned.gong = 5;
  assert.deepEqual(kitCard(state, 'frost').into, { weapon: 'gong', name: '얼음 백호', el: 'frost' });
  assert.equal(kitCard(state, 'boots').into, undefined);
});

test('진화하는 순간: 멎었다가(hitStop) 둘레를 쓸어 버리고 잠깐 무적', () => {
  const state = quiet();
  Object.assign(state.cards.owned, { swatter: 5, blast: 3 });
  const near = ring(state, 6, 200);
  const far = dummy(state, OPEN.x, OPEN.y - FUSE_SPEC.wipe.r - 160);
  state.player.inv = 0;
  applyFuse(state, 'swatter', 'blast');
  assert.ok(state.hitStop >= FUSE_SPEC.stop && state.player.inv >= FUSE_SPEC.guard);
  const events = step(state, FUSE_SPEC.stop + 0.2);
  assert.equal(events.find(e => e.type === 'fuseWipe')?.hits >= 6, true);
  for (const enemy of near) assert.ok(lost(enemy) > 0);
  assert.equal(lost(far), 0);
});

test('진화한 무기는 계속 오른다: 한 단계마다 +12%, 이름 · 5단계는 그대로', () => {
  const state = quiet();
  Object.assign(state.cards.owned, { swatter: 5, flame: 3 });
  const five = draftPower(state, 'swatter');
  applyFuse(state, 'swatter', 'flame');
  const fused = draftPower(state, 'swatter');
  assert.ok(fused > five, '한 방도 더 세다(나머지는 새 모습과 속성의 특기가 채운다: v028-bench)');
  kitLevelUp(state, 'swatter', 3);
  assert.equal(kitLevelOf(state, 'swatter'), 8);
  assert.equal(state.cards.owned.swatter, 5, '옛 단계 표를 읽는 코드가 넘친 칸을 읽지 않는다');
  assert.ok(Math.abs(draftPower(state, 'swatter') / fused - (1 + 3 * FUSE_SPEC.perLevel)) < 1e-9);
});

// ───────── 무기 ─────────
test('기본 무기 말고 서른셋 모두 1단계부터 스스로 적을 치고, 단계가 오르면 더 세다', () => {
  // 과녁이 멈춰 서 있어 설치물과 지뢰는 첫 단계부터 거의 다 맞힌다: 단계마다의 세기는 v028-bench가 재고, 여기서는 줄지 않는지만 본다
  for (const { id, chars, signature } of KIT_WEAPONS) {
    if (signature) continue;
    const total = level => {
      const state = quiet(chars[0], { seed: 9 });
      for (const own of KIT_WEAPONS) if (own.signature) state.cards.owned[own.id] = 0;
      state.cards.owned[id] = level;
      state.cards.owned.split = 0;
      const targets = [...ring(state, 8, 70), ...ring(state, 10, 150), ...ring(state, 10, 230)];
      // 좌우로 오간다(지뢰처럼 걸어야 나오는 것이 있다)
      step(state, 9, s => ({ x: Math.sin(s.t * 1.6) > 0 ? 1 : -1, y: 0 }), s => { s.player.fireCd = 1e9; });
      return targets.reduce((sum, enemy) => sum + lost(enemy), 0);
    };
    const one = total(1);
    const five = total(5);
    assert.ok(one > 0, `${id}: 1단계가 맞힌다`);
    assert.ok(five > one * 1.3, `${id}: 1단계 ${Math.round(one)} → 5단계 ${Math.round(five)}`);
  }
});

test('도담의 설치물 일곱: 세운 자리에 그대로 서 있고, 정한 수를 넘지 않고, 내가 멀리 떠나도 혼자 싸운다', () => {
  for (const id of ['anvil', 'top', 'ballista', 'pylon', 'spikes', 'flamer', 'lamp']) {
    const state = quiet('dodam', { seed: 4 });
    state.cards.owned.turret = 0;
    state.cards.owned[id] = 3;
    step(state, 3);
    const rigs = () => state.tools[id].list;
    const max = TOOL_SPEC[id].max[2];
    assert.ok(rigs().length >= 1 && rigs().length <= max, `${id}: ${rigs().length} / ${max}`);
    const first = rigs().at(-1);
    const spot = [first.id, first.x, first.y];
    // 뒤로 물러나 새로 세우지 않게 하고, 세워 둔 것 곁에 적을 둔다
    state.tools[id].cd = 1e9;
    placePlayer(state, OPEN.x, OPEN.y + 330);
    const mobs = Array.from({ length: 8 }, (_, i) => dummy(state, first.x + Math.cos(i / 8 * Math.PI * 2) * 50, first.y + Math.sin(i / 8 * Math.PI * 2) * 50));
    step(state, 2.5);
    assert.deepEqual([first.id, first.x, first.y], spot, `${id}: 제자리`);
    assert.ok(mobs.some(enemy => lost(enemy) > 0), `${id}: 혼자 싸운다`);
  }
});

test('무기마다 주인은 하나다: 함께 쓰는 무기는 없다(오너 테스트 #15 "일반무기가 다 의미없어지는듯")', () => {
  for (const char of ['pio', 'daol', 'dodam']) {
    const own = KIT_WEAPONS.filter(def => kitFor(def, char));
    assert.ok(own.length >= 12, `${char}: ${own.length}`);
    assert.ok(own.every(def => def.chars.length === 1 && def.chars[0] === char));
  }
});

// ───────── 속성 ─────────
test('속성은 진화 전에도 혼자 싸운다: 여섯 모두 1단계부터 적을 친다', () => {
  for (const el of KIT_ELEMENTS) {
    const state = quiet('pio', { seed: 11 });
    state.cards.owned[el.id] = 1;
    state.cards.owned.split = 0;
    const targets = [...ring(state, 8, 60), ...ring(state, 10, 130)];
    step(state, 7, s => ({ x: Math.sin(s.t * 1.6) > 0 ? 1 : -1, y: 0 }), s => { s.player.fireCd = 1e9; });
    assert.ok(targets.some(enemy => lost(enemy) > 0), el.id);
  }
});

test('진화한 무기가 맞힌 적에게 속성이 일한다: 번개는 옆으로 튀고 · 화염은 타고 옮고 · 얼음은 얼고 · 독은 남아서 깎고 · 바람은 날려 부딪히고 · 폭발은 둘레를 친다(자세한 것은 v033-element)', () => {
  const scene = el => {
    const state = quiet();
    Object.assign(state.cards.owned, { swatter: 5, [el]: 3 });
    applyFuse(state, 'swatter', el);
    Object.assign(state.draft, { fusing: null });
    state.hitStop = 0;
    state.cards.owned.swatter = 0; // 무기는 쉬게 하고 맞은 것만 본다
    const hit = dummy(state, OPEN.x + 300, OPEN.y);
    const side = dummy(state, OPEN.x + 345, OPEN.y);
    step(state, STEP);
    return { state, hit, side };
  };
  const strike = (state, enemy, n = 1, amount = 100) => { const events = []; for (let i = 0; i < n; i++) { damageEnemy(state, enemy, amount, 'swatter', 0, 0, 0); events.push(...step(state, 0.35)); } return events; };
  {
    const { state, hit, side } = scene('thunder');
    assert.ok(has(strike(state, hit), 'elChain') && lost(side) > 0, '번개');
  }
  {
    const { state } = scene('flame');
    const hit = dummy(state, OPEN.x + 300, OPEN.y + 200, { hp: 4000, maxHp: 4000 });
    step(state, STEP);
    strike(state, hit, 1, 800);
    const once = 4000 - hit.hp;
    step(state, 1);
    assert.ok(once > 800 && 4000 - hit.hp > once, `화염: 맞은 뒤에도 탄다(${once} → ${4000 - hit.hp})`);
    const { state: other, side } = scene('flame');
    const weak = dummy(other, OPEN.x + 330, OPEN.y + 20, { hp: 60, maxHp: 60 });
    strike(other, weak);
    step(other, 1);
    assert.ok(weak.dead && lost(side) > 0, '화염: 쓰러지면 옮는다');
  }
  {
    const { state, hit } = scene('frost');
    assert.ok(has(strike(state, hit, 8), 'elFreeze'), '얼음');
  }
  {
    const { state } = scene('venom');
    const hit = dummy(state, OPEN.x + 300, OPEN.y + 200, { hp: 4000, maxHp: 4000 });
    step(state, STEP);
    strike(state, hit, 2, 500);
    const twice = 4000 - hit.hp;
    step(state, 1.5);
    assert.ok(4000 - hit.hp > twice, `독: 남아서 깎는다(${twice} → ${4000 - hit.hp})`);
  }
  {
    const { state, hit } = scene('gust');
    const wall = dummy(state, hit.x + 60, hit.y);
    step(state, STEP);
    const before = hit.x;
    strike(state, hit);
    assert.ok(hit.x > before + 20 && lost(wall) > 0, '바람: 날아가 뒤의 적을 들이받는다');
  }
  {
    const { state, hit, side } = scene('blast');
    assert.ok(has(strike(state, hit, 2), 'elBoom') && lost(side) > 0, '폭발');
  }
});

test('속성이 준 피해는 그 무기 몫으로 세고, 다시 속성을 부르지 않는다(끝없이 튀지 않는다)', () => {
  const state = quiet();
  Object.assign(state.cards.owned, { swatter: 5, thunder: 3 });
  applyFuse(state, 'swatter', 'thunder');
  state.draft.fusing = null;
  state.hitStop = 0;
  state.cards.owned.swatter = 0;
  const pack = Array.from({ length: 12 }, (_, i) => dummy(state, OPEN.x + 300 + (i % 4) * 40, OPEN.y + Math.floor(i / 4) * 40));
  step(state, STEP);
  state.stats.byWeapon = {};
  damageEnemy(state, pack[5], 100, 'swatter', 0, 0, 0);
  const events = step(state, 0.5);
  assert.equal(events.filter(e => e.type === 'elChain').length, 1, '벼락 한 줄이 한 번만');
  assert.deepEqual(Object.keys(state.stats.byWeapon), ['swatter']);
  assert.ok(state.stats.byWeapon.swatter.dmg > 100);
});

test('주민을 데려간 채 준비돼 있으면 맡기기가 먼저, 진화 창은 그다음', () => {
  const state = quiet('daol', { at: { x: LH.x, y: LH.y + 60 } });
  addLine(state, 3);
  Object.assign(state.cards.owned, { swatter: 5, flame: 3 });
  state.draft.readyAt = state.t;
  const events = [];
  for (let i = 0; i < 8 / STEP && state.phase !== 'cards'; i++) {
    stepNight(state, STEP, { x: 0, y: 0 });
    events.push(...drainEvents(state));
  }
  const at = type => events.findIndex(e => e.type === type);
  assert.ok(at('bankResult') >= 0 && at('bankResult') < at('cardsOffered'), `${at('bankResult')} < ${at('cardsOffered')}`);
  assert.equal(state.cards.offerKit, 'fuse');
});
