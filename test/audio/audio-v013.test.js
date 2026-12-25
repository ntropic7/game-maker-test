// v0.13 '안개 나루' 소리 검사(가짜 AudioContext).
// 안개 믹스(나루에서 음악 버스에 저역통과·셸프·잔향)가 1.5초에 걸쳐 튀지 않게 걸리고, 과수원으로 돌아오면 v0.12와 똑같은 원음이 되는지,
// 보스전에는 안개가 짙어졌다가 보스곡이 피어나는지, 새벽에 걷히는지, 물소리가 흐르고 멈추는지,
// 해오라기·배다리·너울 소리가 계약서의 사건 필드대로 울리고 폭주에도 음성 예산 안에 머무는지 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAudio, AUDIO_FOG_MIX } from '../../src/audio/audio.js';
import { playCue } from '../../src/audio/cues.js';
import { startNight, stepNight, drainEvents, chooseCard, STEP } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { FakeContext, NoPannerContext, NoConvolverContext, fakeFetch, unlocked, paramValueAt, looseTimeout } from './fake-audio.js';
import { flacToWav } from '../../scripts/flac.mjs';

const FERRY = { night: { id: 'ferry', boss: 'heron' }, player: { x: 560, y: 1000 } };
const ORCHARD = { night: { id: 'orchard', boss: 'beetle' }, player: { x: 500, y: 800 } };
const C5 = 523.25;
const noteHz = semi => C5 * 2 ** (semi / 12);

// 엔진 계약서 v0.13 2·3절의 새 사건과 필드 변형(해오라기 보스 사건은 boss 필드로 표시).
const V013_EVENTS = [
  ...[[1.2, true], [1.0, false], [0.9, true]].map(([dur, wet]) => ({ type: 'heronTelegraph', x1: 600, y1: 560, x2: 640, y2: wet ? 680 : 900, wet, dur, width: 70 })),
  { type: 'heronTelegraph' }, // 필드 누락
  { type: 'telegraph', kind: 'plunge', dur: 1.2 },
  { type: 'telegraph', kind: 'mist', dur: 1.0, r: 60 },
  { type: 'heronPlunge', x: 600, y: 560 }, { type: 'heronSoaked', x: 640, y: 680 }, { type: 'heronRise', x: 640, y: 680 },
  { type: 'mistBreath', x: 600, y: 600, count: 5 },
  { type: 'hazardImpact', kind: 'mist', r: 60 },
  ...['bossWarning', 'bossArrive', 'bossRoar', 'bossPhase2', 'bossDefeated'].map(type => ({ type, boss: 'heron' })),
  { type: 'bossHit', amount: 6, cause: 'shot', stunned: false }, { type: 'bossHit', amount: 18, cause: 'shot', stunned: true }, { type: 'bossHit', amount: 80, cause: 'burst' },
  ...['biter', 'lump'].map(kind => ({ type: 'enemyStalled', kind })),
  { type: 'crossingClosed', id: 'pontoon' }, { type: 'crossingOpened', id: 'pontoon' },
  { type: 'eventAnnounce', id: 'fogBridge', host: 'neoul' }, { type: 'eventStart', id: 'fogBridge', r: 0 },
  { type: 'eventEnd', id: 'fogBridge', success: true }, { type: 'eventEnd', id: 'fogBridge', success: false },
  { type: 'villagerJoined', named: 'neoul', count: 1 }, { type: 'villagerJoined', named: 'neoul', count: 14 },
  { type: 'namedAppeared', named: 'neoul' },
  { type: 'songCharge' },
  { type: 'nightUnlocked', id: 'ferry' }, { type: 'nightUnlocked', id: 'somewhere' }, { type: 'nightUnlocked' },
  { type: 'dawn' }, { type: 'dawnTeaser', place: '안개 나루' }, { type: 'dawnTeaser', place: '새벽 언덕' },
].map(event => ({ t: 200, x: 850, y: 670, ...event }));
const SILENT_OK = new Set(['telegraph:plunge']);
// v0.20: 나루는 제 층(ferryStage)을 쓰고 안개를 층 안에 담았다. 안개 경로 자체(옛 구조곡·보스곡·중간 보스 곡에 거는)를 보는 검사는
// 나루 층을 못 받은 대체 경로(옛 구조곡 + 안개)에서 돌린다. 층 경로는 audio-v020.test.js에서 본다.
const noFerryStems = async url => (/ferry-/.test(url) ? { ok: false, status: 404 } : fakeFetch(url));

const made = (ctx, fn) => {
  const before = ctx.created.sources;
  fn();
  return ctx.created.sources - before;
};
const newOscillators = (ctx, fn) => {
  const before = ctx.oscillators.length;
  fn();
  return ctx.oscillators.slice(before);
};

// 안개 경로 노드 찾기(처음 나루에서 만들어진다)
function fogNodes(ctx) {
  const focus = ctx.filters[0]; // ensure()가 처음 만든 필터 = 카드 집중 필터
  // 안개 저역통과는 저역 셸프로 이어진다(v0.19 과수원 층의 저역통과와 구별)
  const low = ctx.filters.find(filter => filter.type === 'lowpass' && filter.Q.value === -3 && filter.outputs.some(node => node.type === 'lowshelf'));
  const shelf = low?.outputs.find(node => node.type === 'lowshelf') || null; // 안개 셸프(100Hz). v0.20 깊은 밤 셸프(150Hz)와 구별
  const musicBus = low ? ctx.gains.find(gain => gain.outputs.includes(low)) : null;
  const dry = musicBus?.outputs.find(node => node.gain && node.outputs.includes(focus)) || null;
  const wet = shelf?.outputs.find(node => node.gain && node.outputs.includes(focus)) || null;
  const send = shelf?.outputs.find(node => node.gain && node !== wet) || null;
  return { focus, low, shelf, musicBus, dry, wet, send, verb: ctx.convolvers[0] || null };
}
const waterSources = ctx => ctx.bufferSources.filter(source => source.buffer?.sampleRate === 24000);

