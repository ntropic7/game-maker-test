// v0.27 진화 갈래(core/evoForms.js · lighthouse.js 갈래 창). 오너 테스트 #7 "캐릭터별 두세 판 하면 새로운 맛이 안 난다"
// → 무기마다 진화가 둘이고, 진화하는 순간 하나를 고른다. 첫째(A)는 예전 진화 그대로, 둘째(B)는 5단계 무기 위에 다른 움직임이 얹힌다.
// 규칙만 본다(진행자를 멈춘 조용한 밤에 검사할 것만 놓는다). 봇 판은 완주 · 결정성의 증거일 뿐 재미의 증거가 아니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, stepNight, drainEvents, chooseCard, claimChest, hudSnapshot, runSummary, forceGoldWindow, STEP } from '../../src/core/sim.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { spawnBoss } from '../../src/core/boss.js';
import { dropChest } from '../../src/core/loot.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { threadLife } from '../../src/core/thread.js';
import { EVOLUTIONS, EVOLUTIONS_B, evolutionOf, readyEvolutions, isEvolved, isFormB, hasEvolved, formOf, ITEMS, VILLAGE_SLOTS, isVillageItem, villageCount } from '../../src/core/items.js';
import { offerItemPool } from '../../src/core/lighthouse.js';
import { WEAPON_FORMS, WEAPON_KILL_CAUSES } from '../../src/core/config.js';
import { quietNight, placePlayer, FROZEN } from './helpers12.js';

const EXP = { pio: null, daol: 'weaver', dodam: 'builder' };
const HP = 1e6;
const OPEN = { x: 700, y: 1250 }; // 등대 · 등롱에서 떨어진 빈 터
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const count = (events, type) => events.filter(e => e.type === type).length;

// 조용한 밤: 그 캐릭터, 갈래 켬(기본), 무적. 사격은 끈다(필요한 검사만 켠다)
function quiet(char, { forms = true, seed = 5, ...options } = {}) {
  const state = quietNight({ seed, experiment: EXP[char], forms, ...options });
  state.director.openingDone = 99;
  if (char === 'daol') state.practice = { kind: 'weaver', phase: 'done', x: 0, y: 0, r: 0, ax: 0, ay: 0, bx: 0, by: 0, ids: [], left: 0, count: 0, startedAt: 0, slowUntil: -1, endedAt: 0 };
  state.player.fireCd = 1e9;
  state.player.inv = 1e9;
  state.lighthouse.hp = 1e6;
  placePlayer(state, OPEN.x, OPEN.y);
  if (state.thread) {
    state.thread.points = [{ x: OPEN.x, y: OPEN.y, d: state.thread.walked, t: state.t }];
    state.thread.hx = OPEN.x;
    state.thread.hy = OPEN.y;
  }
  drainEvents(state);
  return state;
}
// 5단계 무기 + 둘째 진화를 바로 켠다
function withForm(char, weapon, form = 'b', options = {}) {
  const state = quiet(char, options);
  state.cards.owned[weapon] = 5;
  if (form === 'a') state.cards.evolved[weapon] = true;
  else state.cards.evolvedB[weapon] = true;
  return state;
}
function step(state, seconds, input = { x: 0, y: 0 }) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    stepNight(state, STEP, typeof input === 'function' ? input(state) : input);
    events.push(...drainEvents(state));
  }
  return events;
}
const dummy = (state, x, y, extra = {}, kind = 'moth') => spawnEnemy(state, kind, x, y, { ...FROZEN, hp: HP, maxHp: HP, ...extra });
// v0.33 다올과 도담은 나방을 밀어낸다(config MOTH_PUSH). 밟고 지나갈 과녁은 밀리지 않는 돌덩이로 세운다
const post = (state, x, y, extra = {}) => dummy(state, x, y, extra, 'lump');
const lost = enemy => HP - enemy.hp;

