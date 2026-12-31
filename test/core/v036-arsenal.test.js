// v0.36 무기와 진화를 다시 벼리다(오너 테스트 #13). 설계 docs/design/afterlight-v036-arsenal.md
//   "진화개수정해놓고 돈으로 진화제한해제 비싸게파는게낫겠고"       → 한 판에 진화는 산 만큼만
//   "무기자체에대한 성능 외형 이펙트등도 무기강화 등을 통해"         → ★마다 바뀌는 것이 정해져 있다
//   "쾌감있는 무기가 저격나가고 …말곤 무기진화해도 멋도없고"         → 진화한 무기에 맞으면 떼가 바로 쓰러진다
//   "같은게임같은행위 반복하는거같아서"                              → 시험장: 무기를 바로 바꿔 들고 휘둘러 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENT_BY_ID } from '../../src/achievements.js';
import { drainEvents, runSummary, startArena, startNight, stepNight, STEP } from '../../src/core/sim.js';
import { ARENA, ENEMIES, META, PIO_WEAPONS } from '../../src/core/config.js';
import { EVO_AWAKE, EVO_SEA, EVO_SPEC, FUSE_SPEC, KIT_AWAKE, KIT_ELEMENTS, KIT_EVOLVED, KIT_FIREFLY, KIT_METEOR, KIT_NIGHT, KIT_ORBIT, KIT_WEAPONS, KIT_WEAPON_MAX, SEA_ARMS, TOOL_SEA, TOOL_SPEC, evoLeft, evoSpec, isAwake, isElement } from '../../src/core/kit.js';
import { applyFuse, fuseChoices, fusePairs } from '../../src/core/fuse.js';
import { kitAura, kitCard, kitHud, kitLevelUp, kitStartWindow, kitWindow } from '../../src/core/kitDraft.js';
import { deepScale, draftGuests } from '../../src/core/difficulty.js';
import { spawnEnemy, toughUnit } from '../../src/core/enemies.js';
import { voySpawn } from '../../src/core/voyage.js';
import { damageEnemy } from '../../src/core/damage.js';
import { forgeLook, forgeMore, forgePace, forgeSize, weaponPower } from '../../src/core/items.js';
import { quietNight, placePlayer, FROZEN } from './helpers12.js';

const charOf = def => (def.chars ? def.chars[0] : 'pio');
const EXP = { pio: null, daol: 'weaver', dodam: 'builder' };
function quiet(options = {}) {
  const state = quietNight({ seed: 5, draft: { open: null }, ...options });
  state.director.openingDone = 99;
  if (state.draft) state.draft.start = false;
  state.player.fireCd = 1e9;
  state.player.inv = 1e9;
  placePlayer(state, 700, 1250);
  drainEvents(state);
  return state;
}
// 원을 그리며 걷다가 멈추다가 한다(봇이 아니다: 무기만 본다)
const stroll = (state, i) => (i % 170 < 90 ? { x: Math.cos(state.t * 1.2), y: Math.sin(state.t * 1.2) } : { x: 0, y: 0 });

// ───────── 한 판의 진화 수 ─────────
test('한 판에 진화는 산 만큼만: 다 쓰면 진화도, 새 속성 카드도 나오지 않는다. 제한을 없애면 끝이 없다', () => {
  const ready = ['swatter', 'coil', 'gong', 'spray'];
  const run = evoMax => {
    const state = quiet({ draft: { open: null, evoMax } });
    let done = 0;
    for (const [i, id] of ready.entries()) {
      const el = KIT_ELEMENTS[i].id;
      state.cards.owned[id] = 5;
      state.cards.owned[el] = 3;
      if (!fusePairs(state).length) break;
      assert.equal(applyFuse(state, id, el), true);
      state.draft.fusing = null;
      done++;
    }
    return { state, done };
  };
  const base = run(META.evo.base);
  assert.equal(META.evo.base, 2);
  assert.equal(base.done, 2);
  assert.equal(evoLeft(base.state), 0);
  assert.deepEqual(fuseChoices(base.state), []);
  // 남은 속성 재료를 비우고 카드 창을 여러 번 열어 본다
  for (const el of KIT_ELEMENTS) base.state.cards.owned[el.id] = 0;
  for (let i = 0; i < 40; i++) assert.ok(!kitWindow(base.state).some(card => isElement(card.id)), '더 진화할 수 없는데 속성 카드가 나왔다');
  assert.equal(run(3).done, 3, '한 번 더 산 저장');
  assert.equal(run(null).done, 4, '제한 없음');
});