// 자동화를 바꿀 때마다(cancel) 바로 그 시각의 '지금 값'에서 이어 가는지 = 튀는 곳이 없는지.
function assertContinuous(param, label) {
  const events = param.events;
  for (let i = 0; i < events.length; i++) {
    if (events[i][0] !== 'cancel') continue;
    const t = events[i][2];
    const next = events[i + 1];
    assert.ok(next && next[0] === 'set' && Math.abs(next[2] - t) < 1e-9, `${label}: cancel 뒤에 지금 값을 다시 잡아야 함`);
    const before = paramValueAt(param, t, i);
    assert.ok(Math.abs(next[1] - before) <= 1e-6 * Math.max(1, Math.abs(before)), `${label}: ${before} → ${next[1]} 튐(t=${t})`);
  }
}
// 마지막 cancel 이후의 램프 구간 길이(초)
function rampSpan(param) {
  const events = param.events;
  const from = events.map(event => event[0]).lastIndexOf('cancel');
  const ramps = events.slice(from + 1);
  return ramps.length ? ramps[ramps.length - 1][2] - ramps[0][2] : 0;
}

for (const Context of [FakeContext, NoPannerContext, NoConvolverContext]) {
  test(`v0.13 사건과 필드 변형이 모두 예외 없이 울린다(${Context.name}, 나루·state 없음)`, async () => {
    const { audio, ctx, advance } = await unlocked({ AudioContext: Context });
    audio.setNight('ferry');
    audio.music('rescue');
    for (const event of V013_EVENTS) {
      advance(7); // 쿨다운·음성이 모두 비도록
      const key = event.kind ? `${event.type}:${event.kind}` : event.type;
      const count = made(ctx, () => assert.doesNotThrow(() => playCue(audio, event, FERRY), `${key} 예외`));
      if (!SILENT_OK.has(key)) assert.ok(count > 0, `${key}(${JSON.stringify(event)}) 소리 없음`);
      else assert.equal(count, 0, `${key}는 heronTelegraph가 대신 낸다`);
      advance(7);
      assert.doesNotThrow(() => playCue(audio, event), `${key} 예외(state 없음)`);
    }
    assert.ok(audio.status().voices <= 44);
    assert.equal(audio.status().night.reverb, Context !== NoConvolverContext);
    for (const name of audio.sounds()) { advance(3); assert.doesNotThrow(() => audio.play(name, {}), name); }
  });
}

test('잠금 해제 전에도 v0.13 사건과 setNight가 조용히 지나가고, 첫 터치에서 기억한 밤이 적용된다', async () => {
  const locked = createAudio({ AudioContext: FakeContext, fetch: fakeFetch, setTimeout: looseTimeout, clearTimeout });
  assert.doesNotThrow(() => {
    locked.setNight('ferry');
    for (const event of V013_EVENTS) playCue(locked, event, FERRY); // 새벽·보스 사건이 원하는 곡을 바꿔 놓는다
    locked.music('rescue'); // main.js: 판 시작
  });
  assert.equal(locked.status().state, 'locked');
  assert.equal(locked.night(), 'ferry');
  await locked.unlock();
  const status = locked.status().night;
  assert.equal(locked.status().track, 'ferryStage', '첫 터치에서 나루 층을 디코딩해 튼다');
  assert.equal(status.fog, 'off', '나루 층은 안개를 층 안에 담아 다시 걸지 않는다');
  assert.equal(waterSources(FakeContext.last).length, 1, '물소리도 깐다');
  const none = createAudio({ AudioContext: null, fetch: fakeFetch });
  assert.doesNotThrow(() => { none.setNight('ferry'); none.unlock(); playCue(none, { type: 'heronSoaked' }, FERRY); });
});

test("setNight('ferry')는 1.5초에 걸쳐 안개 믹스·물소리를 걸고, 'orchard'는 v0.12와 똑같은 원음으로 되돌린다(나루 층이 없을 때: 옛 구조곡 + 안개)", async () => {
  const { audio, ctx, advance } = await unlocked({ fetch: noFerryStems });
  audio.setNight('orchard');
  audio.music('rescue');
  assert.equal(ctx.convolvers.length, 0, '과수원은 안개 경로를 만들지 않는다');
  advance(2);
  audio.setNight('ferry');
  const nodes = fogNodes(ctx);
  assert.ok(nodes.low && nodes.shelf && nodes.dry && nodes.wet && nodes.send && nodes.verb, '안개 경로 노드');
  assert.equal(nodes.low.Q.value, -3, '공진 없는 저역통과');
  assert.equal(nodes.shelf.frequency.value, 100);
  assert.equal(nodes.verb.normalizedAtAssign, false, 'normalize를 버퍼보다 먼저 끈다');
  assert.equal(nodes.verb.buffer.numberOfChannels, 2);
  assert.ok(nodes.send.outputs.includes(nodes.verb) && nodes.verb.outputs.includes(nodes.focus));
  for (const [param, label] of [[nodes.dry.gain, 'dry'], [nodes.wet.gain, 'wet'], [nodes.send.gain, 'send'], [nodes.shelf.gain, 'shelf'], [nodes.low.frequency, 'cutoff']]) {
    assert.ok(Math.abs(rampSpan(param) - 1.5) < 1e-6, `${label} 전환은 1.5초`);
  }
  assert.ok(nodes.low.frequency.events.every(event => event[0] !== 'lin'), '차단 주파수는 지수로 움직인다');
  advance(1.6);
  const mix = audio.status().night.mix;
  const want = AUDIO_FOG_MIX.rescue;
  assert.deepEqual([mix.dry, mix.wet, mix.send, mix.cutoff, mix.shelf], [0, want.wet, want.verb, want.cutoff, want.shelf]);
  assert.equal(audio.status().night.fog, 'rescue');
  const [water] = waterSources(ctx);
  assert.ok(water && water.loop && water.started, '물소리 루프');
  assert.ok(Math.abs(audio.status().night.water - 0.24) < 1e-9);
  // 과수원으로
  audio.setNight('orchard');
  advance(1.6);
  const back = audio.status().night;
  assert.deepEqual([back.mix.dry, back.mix.wet, back.mix.send, back.mix.shelf], [1, 0, 0, 0]);
  assert.equal(back.fog, 'off');
  assert.equal(back.water, 0);
  assert.ok(water.stoppedAt !== null && water.stoppedAt <= ctx.currentTime, '물소리는 0까지 내린 뒤 멈춘다');
  // 실제 자동화 경로로도 원음 1·안개 0에서 끝나고, 어디서도 튀지 않는다
  const end = ctx.currentTime + 10;
  assert.equal(paramValueAt(nodes.dry.gain, end), 1);
  assert.equal(paramValueAt(nodes.wet.gain, end), 0);
  assert.equal(paramValueAt(nodes.send.gain, end), 0);
  for (const [param, label] of [[nodes.dry.gain, 'dry'], [nodes.wet.gain, 'wet'], [nodes.send.gain, 'send'], [nodes.shelf.gain, 'shelf'], [nodes.low.frequency, 'cutoff']]) assertContinuous(param, label);
  // 같은 밤을 다시 넘기면 아무것도 바꾸지 않는다
  const events = nodes.dry.gain.events.length;
  audio.setNight('orchard');
  audio.setNight(null);
  assert.equal(nodes.dry.gain.events.length, events);
});

