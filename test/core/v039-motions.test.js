// v0.39 주인공의 몸짓(render/heroAct.js · heroRig.js · art/figures/acts.py). 오너 테스트 #15 "캐릭터도 그냥서있는모션밖에없는데 배를탈거면 배타는 모션 다른행동하면 다른액션이여야지".
// 그림은 브라우저 시험과 눈으로 본다. 여기서는 무엇을 할 때 무슨 몸짓을 하는지와, 세 사람의 그림이 빠짐없는지를 지킨다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, startNight } from '../../src/core/sim.js';
import { KIT_WEAPONS } from '../../src/core/kit.js';
import { HERO_MOVES, createHeroAct } from '../../src/render/heroAct.js';
import { HERO_SHEETS } from '../../src/render/heroSheetMap.js';
import { HR_LEANS, hrBody, hrReach } from '../../src/render/heroRig.js';

const WHO = ['pio', 'daol', 'dodam'];
const land = (experiment = null) => startNight({ seed: 7, firstNight: false, experiment, draft: {} });
const sea = (experiment = null) => startNight({ seed: 7, night: 'shore', firstNight: false, experiment, draft: {} });
const wait = (act, seconds) => { for (let t = 0; t < seconds; t += STEP) act.update(STEP); };

test('세 사람 모두 몸짓 그림이 빠짐없다: 달리는 몸 열둘 · 기울인 몸 여덟 · 움찔한 몸 · 두 팔 여덟 굽이씩', () => {
  const need = [...Array.from({ length: 12 }, (_, i) => `r${i}`), ...HR_LEANS.map((_, i) => `l${i}`), 'x0', ...Array.from({ length: 8 }, (_, i) => `n${i}`), ...Array.from({ length: 8 }, (_, i) => `f${i}`)];
  for (const who of WHO) {
    const { act } = HERO_SHEETS[who];
    assert.ok(act && act.src.endsWith(`${who}-act.webp`), who);
    for (const name of need) assert.ok(act.f[name], `${who} ${name}`);
    for (const name of need.filter(id => /^[rlx]/.test(id))) {
      const pins = hrBody(who, name);
      assert.ok([pins.nx, pins.ny, pins.fx, pins.fy].every(Number.isFinite), `${who} ${name}: 두 어깨의 자리`);
      assert.ok(pins.ny < -14 && pins.fy < -14, `${who} ${name}: 어깨는 발밑보다 높다`);
    }
    assert.ok(hrReach(who) > 10, `${who}: 팔 길이`);
  }
});

test('무기 서른일곱에 저마다 드는 몸짓이 정해져 있다: 겨누기 · 던지기 · 치켜들기 · 베기 · 찌르기 · 꽂기 · 밀기 · 망치질', () => {
  const moves = new Set(['aim', 'lob', 'raise', 'slash', 'thrust', 'plant', 'push', null]);
  for (const [id, move] of Object.entries(HERO_MOVES)) assert.ok(moves.has(move), id);
  for (const { id, chars } of KIT_WEAPONS) assert.ok(id in HERO_MOVES || chars[0] === 'dodam', `${id}: 도담의 설치물은 모두 망치질(rigSet)이다`);
  // 피오는 겨누고 쏘고, 다올은 베고 찌르고 꽂는다
  const of = (char, list) => KIT_WEAPONS.filter(item => item.chars[0] === char && list.includes(HERO_MOVES[item.id])).length;
  assert.ok(of('pio', ['aim']) >= 4 && of('daol', ['slash', 'thrust', 'plant']) >= 6);
});

test('같은 일이라도 뭍과 바다의 몸짓이 다르다: 사람을 만나면 뭍에서는 손을 내밀고 바다에서는 밧줄로 끌어올린다', () => {
  for (const [state, want] of [[land(), 'reach'], [sea(), 'haul']]) {
    const act = createHeroAct();
    act.update(1);
    act.handle({ type: 'villagerJoined', id: 1, x: state.player.x + 30, y: state.player.y }, state);
    assert.equal(act.doing(), want);
    wait(act, 1.2);
    assert.equal(act.doing(), null, '끝나면 다시 달리거나 노를 젓는다');
  }
});

test('사건마다 제 몸짓: 쏘기 · 베기 · 던지기 · 꽂기 · 망치질 · 맡기고 기뻐하기 · 맞고 움찔하기', () => {
  const cases = [
    [{ type: 'shot', from: 'pio' }, 'aim'], [{ type: 'toolSwat', a: 0 }, 'slash'], [{ type: 'toolThrow', id: 'grenade', a: 1 }, 'lob'],
    [{ type: 'toolPulse' }, 'plant'], [{ type: 'toolGong' }, 'raise'], [{ type: 'rigSet' }, 'hammer'], [{ type: 'bankStart' }, 'cheer'], [{ type: 'playerHit' }, 'ouch'],
  ];
  const state = land();
  for (const [event, want] of cases) {
    const act = createHeroAct();
    act.update(1);
    act.handle(event, state);
    assert.equal(act.doing(), want, event.type);
  }
  // 동료나 포탑이 쏜 탄에는 움직이지 않는다
  const act = createHeroAct();
  act.update(1);
  act.handle({ type: 'shot', from: 'turret' }, state);
  assert.equal(act.doing(), null);
});

test('센 몸짓이 약한 몸짓을 끊고, 약한 몸짓은 끼어들지 못한다: 맞기 > 기뻐하기 > 건지기 > 공격', () => {
  const state = sea();
  const act = createHeroAct();
  act.update(1);
  act.handle({ type: 'toolSwat', a: 0 }, state);
  act.handle({ type: 'villagerJoined', id: 1, x: state.player.x, y: state.player.y }, state);
  assert.equal(act.doing(), 'haul');
  act.handle({ type: 'toolSwat', a: 0 }, state);
  assert.equal(act.doing(), 'haul', '건지는 중에는 베지 않는다');
  act.handle({ type: 'bankStart' }, state);
  assert.equal(act.doing(), 'cheer');
  act.handle({ type: 'playerHit' }, state);
  assert.equal(act.doing(), 'ouch');
  act.handle({ type: 'bankStart' }, state);
  assert.equal(act.doing(), 'ouch', '맞은 순간에는 기뻐하지 않는다');
  act.reset();
  assert.equal(act.doing(), null, '새 판은 처음부터');
});