// ───────── 떼의 벌레와 센 적 ─────────
test('도전 과제 "진화 전문가"는 정말 세 번 진화해야 받는다: 한 번의 진화가 두 번으로 세이지 않는다', () => {
  const evo3 = ACHIEVEMENT_BY_ID.evo3;
  assert.match(evo3.line, /3번/);
  const state = quiet();
  state.draft.evoMax = 3;
  const got = [];
  for (const [weapon, el] of [['swatter', 'flame'], ['coil', 'frost'], ['boomerang', 'thunder']]) {
    state.cards.owned[weapon] = 5;
    state.cards.owned[el] = 5;
    assert.ok(applyFuse(state, weapon, el), `${weapon}:${el}`);
    got.push(evo3.check(runSummary(state), {}));
  }
  assert.deepEqual(got, [false, false, true]);
  assert.equal(ACHIEVEMENT_BY_ID.firstEvo.check(runSummary(quiet()), {}), false);
});

test('밤의 세기는 둘로 나뉜다: 떼의 벌레는 뒤로 갈수록 무르고 많이, 센 적은 단단하고 자주 온다. 옛 규칙의 밤은 그대로다', () => {
  const at = (t, extra) => { const state = quiet(extra); state.t = t; return state; };
  const hp = (state, kind) => spawnEnemy(state, kind, 900, 900, FROZEN).maxHp;
  for (const step of [1, 3, 5]) {
    const ratio = t => { const state = at(t, { step }); return hp(state, 'spider') / hp(state, 'moth'); };
    assert.ok(ratio(540) > ratio(100) * 3, `${step}단계: 거미와 나방의 체력 차이 ${ratio(100).toFixed(1)} → ${ratio(540).toFixed(1)}배`);
  }
  assert.ok(deepScale(at(540), 'mothRate') > deepScale(at(60), 'mothRate') * 2, '떼는 두 배 넘게 많아진다');
  assert.equal(draftGuests(at(0)), 1);
  assert.ok(draftGuests(at(500)) >= 2.5, '센 적이 오는 간격이 짧아진다');
  assert.equal(draftGuests(at(300, { night: 'shore' })), draftGuests(at(300)), '갯마을의 몫은 여기에 없다: 바다는 제 표를 쓴다(voyageTable.js)');
  const old = quiet({ draft: null });
  old.t = 500;
  assert.equal(draftGuests(old), 1);
  for (const key of ['mothHp', 'hp', 'bossHp', 'mothRate', 'guests']) for (let i = 1; i < KIT_NIGHT[key].length; i++) assert.ok(KIT_NIGHT[key][i][0] > KIT_NIGHT[key][i - 1][0], `${key}: 시각 차례`);
});

test('진화한 무기에 맞은 벌레는 0.5초 안에 쓰러진다: 스물여덟 무기 평균 열에 일곱 넘게(1단계 밤 5분째 나방)', () => {
  const HP = 130 / 1.15; // 1단계 5분째 나방 130, 공격력 훈련 두 단계쯤
  const shares = KIT_WEAPONS.map(def => {
    const state = startArena({ char: charOf(def), weapon: def.id, el: KIT_EVOLVED[def.id].show });
    state.draft.fused[def.id].plus = 1;
    const seen = new Set();
    const live = new Map();
    let quick = 0;
    let n = 0;
    const admit = () => { for (const e of state.enemies) if (!e.dead && e.kind === 'moth' && !seen.has(e.id)) { seen.add(e.id); e.hp = e.maxHp = HP; live.set(e, null); } };
    admit();
    for (let i = 0; i < 6 / STEP; i++) {
      stepNight(state, STEP, stroll(state, i));
      drainEvents(state);
      for (const [e, hitAt] of live) {
        if (e.dead) { live.delete(e); n++; if (hitAt === null || state.t - hitAt <= 0.5) quick++; }
        else if (hitAt === null && e.hp < HP - 1e-6) live.set(e, state.t);
        else if (hitAt !== null && state.t - hitAt > 0.5) { live.delete(e); n++; }
      }
      admit();
    }
    assert.ok(n >= 30, `${def.id}: 6초에 ${n}마리만 맞았다`);
    return [def.id, quick / n];
  });
  const mean = shares.reduce((sum, [, share]) => sum + share, 0) / shares.length;
  const text = shares.map(([id, share]) => `${id} ${Math.round(share * 100)}%`).join(' · ');
  assert.ok(mean >= 0.7, `평균 ${Math.round(mean * 100)}%: ${text}`);
  for (const [id, share] of shares) assert.ok(share >= 0.25, `${id} ${Math.round(share * 100)}%`);
});