test('전환 도중에 방향을 바꿔도 계산한 지금 값에서 이어 가 딸깍 소리가 없다', async () => {
  const { audio, ctx, advance } = await unlocked({ fetch: noFerryStems });
  audio.music('rescue');
  audio.setNight('ferry');
  const nodes = fogNodes(ctx);
  advance(0.7);
  audio.setNight('orchard');
  const dryEvents = nodes.dry.gain.events;
  const set = dryEvents[dryEvents.length - 2];
  assert.equal(set[0], 'set');
  assert.ok(Math.abs(set[1] - (1 - 0.7 / 1.5)) < 1e-9, `원음은 ${set[1]}에서 다시 올라간다`);
  advance(0.4);
  audio.setNight('ferry');
  advance(0.3);
  audio.music('battle');
  advance(0.5);
  audio.music('rest', 2.0, { inDelay: 4.0 });
  advance(3);
  for (const [param, label] of [[nodes.dry.gain, 'dry'], [nodes.wet.gain, 'wet'], [nodes.send.gain, 'send'], [nodes.shelf.gain, 'shelf'], [nodes.low.frequency, 'cutoff']]) assertContinuous(param, label);
  assert.equal(audio.status().night.fog, 'off', '정비곡이면 안개가 걷힌다');
  assert.equal(audio.status().night.mix.dry, 1);
  // 물소리도 같은 방식으로 이어진다
  const waterGain = waterSources(ctx)[0].outputs[0];
  assertContinuous(waterGain.gain, 'water');
});

test('나루 보스: 보스곡에도 안개가 남고, 해오라기가 올 때 안개가 짙어졌다가(1kHz) 보스곡이 3kHz로 피어난다(옛 구조곡 안개에서)', async () => {
  const { audio, ctx, advance } = await unlocked({ fetch: noFerryStems });
  audio.setNight('ferry');
  audio.music('rescue');
  advance(2);
  const nodes = fogNodes(ctx);
  const at = ctx.currentTime;
  playCue(audio, { type: 'bossWarning', boss: 'heron' }, FERRY);
  assert.equal(audio.status().track, 'battle');
  assert.equal(audio.status().night.fog, 'battle');
  const cutoff = t => paramValueAt(nodes.low.frequency, at + t);
  assert.ok(Math.abs(cutoff(0.7) - 1000) < 1e-6 && Math.abs(cutoff(1.1) - 1000) < 1e-6, '안개가 짙어진다');
  assert.ok(Math.abs(cutoff(3.0) - AUDIO_FOG_MIX.battle.cutoff) < 1e-6, '보스곡이 피어난다');
  for (const t of [0, 0.3, 1, 2, 3, 5]) assert.ok(paramValueAt(nodes.dry.gain, at + t) < 1e-9, '원음은 새지 않는다(안개 유지)');
  advance(3.1);
  const mix = audio.status().night.mix;
  const want = AUDIO_FOG_MIX.battle;
  assert.deepEqual([mix.dry, mix.wet, mix.send, mix.cutoff, mix.shelf], [0, want.wet, want.verb, want.cutoff, want.shelf]);
  assert.ok(Math.abs(audio.status().night.water - 0.17) < 1e-9, '보스전에는 물소리를 조금 낮춘다');
  // 보스곡은 구조곡보다 덜 닫히고 덜 깎인다(신나게)
  assert.ok(want.cutoff > AUDIO_FOG_MIX.rescue.cutoff && want.shelf > AUDIO_FOG_MIX.rescue.shelf && want.wet > AUDIO_FOG_MIX.rescue.wet);
});

test('나루 새벽: 안개가 걷히고(원음 1) 물소리는 낮게 이어지며, 해오라기가 등불을 돌려주는 작은 날갯짓이 징글 아래에 깔린다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('ferry');
  audio.music('battle');
  advance(4);
  const voices = made(ctx, () => playCue(audio, { type: 'dawn', x: 560, y: 880 }, FERRY));
  assert.ok(voices >= 6, `새벽 징글 + 해오라기 ${voices}`);
  assert.equal(audio.status().lastSting, 'dawn');
  assert.equal(audio.status().night.fog, 'off');
  advance(2.1);
  assert.equal(audio.status().night.mix.dry, 1);
  assert.ok(Math.abs(audio.status().night.water - 0.12) < 1e-9, '새벽·결과에도 강은 낮게 흐른다');
  // 결과 화면(main은 밤을 그대로 둔다) → 제목(main이 'orchard'를 넘긴다)에서 물소리가 걷힌다
  audio.music('rest', 1.6);
  const [water] = waterSources(ctx);
  assert.equal(water.stoppedAt, null);
  audio.setNight('orchard');
  audio.music('rest');
  advance(1.7);
  assert.equal(audio.status().night.water, 0);
  assert.ok(water.stoppedAt !== null && water.stoppedAt <= ctx.currentTime);
  // 과수원 새벽에는 해오라기가 없다
  advance(5);
  const orchard = made(ctx, () => playCue(audio, { type: 'dawn' }, ORCHARD));
  assert.ok(orchard < voices);
});

