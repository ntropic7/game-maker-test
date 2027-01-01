// 갯마을(2탄) 소리의 바탕(가짜 AudioContext): 물소리 깔기, 뱃사공, 새 마을이 열리는 꾸밈, 새벽 끝 예고, v0.38 돌거북의 바다.
// 갯마을 층 음원(shoreStage)은 audio-v020.test.js가 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createAudio } from '../../src/audio/audio.js';
import { playCue } from '../../src/audio/cues.js';
import { VOYAGE_CUES, voyageMood } from '../../src/audio/voyageCues.js';
import { FakeContext, NoPannerContext, fakeFetch, unlocked, looseTimeout } from './fake-audio.js';

const SHORE = { night: { id: 'shore', boss: 'beetle' }, player: { x: 560, y: 1000 } };
const C5 = 523.25;
const noteHz = semi => C5 * 2 ** (semi / 12);
const newOscillators = (ctx, fn) => {
  const before = ctx.oscillators.length;
  fn();
  return ctx.oscillators.slice(before);
};
const waterSources = ctx => ctx.bufferSources.filter(source => source.buffer?.sampleRate === 24000);

test('잠금 해제 전에 정한 밤이 첫 터치에서 걸린다: 갯마을 층과 물소리', async () => {
  const locked = createAudio({ AudioContext: FakeContext, fetch: fakeFetch, setTimeout: looseTimeout, clearTimeout });
  assert.doesNotThrow(() => {
    locked.setNight('shore');
    playCue(locked, { type: 'dawnTeaser' }, SHORE);
    playCue(locked, { type: 'nightUnlocked', id: 'shore' }, SHORE);
    locked.music('rescue');
  });
  assert.equal(locked.status().state, 'locked');
  assert.equal(locked.night(), 'shore');
  await locked.unlock();
  assert.equal(locked.status().track, 'shoreStage');
  assert.equal(waterSources(FakeContext.last).length, 1);
  const none = createAudio({ AudioContext: null, fetch: fakeFetch });
  assert.doesNotThrow(() => { none.setNight('shore'); none.unlock(); playCue(none, { type: 'dawnTeaser' }, SHORE); });
});

test('물소리는 갯마을에서만 흐른다: 1.5초에 걸쳐 들어오고, 과수원으로 가면 0까지 내린 뒤 멈춘다', async () => {
  const { audio, ctx, advance } = await unlocked();
  await audio.setNight('orchard');
  audio.music('rescue');
  advance(2);
  assert.equal(waterSources(ctx).length, 0, '과수원은 물소리를 만들지 않는다');
  await audio.setNight('shore');
  advance(1.6);
  const [water] = waterSources(ctx);
  assert.ok(water && water.loop && water.started);
  assert.ok(Math.abs(audio.status().night.water - 0.22) < 1e-9);
  await audio.setNight('orchard');
  advance(1.6);
  assert.deepEqual(audio.status().night, { id: 'orchard', water: 0 });
  assert.ok(water.stoppedAt !== null && water.stoppedAt <= ctx.currentTime);
});

test('물소리 루프: 9.6초 24kHz 스테레오, RMS 0.1·최고점 0.9 미만, 이음매가 매끈하고 좌우가 다르며 고정 난수로 같게 만들어진다', async () => {
  const { audio, ctx } = await unlocked();
  audio.setNight('shore');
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
  audio.setNight('orchard');
  audio.setNight('shore');
  assert.equal(waterSources(ctx).at(-1).buffer, buffer, '한 번만 만든다');
  const other = await unlocked();
  other.audio.setNight('shore');
  const again = waterSources(other.ctx)[0].buffer.getChannelData(0);
  for (let i = 0; i < 2000; i += 37) assert.equal(again[i], L[i]);
});

test('끄기: 효과음을 끄면 물소리도 꺼지고, 음악을 꺼도 물소리는 남는다', async () => {
  const { audio, ctx } = await unlocked();
  audio.music('rescue');
  audio.setSfx(false);
  audio.setNight('shore');
  const bus = waterSources(ctx)[0].outputs[0].outputs[0];
  assert.equal(bus.gain.value, 0);
  audio.setSfx(true);
  assert.equal(bus.gain.value, 0.8);
  audio.setMusic(false);
  assert.equal(bus.gain.value, 0.8);
});