test('진화하는 순간 화면의 적이 모두 쓰러진다: 어느 단계 · 어느 시각이든 덩치와 거미까지(대장은 제 체력의 몫만)', () => {
  for (const [step, t] of [[1, 180], [3, 250], [5, 480]]) {
    const state = quiet({ step });
    state.t = t;
    const mobs = ['moth', 'biter', 'spider', 'lump'].map((kind, i) => spawnEnemy(state, kind, 700 + Math.cos(i) * 260, 1250 + Math.sin(i) * 260, FROZEN));
    Object.assign(state.cards.owned, { swatter: 5, flame: 3 });
    assert.equal(applyFuse(state, 'swatter', 'flame'), true);
    for (let i = 0; i < 3 / STEP; i++) stepNight(state, STEP, { x: 0, y: 0 });
    for (const mob of mobs) assert.ok(mob.dead, `${step}단계 ${t}초 ${mob.kind}`);
  }
  assert.ok(FUSE_SPEC.wipe.hit * ENEMIES.biter.hp >= ENEMIES.lump.hp);
});

// ───────── 대장간 ★ ─────────
test('★마다 하나씩: ★1 피해 · ★2 크기 · ★3 하나 더(은빛) · ★4 쿨타임 · ★5 필살(흑금). 산 것만 바뀐다', () => {
  const at = star => { const state = quiet({ meta: { forge: { swatter: star } } }); state.cards.owned.swatter = 5; return state; };
  const base = weaponPower(at(0), 'swatter');
  const row = star => { const s = at(star); return [Math.round((weaponPower(s, 'swatter') / base) * 100) / 100, forgeSize(s, 'swatter'), forgeMore(s, 'swatter'), forgePace(s, 'swatter'), forgeLook(star)]; };
  const { hit, size, pace } = META.forge;
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(row), [[1, 1, 0, 1, 0], [hit, 1, 0, 1, 0], [hit, size, 0, 1, 0], [hit, size, 1, 1, 1], [hit, size, 1, pace, 1], [hit, size, 1, pace, 2]]);
});

test('★5 필살: 그 무기로 정한 수만큼 잡으면 거대한 무기가 떼 위로 떨어진다. 센 적도 쓰러지고, 필살이 잡은 수는 세지 않는다', () => {
  const scene = star => {
    const state = quiet({ meta: { forge: { swatter: star } } });
    state.t = 460;
    const spot = i => [state.player.x + 150 + Math.cos(i) * 60, state.player.y + Math.sin(i) * 60];
    for (let i = 0; i < META.forge.finish.every; i++) { const e = spawnEnemy(state, 'moth', ...spot(i), { ...FROZEN, hp: 1, maxHp: 1 }); damageEnemy(state, e, 10, 'swatter', 0, 0, 0); }
    const tough = ['moth', 'biter', 'spider'].flatMap(kind => [0, 1, 2].map(i => spawnEnemy(state, kind, ...spot(i * 2 + kind.length), FROZEN)));
    const events = [];
    for (let i = 0; i < 1.4 / STEP; i++) { stepNight(state, STEP, { x: 0, y: 0 }); events.push(...drainEvents(state)); }
    return { state, tough, fell: events.filter(e => e.type === 'castHit' && e.kind === 'finish') };
  };
  const five = scene(5);
  assert.equal(five.fell.length, 1);
  assert.ok(five.tough.every(e => e.dead), `남은 적 ${five.tough.filter(e => !e.dead).map(e => e.kind)}`);
  assert.equal(five.state.draft.finish.swatter, 0, '필살로 잡은 것은 다음 필살을 채우지 않는다');
  assert.equal(scene(4).fell.length, 0, '별 넷은 없다');
});

test('깨무는 벌레의 자(toughUnit)는 지금 나오는 깨무는 벌레의 체력이다', () => {
  for (const [step, t] of [[1, 60], [2, 300], [5, 500]]) {
    const state = quiet({ step });
    state.t = t;
    const { maxHp } = spawnEnemy(state, 'biter', 900, 900, FROZEN);
    assert.ok(Math.abs(toughUnit(state) / maxHp - 1) < 0.02, `${step}단계 ${t}초: ${toughUnit(state)} · ${maxHp}`);
  }
});