test('과수원은 v0.12 그대로: 안개 경로·잔향·물소리를 만들지 않고, 보스 사건은 장수풍뎅이 소리를 낸다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  const warning = newOscillators(ctx, () => playCue(audio, { type: 'bossWarning', boss: 'beetle' }, ORCHARD));
  assert.ok(warning.filter(osc => osc.pitch > 110 && osc.pitch < 126).length >= 5, '북 다섯 번(장수풍뎅이 예고)');
  advance(5);
  playCue(audio, { type: 'bossArrive', x: 500, y: 400 }, ORCHARD);
  advance(5);
  playCue(audio, { type: 'bossDefeated' }, ORCHARD);
  playCue(audio, { type: 'dawn' }, ORCHARD);
  assert.equal(ctx.convolvers.length, 0);
  assert.equal(ctx.filters.filter(filter => filter.type === 'lowshelf' && filter.frequency.value === 100).length, 0, '안개 셸프 없음(깊은 밤 셸프는 150Hz)');
  assert.equal(waterSources(ctx).length, 0);
  assert.equal(audio.status().night.fog, 'off');
  assert.deepEqual(audio.status().night.mix, { dry: 1 });
  // 원음 경로 음량은 한 번도 자동화되지 않는다(v0.12와 같은 신호)
  const focus = ctx.filters[0];
  const dry = ctx.gains.find(gain => gain.outputs.includes(focus) && gain.gain.events.length === 0 && gain.gain.value === 1);
  assert.ok(dry, '원음 경로 1');
  // 나루 보스는 북 대신 날갯짓(잡음)과 울음
  advance(5);
  const heron = newOscillators(ctx, () => playCue(audio, { type: 'bossWarning', boss: 'heron' }, FERRY));
  assert.equal(heron.filter(osc => osc.pitch > 110 && osc.pitch < 126).length, 0, '해오라기 예고에는 북이 없다');
  assert.ok(heron.some(osc => osc.type === 'triangle' && osc.pitch > 450 && osc.pitch < 700), '해오라기 울음');
});

test('해오라기 예고: 예고 시간 동안 차오르는 바람, 물에 빠질 예고는 물방울·물빛이 더해지고, 내리꽂기·폭발 경직이 예고음을 걷어 낸다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('ferry');
  const tele = wet => ({ type: 'heronTelegraph', x1: 400, y1: 500, x2: 700, y2: wet ? 680 : 900, wet, dur: 1.2 });
  const dry = made(ctx, () => playCue(audio, tele(false), FERRY));
  advance(3);
  const t0 = ctx.currentTime;
  const wetOscs = newOscillators(ctx, () => playCue(audio, tele(true), FERRY));
  // 물방울: 짧은 사인이 위로 휜다(다음 예고가 걷어 내기 전에 잰다)
  const drops = wetOscs.filter(osc => osc.type === 'sine' && osc.stoppedAt - osc.startedAt < 0.15 && osc.frequency.events.some(event => event[0] === 'exp' && event[1] > osc.pitch * 1.5));
  assert.ok(drops.length >= 4 && drops.every(osc => osc.startedAt >= t0 + 1.2 * 0.35 - 1e-9), '물방울은 예고 뒤쪽(끝점이 가까워질 때)');
  assert.ok(wetOscs.some(osc => Math.abs(osc.pitch - noteHz(19)) < 1), '물빛 떨림(G6)');
  advance(3);
  const wetCount = made(ctx, () => playCue(audio, tele(true), FERRY));
  assert.ok(wetCount - dry >= 5, `물 예고 ${wetCount} vs 땅 ${dry}`);
  // 예고 바람: 예고 길이만큼, 해오라기 쪽(왼쪽)에서 끝점 쪽(오른쪽)으로
  advance(3);
  const panners = ctx.panners.length;
  const whoosh = ctx.bufferSources.length;
  playCue(audio, tele(false), FERRY);
  const rising = ctx.bufferSources.slice(whoosh).find(source => source.stoppedAt - source.startedAt > 1.2);
  assert.ok(rising, '예고 길이만큼 차오르는 바람');
  const moving = ctx.panners.slice(panners).find(panner => panner.pan.events.some(event => event[0] === 'lin'));
  assert.ok(moving && moving.pan.events[0][1] < 0 && moving.pan.events.at(-1)[1] > 0, '해오라기 쪽에서 끝점 쪽으로');
  // 내리꽂기가 예고 바람을 걷어 낸다
  advance(1.2);
  playCue(audio, { type: 'heronPlunge', x: 400, y: 500 }, FERRY);
  assert.ok(rising.stoppedAt <= ctx.currentTime + 0.05, '예고 바람은 내리꽂는 순간 사라진다');
  // 땅에 꽂히는 내리꽂기는 닿는 순간(길이 ÷ 560/s) 둔한 '툭'이 난다
  advance(3);
  playCue(audio, { type: 'heronTelegraph', x1: 500, y1: 500, x2: 500, y2: 780, wet: false, dur: 1.0 }, FERRY);
  advance(1.0);
  const plunge = newOscillators(ctx, () => playCue(audio, { type: 'heronPlunge', x: 500, y: 500 }, FERRY));
  const land = plunge.find(osc => osc.pitch === 120);
  assert.ok(land && Math.abs(land.startedAt - ctx.currentTime - 280 / 560) < 1e-6, '닿는 순간의 툭');
  // 등대 폭발 경직(bossHit burst)도 예고를 걷어 낸다
  advance(3);
  const before = ctx.bufferSources.length;
  playCue(audio, tele(true), FERRY);
  const pending = ctx.bufferSources.slice(before);
  advance(0.4);
  playCue(audio, { type: 'bossHit', amount: 80, cause: 'burst' }, FERRY);
  assert.ok(pending.every(source => source.stoppedAt <= ctx.currentTime + 0.05), '폭발 경직이 예고를 취소한다');
});

