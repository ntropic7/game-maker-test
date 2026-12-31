// v0.36 무기 소리(audio/armorySound.js): 시험장에서 실제로 휘둘러 나오는 사건을 모아, 진화한 무기의 겨누기 · 한 방 · 속성 · 필살이 모두 소리를 내는지 본다.
// 소리의 결은 귀로 들어야 안다. 여기서는 빠진 소리, 예외, 한꺼번에 울리는 수만 지킨다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drainEvents, startArena, stepNight, STEP } from '../../src/core/sim.js';
import { KIT_ELEMENTS, KIT_EVOLVED, KIT_WEAPONS } from '../../src/core/kit.js';
import { playCue } from '../../src/audio/cues.js';
import { FakeContext, unlocked } from './fake-audio.js';

const ORCHARD = { night: { id: 'orchard', boss: 'beetle' }, player: { x: 500, y: 800 }, t: 200, infusion: null };
const made = (ctx, fn) => {
  const before = ctx.created.sources;
  fn();
  return ctx.created.sources - before;
};
// 무기 하나를 seconds초 휘둘러 나온 사건을 종류마다 하나씩
function swing(def, el, star, seconds, into) {
  const state = startArena({ char: def.chars ? def.chars[0] : 'pio', weapon: def.id, el, star });
  for (let i = 0; i < seconds / STEP; i++) {
    stepNight(state, STEP, i % 170 < 90 ? { x: Math.cos(state.t * 1.2), y: Math.sin(state.t * 1.2) } : { x: 0, y: 0 });
    for (const event of drainEvents(state)) {
      const key = [event.type, event.kind || event.weapon || ''].join(':');
      if (!into.has(key)) into.set(key, { from: `${def.id} ${el || '진화 전'}`, event });
    }
  }
}

test('진화한 무기 스물여덟의 겨누기와 한 방, 여섯 속성, ★5 필살이 모두 소리를 낸다', async () => {
  const { audio, ctx, advance } = await unlocked({ AudioContext: FakeContext });
  audio.setNight('orchard');
  audio.music('rescue');
  const seen = new Map();
  for (const def of KIT_WEAPONS) {
    swing(def, null, 0, 3, seen);
    swing(def, KIT_EVOLVED[def.id].show, 0, 6, seen);
  }
  for (const el of KIT_ELEMENTS) swing(KIT_WEAPONS.find(def => def.id === 'swatter'), el.id, 0, 5, seen);
  swing(KIT_WEAPONS.find(def => def.id === 'flail'), 'flame', 5, 10, seen);
  const strikes = [...seen].filter(([key]) => /^(castStart|castHit):/.test(key));
  assert.ok(strikes.length >= 40, `모인 겨누기 · 한 방 ${strikes.length}가지`);
  assert.ok(seen.has('castStart:finish') && seen.has('castHit:finish'), '필살도 떨어졌다');
  const quiet = [];
  for (const [key, { from, event }] of strikes) {
    advance(5);
    if (!made(ctx, () => assert.doesNotThrow(() => playCue(audio, event, ORCHARD), `${key} 예외`))) quiet.push(`${key}(${from})`);
    assert.ok(audio.status().voices <= 44);
  }
  assert.deepEqual(quiet, [], '소리가 빠진 한 방');
  const bodies = [...seen.keys()].filter(key => key.startsWith('el'));
  assert.ok(bodies.length >= 5, `속성 사건 ${bodies}`);
  for (const key of bodies) {
    advance(5);
    assert.doesNotThrow(() => playCue(audio, seen.get(key).event, ORCHARD), `${key} 예외`);
  }
});