// ───────── 시험장 ─────────
test('시험장: 무기 28 × (진화 전 + 속성 여섯)을 모두 들어 본다. 다치지 않고, 창이 뜨지 않고, 주워 쌓이는 것이 없다. 다 쓰러뜨려도 떼는 곧 다시 찬다', () => {
  let prev = null;
  for (const def of KIT_WEAPONS) {
    const char = charOf(def);
    for (const el of [null, ...KIT_ELEMENTS.map(item => item.id)]) {
      const state = startArena({ char, weapon: def.id, el }, prev && prev.char === char ? prev.state : null);
      const name = `${def.id} ${el || '진화 전'}`;
      if (prev && prev.char === char) assert.deepEqual([state.player.x, state.player.y], [prev.state.player.x, prev.state.player.y], `${name}: 선 자리를 잇는다`);
      const events = [];
      for (let i = 0; i < 1.6 / STEP; i++) { stepNight(state, STEP, stroll(state, i)); events.push(...drainEvents(state)); }
      assert.deepEqual([state.phase, state.timeScale, state.player.hearts, state.pickups.length, state.light], ['playing', 1, state.player.maxHearts, 0, 0], name);
      for (const type of ['cardsOffered', 'levelUp', 'chestOpened', 'playerHit', 'waveWarning', 'fuseReady', 'ended']) assert.ok(!events.some(e => e.type === type), `${name}: ${type}`);
      prev = { char, state };
    }
  }
  const state = startArena({ weapon: 'swatter' });
  for (const enemy of state.enemies) enemy.dead = true;
  for (let i = 0; i < 2.5 / STEP; i++) stepNight(state, STEP);
  assert.ok(state.enemies.filter(e => !e.dead).length > ARENA.mobs * 0.7, `떼 ${state.enemies.length}`);
});

test('시험장: 초당 피해가 보이고, 진화하면 늘고, 별 다섯이면 몇 초 안에 필살이 떨어진다', () => {
  const play = (pick, seconds) => {
    const state = startArena(pick);
    let fell = null;
    for (let i = 0; i < seconds / STEP; i++) {
      stepNight(state, STEP, stroll(state, i));
      if (fell === null && drainEvents(state).some(e => e.type === 'castHit' && e.kind === 'finish')) fell = i * STEP;
    }
    return { dps: state.arena.dps, fell };
  };
  for (const id of ['swatter', 'gong', 'meteor']) {
    const plain = play({ weapon: id }, 5);
    const evolved = play({ weapon: id, el: KIT_EVOLVED[id].show }, 5);
    assert.ok(plain.dps > 0 && evolved.dps > plain.dps * 1.4, `${id}: ${Math.round(plain.dps)} → ${Math.round(evolved.dps)}`);
    assert.equal(plain.fell, null);
    const { fell } = play({ weapon: id, el: KIT_EVOLVED[id].show, star: 5 }, 12);
    assert.ok(fell !== null, `${id}: 12초 안에 필살이 없다`);
  }
});

test('시험장: 손을 놓고 있어도 2초(철갑병은 3초) 안에 맞히기 시작하고(걸어야 나오는 무기는 알아서 걷는다), 고른 무기만 때린다', () => {
  // 다올의 실은 고리를 닫으면 장판이 되고, 도담의 망치는 포탑의 몫이다
  const own = { silk: ['silk', 'blaze'], turret: ['turret', 'hammer'] };
  for (const def of KIT_WEAPONS) {
    for (const char of def.chars || ['pio', 'daol', 'dodam']) {
      const state = startArena({ char, weapon: def.id });
      const { x, y } = state.player;
      let first = null;
      for (let i = 0; i < 4 / STEP; i++) {
        stepNight(state, STEP);
        if (first === null && drainEvents(state).some(e => ['enemyHit', 'enemyKilled', 'enemyTick'].includes(e.type))) first = i * STEP;
      }
      const name = `${char} ${def.id}`;
      assert.ok(first !== null && first < (def.id === 'scarecrow' ? 3 : 2), `${name}: 첫 타격 ${first}`);
      assert.equal(Math.hypot(state.player.x - x, state.player.y - y) > 1, ARENA.walkers.includes(def.id), `${name}: 걷는다`);
      const hit = Object.keys(state.stats.byWeapon).filter(id => state.stats.byWeapon[id].dmg > 0);
      assert.deepEqual(hit.filter(id => !(own[def.id] || [def.id]).includes(id)), [], name);
    }
  }
});