test('늦게 시작하는 음의 음량은 예약 전에 0이다(시작 시각이 샘플 사이에 떨어져도 첫 샘플이 음량 1로 새지 않는다)', async () => {
  const { audio, ctx } = await unlocked();
  const before = ctx.gains.length;
  playCue(audio, { type: 'heronSoaked', x: 1, y: 1 }, FERRY); // 1.7초에 걸쳐 늦게 시작하는 음·잡음이 많다
  playCue(audio, { type: 'burst', count: 10, kills: 12, echo: false });
  const voices = ctx.gains.slice(before).filter(gain => gain.gain.events[0]?.[0] === 'set' && gain.gain.events[0][1] === 0.0001);
  assert.ok(voices.length >= 20, `음성 ${voices.length}`);
  for (const gain of voices) assert.equal(gain.gain.value, 0, '예약 전 기본 음량 0');
  assert.ok(voices.some(gain => gain.gain.events[0][2] > ctx.currentTime + 1), '늦게 시작하는 음 포함');
});

test('물빠짐은 보상의 순간: 크게 첨벙(우선순위 최고)·음악 낮춤, 깃털 털기와 "푸"가 이어지고, 기절 중 피격은 젖은 소리가 붙는다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('ferry');
  audio.music('battle');
  // 예산을 우선순위 2 음성(카드 펼침, 쿨다운 없음)으로 꽉 채워도 첨벙(우선순위 3)은 자리를 빼앗아 울린다
  for (let i = 0; i < 20; i++) audio.play('cardsOffered', {});
  assert.ok(audio.status().voices >= 40, `채운 음성 ${audio.status().voices}`);
  const stolen = audio.status().stolen;
  const splash = newOscillators(ctx, () => playCue(audio, { type: 'heronSoaked', x: 600, y: 680 }, FERRY));
  assert.ok(splash.some(osc => osc.pitch === 150), '몸이 물에 닿는 풍덩');
  assert.ok(audio.status().stolen > stolen, '낮은 우선순위 음성을 빼앗는다');
  assert.ok(audio.status().voices <= 44);
  assert.ok(audio.status().duck.depth >= 0.5, '음악을 낮춰 분명히 들리게');
  advance(5);
  const full = made(ctx, () => playCue(audio, { type: 'heronSoaked', x: 600, y: 680 }, FERRY));
  assert.ok(full >= 14, `첨벙·털기·푸 ${full}`);
  const lfoRates = ctx.oscillators.slice(-40).map(osc => osc.frequency.value);
  assert.ok(lfoRates.includes(21) && lfoRates.includes(30), '깃털 털기(21Hz)와 "푸"(30Hz) 떨림');
  // 기절 중(stunned) 피격은 깃털 '퍽'에 젖은 '철퍽'이 붙는다
  advance(0.5);
  const soakedHit = made(ctx, () => playCue(audio, { type: 'bossHit', amount: 18, cause: 'shot', stunned: true }, FERRY));
  advance(5);
  const plainHit = made(ctx, () => playCue(audio, { type: 'bossHit', amount: 6, cause: 'shot', stunned: false }, FERRY));
  assert.ok(soakedHit > plainHit, `젖은 피격 ${soakedHit} > 평소 ${plainHit}`);
});

test('해오라기 격파는 물러남(붐·금빛 종 없음)이지만 감정의 정점 순서는 지킨다: 눈부신 귀환 < 격파 < 새벽', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('ferry');
  const duckOf = (event, state) => { advance(6); playCue(audio, event, state); return audio.status().duck; };
  const dazzling = duckOf({ type: 'goldReturn', n: 11, K: 26, tier: 'dazzling' }, FERRY);
  const before = ctx.bufferSources.filter(source => /gold/.test(source.buffer?.url || '')).length;
  const oscs = newOscillators(ctx, () => { advance(6); playCue(audio, { type: 'bossDefeated', x: 600, y: 600 }, FERRY); });
  const heron = audio.status().duck;
  assert.equal(ctx.bufferSources.filter(source => /gold/.test(source.buffer?.url || '')).length, before, '금빛 종은 금빛 귀환의 것');
  assert.ok(!oscs.some(osc => osc.pitch === 62), '쓰러뜨리는 큰 붐 없음(장수풍뎅이와 다름)');
  assert.ok(oscs.some(osc => osc.type === 'triangle' && osc.frequency.events.some(event => event[0] === 'exp' && event[1] > osc.pitch * 1.2)), '위로 오르는 안도의 울음');
  const dawn = duckOf({ type: 'dawn' }, FERRY);
  assert.ok(dazzling.depth < heron.depth && heron.depth < dawn.depth, '깊이 순서');
  assert.ok(dazzling.left <= heron.left && heron.left < dawn.left, '길이 순서');
});

test('배다리 사건: 예고는 너울의 뱃고동(C3+G3)과 밧줄, 풀림은 삐걱·판자·출렁임, 다시 묶임은 똑똑·팽팽, 끝은 성공일 때만 종', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('ferry');
  audio.music('rescue');
  const horn = oscs => oscs.filter(osc => osc.type === 'sawtooth' && Math.abs(osc.pitch - noteHz(-24)) < 0.5);
  const announce = newOscillators(ctx, () => playCue(audio, { type: 'eventAnnounce', id: 'fogBridge', host: 'neoul', x: 850, y: 670 }, FERRY));
  assert.ok(horn(announce).length >= 2, '뱃고동');
  assert.ok(announce.some(osc => osc.type === 'sawtooth' && osc.pitch < 70), '밧줄 삐걱');
  assert.ok(announce.every(osc => osc.type !== 'sawtooth' || osc.pitch < 400), '높고 날카로운 소리 없음');
  // 140초: crossingClosed가 eventStart보다 먼저 오고(같은 프레임), 장날 북은 깔리지 않는다
  advance(10);
  const closed = newOscillators(ctx, () => {
    playCue(audio, { type: 'crossingClosed', id: 'pontoon', x: 850, y: 670 }, FERRY);
    playCue(audio, { type: 'eventStart', id: 'fogBridge', x: 850, y: 670, r: 0 }, FERRY);
  });
  assert.equal(audio.status().festival, null);
  assert.ok(horn(closed).length >= 1 && closed.some(osc => osc.type === 'sawtooth' && osc.pitch === 60), '뱃고동 + 늘어지는 밧줄');
  assert.ok(closed.filter(osc => osc.type === 'triangle' && osc.pitch >= 180 && osc.pitch <= 250).length >= 3, '판자 똑·똑·똑');
  advance(32);
  const opened = newOscillators(ctx, () => playCue(audio, { type: 'crossingOpened', id: 'pontoon', x: 850, y: 670 }, FERRY));
  const rope = opened.find(osc => osc.type === 'sawtooth');
  assert.ok(rope && rope.frequency.events.some(event => event[0] === 'exp' && event[1] > rope.pitch), '팽팽해지는(오르는) 밧줄');
  const success = made(ctx, () => playCue(audio, { type: 'eventEnd', id: 'fogBridge', success: true }, FERRY));
  advance(3);
  const plain = made(ctx, () => playCue(audio, { type: 'eventEnd', id: 'fogBridge', success: false }, FERRY));
  assert.ok(success > plain + 4, `성공 ${success} > 담담 ${plain}`);
});

