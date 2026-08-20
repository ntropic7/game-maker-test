import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioManager } from '../src/audio.js';

class FakeNode { connect() { return this; } }
class FakeContext {
  constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = new FakeNode(); this.oscillators = []; }
  createGain() { const node = new FakeNode(); node.gain = { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 0 }; return node; }
  createOscillator() { const node = new FakeNode(); node.frequency = { setValueAtTime(value) { node.frequencyValue=value; } }; node.start = () => {}; node.stop = () => {}; this.oscillators.push(node); return node; }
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
  audio.setIntensity(3); assert.equal(audio.intensity, 3);
  assert.equal(audio.playRunEvent('rescue', { residentKind:'moa', combo:3 }), true);
  assert.equal(audio.playRunEvent('star', { stars:2 }), true);
  assert.equal(audio.playRunEvent('overdrive'), true);
  const warningStart=audio.context.oscillators.length;
  assert.equal(audio.playRunEvent('warning', { motion:'orbit' }), true);
  const orbit=audio.context.oscillators.slice(warningStart);
  assert.equal(audio.playRunEvent('warning', { motion:'pulse' }), true);
  const pulse=audio.context.oscillators.slice(warningStart+orbit.length);
  assert.equal(audio.playRunEvent('warning', { motion:'sweep' }), true);
  const sweep=audio.context.oscillators.slice(warningStart+orbit.length+pulse.length);
  assert.equal(orbit.length,2);assert.equal(pulse.length,1);assert.equal(sweep.length,2);
  assert.deepEqual(orbit.map(node=>[node.frequencyValue,node.type]),[[300,'square'],[360,'square']]);
  assert.deepEqual(pulse.map(node=>[node.frequencyValue,node.type]),[[190,'sine']]);
  assert.deepEqual(sweep.map(node=>[node.frequencyValue,node.type]),[[260,'sawtooth'],[520,'triangle']]);
  assert.equal(audio.playRunEvent('shield'), true);
  assert.equal(audio.playRunEvent('timeout'), true);
  const causalStart=audio.context.oscillators.length;
  assert.equal(audio.playSceneEvent('thread_start'),true);
  const anchorNotes={pinwheel:392,signal:523,'fruit-cart':330,'water-gate':262,bell:659,'stone-bridge':349,kite:440,oven:294,lantern:587};
  for(const [anchorId,root] of Object.entries(anchorNotes)){
    const start=audio.context.oscillators.length;
    assert.equal(audio.playSceneEvent('anchor_committed',{anchorId}),true);
    assert.equal(audio.context.oscillators[start].frequencyValue,root,`${anchorId} 고유 시작음`);
  }
  assert.equal(audio.playSceneEvent('scene_shift'),true);
  assert.equal(audio.playSceneEvent('finale',{leadId:'pinwheel'}),true);
  assert.ok(audio.context.oscillators.length>=causalStart+10);
  audio.setEnabled({ musicEnabled: false, sfxEnabled: false });
  assert.equal(audio.playFinale(), false);
  await audio.suspend(); assert.equal(audio.context.state, 'suspended');
  await audio.destroy(); assert.equal(audio.context, null);
  globalThis.AudioContext = saved;
});
