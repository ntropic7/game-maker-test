import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioManager } from '../src/audio.js';

class FakeNode { connect() { return this; } }
class FakeContext {
  constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = new FakeNode(); this.oscillators = []; }
  createGain() { const node = new FakeNode(); node.gain = { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 0 }; return node; }
  createOscillator() { const node = new FakeNode(); node.frequency = { setValueAtTime() {} }; node.start = () => {}; node.stop = () => {}; this.oscillators.push(node); return node; }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
  async close() { this.state = 'closed'; }
}

test('audio stays safe without Web Audio', async () => {
  const saved = globalThis.AudioContext; delete globalThis.AudioContext;
  const audio = createAudioManager();
  assert.equal(await audio.unlock(), false);
  assert.equal(audio.playGesture('connect'), false);
  await audio.destroy(); globalThis.AudioContext = saved;
});

test('audio unlocks, varies a lead layer, obeys toggles, and destroys cleanly', async () => {
  const saved = globalThis.AudioContext; globalThis.AudioContext = FakeContext;
  const audio = createAudioManager();
  assert.equal(await audio.unlock(), true);
  audio.setScene('alley', 'kite');
  assert.equal(audio.scene, 'alley'); assert.equal(audio.leadFlow, 'kite');
  assert.equal(audio.playGesture('swipe'), true);
  assert.equal(audio.playPartial('kite'), true);
  audio.setEnabled({ musicEnabled: false, sfxEnabled: false });
  assert.equal(audio.playFinale(), false);
  await audio.suspend(); assert.equal(audio.context.state, 'suspended');
  await audio.destroy(); assert.equal(audio.context, null);
  globalThis.AudioContext = saved;
});