test('너울: 합류는 한 옥타브 아래 따뜻한 종과 작은 뱃고동, 등장은 뱃고동, 뱃노래는 폭발 뒤 작게', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('ferry');
  const neoul = newOscillators(ctx, () => playCue(audio, { type: 'villagerJoined', named: 'neoul', count: 1 }, FERRY));
  advance(3);
  const dodam = newOscillators(ctx, () => playCue(audio, { type: 'villagerJoined', named: 'dodam', count: 1 }, FERRY));
  assert.ok(neoul.some(osc => Math.abs(osc.pitch - noteHz(-12)) < 0.5), '한 옥타브 아래 종');
  assert.ok(neoul.some(osc => osc.type === 'sawtooth' && Math.abs(osc.pitch - noteHz(-24)) < 0.5), '작은 뱃고동');
  assert.ok(!dodam.some(osc => osc.type === 'sawtooth'), '다른 주민은 그대로');
  advance(3);
  const appeared = newOscillators(ctx, () => playCue(audio, { type: 'namedAppeared', named: 'neoul', x: 860, y: 410 }, FERRY));
  assert.ok(appeared.some(osc => osc.type === 'sawtooth'));
  advance(5);
  const song = newOscillators(ctx, () => playCue(audio, { type: 'songCharge', x: 560, y: 880 }, FERRY));
  assert.ok(song.length >= 3 && song.every(osc => osc.startedAt - ctx.currentTime >= 0.85), '폭발이 가라앉은 뒤');
});

test('새 밤 열림: 약 1.2초의 밝은 꾸밈(결과 화면), 나루면 뱃고동이 손을 흔든다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.music('rest');
  advance(1);
  const flourish = newOscillators(ctx, () => playCue(audio, { type: 'nightUnlocked', id: 'ferry' }, null));
  assert.ok(flourish.length >= 12, `${flourish.length}`);
  const now = ctx.currentTime;
  assert.ok(flourish.every(osc => osc.stoppedAt - now <= 1.6), '1.6초 안에 끝난다');
  assert.ok(flourish.some(osc => osc.type === 'sawtooth'), '나루 뱃고동');
  assert.ok(audio.status().duck.depth >= 0.4);
  advance(3);
  const other = newOscillators(ctx, () => playCue(audio, { type: 'nightUnlocked', id: 'hill' }, null));
  assert.ok(other.length >= 10 && !other.some(osc => osc.type === 'sawtooth'));
  // 반복 호출은 2초 쿨다운
  assert.equal(made(ctx, () => playCue(audio, { type: 'nightUnlocked', id: 'ferry' }, null)), 0);
});

test('새벽 끝 예고는 다음 장소를 따른다: 안개 나루면 뱃고동, 언덕이면 먼 바람과 높은 종', async () => {
  const { audio, ctx, advance } = await unlocked();
  const ferry = newOscillators(ctx, () => playCue(audio, { type: 'dawnTeaser', place: '안개 나루' }, FERRY));
  advance(4);
  const hill = newOscillators(ctx, () => playCue(audio, { type: 'dawnTeaser', place: '새벽 언덕' }, FERRY));
  assert.ok(ferry.some(osc => osc.type === 'sawtooth'));
  assert.ok(hill.length >= 4 && !hill.some(osc => osc.type === 'sawtooth'));
});

test('나루 사건 폭주(60fps 20초, 머뭇거림·물결·안개·피격)에도 음성 예산 안에 머물고, 머뭇거림은 1.8초에 한 번·점점 작게', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('ferry');
  audio.music('battle');
  for (let i = 0; i < 5000; i++) playCue(audio, [{ type: 'enemyStalled', kind: 'biter' }, { type: 'telegraph', kind: 'mist', dur: 1 }, { type: 'hazardImpact', kind: 'mist' }, { type: 'heronTelegraph', wet: true, dur: 1.2 }, { type: 'bossHit', cause: 'shot' }][i % 5], FERRY);
  assert.ok(audio.status().voices <= 44, `시간 정지 폭주 음성 ${audio.status().voices}`);
  let maxVoices = 0;
  const stall = [];
  for (let frame = 0; frame < 1200; frame++) {
    advance(1 / 60);
    for (let k = 0; k < 3; k++) stall.push(...newOscillators(ctx, () => playCue(audio, { type: 'enemyStalled', kind: k ? 'biter' : 'lump', x: 780, y: 560 }, FERRY)));
    for (let k = 0; k < 5; k++) playCue(audio, { type: k % 2 ? 'telegraph' : 'hazardImpact', kind: 'mist', dur: 1 }, FERRY);
    playCue(audio, { type: 'heronTelegraph', x1: 0, y1: 0, x2: 10, y2: 10, wet: frame % 2 === 0, dur: 1 }, FERRY);
    playCue(audio, { type: 'heronRise', x: 1, y: 1 }, FERRY);
    playCue(audio, { type: 'mistBreath' }, FERRY);
    playCue(audio, { type: 'bossHit', cause: 'shot', stunned: frame % 3 === 0 }, FERRY);
    playCue(audio, { type: 'crossingClosed', id: 'pontoon' }, FERRY);
    maxVoices = Math.max(maxVoices, audio.status().voices);
  }
  assert.ok(maxVoices <= 44 && audio.status().peakVoices <= 44, `최대 음성 ${maxVoices}`);
  assert.ok(stall.length <= 2 * (Math.floor(20 / 1.8) + 1), `머뭇거림 ${stall.length / 2}번`);
  // 첫 머뭇거림(규칙을 배우는 순간)은 또렷하게, 잦아지면 작게: 첫 음 봉우리(gain의 첫 지수 램프 값)를 비교한다
  const peaks = stall.filter((_, i) => i % 2 === 0).map(osc => osc.outputs[0].gain.events.find(event => event[0] === 'exp')[1]);
  assert.ok(peaks.length >= 5 && peaks[0] > peaks.at(-1) * 1.5, `봉우리 ${peaks.map(p => p.toFixed(4))}`);
  // 큰 순간은 여전히 자리를 얻는다
  const big = made(ctx, () => {
    playCue(audio, { type: 'heronSoaked', x: 1, y: 1 }, FERRY);
    playCue(audio, { type: 'goldReturn', n: 10, K: 20, tier: 'gold' }, FERRY);
  });
  assert.ok(big >= 15, `큰 순간 음성 ${big}`);
  assert.ok(audio.status().voices <= 44);
});