test('v0.27 갈래 목록: 무기 12종마다 둘째 진화가 하나씩, 짝 장비 · 캐릭터는 첫째와 같고 이름은 24개가 모두 다르다', () => {
  assert.equal(EVOLUTIONS_B.length, 12);
  assert.deepEqual(EVOLUTIONS_B.map(e => e.weapon).sort(), EVOLUTIONS.map(e => e.weapon).sort());
  for (const first of EVOLUTIONS) {
    const second = evolutionOf(first.weapon, 'b');
    assert.equal(second.gear, first.gear, first.weapon);
    assert.equal(second.char, first.char, first.weapon);
    assert.ok(second.line && second.desc && second.id !== first.id, first.weapon);
    assert.ok(WEAPON_FORMS[first.weapon], `${first.weapon} 수치`);
  }
  assert.equal(new Set([...EVOLUTIONS, ...EVOLUTIONS_B].map(e => e.name)).size, 24);
});

test('v0.27 금빛 창: 진화 카드 한 장이 두 이름을 보이고, 고르면 갈래 창이 뒤따라 열린다. 고른 갈래만 켜진다', () => {
  for (const pick of ['a', 'b']) {
    const state = quiet('pio');
    state.cards.owned.split = 5;
    state.cards.owned.flint = 1;
    assert.deepEqual(readyEvolutions(state).map(e => e.weapon), ['split']);
    forceGoldWindow(state);
    step(state, 0.5);
    assert.equal(state.phase, 'cards');
    const card = state.cards.offer.find(c => c.id === 'evo:split');
    assert.ok(card, '진화 카드');
    assert.match(card.line, new RegExp(`${evolutionOf('split', 'a').name}.*${evolutionOf('split', 'b').name}`), '두 이름');
    assert.equal(chooseCard(state, card.id), true);
    assert.equal(hasEvolved(state, 'split'), false, '아직 안 골랐다');
    assert.deepEqual(readyEvolutions(state), [], '고르는 창이 밀려 있는 동안 다시 나오지 않는다');
    const events = step(state, 1.2);
    assert.equal(state.phase, 'cards', '갈래 창');
    assert.equal(state.cards.offerForm, 'split');
    assert.deepEqual(state.cards.offer.map(c => c.id), ['form:split:a', 'form:split:b']);
    assert.ok(events.some(e => e.type === 'cardsOffered' && e.form === 'split'));
    chooseCard(state, `form:split:${pick}`);
    assert.equal(isEvolved(state, 'split'), pick === 'a');
    assert.equal(isFormB(state, 'split'), pick === 'b');
    assert.equal(formOf(state, 'split'), pick);
    const evolved = drainEvents(state).find(e => e.type === 'evolved');
    assert.equal(evolved.id, 'split');
    assert.equal(evolved.form, pick);
    assert.equal(state.stats.evolutions.length, 1);
    assert.equal(state.stats.evolutions[0].form, pick === 'b' ? 'b' : undefined);
  }
});

test('v0.27 상자: 진화가 나온 상자를 받으면 갈래 창이 뒤따라 열린다(상자에서 바로 켜지지 않는다)', () => {
  const state = quiet('dodam');
  state.cards.owned.turret = 5;
  state.cards.owned[evolutionOf('turret', 'a').gear] = 1;
  dropChest(state, state.player.x, state.player.y, true);
  step(state, 1.2);
  assert.equal(state.phase, 'chest');
  assert.ok(state.chest.rewards.some(r => r.id === 'evo:turret' && r.choice), '두 갈래를 알리는 보상 줄');
  claimChest(state);
  assert.equal(hasEvolved(state, 'turret'), false);
  step(state, 1);
  assert.equal(state.cards.offerForm, 'turret');
  chooseCard(state, 'form:turret:b');
  assert.equal(isFormB(state, 'turret'), true);
});

