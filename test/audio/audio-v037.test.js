// v0.37 때리는 소리: 폰 스피커에서도 무기가 맞는 소리가 들리게 다시 만든 것과, 한꺼번에 잡을수록 커지는 처치음, 떼가 오는 소리.
// 크기는 실제 크로미움으로 재 정했다(docs/design/afterlight-v037-finish.md). 여기서는 규칙만 지킨다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playCue } from '../../src/audio/cues.js';
import { AUDIO_ROOM } from '../../src/audio/audio.js';
import { FakeContext, paramValueAt, unlocked } from './fake-audio.js';

const ORCHARD = { night: { id: 'orchard', boss: 'beetle' }, player: { x: 500, y: 800 }, t: 200, infusion: null };
const made = (ctx, fn) => { const before = ctx.created.sources; fn(); return ctx.created.sources - before; };
const kill = (audio, n) => { for (let i = 0; i < n; i++) playCue(audio, { type: 'enemyKilled', kind: 'moth', cause: 'kit', combo: i + 1, x: 500, y: 700 }, ORCHARD); };

test('한꺼번에 많이 쓰러뜨릴수록 소리가 한 겹씩 붙는다: 하나 < 넷 < 열 < 스물넷', async () => {
  const { audio, ctx, advance } = await unlocked({ AudioContext: FakeContext });
  audio.setNight('orchard');
  const layers = [1, 4, 10, 24].map(n => { advance(3); return made(ctx, () => kill(audio, n)); });
  for (let i = 1; i < layers.length; i++) assert.ok(layers[i] > layers[i - 1], `겹 ${layers}`);
  // 천천히 하나씩 잡으면 몇 마리를 잡든 덧붙지 않는다
  advance(3);
  let slow = 0;
  for (let i = 0; i < 30; i++) { slow = Math.max(slow, made(ctx, () => kill(audio, 1))); advance(0.2); }
  assert.equal(slow, layers[0]);
});

test('밤에는 음악이 한 걸음 물러나고, 정비곡이 되면 제자리로 돌아온다', async () => {
  const { audio, ctx, advance } = await unlocked({ AudioContext: FakeContext });
  audio.setNight('orchard');
  audio.music('rescue');
  advance(4);
  const room = ctx.gains.filter(node => Math.abs(paramValueAt(node.gain, ctx.currentTime) - AUDIO_ROOM.gain) < 1e-6);
  assert.equal(room.length, 1, `밤 음악을 물리는 자리 ${room.length}`);
  audio.music('rest');
  advance(4);
  assert.ok(Math.abs(paramValueAt(room[0].gain, ctx.currentTime) - 1) < 1e-6);
});

test('떼가 모양을 지어 올 때와 등대로 몰려들 때 날갯소리가 난다', async () => {
  const { audio, ctx, advance } = await unlocked({ AudioContext: FakeContext });
  audio.setNight('orchard');
  advance(2);
  assert.ok(made(ctx, () => playCue(audio, { type: 'swarmScene', kind: 'spiral', x: 640, y: 800, count: 48 }, ORCHARD)) > 0);
  advance(2);
  assert.ok(made(ctx, () => playCue(audio, { type: 'swarmHome', x: 500, y: 600, count: 30 }, ORCHARD)) > 0);
});

test('v0.39 회오리바람은 길을 보일 때와 지나갈 때 소리가 난다', async () => {
  const { audio, ctx, advance } = await unlocked({ AudioContext: FakeContext });
  audio.setNight('orchard');
  for (const event of [{ type: 'twisterAim', x: 480, y: 700, dur: 1.5 }, { type: 'twisterGo', x: 480, y: 700 }]) {
    advance(3);
    assert.ok(made(ctx, () => playCue(audio, event, ORCHARD)) > 0, event.type);
    assert.doesNotThrow(() => playCue(audio, event), `${event.type} 예외(state 없음)`);
  }
});