test('물소리 루프: 9.6초 24kHz 스테레오, RMS 0.1·최고점 0.9 미만, 이음매가 매끈하고 좌우가 다르며 고정 난수로 같게 만들어진다', async () => {
  const { audio, ctx } = await unlocked();
  audio.setNight('ferry');
  const buffer = waterSources(ctx)[0].buffer;
  assert.equal(buffer.numberOfChannels, 2);
  assert.ok(Math.abs(buffer.duration - 9.6) < 1e-9);
  const [L, R] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  let energy = 0;
  let peak = 0;
  let step = 0;
  let cross = 0;
  for (let i = 0; i < L.length; i++) {
    energy += L[i] * L[i] + R[i] * R[i];
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    cross += L[i] * R[i];
    if (i) step += Math.abs(L[i] - L[i - 1]);
  }
  const rms = Math.sqrt(energy / (2 * L.length));
  assert.ok(Math.abs(rms - 0.1) < 0.005, `RMS ${rms}`);
  assert.ok(peak < 0.9, `최고점 ${peak}`);
  const meanStep = step / (L.length - 1);
  for (const data of [L, R]) assert.ok(Math.abs(data[0] - data[data.length - 1]) < meanStep * 3, '이음매');
  assert.ok(Math.abs(cross / (energy / 2)) < 0.3, '좌우가 서로 다른 물결');
  // 한 번만 만들고, 끄고 켜면 같은 버퍼를 다시 쓴다
  audio.setNight('orchard');
  audio.setNight('ferry');
  assert.equal(waterSources(ctx).at(-1).buffer, buffer);
  // 다른 엔진도 같은 물소리(고정 난수)
  const other = await unlocked();
  other.audio.setNight('ferry');
  const again = waterSources(other.ctx)[0].buffer.getChannelData(0);
  for (let i = 0; i < 2000; i += 37) assert.equal(again[i], L[i]);
});

test('안개 잔향 응답: 컨텍스트 샘플레이트 스테레오, 좌우 에너지 1, 15ms 동안 조용하다가 퍼지고 꼬리는 사라진다', async () => {
  const { audio, ctx } = await unlocked({ fetch: noFerryStems });
  audio.setNight('ferry');
  assert.equal(ctx.convolvers.length, 0, '밤 곡이 흐르기 전에는 안개 경로를 만들지 않는다');
  audio.music('rescue');
  const response = fogNodes(ctx).verb.buffer;
  assert.equal(response.sampleRate, ctx.sampleRate);
  assert.ok(Math.abs(response.duration - 1.3) < 1e-3);
  for (let c = 0; c < 2; c++) {
    const data = response.getChannelData(c);
    let energy = 0;
    for (const value of data) energy += value * value;
    assert.ok(Math.abs(energy - 1) < 1e-3, `에너지 ${energy}`);
    const pre = Math.round(ctx.sampleRate * 0.015);
    assert.ok(data.slice(0, pre).every(value => value === 0), '15ms 앞은 조용');
    let tail = 0;
    for (let i = data.length - Math.round(ctx.sampleRate * 0.1); i < data.length; i++) tail += data[i] * data[i];
    assert.ok(tail < 1e-4, `꼬리 ${tail}`);
    assert.ok(data.every(Number.isFinite));
  }
  let cross = 0;
  const [L, R] = [response.getChannelData(0), response.getChannelData(1)];
  for (let i = 0; i < L.length; i++) cross += L[i] * R[i];
  assert.ok(Math.abs(cross) < 0.3, '좌우가 다르게 젖는다');
});

test('끄기와 대체 경로: 효과음을 끄면 물소리도 꺼지고(안개는 유지), 음악을 꺼도 물소리는 남고, 미디어 요소 대체 재생에서도 깨지지 않는다', async () => {
  const { audio, ctx } = await unlocked({ fetch: noFerryStems });
  audio.music('rescue');
  audio.setSfx(false);
  audio.setNight('ferry');
  assert.equal(audio.status().night.fog, 'rescue');
  const ambBus = waterSources(ctx)[0].outputs[0].outputs[0];
  assert.equal(ambBus.gain.value, 0, '효과음을 끄면 물소리 버스 0');
  audio.setSfx(true);
  assert.equal(ambBus.gain.value, 0.8);
  audio.setMusic(false);
  assert.equal(ambBus.gain.value, 0.8, '음악을 꺼도 물소리(작은 효과음)는 남는다');
  class FakeElement {
    constructor(src) { this.src = src; this.loop = false; this.volume = 1; this.currentTime = 0; }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
  }
  const noTracks = async url => (/theme/.test(url) ? { ok: false, status: 404 } : fakeFetch(url));
  const element = await unlocked({ fetch: noTracks, Audio: FakeElement });
  assert.doesNotThrow(() => {
    element.audio.setNight('ferry');
    element.audio.music('rescue');
    playCue(element.audio, { type: 'bossWarning', boss: 'heron' }, FERRY);
  });
  assert.equal(element.audio.status().fallback, true);
  assert.equal(waterSources(element.ctx).length, 1, '물소리는 WebAudio로 그대로 흐른다');
});

