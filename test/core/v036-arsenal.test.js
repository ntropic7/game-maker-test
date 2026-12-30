// v0.36 무기와 진화를 다시 벼리다(오너 테스트 #13). 설계 docs/design/afterlight-v036-arsenal.md
//   "진화개수정해놓고 돈으로 진화제한해제 비싸게파는게낫겠고"       → 한 판에 진화는 산 만큼만
//   "무기자체에대한 성능 외형 이펙트등도 무기강화 등을 통해"         → ★마다 바뀌는 것이 정해져 있다
//   "쾌감있는 무기가 저격나가고 …말곤 무기진화해도 멋도없고"         → 진화한 무기에 맞으면 떼가 바로 쓰러진다
//   "같은게임같은행위 반복하는거같아서"                              → 시험장: 무기를 바로 바꿔 들고 휘둘러 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENT_BY_ID } from '../../src/achievements.js';
import { drainEvents, runSummary, startArena, startNight, stepNight, STEP } from '../../src/core/sim.js';
import { ARENA, ENEMIES, META } from '../../src/core/config.js';
import { FUSE_SPEC, KIT_ELEMENTS, KIT_EVOLVED, KIT_NIGHT, KIT_WEAPONS, evoLeft, isElement } from '../../src/core/kit.js';
import { applyFuse, fuseChoices, fusePairs } from '../../src/core/fuse.js';
import { kitWindow } from '../../src/core/kitDraft.js';
import { deepScale, draftGuests } from '../../src/core/difficulty.js';
import { spawnEnemy, toughUnit } from '../../src/core/enemies.js';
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