test('늦게 시작하는 음의 음량은 예약 전에 0이다(시작 시각이 샘플 사이에 떨어져도 첫 샘플이 음량 1로 새지 않는다)', async () => {
  const { audio, ctx } = await unlocked();
  const before = ctx.gains.length;
  playCue(audio, { type: 'nightUnlocked', id: 'shore' }, null);
  playCue(audio, { type: 'burst', count: 10, kills: 12, echo: false });
  const voices = ctx.gains.slice(before).filter(gain => gain.gain.events[0]?.[0] === 'set' && gain.gain.events[0][1] === 0.0001);
  assert.ok(voices.length >= 20, `음성 ${voices.length}`);
  for (const gain of voices) assert.equal(gain.gain.value, 0, '예약 전 기본 음량 0');
  assert.ok(voices.some(gain => gain.gain.events[0][2] > ctx.currentTime + 0.5), '늦게 시작하는 음 포함');
});

test('뱃사공: 합류는 한 옥타브 아래 따뜻한 종과 작은 뱃고동, 등장은 뱃고동. 다른 주민은 그대로', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('shore');
  const neoul = newOscillators(ctx, () => playCue(audio, { type: 'villagerJoined', named: 'neoul', count: 1 }, SHORE));
  advance(3);
  const dodam = newOscillators(ctx, () => playCue(audio, { type: 'villagerJoined', named: 'dodam', count: 1 }, SHORE));
  assert.ok(neoul.some(osc => Math.abs(osc.pitch - noteHz(-12)) < 0.5), '한 옥타브 아래 종');
  assert.ok(neoul.some(osc => osc.type === 'sawtooth' && Math.abs(osc.pitch - noteHz(-24)) < 0.5), '작은 뱃고동');
  assert.ok(!dodam.some(osc => osc.type === 'sawtooth'));
  advance(3);
  const appeared = newOscillators(ctx, () => playCue(audio, { type: 'namedAppeared', named: 'neoul', x: 860, y: 410 }, SHORE));
  assert.ok(appeared.some(osc => osc.type === 'sawtooth'));
});

test('새 마을 열림: 약 1.2초의 밝은 꾸밈(결과 화면), 갯마을이면 뱃고동이 손을 흔든다. 새벽 끝 예고도 뱃고동', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.music('rest');
  advance(1);
  const flourish = newOscillators(ctx, () => playCue(audio, { type: 'nightUnlocked', id: 'shore' }, null));
  assert.ok(flourish.length >= 12, `${flourish.length}`);
  const now = ctx.currentTime;
  assert.ok(flourish.every(osc => osc.stoppedAt - now <= 1.6), '1.6초 안에 끝난다');
  assert.ok(flourish.some(osc => osc.type === 'sawtooth'), '뱃고동');
  assert.ok(audio.status().duck.depth >= 0.4);
  advance(3);
  const other = newOscillators(ctx, () => playCue(audio, { type: 'nightUnlocked', id: 'mine' }, null));
  assert.ok(other.length >= 10 && !other.some(osc => osc.type === 'sawtooth'));
  assert.equal(newOscillators(ctx, () => playCue(audio, { type: 'nightUnlocked', id: 'shore' }, null)).length, 0, '2초 안에는 다시 울리지 않는다');
  advance(4);
  assert.ok(newOscillators(ctx, () => playCue(audio, { type: 'dawnTeaser' }, SHORE)).some(osc => osc.type === 'sawtooth'));
});