test('v0.27 갈래를 끈 판(옛 테스트 · 첫 판)은 예전 그대로: 진화 카드를 고르는 순간 첫째 진화가 켜지고 창이 더 열리지 않는다', () => {
  const state = quiet('pio', { forms: false });
  state.cards.owned.split = 5;
  state.cards.owned.flint = 1;
  forceGoldWindow(state);
  step(state, 0.5);
  const card = state.cards.offer.find(c => c.id === 'evo:split');
  assert.equal(card.name, evolutionOf('split', 'a').name);
  chooseCard(state, card.id);
  assert.equal(isEvolved(state, 'split'), true);
  step(state, 1);
  assert.equal(state.cards.offerForm, null);
});

test('v0.27 요약 · HUD: 고른 갈래가 가방(form)과 요약(evolved · forms)에 남고, 아직이면 둘째 이름도 알려 준다', () => {
  const state = quiet('daol');
  state.cards.owned.blaze = 5;
  let item = hudSnapshot(state).items.weapons.find(w => w.id === 'blaze');
  assert.equal(item.evolved, false);
  assert.equal(item.evoAlt, evolutionOf('blaze', 'b').name);
  state.cards.evolvedB.blaze = true;
  item = hudSnapshot(state).items.weapons.find(w => w.id === 'blaze');
  assert.equal(item.evolved, true);
  assert.equal(item.form, 'b');
  const summary = runSummary(state);
  assert.ok(summary.evolved.includes('blaze'));
  assert.deepEqual(summary.forms, { blaze: 'b' });
});

test('피오 빛기둥: 앞뒤 두 줄기가 둘레를 돈다. 사방의 적이 반 바퀴에 한 번씩 맞고 밀려나며, 가까운 적은 가는 빛탄이 막는다', () => {
  const state = withForm('pio', 'split');
  const ring = Array.from({ length: 12 }, (_, i) => dummy(state, OPEN.x + Math.cos((i / 12) * Math.PI * 2) * 150, OPEN.y - 8 + Math.sin((i / 12) * Math.PI * 2) * 150));
  const away = dummy(state, OPEN.x + 380, OPEN.y - 8);
  const spec = WEAPON_FORMS.split;
  const start = ring.map(enemy => Math.hypot(enemy.x - OPEN.x, enemy.y - OPEN.y + 8));
  const events = step(state, Math.PI / spec.spin + 0.1);
  for (const enemy of ring) assert.ok(lost(enemy) > 0, '사방이 모두 맞는다');
  const once = Math.min(...ring.map(lost));
  assert.ok(ring.filter(enemy => lost(enemy) > once * 1.5).length <= 2, '한 번 지나갈 때 한 번');
  assert.ok(ring.filter((enemy, i) => Math.hypot(enemy.x - OPEN.x, enemy.y - OPEN.y + 8) > start[i]).length >= 10, '바깥으로 밀린다');
  assert.equal(lost(away), 0, '닿지 않는 먼 적');
  assert.equal(count(events, 'pillar'), 1, '반 바퀴마다 한 번 알린다');
  // 코앞은 가는 빛탄이 맡는다: 5단계 부챗살(7갈래)이 아니라 shots단계(1 = 한 줄기, 2 = 세 갈래)로 쏜다
  assert.equal(state.shots.filter(shot => shot.from === 'pio').length, 0, '여기까지는 사격을 꺼 두었다');
  state.player.fireCd = 0;
  step(state, STEP);
  assert.equal(state.shots.filter(shot => shot.from === 'pio').length, spec.shots === 1 ? 1 : 3);
  assert.ok(state.formFx.beam.length > 200 && state.formFx.beam.rate > 2);
});

test('피오 튀는 반딧불: 한 마리가 적에게서 적으로 튀며 여러 번 맞힌다(처음 + 7번까지)', () => {
  const state = withForm('pio', 'firefly');
  for (let i = 0; i < 9; i++) dummy(state, OPEN.x + 60 + (i % 3) * 70, OPEN.y - 80 + Math.floor(i / 3) * 70);
  const events = step(state, 3);
  assert.ok(count(events, 'fireflyHop') >= 12, `튄 횟수 ${count(events, 'fireflyHop')}`);
  assert.ok(events.every(e => e.type !== 'fireflyHop' || (e.left >= 0 && e.left < WEAPON_FORMS.firefly.hops)));
});

