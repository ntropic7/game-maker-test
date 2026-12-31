// 갯마을(2탄) 소리의 바탕(가짜 AudioContext): 물소리 깔기, 뱃사공, 새 마을이 열리는 꾸밈, 새벽 끝 예고, v0.35 항해의 사건.
// 갯마을 층 음원(shoreStage)은 audio-v020.test.js가 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../../src/audio/audio.js';
import { playCue } from '../../src/audio/cues.js';
import { VOYAGE_CUES, voyageChainSemi, voyageMood } from '../../src/audio/voyageCues.js';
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

// v0.35 항해의 사건(voyage*.js). 사건을 새로 만들고 소리를 잊으면 조용한 공격이 생긴다
const V035_SEA = [
  // 들이받기: 금 → 내닫기 → 부수기(이어 부술수록 높아진다) → 일제 포격 → 사람
  ...['sloop', 'galley', 'flagship'].map(kind => ({ type: 'voyCrack', kind, id: 3 })), { type: 'voyLunge', id: 3, tx: 700, ty: 800 },
  ...[1, 4, 12, 30].map(streak => ({ type: 'voySmash', kind: 'sloop', chain: Math.min(12, streak), streak, soft: false, big: false, people: 2, r: 110 })),
  { type: 'voySmash', kind: 'galley', chain: 2, streak: 2, big: true, soft: false, people: 7, r: 150 }, { type: 'voySmash', kind: 'raft', soft: true, chain: 0, r: 58 },
  { type: 'voyBump', safe: false }, { type: 'voyBump', rock: true, safe: false }, { type: 'voyCrush', kind: 'moth', look: 'fish' }, { type: 'voySunk', kind: 'sloop' }, { type: 'voyBoard', n: 12 },
  ...[1, 2, 3].map(stage => ({ type: 'voyGrow', stage, name: '판옥선', saved: 110 })),
  { type: 'voyGuns', all: false, ports: [{ x: 690, y: 900, dx: -1, dy: 0 }, { x: 710, y: 900, dx: 1, dy: 0 }] }, { type: 'voyGuns', all: true, ports: [{ x: 690, y: 900, dx: -1, dy: 0 }] }, { type: 'voyShell' }, { type: 'voySplash', r: 9 }, { type: 'voyBoom', r: 150 }, { type: 'voyRock', r: 20 },
  // 해적선
  ...['sloop', 'galley', 'flagship', 'shark'].map(kind => ({ type: 'voyAim', kind, id: 5, dur: 0.85 })), { type: 'voyFire', a: 1, big: false }, { type: 'voyFire', a: 1, big: true }, { type: 'voyFire', a: 1, big: true, mortar: true }, { type: 'voyDash', id: 6 }, { type: 'voyGhost', id: 7 }, { type: 'eliteSpawn', kind: 'flagship', id: 11, hp: 900 },
  // 길
  { type: 'voyLeg', id: 'reef', name: '암초 해협', act: 1 }, { type: 'voyFork', of: ['reef', 'graves'] }, { type: 'voyTurn', side: 0, id: 'reef' }, { type: 'voyWhirlIn', id: 8 }, { type: 'voySpat', id: 8, foe: false }, { type: 'voySurge', hole: 640 },
  // 장비
  ...['cannon', 'sails'].map(id => ({ type: 'voyPart', id })), { type: 'voyCannon', dx: 0, dy: -1 }, { type: 'voyRocket', i: 0 }, { type: 'voyRocketHit', r: 44 }, { type: 'voyThorn', id: 9 }, { type: 'voyFlame', on: true }, { type: 'voyHook', id: 9 }, { type: 'voyHooked', id: 9 },
  { type: 'voyDrum', k: 0.4 }, { type: 'voyBombs', n: 3 }, { type: 'voyBombHit', r: 84 }, { type: 'voyBlock', a: 1 },
  // 떨어뜨리고 튕겨 낸 포탄 · 부순 배에서 터지는 돌풍
  { type: 'voyShotDown' }, { type: 'elGust', r: 205 },
  // 보스 셋: 예고 · 공격 · 빛나는 몸 · 끝
  ...['crabDash', 'clawSweep', 'mortar', 'surge', 'armRise', 'armSlap', 'bolt', 'beam', 'imugiPass', 'wrap'].map(kind => ({ type: 'moveWarn', kind, dur: 1 })),
  ...['crabDash', 'clawSweep', 'armSlap', 'armWhirl', 'imugiPass', 'beam'].map(kind => ({ type: 'moveGo', kind })), { type: 'moveRing', kind: 'wrap' },
  ...['clawSlam', 'mortar', 'armRise', 'ambush', 'bolt', 'skyStar'].map(kind => ({ type: 'hazardImpact', kind })),
  { type: 'crabClaw', dur: 0.98 }, { type: 'inkScreen', dur: 3.4 }, { type: 'imugiSink' }, { type: 'imugiSurface' }, { type: 'imugiSpitAim', dur: 0.8 }, { type: 'imugiSpit', n: 5 },
  ...['kingCrab', 'kingOcto', 'imugi'].flatMap(kind => [{ type: 'cineLand', kind }, { type: 'cineRoar', kind }, { type: 'midbossPhase2', kind }, { type: 'voyDive', kind }, { type: 'voyBossRam', kind }, { type: 'voyBossBreak', kind }, { type: 'voyBossSmash', kind, last: kind === 'imugi' }]),
  ...['claw', 'arm', 'head'].map(kind => ({ type: 'voyBossPart', kind, id: 10, dur: 1.5 })),
  { type: 'cineSnap', kind: 'kingCrab', i: 0 }, { type: 'cineSnap', kind: 'kingCrab', i: 1 }, { type: 'cineRise', kind: 'imugi' }, ...[0, 1, 2].map(i => ({ type: 'cineLamp', kind: 'kingOcto', i })),
  // 하늘과 바람(뭍의 밤과 같은 사건)
  { type: 'windWarn', dx: 1, dy: 0, dur: 1.5 }, { type: 'windStart', dx: 1, dy: 0, dur: 5.5 }, { type: 'starFall', r: 58, dur: 1.4 }, { type: 'starHit', r: 58, kills: 2 },
].map(event => ({ x: 700, y: 900, ...event }));
const AT_SEA = { ...SHORE, night: { id: 'shore', boss: 'imugi' }, voyage: {} };