// v0.38 등대를 업은 돌거북의 바다(voyage*.js). 사건을 새로 만들고 소리를 잊으면 조용한 공격이 생긴다
const V038_SEA = [
  // 등대 불빛과 사람
  { type: 'beamCatch', id: 3, kind: 'moth' }, { type: 'voyDry' }, { type: 'turtleGrow', stage: 1, id: 'village', name: '거북 마을' }, { type: 'turtleGrow', stage: 3, id: 'iron', name: '철갑 거북' }, { type: 'voyLure', n: 20, dur: 0.42 },
  // 등대에 달려드는 것들
  { type: 'voyLatch', id: 4, kind: 'moth' }, { type: 'voyLatch', id: 5, kind: 'crab' }, ...['crab', 'eel', 'hermit', 'angler'].map(kind => ({ type: 'voyKnock', id: 6, kind })), { type: 'voyCling', id: 7 },
  { type: 'voySharkAim', id: 8, tx: 700, ty: 1000, dur: 1.5, home: true }, { type: 'voySharkAim', id: 8, tx: 700, ty: 1000, dur: 0.95, home: false }, { type: 'voyFlinch', id: 8, light: true }, { type: 'voyFlinch', id: 8, light: false }, { type: 'voySharkDash', id: 8 }, { type: 'voySharkBite', id: 8 },
  { type: 'voyPuff', r: 78, dur: 0.65, id: 9 }, { type: 'voyBurst', r: 78 }, { type: 'voyBurst', r: 78, good: true }, { type: 'voyZap', r: 62, id: 9 }, { type: 'voyPop', r: 74 }, { type: 'voySpit', id: 9 }, { type: 'voyInk' },
  { type: 'voySwallow', id: 9 }, { type: 'voyChomp', id: 9 }, { type: 'voyFreed', n: 7 }, { type: 'voyRise', id: 9 }, { type: 'voySchool', n: 20, shape: 'vee', a: 0 }, { type: 'voySiege', n: 40, rx: 214, ry: 318, dur: 1.1 }, { type: 'eliteSpawn', kind: 'angler', id: 11, hp: 900 },
  // 길과 물
  { type: 'voyLeg', id: 'reef', name: '암초 해협', act: 1 }, { type: 'voyFront', a: 0.4, dur: 1.6 }, { type: 'voyFork', of: ['reef', 'graves'] }, { type: 'voyTurn', side: 0, id: 'reef' }, { type: 'voyWhirl', id: 8 }, { type: 'voyCrumble', r: 20 }, { type: 'voySurge', hole: 640 },
  // 거북에 단 장비
  ...['cannon', 'rockets', 'thorns', 'dragon', 'net', 'drum', 'bombs', 'plates', 'sails', 'mirror', 'lens'].map(id => ({ type: 'voyPart', id })), { type: 'voyCannon', dx: 0, dy: -1, side: 1 }, { type: 'voyShellHit', id: 9 }, { type: 'voyRocket', i: 0 }, { type: 'voyRocketHit', r: 46 }, { type: 'voyThorn', n: 3 }, { type: 'voyFlame', on: true },
  { type: 'voyDrum', k: 0.45 }, { type: 'voyBombs', n: 7 }, { type: 'voyBombHit', r: 88 },
  // 보스 셋: 예고 · 공격 · 등대를 붙드는 몸 · 끝
  ...['crabDash', 'clawSweep', 'mortar', 'surge', 'armRise', 'armSlap', 'bolt', 'beam', 'imugiPass', 'coil'].map(kind => ({ type: 'moveWarn', kind, dur: 1 })),
  ...['crabDash', 'clawSweep', 'armSlap', 'armWhirl', 'imugiPass', 'beam'].map(kind => ({ type: 'moveGo', kind })), { type: 'moveRing', kind: 'coil' },
  ...['clawSlam', 'mortar', 'armRise', 'bolt', 'skyStar', 'chomp', 'crush'].map(kind => ({ type: 'hazardImpact', kind })),
  { type: 'crabClaw', dur: 0.98 }, { type: 'voyFire', a: 1, big: true, mortar: true }, { type: 'inkScreen', dur: 3.4 }, { type: 'imugiSink' }, { type: 'imugiSurface' }, { type: 'imugiSpitAim', dur: 0.8 }, { type: 'imugiSpit', n: 5 },
  { type: 'voyGripAim', dur: 1.7, id: 10 }, { type: 'voyWrapAim', dur: 1.2, n: 3, id: 10 }, { type: 'voyLungeAim', dur: 1.9, id: 10 }, { type: 'voyLunge', id: 10 },
  ...['kingCrab', 'kingOcto', 'imugi'].flatMap(kind => [{ type: 'cineLand', kind }, { type: 'cineRoar', kind }, { type: 'midbossPhase2', kind }, { type: 'voyDive', kind }, { type: 'voyDive', kind, up: true }, { type: 'voyBossBite', kind }, { type: 'voyBossCut', kind }, { type: 'voyBossDown', kind, last: kind === 'imugi' }]),
  ...['claw', 'arm'].map(kind => ({ type: 'voyBossPart', kind, id: 10, dur: 1.5 })),
  { type: 'cineSnap', kind: 'kingCrab', i: 0 }, { type: 'cineSnap', kind: 'kingCrab', i: 1 }, { type: 'cineRise', kind: 'imugi' }, ...[0, 1, 2].map(i => ({ type: 'cineLamp', kind: 'kingOcto', i })),
  // 하늘과 바람(뭍의 밤과 같은 사건)
  { type: 'windWarn', dx: 1, dy: 0, dur: 1.5 }, { type: 'windStart', dx: 1, dy: 0, dur: 5.5 }, { type: 'starFall', r: 56, dur: 1.4 }, { type: 'starHit', r: 56, kills: 2 },
  // v0.39 바다의 밤: 큰 파도 · 청새치 · 별 조각과 별복어 · 꼬마아귀
  { type: 'voyWaveWarn', y: 300, dur: 1.7 }, { type: 'voyWaveGo', y: 300 }, { type: 'voyPodAim', angle: 0.4, len: 900, dur: 1.25 }, { type: 'voyPodGo' }, { type: 'voyUnmask', id: 9, lit: true }, { type: 'voyUnmask', id: 9, lit: false },
  { type: 'voyKnock', id: 9, kind: 'marlin' }, { type: 'voyKnock', id: 9, kind: 'lurker' }, { type: 'starPick', r: 140, kills: 4 }, { type: 'starEat', id: 9 },
].map(event => ({ x: 700, y: 900, ...event }));
const AT_SEA = { ...SHORE, night: { id: 'shore', boss: 'imugi' }, voyage: {} };