test('피오 던지는 등불: 주기마다 멀리 나갔다 돌아온다. 도는 원 밖의 적도 맞는다', () => {
  const state = withForm('pio', 'orbit');
  const far = Array.from({ length: 16 }, (_, i) => dummy(state, OPEN.x + Math.cos((i / 16) * 6.283) * 190, OPEN.y - 14 + Math.sin((i / 16) * 6.283) * 190));
  const events = step(state, 5.2);
  assert.ok(count(events, 'orbitToss') >= 2);
  assert.ok(far.filter(e => lost(e) > 0).length >= 6, '190 밖의 적이 맞는다');
  assert.ok(state.weaponFx.toss >= 0 && state.weaponFx.toss <= 1);
});

test('피오 큰 별: 가장 몰린 곳에 예고 뒤 떨어지고, 떨어진 자리가 불탄다(작은 별똥별은 쏟아지지 않는다)', () => {
  const state = withForm('pio', 'meteor');
  const pack = Array.from({ length: 6 }, (_, i) => dummy(state, OPEN.x + 180 + (i % 3) * 22, OPEN.y + 90 + Math.floor(i / 3) * 22));
  dummy(state, OPEN.x - 150, OPEN.y - 120);
  const events = step(state, 5);
  const warn = events.find(e => e.type === 'bigStarWarn');
  assert.ok(warn && Math.hypot(warn.x - (OPEN.x + 200), warn.y - (OPEN.y + 100)) < 40, '몰린 곳');
  assert.ok(count(events, 'bigStarFall') >= 1);
  assert.equal(count(events, 'meteorFall'), 0);
  assert.ok(pack.every(e => lost(e) > WEAPON_FORMS.meteor.damage * 0.5));
  assert.ok(state.formFx.craters.length >= 1, '불구덩이');
});

test('다올 질긴 빛실: 실이 훨씬 오래 남고, 걸린 적은 잠깐 묶인다', () => {
  const plain = quiet('daol');
  plain.cards.owned.silk = 5;
  const state = withForm('daol', 'silk');
  assert.ok(threadLife(state) > threadLife(plain) * 1.5);
  const enemy = post(state, OPEN.x + 60, OPEN.y);
  step(state, 1.2, { x: 1, y: 0 });
  assert.ok(enemy.silkUntil > 0, '실에 감겼다');
});

// 다올이 사각형으로 걸어 장판 하나를 깐다
function layField(state, size = 120) {
  const legs = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 0]];
  const events = [];
  const speed = 185;
  for (const [x, y] of legs) events.push(...step(state, size / speed, { x, y }));
  return events;
}

test('다올 불기둥: 장판 안 적에게 불기둥이 주기마다 솟는다', () => {
  const state = withForm('daol', 'blaze');
  const enemy = dummy(state, OPEN.x + 60, OPEN.y + 60);
  layField(state);
  assert.ok(state.thread.loops.length > 0, '장판이 깔렸다');
  const events = step(state, 2.6);
  assert.ok(count(events, 'firePillar') >= 2, `불기둥 ${count(events, 'firePillar')}`);
  assert.ok(lost(enemy) >= WEAPON_FORMS.blaze.damage);
});

test('다올 번지는 얼음: 언 적 둘레의 적이 차례로 언다(장판 밖까지)', () => {
  const state = withForm('daol', 'iceField');
  post(state, OPEN.x + 60, OPEN.y + 60);
  const outside = [76, 150, 224].map(d => post(state, OPEN.x + 60 + d, OPEN.y + 60));
  const events = [...layField(state), ...step(state, 2)];
  const spreads = events.filter(e => e.type === 'iceSpread');
  assert.ok(spreads.length >= 1, '번짐');
  assert.ok(outside.some(e => (e.frozenUntil || 0) > 0), '장판 밖의 적이 얼었다');
  assert.ok(spreads.every(e => e.gen >= 1 && e.gen <= WEAPON_FORMS.iceField.gens));
});