// ───────── 첫 진화를 앞당긴다 ─────────
test('첫 진화까지의 길잡이: 가장 많이 키운 무기의 다음 단계는 창마다, 속성은 둘째 창부터 나온다. 여덟 창 안에 진화 준비가 끝나고, 진화한 뒤에는 보통 규칙으로 돌아간다', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    const state = quiet({ seed });
    const { owned } = state.cards;
    // 가장 많이 키운 것(같으면 먼저 얻은 것)
    const best = list => Object.keys(owned).filter(id => owned[id] > 0 && list.some(def => def.id === id)).reduce((top, id) => (top && owned[top] >= owned[id] ? top : id), null);
    kitLevelUp(state, kitStartWindow(state)[0].id);
    let windows = 0;
    while (!fusePairs(state).length && windows < 20) {
      windows++;
      const lead = best(KIT_WEAPONS);
      const el = best(KIT_ELEMENTS);
      const offer = kitWindow(state);
      const own = offer.find(card => card.id === lead);
      const spark = offer.find(card => (el ? card.id === el : isElement(card.id)));
      if (owned[lead] < KIT_WEAPON_MAX) assert.ok(own, `판 ${seed} ${windows}번째 창에 ${lead}의 다음 단계가 없다`);
      if (windows >= 2 && !el) assert.ok(spark, `판 ${seed} ${windows}번째 창에 속성이 없다`);
      kitLevelUp(state, (spark || own).id); // 속성이 보이면 속성을, 아니면 무기를 키운다
    }
    assert.ok(windows <= 8, `판 ${seed}: ${windows}창`);
    const [{ weapon, el }] = fusePairs(state);
    assert.ok(applyFuse(state, weapon, el));
    Object.assign(owned, { gong: 2, spray: 2, bubble: 2 });
    const seen = { gong: 0, spray: 0, bubble: 0 };
    for (let i = 0; i < 16; i++) for (const card of kitWindow(state)) if (card.id in seen) seen[card.id]++;
    assert.ok(Math.max(...Object.values(seen)) < 16, '첫 진화 뒤에는 어느 무기도 창마다 붙박이로 나오지 않는다');
  }
});

test('속성을 품은 상자는 잠시 뒤 스스로 날아온다: 떼 한가운데 떨어져도 놓치지 않는다. 보통 상자는 주우러 가야 한다', () => {
  const drop = el => {
    const state = quiet();
    state.pickups.push({ id: 9001, kind: 'chest', x: state.player.x + 420, y: state.player.y, born: state.t, ...(el ? { el } : {}) });
    let near = false;
    for (let i = 0; i < 4 / STEP; i++) {
      stepNight(state, STEP, { x: 0, y: 0 });
      near = near || drainEvents(state).some(e => e.type === 'chestGain');
    }
    return { near, left: state.pickups.find(p => p.id === 9001), state };
  };
  const spark = drop('flame');
  assert.ok(spark.near && !spark.left, '날아와서 열린다');
  assert.equal(spark.state.cards.owned.flame, 1);
  const plain = drop(null);
  assert.ok(!plain.near);
  assert.equal(plain.left.x, plain.state.player.x + 420, '제자리에 있다');
});

