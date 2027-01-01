// v0.40 한 화면에 겹치는 붉은 길의 수(docs/qa/afterlight-v040-balance.md "화면이 얼마나 붉은가")
// 멧돼지 열여섯 마리가 저마다 노리던 때는 셋째 막 내내 붉은 길이 넷에서 스무 개까지 겹쳐, 어디로 비켜야 하는지 보이지 않았다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES } from '../../src/core/config.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { STEP, stepNight } from '../../src/core/sim.js';
import { placePlayer, quietNight } from './helpers12.js';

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
