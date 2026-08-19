import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioManager, createAudioManager } from '../src/audio.js';

test('audio manager is safe without Web Audio and keeps caller-owned flags', async () => {
  const audio = createAudioManager({ musicEnabled:false, sfxEnabled:true });
  assert(audio instanceof AudioManager);
  assert.equal(await audio.unlock(), false);
  audio.setEnabled({ musicEnabled:true, sfxEnabled:false });
  assert.equal(audio.musicEnabled, true);
  assert.equal(audio.sfxEnabled, false);
  assert.equal(audio.playSfx('connect'), false);
  audio.startMission('unknown');
  assert.equal(audio.motif, 'sunny');
  await audio.destroy();
});

test('audio resumes its existing mission when the page returns to the foreground', async () => {
  const originalDocument=globalThis.document;
  let visibilityHandler;
  globalThis.document={visibilityState:'visible',addEventListener(type,handler){if(type==='visibilitychange')visibilityHandler=handler;},removeEventListener(){}};
  const audio=createAudioManager({musicEnabled:true});
  let resumed=0;
  audio.context={state:'suspended'};
  audio.resume=async()=>{resumed+=1;return true;};
  visibilityHandler();
  assert.equal(resumed,1);
  audio.context=null;
  await audio.destroy();
  globalThis.document=originalDocument;
});