// ───────── 각성 ─────────
test('각성: 진화한 무기를 세 번 더 키우는 순간 한 번 더 바뀐다. 카드가 무엇이 달라지는지 말하고, 창이 닫히면 장면과 함께 둘레를 쓸어 버린다', () => {
  const state = quiet();
  Object.assign(state.cards.owned, { swatter: 5, flame: 3 });
  assert.ok(applyFuse(state, 'swatter', 'flame'));
  for (let i = 0; i < 4 / STEP; i++) stepNight(state, STEP, { x: 0, y: 0 });
  assert.equal(KIT_AWAKE.at, 3);
  const seen = [];
  for (let plus = 1; plus <= 4; plus++) {
    const card = kitCard(state, 'swatter');
    assert.equal(card.plus, plus);
    assert.equal(Boolean(card.awake), plus === KIT_AWAKE.at, `+${plus}`);
    assert.equal(card.line, plus === KIT_AWAKE.at ? EVO_AWAKE.swatter.what : '공격력 +12%');
    const power = weaponPower(state, 'swatter');
    kitLevelUp(state, 'swatter');
    assert.ok(weaponPower(state, 'swatter') > power * 1.05, '키울 때마다 세진다');
    const mob = spawnEnemy(state, 'spider', state.player.x + 180, state.player.y, FROZEN);
    drainEvents(state);
    const events = [];
    for (let i = 0; i < 2 / STEP; i++) { stepNight(state, STEP, { x: 0, y: 0 }); events.push(...drainEvents(state)); }
    seen.push(events.filter(e => e.type === 'awake').length);
    if (plus === KIT_AWAKE.at) {
      assert.ok(events.some(e => e.type === 'fuseWipe' && e.awake), '둘레를 쓸어 버린다');
      assert.ok(mob.dead, '덩치까지 쓰러진다');
    }
    assert.equal(isAwake(state, 'swatter'), plus >= KIT_AWAKE.at);
    assert.equal(kitHud(state).weapons.find(item => item.id === 'swatter').awake, plus >= KIT_AWAKE.at);
  }
  assert.deepEqual(seen, [0, 0, 1, 0], '한 번만');
});

test('각성하면 스물여덟 무기 모두 숫자가 아니라 개수나 모양이 달라지고, 여섯 속성 어느 것으로 진화했든 그렇다', () => {
  assert.deepEqual(Object.keys(EVO_AWAKE).sort(), Object.keys(EVO_SPEC).sort());
  for (const def of KIT_WEAPONS) {
    const change = EVO_AWAKE[def.id];
    assert.match(change.what, /(니다|습니다)$/, def.id);
    const fields = Object.keys(change).filter(key => key !== 'what' && key !== 'power');
    assert.ok(fields.length > 0, `${def.id}: 세기만 오른다`);
    for (const field of fields) assert.ok(EVO_SPEC[def.id][field] !== undefined, `${def.id}.${field}: 없는 수치`);
    for (const { id: el } of KIT_ELEMENTS) {
      const at = plus => { const state = quiet(); state.cards.owned[def.id] = 5; state.draft.fused[def.id] = { el, t: 0, plus }; return evoSpec(state, def.id); };
      const [before, after] = [at(2), at(3)];
      assert.ok(fields.some(field => (typeof after[field] === 'number' ? Math.abs(after[field] / (before[field] || 0.01) - 1) >= 0.2 : after[field] !== before[field])), `${def.id}·${el}: 눈에 띄지 않는다`);
    }
  }
});

test('시험장에서 각성한 모습을 켜 볼 수 있다: 켜는 순간 장면이 나오고, 같은 무기의 진화 직후보다 확실히 세다. 진화하지 않은 무기는 켤 수 없다', () => {
  assert.equal(startArena({ weapon: 'coil', awake: true }).arena.awake, false);
  const play = pick => {
    const state = startArena(pick);
    let sum = 0;
    for (let i = 0; i < 7 / STEP; i++) { stepNight(state, STEP, stroll(state, i)); drainEvents(state); sum = state.arena.dps; }
    return sum;
  };
  for (const [weapon, el] of [['coil', 'flame'], ['anvil', 'gust'], ['boomerang', 'thunder']]) {
    const char = charOf(KIT_WEAPONS.find(def => def.id === weapon));
    const [plain, awake] = [play({ char, weapon, el }), play({ char, weapon, el, awake: true })];
    assert.ok(awake > plain * 1.2, `${weapon}: ${Math.round(plain)} → ${Math.round(awake)}`);
  }
  const first = startArena({ weapon: 'coil', el: 'flame' });
  const next = startArena({ weapon: 'coil', el: 'flame', awake: true }, first);
  assert.equal(next.arena.awake, true);
  const events = [];
  for (let i = 0; i < 1 / STEP; i++) { stepNight(next, STEP, { x: 0, y: 0 }); events.push(...drainEvents(next)); }
  assert.equal(events.filter(e => e.type === 'awake').length, 1);
});