test('다올 번개 그물: 번개 장판과 다올이 번개로 이어져 사이의 적이 맞는다', () => {
  const state = withForm('daol', 'zapField');
  layField(state);
  assert.ok(state.thread.loops.some(ring => ring.zap), '번개가 붙은 장판');
  const between = dummy(state, OPEN.x + 130, OPEN.y + 60);
  placePlayer(state, OPEN.x + 230, OPEN.y + 70);
  const events = step(state, 1.2);
  assert.ok(state.formFx.net && state.formFx.net.links.length >= 1, '이은 줄');
  assert.ok(count(events, 'netZap') >= 1);
  assert.ok(lost(between) > 0);
});

test('도담 대포 포탑: 포탄이 몰린 곳에 떨어져 터지고, 포탑은 시간이 지나도 무너지지 않는다', () => {
  const state = withForm('dodam', 'turret');
  step(state, 6, () => ({ x: 0, y: 0 }));
  const turret = state.builds.turrets[0];
  assert.ok(turret, '포탑이 섰다');
  const pack = Array.from({ length: 5 }, (_, i) => dummy(state, turret.x + 200 + (i % 3) * 20, turret.y + 40 + Math.floor(i / 3) * 20));
  const events = step(state, 4);
  assert.ok(count(events, 'shellShot') >= 1);
  assert.ok(count(events, 'shellBoom') >= 1);
  assert.ok(pack.every(e => lost(e) > 0));
  step(state, 40);
  assert.ok(state.builds.turrets.some(t => t.id === turret.id), '40초 뒤에도 서 있다');
});

test('도담 튀는 지뢰: 터진 자리에서 작은 지뢰 넷이 튀어 한 번 더 터진다', () => {
  const state = withForm('dodam', 'mine');
  let events = [];
  for (let i = 0; i < 20 && !events.some(e => e.type === 'bomblets'); i++) {
    // 걸으면 지뢰가 깔린다. 깔린 지뢰 위에 적을 놓는다
    events = events.concat(step(state, 0.5, { x: i % 2 ? 1 : -1, y: 0 }));
    const mine = state.builds.mines[0];
    if (mine && !state.enemies.some(e => !e.dead)) post(state, mine.x + 4, mine.y);
  }
  const burst = events.find(e => e.type === 'bomblets');
  assert.ok(burst, '지뢰가 갈라졌다');
  assert.equal(burst.pieces.length, WEAPON_FORMS.mine.pieces);
  events = events.concat(step(state, 1));
  assert.ok(count(events, 'bombletBoom') >= WEAPON_FORMS.mine.pieces);
});

test('도담 회오리 토템: 둘레의 적이 토템 쪽으로 끌려온다(막 보스는 그대로)', () => {
  const state = withForm('dodam', 'totem');
  step(state, 6);
  const totem = state.builds.totems[0];
  assert.ok(totem, '토템이 섰다');
  const enemy = dummy(state, totem.x + 130, totem.y);
  step(state, 1);
  assert.ok(Math.hypot(enemy.x - totem.x, enemy.y - totem.y) < 110, '끌려왔다');
  assert.ok(totem.swirl > 0);
});

test('도담 걷는 허수아비: 적이 몰린 쪽으로 걷고 발을 구른다', () => {
  const state = withForm('dodam', 'scarecrow');
  let crow = null;
  let events = [];
  for (let i = 0; i < 30 && !crow; i++) {
    events = events.concat(step(state, 0.5));
    crow = state.builds.scarecrows[0] || null;
  }
  assert.ok(crow, '허수아비가 섰다');
  const at = { x: crow.x, y: crow.y };
  for (let i = 0; i < 5; i++) dummy(state, crow.x + 260, crow.y - 40 + i * 20);
  events = step(state, 3);
  assert.ok(Math.hypot(crow.x - at.x, crow.y - at.y) > 40, '걸었다');
  assert.ok(count(events, 'crowStomp') >= 1);
});