for (const Context of [FakeContext, NoPannerContext]) {
  test(`v0.38 바다의 사건이 모두 소리를 낸다(${Context.name})`, async () => {
    const { audio, ctx, advance } = await unlocked({ AudioContext: Context });
    await audio.setNight('shore');
    audio.music('rescue');
    for (const event of V038_SEA) {
      advance(6);
      const before = ctx.created.sources;
      assert.doesNotThrow(() => playCue(audio, event, AT_SEA), `${event.type} ${event.kind || ''}`);
      assert.ok(ctx.created.sources > before, `${JSON.stringify(event)} 소리 없음`);
      assert.ok(audio.status().voices <= 44);
      advance(6);
      assert.doesNotThrow(() => playCue(audio, event), `${event.type} 예외(state 없음)`);
    }
  });
}

test('v0.38 바다의 규칙이 내는 사건에는 모두 소리가 있고, 그 소리를 여기서 모두 울려 본다', () => {
  const tested = new Set(V038_SEA.map(event => event.type));
  assert.deepEqual(Object.keys(VOYAGE_CUES).filter(type => !tested.has(type)), []);
  const core = new URL('../../src/core/', import.meta.url);
  const said = new Set(readdirSync(core).filter(name => name.startsWith('voyage')).flatMap(name => [...readFileSync(new URL(name, core), 'utf8').matchAll(/emit\(state, '((?:voy|turtle|beam)\w*)'/g)].map(match => match[1])));
  assert.ok(said.size > 40, `${said.size}가지`);
  assert.deepEqual([...said].filter(type => !VOYAGE_CUES[type]), []);
});

test('v0.38 등대가 맞는 소리는 아플수록 크다: 돌게가 두드리는 소리 < 소라게가 들이받는 소리 < 보스가 무는 소리', async () => {
  const { audio, ctx, advance } = await unlocked();
  await audio.setNight('shore');
  const loud = event => {
    advance(6);
    const before = ctx.gains.length;
    playCue(audio, { x: 700, y: 900, ...event }, AT_SEA);
    return ctx.gains.slice(before).reduce((sum, gain) => sum + Math.max(0, ...gain.gain.events.filter(e => e[1] < 2).map(e => e[1])), 0);
  };
  const [crab, hermit, boss] = [loud({ type: 'voyKnock', kind: 'crab' }), loud({ type: 'voyKnock', kind: 'hermit' }), loud({ type: 'voyBossBite', kind: 'kingCrab' })];
  assert.ok(crab > 0 && hermit > crab * 1.3 && boss > hermit * 1.3, `${crab.toFixed(2)} · ${hermit.toFixed(2)} · ${boss.toFixed(2)}`);
});

test('v0.35 바다에서 쓰러지면 배가 부서지는 소리가 더해진다. 등대가 꺼져서 지면 배는 부서지지 않는다', async () => {
  const { audio, ctx, advance } = await unlocked();
  const made = async (night, state, cause = 'ball') => {
    await audio.setNight(night);
    advance(6);
    const before = ctx.created.sources;
    playCue(audio, { type: 'fallen', cause, x: 700, y: 900 }, state);
    return ctx.created.sources - before;
  };
  const land = await made('orchard', { night: { id: 'orchard' }, player: { x: 700, y: 900 } });
  const sea = await made('shore', AT_SEA);
  const lamp = await made('shore', AT_SEA, 'lighthouse');
  assert.ok(land >= 7 && sea > land + 12 && lamp < sea - 8, `뭍 ${land} · 바다 ${sea} · 등대 ${lamp}`);
});

test('v0.38 바다의 음악: 갈림길에서는 고요하고, 바다가 깊어질수록 한 단계씩, 등대가 꺼져 가면 팽팽하고, 보스에서 가장 팽팽하다', () => {
  const hud = (phase, act, extra = {}) => ({ t: 100, hearts: 5, act: { n: act }, elites: [], midboss: null, beacon: { low: false }, voyage: { phase }, ...extra });
  assert.equal(voyageMood(hud('fork', 2)), 0);
  assert.ok(voyageMood(hud('leg', 1)) < voyageMood(hud('leg', 2)));
  assert.equal(voyageMood(hud('leg', 1, { elites: [{ kind: 'angler', hp: 1 }] })), 3, '초롱아귀');
  assert.equal(voyageMood(hud('leg', 1, { hearts: 1 })), 3);
  assert.equal(voyageMood(hud('leg', 1, { beacon: { low: true } })), 3, '등대가 꺼져 간다');
  assert.equal(voyageMood(hud('boss', 3, { midboss: { hp: 0.6 } })), 4);
});

test('v0.34 배를 몰면 뱃전에 물 갈라지는 소리가 빠르기를 따라 커지고, 부르지 않으면 잦아든다. 다른 밤에는 멈춘다', async () => {
  const { audio, ctx, advance } = await unlocked();
  await audio.setNight('shore');
  audio.music('rescue');
  advance(2);
  const before = waterSources(ctx).length;
  audio.sail(0);
  assert.equal(waterSources(ctx).length, before, '배에 타기 전에는 만들지 않는다');
  audio.sail(0.4);
  const bow = waterSources(ctx).at(-1);
  assert.equal(waterSources(ctx).length, before + 1);
  assert.ok(bow.loop && bow.started && bow.playbackRate.value > 1);
  const gain = bow.outputs[0].outputs[0].gain;
  const loud = () => gain.events.filter(e => e[0] === 'target' && e[1] > 0).at(-1)[1];
  const slow = loud();
  advance(0.2);
  audio.sail(1);
  assert.ok(loud() > slow * 3, `${loud()} > ${slow}`);
  assert.equal(waterSources(ctx).length, before + 1, '루프는 하나');
  // 마지막으로 부른 뒤에는 0으로 가는 길이 늘 걸려 있다(멈춤 · 카드 창 · 판 끝)
  const last = gain.events.at(-1);
  assert.deepEqual([last[0], last[1]], ['target', 0]);
  assert.ok(last[2] > ctx.currentTime);
  await audio.setNight('orchard');
  assert.ok(bow.stoppedAt !== null);
  const none = createAudio({ AudioContext: null, fetch: fakeFetch });
  assert.doesNotThrow(() => none.sail(1));
});

test('v0.34 갯마을 보스 곡은 갯마을 밤에만 디코딩하고, 다른 밤이 되면 놓는다. 다시 가도 새로 받지 않는다', async () => {
  const { audio } = await unlocked();
  const own = () => audio.status().decoded.filter(name => ['shoreBoss', 'shoreLast'].includes(name)).sort();
  assert.deepEqual(own(), []);
  await audio.setNight('shore');
  assert.deepEqual(own(), ['shoreBoss', 'shoreLast']);
  await audio.setNight('orchard');
  assert.deepEqual(own(), []);
  await audio.setNight('shore');
  assert.deepEqual(own(), ['shoreBoss', 'shoreLast']);
});