for (const Context of [FakeContext, NoPannerContext]) {
  test(`v0.35 항해의 사건이 모두 소리를 낸다(${Context.name})`, async () => {
    const { audio, ctx, advance } = await unlocked({ AudioContext: Context });
    await audio.setNight('shore');
    audio.music('rescue');
    for (const event of V035_SEA) {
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

test('v0.35 항해의 소리 목록과 시험하는 사건이 맞는다(새 사건을 넣고 시험을 잊지 않게)', () => {
  const tested = new Set(V035_SEA.map(event => event.type));
  assert.deepEqual(Object.keys(VOYAGE_CUES).filter(type => !tested.has(type)), []);
});

test('v0.35 바다에서 쓰러지면 배가 부서지는 소리가 더해진다. 뭍에서는 가락만 내려온다', async () => {
  const { audio, ctx, advance } = await unlocked();
  const made = async (night, state) => {
    await audio.setNight(night);
    advance(6);
    const before = ctx.created.sources;
    playCue(audio, { type: 'fallen', cause: 'ball', x: 700, y: 900 }, state);
    return ctx.created.sources - before;
  };
  const land = await made('orchard', { night: { id: 'orchard' }, player: { x: 700, y: 900 } });
  const sea = await made('shore', AT_SEA);
  assert.ok(land >= 7 && sea > land + 12, `뭍 ${land} · 바다 ${sea}`);
});

test('v0.35 이어 부술수록 부서지는 소리 위의 음이 한 칸씩 오르고, 끝까지 오르면 머문다', () => {
  const steps = Array.from({ length: 30 }, (_, i) => voyageChainSemi(i + 1));
  assert.equal(steps[0], 0);
  assert.ok(steps.every((n, i) => !i || n >= steps[i - 1]));
  assert.ok(new Set(steps).size >= 10 && steps.at(-1) === steps[12]);
});

test('v0.35 바다의 음악: 갈림길에서는 고요하고, 바다가 깊어질수록 한 단계씩, 보스에서 가장 팽팽하다', () => {
  const hud = (phase, act, extra = {}) => ({ t: 100, hearts: 5, act: { n: act }, elites: [], midboss: null, voyage: { phase }, ...extra });
  assert.equal(voyageMood(hud('fork', 2)), 0);
  assert.ok(voyageMood(hud('leg', 1)) < voyageMood(hud('leg', 2)));
  assert.equal(voyageMood(hud('leg', 1, { elites: [{ kind: 'flagship', hp: 1 }] })), 3, '기함');
  assert.equal(voyageMood(hud('leg', 1, { hearts: 1 })), 3);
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