// ───────── 단계마다의 떼 ─────────
test('떼의 벌레는 단계가 올라도 두 배쯤까지만 단단해진다: 어려운 단계의 난이도는 수와 센 적의 몫이고, 진화한 무기 한 방에 쓸리는 맛은 남는다', () => {
  const { mothHp, guests } = KIT_NIGHT.step;
  for (const row of [mothHp, guests]) {
    assert.equal(row.length, 5);
    assert.equal(row[0], 1);
    for (let i = 1; i < 5; i++) assert.ok(row[i] >= row[i - 1]);
  }
  assert.ok(mothHp[4] <= 2.2);
  const hp = (step, kind) => { const state = quiet({ step }); state.t = 480; return spawnEnemy(state, kind, 900, 900, FROZEN).maxHp; };
  assert.ok(hp(5, 'moth') / hp(1, 'moth') < hp(5, 'spider') / hp(1, 'spider'), '센 적은 떼보다 더 단단해진다');
});

// ───────── 과수원 떼의 자리 ─────────
// 봇이 떼를 피하며 걸을 때 가장 가까운 벌레는 가운데 값으로 208, 열에 하나만 119 안쪽이었다. 그 자리의 떼(140 · 165)를 데리고 걷는다
function ring(char, weapon, level) {
  const state = quiet({ experiment: EXP[char] });
  for (const id in state.cards.owned) state.cards.owned[id] = 0;
  state.cards.owned[weapon] = level;
  const { player } = state;
  const foes = Array.from({ length: 24 }, () => spawnEnemy(state, 'moth', player.x, player.y, { ...FROZEN, hp: 1e7, maxHp: 1e7 }));
  const seat = (foe, i) => { const a = i * Math.PI / 12; const r = i % 2 ? 140 : 165; foe.x = player.x + Math.cos(a) * r; foe.y = player.y + Math.sin(a) * r; };
  if (weapon === 'split') player.fireCd = 0;
  for (let i = 0; i < 10 / STEP; i++) {
    foes.forEach(seat);
    state.cards.pendingLevels = 0;
    stepNight(state, STEP, stroll(state, i));
    drainEvents(state);
  }
  const own = state.stats.byWeapon[weapon];
  return own ? own.dmg / 10 : 0;
}
test('과수원에서도 진화하기 전 1단계 무기 스물여덟이 모두 140 밖의 떼에 닿는다: 첫 카드로 고른 무기가 헛돌지 않게', () => {
  const rows = KIT_WEAPONS.map(def => [def.id, ring(charOf(def), def.id, 1), ring(charOf(def), def.id, 5)]);
  const text = rows.map(([id, ...n]) => `${id} ${n.map(Math.round).join('/')}`).join(' · ');
  for (const [id, first, last] of rows) {
    assert.ok(first > 5, `${id}: 1단계 초당 ${first.toFixed(1)} (${text})`); // 떼가 함께 움직여 떨어뜨리는 무기(바위)는 거의 비껴간다. 예전의 대검 · 수호진 · 철퇴 · 포효 · 위성은 0이었다
    assert.ok(last > first * 1.6, `${id}: 5단계가 1단계의 ${(last / first).toFixed(1)}배뿐 (${text})`);
  }
});
test('카드의 쿨타임은 단계가 올라도 늘지 않고, 피해 · 크기 · 개수는 줄지 않는다', () => {
  const falls = new Set(['every', 'interval', 'tick', 'fire']);
  for (const [id, spec] of [...Object.entries(TOOL_SPEC), ['orbit', KIT_ORBIT], ['meteor', KIT_METEOR], ['firefly', KIT_FIREFLY]]) {
    for (const [field, row] of Object.entries(spec)) {
      if (!Array.isArray(row) || row.length !== KIT_WEAPON_MAX || row.some(v => typeof v !== 'number')) continue;
      for (let i = 1; i < row.length; i++) assert.ok(falls.has(field) ? row[i] <= row[i - 1] : row[i] >= row[i - 1], `${id}.${field}: ${row.join(' · ')}`);
    }
  }
});