test('v0.27 둘째 진화의 처치도 무기 몫으로 센다(WEAPON_KILL_CAUSES)', () => {
  const all = new Set(Object.values(WEAPON_KILL_CAUSES).flat());
  for (const cause of ['pillar', 'firefly', 'orbit', 'meteor', 'crater', 'burn', 'firePillar', 'iceSpread', 'net', 'shell', 'bomblet', 'totem', 'stomp']) assert.ok(all.has(cause), cause);
});

test('v0.27 둘째 진화 12종: 보스와 큰 무리 앞에서 오류 없이 돌고, 같은 시드면 같은 판이다', () => {
  const char = weapon => EVOLUTIONS.find(e => e.weapon === weapon).char;
  for (const { weapon } of EVOLUTIONS_B) {
    const once = () => {
      const state = withForm(char(weapon), weapon, 'b', { seed: 11 });
      state.player.fireCd = 0;
      spawnBoss(state);
      const boss = state.boss;
      boss.state = 'walk';
      boss.x = OPEN.x + 170;
      boss.y = OPEN.y;
      for (let i = 0; i < 60; i++) spawnEnemy(state, 'moth', OPEN.x + Math.cos(i) * (120 + i * 2), OPEN.y + Math.sin(i) * (120 + i * 2), { hp: 40, maxHp: 40 });
      let n = 0;
      step(state, 8, s => {
        n++;
        if (s.phase === 'cards') chooseCard(s, s.cards.offer[0].id);
        return { x: Math.cos(n / 40), y: Math.sin(n / 40) };
      });
      assert.ok(Number.isFinite(boss.hp) && boss.hp <= boss.maxHp, weapon);
      return [state.stats.kills, near(boss.hp, boss.maxHp) ? 0 : Math.round(boss.hp * 100), Math.round(state.player.x * 100), state.enemies.length].join(':');
    };
    assert.equal(once(), once(), weapon);
  }
});

test('v0.27 갈래를 켠 봇 한 판: 두 갈래가 모두 나오고, 창이 밀려도 판이 멈추지 않는다', () => {
  const seen = new Set();
  for (const [strategy, experiment] of [['balanced', null], ['threadLoop', 'weaver'], ['builder', 'builder']]) {
    for (const seed of [3, 4]) {
      const state = startNight({ seed, firstNight: false, experiment, forms: true });
      for (const id of Object.keys(state.cards.owned)) state.cards.owned[id] = Math.max(state.cards.owned[id], 0);
      const bot = createBot(STRATEGIES[strategy]);
      const weapon = { pio: 'split', weaver: 'blaze', builder: 'turret' }[experiment || 'pio'];
      state.cards.owned[weapon] = 5;
      state.cards.owned[evolutionOf(weapon).gear] = 1;
      forceGoldWindow(state);
      for (let i = 0; i < 60 * 25 && state.phase !== 'ended'; i++) {
        if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
        else if (state.phase === 'chest') claimChest(state);
        stepNight(state, STEP, bot.input(state));
        drainEvents(state);
      }
      assert.ok(state.t > 15, '판이 흘렀다');
      const form = formOf(state, weapon);
      assert.ok(form, `${weapon} 갈래를 골랐다`);
      seen.add(form);
    }
  }
  assert.deepEqual([...seen].sort(), ['a', 'b']);
});

test('마을 칸: 등대 · 구조대 아이템은 합쳐서 네 종류까지. 네 종류를 가지면 가진 것만 더 오른다', () => {
  const state = startNight({ seed: 3, firstNight: false, event: null });
  const village = ITEMS.filter(isVillageItem).map(item => item.id);
  assert.equal(village.length, 9);
  const offered = () => offerItemPool(state).map(entry => entry.item).filter(isVillageItem).map(item => item.id).sort();
  for (const id of village.slice(0, 3)) state.cards.owned[id] = 1;
  assert.equal(villageCount(state), 3);
  assert.equal(offered().length, 9);
  state.cards.owned[village[3]] = 1;
  assert.equal(villageCount(state), VILLAGE_SLOTS);
  assert.deepEqual(offered(), village.slice(0, 4).sort());
});