// 실제 곡(구조곡·보스곡 음원)을 안개 경로(저역통과·셸프·음량, Web Audio 명세의 계수)로 걸러 폰 대역(350Hz~9kHz)의 크기를 잰다.
// 안개는 '더 차분하게'지만 묻히지 않아야 하고(-1~-3dB), 최고점은 원음보다 낮아 클리핑 여유가 줄지 않는다.
function biquad(type, f0, Q, gainDb, rate) {
  const w0 = (2 * Math.PI * f0) / rate;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  let b;
  let a;
  if (type === 'lowshelf') {
    const A = 10 ** (gainDb / 40);
    const s = 2 * Math.sqrt(A) * (sin / 2) * Math.SQRT2;
    b = [A * ((A + 1) - (A - 1) * cos + s), 2 * A * ((A - 1) - (A + 1) * cos), A * ((A + 1) - (A - 1) * cos - s)];
    a = [(A + 1) + (A - 1) * cos + s, -2 * ((A - 1) + (A + 1) * cos), (A + 1) + (A - 1) * cos - s];
  } else {
    const alpha = sin / (2 * 10 ** (Q / 20));
    b = type === 'lowpass' ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2] : [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
    a = [1 + alpha, -2 * cos, 1 - alpha];
  }
  return x => {
    const y = new Float32Array(x.length);
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < x.length; i++) {
        const v = (b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2) / a[0];
        x2 = x1;
        x1 = x[i];
        y2 = y1;
        y1 = v;
        y[i] = v;
      }
    }
    return y;
  };
}
test('안개 믹스 수치를 실제 곡으로 잰다: 폰 대역 1~3dB 차분해지고(묻히지 않음) 최고점은 낮아진다', () => {
  for (const name of ['rescue', 'battle']) {
    const wav = flacToWav(readFileSync(new URL(`../../assets/audio/afterlight-${name}-theme.flac`, import.meta.url)));
    const rate = wav.readUInt32LE(24);
    const x = new Float32Array((wav.length - 44) / 2);
    for (let i = 0; i < x.length; i++) x[i] = wav.readInt16LE(44 + i * 2) / 32768;
    const mix = AUDIO_FOG_MIX[name];
    const fog = biquad('lowshelf', 100, 0, mix.shelf, rate)(biquad('lowpass', mix.cutoff, -3, 0, rate)(x)).map(v => v * mix.wet);
    const phone = signal => biquad('lowpass', 9000, -3, 0, rate)(biquad('highpass', 350, -3, 0, rate)(biquad('highpass', 350, -3, 0, rate)(signal)));
    const rms = signal => Math.sqrt(signal.reduce((sum, v) => sum + v * v, 0) / signal.length);
    const change = 20 * Math.log10(rms(phone(fog)) / rms(phone(x)));
    const peak = signal => signal.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
    if (name === 'rescue') assert.ok(change <= -1 && change >= -3, `${name} 폰 대역 ${change.toFixed(2)}dB`);
    else assert.ok(change <= -0.3 && change >= -2, `${name} 폰 대역 ${change.toFixed(2)}dB(보스곡은 덜 낮춘다)`);
    assert.ok(peak(fog) < peak(x), `${name} 최고점 ${peak(fog)} < ${peak(x)}`);
  }
});

test('실제 나루 한 판(혼합 봇, 풀린 배다리·너울)을 main.js처럼 흘려도 예외 없이 상한 안에 머물고, 안개·물소리가 장면을 따른다', async () => {
  const { audio, ctx, advance } = await unlocked();
  const state = startNight({ seed: 7, firstNight: false, night: 'ferry', firstVisit: true, runIndex: 5, event: 'fogBridge', slot80: 'neoul' });
  await audio.setNight(state.night.id);
  audio.music('rescue');
  const bot = createBot(STRATEGIES.mixed || STRATEGIES.balanced);
  const sounded = {};
  const fogAt = {};
  const trackAt = {};
  let maxVoices = 0;
  for (let i = 0; i < 60 * 480 && state.phase !== 'ended'; i++) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    stepNight(state, STEP, bot.input(state));
    for (const event of drainEvents(state)) {
      const count = made(ctx, () => playCue(audio, event, state));
      sounded[event.type] = (sounded[event.type] || 0) + count;
    }
    advance(STEP);
    maxVoices = Math.max(maxVoices, audio.status().voices);
    if (i === 60 * 100) {
      fogAt.night = audio.status().night.fog;
      trackAt.night = audio.status().track;
    }
  }
  fogAt.end = audio.status().night.fog;
  audio.music('rest', 1.6); // main.js endRun
  assert.ok(maxVoices <= 44, `최대 음성 ${maxVoices}`);
  assert.equal(trackAt.night, 'ferryStage', '밤에는 나루 층');
  assert.equal(fogAt.night, 'off', '나루 층은 안개를 층 안에 담아 다시 걸지 않는다');
  for (const type of ['heronTelegraph', 'heronPlunge', 'heronRise', 'mistBreath', 'crossingClosed', 'crossingOpened', 'eventAnnounce', 'eventStart']) {
    assert.ok(sounded[type] > 0, `${type} 소리`);
  }
  if (sounded.bossWarning !== undefined) assert.ok(sounded.bossWarning > 0, '보스 예고(사건 형식이 고쳐진 뒤)');
  assert.equal(audio.status().night.fog, 'off', '새벽·결과에는 안개가 걷힌다');
  assert.ok(audio.status().night.water > 0, '결과 화면 뒤에도 강은 낮게 흐른다(제목에서 걷힘)');
  audio.setNight('orchard');
  advance(2);
  assert.equal(audio.status().night.water, 0);
});