// ───────── 갯마을 바다의 무기 ─────────
// 멀찍이(176~330) 떨어진 배 다섯. 쏘지 않고, 깨지지 않게 단단하다
function fleet(char, weapon, el = null, plus = 0, level = 5) {
  const state = startNight({ seed: 7, night: 'shore', step: 1, firstNight: false, experiment: EXP[char], draft: { open: null } });
  Object.assign(state.voyage.route, { phase: 'calm', until: 1e9, then: null });
  state.draft.start = false;
  state.voyage.lightK = 0;
  for (const id in state.cards.owned) state.cards.owned[id] = 0;
  state.cards.owned[weapon] = level;
  if (el) state.draft.fused[weapon] = { el, t: 0, plus };
  state.t = 150;
  const { player } = state;
  for (let i = 0; i < 5; i++) voySpawn(state, 'sloop', player.x + (i - 2) * 70, player.y - 176 - (i % 2) * 114, { fireAt: 1e9, plan: 'pass', course: 0, side: 1, turn: 0, speed: 0 });
  for (const foe of state.enemies) { foe.hp = foe.maxHp = 1e7; foe.hull = 1; foe.veiled = false; foe.airborne = false; }
  const ships = [...state.enemies];
  for (let i = 0; i < 8 / STEP; i++) {
    player.inv = 9;
    state.cards.pendingLevels = 0;
    // 배는 함께 흐르므로 자리를 지켜 준다
    ships.forEach((foe, n) => { foe.x = foe.hx = player.x + (n - 2) * 70; foe.y = foe.hy = player.y - 176 - (n % 2) * 114; });
    stepNight(state, STEP, { x: 0, y: 0 });
    drainEvents(state);
  }
  const own = state.stats.byWeapon[weapon];
  return { dps: own ? own.dmg / 8 : 0, state, ships };
}
test('바다에서는 진화한 무기 스물여덟이 모두 멀찍이 도는 배까지 닿고, 각성하면 더 세진다', () => {
  for (const id of [...Object.keys(EVO_SEA), ...Object.keys(SEA_ARMS)]) assert.ok(KIT_WEAPONS.some(def => def.id === id), id);
  for (const [id, fields] of Object.entries(EVO_SEA)) for (const field of Object.keys(fields)) assert.equal(typeof EVO_SPEC[id][field], 'number', `${id}.${field}: 없는 수치`);
  const rows = KIT_WEAPONS.map(def => {
    const el = KIT_EVOLVED[def.id].show;
    return [def.id, fleet(charOf(def), def.id, el).dps, fleet(charOf(def), def.id, el, 3).dps];
  });
  const text = rows.map(([id, ...n]) => `${id} ${n.map(Math.round).join('/')}`).join(' · ');
  for (const [id, evolved, awake] of rows) {
    assert.ok(evolved > 500, `${id}: 진화한 뒤 초당 ${Math.round(evolved)} (${text})`); // 태풍은 처음 휩쓴 배만 크게 때려 같은 배만 두면 가장 낮다
    assert.ok(awake > evolved * 1.15, `${id}: 각성해도 ${(awake / evolved).toFixed(1)}배뿐 (${text})`);
  }
});

test('바다에서는 진화하기 전 1단계 무기도 스물여덟이 모두 멀찍이 떨어진 배에 닿는다: 첫 카드로 고른 무기가 노는 것처럼 보이지 않게', () => {
  for (const [id, fields] of Object.entries(TOOL_SEA)) {
    const base = TOOL_SPEC[id] || PIO_WEAPONS[id];
    for (const field of Object.keys(fields)) assert.ok(base[field] !== undefined, `${id}.${field}: 없는 수치`);
  }
  const rows = KIT_WEAPONS.map(def => [def.id, fleet(charOf(def), def.id, null, 0, 1).dps, fleet(charOf(def), def.id).dps]);
  const text = rows.map(([id, ...n]) => `${id} ${n.map(Math.round).join('/')}`).join(' · ');
  for (const [id, first, last] of rows) {
    assert.ok(first > 30, `${id}: 1단계 초당 ${Math.round(first)} (${text})`);
    assert.ok(last > first * 1.25, `${id}: 5단계가 1단계의 ${(last / first).toFixed(1)}배뿐 (${text})`);
  }
});

test('바다의 실은 뱃머리에서 가까운 배로 뻗어 걸리고, 오로라가 되면 여러 척을 꿴다', () => {
  const reach = (el, plus = 0) => {
    const { state, ships } = fleet('daol', 'silk', el, plus);
    const { points, foes } = state.thread.sea;
    assert.ok(Math.hypot(points[0].x - state.player.x, points[0].y - state.player.y) < 60, '뱃머리에서 시작한다');
    for (const foe of foes) assert.ok(points.some(p => Math.hypot(p.x - foe.x, p.y - foe.y) < 24), '실이 배에 닿는다');
    return foes.filter(foe => ships.includes(foe)).length;
  };
  const [plain, aurora, awake] = [reach(null), reach('gust'), reach('gust', 3)];
  assert.ok(plain >= 2 && aurora > plain && awake > aurora, `${plain} · ${aurora} · ${awake}척`);
});
