// v0.40 한 화면에 겹치는 것을 줄인다(docs/qa/afterlight-v040-balance.md)
// - 붉은 길: 멧돼지 열여섯 마리가 저마다 노리던 때는 셋째 막 내내 넷에서 스무 개까지 겹쳐, 어디로 비켜야 하는지 보이지 않았다
// - 거신: 보스만 한 로봇이 나와 보스 사이를 막고 서서, 보스가 절반 가까이 가려졌다
import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES } from '../../src/core/config.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { fuseInto } from '../../src/core/fuse.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { STEP, stepNight } from '../../src/core/sim.js';
import { FROZEN, placePlayer, quietNight } from './helpers12.js';

const busy = state => state.enemies.filter(e => e.kind === 'boar' && !e.dead && (e.phase === 'aim' || e.phase === 'charge'));

test('멧돼지가 아무리 많아도 한꺼번에 노리는 수는 단계마다 정해져 있고, 기다리던 멧돼지도 차례가 온다', () => {
  for (const step of [1, 3, 5]) {
    const state = quietNight({ seed: 4, firstNight: false, night: 'orchard', step, difficulty: step === 5 ? 'deep' : 'normal' });
    placePlayer(state, 800, 1500);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const boar = spawnEnemy(state, 'boar', 800 + Math.cos(a) * 250, 1500 + Math.sin(a) * 250, { cooldown: 0 });
      boar.hp = boar.maxHp = 1e9;
    }
    const went = new Set();
    let most = 0;
    for (let t = 0; t < 16; t += STEP) {
      state.player.hearts = state.player.maxHearts;
      stepNight(state, STEP, { x: Math.sin(t * 1.3), y: Math.cos(t * 1.3) });
      const now = busy(state);
      most = Math.max(most, now.length);
      now.forEach(boar => went.add(boar.id));
    }
    assert.equal(most, ENEMIES.boar.atOnce[step - 1], `${step}단계에 함께 노린 수`);
    assert.ok(went.size >= 12, `${step}단계에 차례가 온 멧돼지 ${went.size}/14`);
  }
});

test('뒤 단계일수록 함께 노리는 멧돼지가 많되 다섯을 넘지 않는다', () => {
  const list = ENEMIES.boar.atOnce;
  assert.equal(list.length, 5);
  list.forEach((n, i) => assert.ok(n <= 5 && (!i || n >= list[i - 1]), list.join()));
});

test('거신은 보스의 어깨 뒤에 서고, 다음 거신은 떼를 맡고, 셋째는 반대쪽 어깨를 맡는다', () => {
  const state = quietNight({ seed: 5, firstNight: false, experiment: 'builder', draft: { open: null } });
  state.director.openingDone = 99;
  state.draft.start = false;
  state.player.inv = 1e9;
  placePlayer(state, 700, 1250);
  state.cards.owned.scarecrow = 5;
  fuseInto(state, 'scarecrow', 'thunder');
  const boss = Object.assign(spawnMidboss(state), { x: 720, y: 1080, holdX: 720, holdY: 1080, state: 'walk', timer: 1e9, airborne: false, novaCd: 1e9, chargeCd: 1e9, spiralCd: 1e9, leapCd: 1e9, hp: 1e9, maxHp: 1e9 });
  for (let i = 0; i < 12; i++) spawnEnemy(state, 'moth', 840 + (i % 4) * 9, 1330 + Math.floor(i / 4) * 9, { ...FROZEN, hp: 1e9, maxHp: 1e9 });
  const crows = state.builds.scarecrows;
  for (let n = 1; n <= 3; n++) {
    state.builds.cds.scarecrow = 0;
    for (let i = 0; i < 300 && crows.length < n; i++) stepNight(state, STEP, { x: 0, y: 0 });
    assert.equal(crows.length, n);
    state.builds.cds.scarecrow = 1e9;
  }
  for (const crow of crows) crow.until = Infinity;
  for (let i = 0; i < 360; i++) stepNight(state, STEP, { x: 0, y: 0 });
  const [first, second, third] = crows;
  for (const crow of [first, third]) {
    assert.ok(crow.y < boss.y - 20, '보스보다 뒤(위)에 서야 보스가 앞에 그려진다');
    assert.ok(Math.abs(crow.x - boss.x) > boss.radius, '옆으로 비켜 선다');
  }
  assert.ok((first.x - boss.x) * (third.x - boss.x) < 0, '둘은 양쪽에 나눠 선다');
  assert.ok(second.mob && Math.hypot(second.x - boss.x, second.y - boss.y) > 150, '둘째는 떼를 맡는다');
  const before = boss.hp;
  for (let i = 0; i < 120; i++) stepNight(state, STEP, { x: 0, y: 0 });
  assert.ok(boss.hp < before, '어깨 자리에서도 보스를 밟는다');
});
