// v0.14 핵심 재미 실험(A 빛실 올가미 · B 스침 불꽃) 소리 검사(가짜 AudioContext).
// 사건 → 소리 연결, 연속(chain)·열기(heat)에 따른 음높이, 폭주 시 속도 제한과 음성 예산, 효과음 끄기, 등대 폭발보다 작은 음량을 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio, loopChimeSemi, grazeTickSemi } from '../../src/audio/audio.js';
import { playCue } from '../../src/audio/cues.js';
import { FakeContext, fakeFetch, unlocked, looseTimeout } from './fake-audio.js';

const C5 = 523.25;
const noteHz = semi => C5 * 2 ** (semi / 12);
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol * b;
const poly = [{ x: 100, y: 100 }, { x: 140, y: 100 }, { x: 140, y: 140 }];

const E = (type, extra = {}) => ({ type, t: 50, x: 500, y: 500, ...extra });
const LOOP = (extra = {}) => E('loopClosed', { id: 1, poly, cx: 120, cy: 120, r: 60, area: 9000, kills: 5, enemies: 6, chain: 1, gold: false, kind: 'snare', rescued: 0, ...extra });
const WAVE = (extra = {}) => E('releaseWave', {
  points: [{ x: 500, y: 500, delay: 0 }, { x: 520, y: 500, delay: 0.2 }, { x: 540, y: 500, delay: 0.4 }], radius: 60, damage: 40, heat: 50, big: false, ...extra,
});
const V014_EVENTS = [
  ...['snare', 'ember', 'pull', 'spiral'].map(kind => LOOP({ kind })),
  LOOP({ gold: true, rescued: 4, chain: 8 }),
  E('loopClosed'), // 필드 누락
  E('loopPull', { id: 2, poly, cx: 120, cy: 120, dur: 0.6 }), E('loopPull'),
  E('emberRing', { id: 3, poly, cx: 120, cy: 120, until: 58 }), E('emberRing'),
  E('starBurst', { rays: 6, length: 280, width: 36, sweep: 1 }), E('starBurst', { sweep: 2 }), E('starBurst'),
  E('bossWrapped', { count: 1 }), E('bossWrapped', { count: 2 }), E('bossWrapped'),
  E('graze', { kind: 'moth', gain: 4, heat: 0 }), E('graze', { kind: 'biter', gain: 12, heat: 100 }), E('graze'),
  E('heatReady'),
  WAVE(), WAVE({ big: true, heat: 100 }), WAVE({ points: [] }), E('releaseWave'),
  E('releaseHit', { radius: 60 }), E('releaseHit'),
  E('heatLost', { amount: 40 }), E('heatLost'),
  E('chainEmber', { r: 40 }), E('fireLane', { r: 30, until: 53 }),
  E('goldMove', { kind: 'loop', k: 14, windows: 1 }), E('goldMove', { kind: 'release', k: 30, windows: 2 }), E('goldMove'),
];

// 사건 하나를 낸 뒤 새로 만들어진 노드(발진기·버퍼 소스·게인)
async function played(event, { state = null, prepare } = {}) {
  const { audio, ctx, advance } = await unlocked();
  prepare?.(audio);
  advance(3);
  const osc0 = ctx.oscillators.length;
  const buf0 = ctx.bufferSources.length;
  const gain0 = ctx.gains.length;
  playCue(audio, event, state);
  return { audio, ctx, advance, oscs: ctx.oscillators.slice(osc0), bufs: ctx.bufferSources.slice(buf0), gains: ctx.gains.slice(gain0) };
}
// 한 음(게인)의 최고 음량: 지수 램프 목표값 가운데 가장 큰 값
const peak = gain => Math.max(0, ...gain.gain.events.filter(e => e[0] === 'exp' || e[0] === 'lin').map(e => e[1]));
const voicePeaks = gains => gains.map(peak).filter(value => value > 0.001);

test('v0.14 사건은 모두 예외 없이 소리를 내고(필드 누락 포함), emberRingEnd만 조용하다', async () => {
  const { audio, ctx, advance } = await unlocked();
  for (const event of V014_EVENTS) {
    advance(3);
    const before = ctx.created.sources;
    assert.doesNotThrow(() => playCue(audio, event), `${event.type} 예외`);
    assert.ok(ctx.created.sources > before, `${event.type}(${JSON.stringify(event)}) 소리 없음`);
  }
  advance(3);
  const before = ctx.created.sources;
  playCue(audio, E('emberRingEnd', { id: 3 }));
  assert.equal(ctx.created.sources, before);
  assert.deepEqual(['loopClosed', 'loopPull', 'emberRing', 'starBurst', 'bossWrapped', 'graze', 'heatReady', 'releaseWave', 'releaseHit', 'heatLost', 'chainEmber', 'fireLane', 'goldMove']
    .filter(name => !audio.sounds().includes(name)), []);
});

test('loopClosed: chain 1~8마다 종이 5음 음계로 한 칸씩 오른다', async () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(loopChimeSemi), [0, 2, 4, 7, 9, 12, 14, 16]);
  assert.equal(loopChimeSemi(0), 0); // 범위 밖은 끝 음으로
  assert.equal(loopChimeSemi(99), 16);
  assert.equal(loopChimeSemi(undefined), 0);
  let previous = 0;
  for (let chain = 1; chain <= 8; chain++) {
    const { oscs } = await played(LOOP({ chain }));
    const bell = oscs.find(osc => osc.type === 'triangle');
    assert.ok(near(bell.pitch, noteHz(loopChimeSemi(chain))), `chain ${chain}: ${bell.pitch}Hz`);
    assert.ok(bell.pitch > previous, `chain ${chain}에서 오르지 않음`);
    previous = bell.pitch;
  }
});

test('loopClosed: 금빛은 반짝임 층을 더하고, 종류마다 끝맺음이 다르다', async () => {
  const base = await played(LOOP());
  const gold = await played(LOOP({ gold: true }));
  assert.ok(gold.oscs.length >= base.oscs.length + 4, '금빛 반짝임 4음');
  const top = result => Math.max(...result.oscs.map(osc => osc.pitch));
  assert.ok(top(gold) > top(base) * 1.9, '금빛은 한 옥타브 위 반짝임');

  const ember = await played(LOOP({ kind: 'ember' }));
  assert.ok(ember.bufs.length >= base.bufs.length + 6, '불씨 고리는 불티 꼬리(탁탁 6번 + 따뜻한 숨)');
  assert.ok(Math.max(...ember.bufs.map(source => source.startedAt)) > Math.min(...ember.bufs.map(source => source.startedAt)) + 0.1, '불티가 시간차로 흩어진다');

  const spiral = await played(LOOP({ kind: 'spiral' }));
  assert.ok(spiral.oscs.length >= base.oscs.length + 3, '달팽이 감기는 위로 펼친 3음');

  // 당김 고리: 안쪽 휘감김 바람이 먼저, 종은 그 뒤에 들어온다.
  const pull = await played(LOOP({ kind: 'pull' }));
  const chime = pull.oscs.find(osc => osc.type === 'triangle');
  const snareChime = base.oscs.find(osc => osc.type === 'triangle');
  assert.ok(chime.startedAt - pull.ctx.currentTime >= 0.13 - 1e-9, '당김 고리는 종이 0.13초 늦게');
  assert.ok(near(chime.pitch, snareChime.pitch));
  assert.ok(Math.min(...pull.bufs.map(source => source.startedAt)) < chime.startedAt, '바람이 종보다 먼저');
});

test('loopClosed: 처치가 많을수록 몸통 울림이 커지고, 효과음은 등대 폭발보다 작다', async () => {
  const few = await played(LOOP({ kills: 0 }));
  const many = await played(LOOP({ kills: 40 }));
  const thump = result => peak(result.oscs.find(osc => osc.type === 'sine' && osc.pitch > 100 && osc.pitch < 200).outputs[0]);
  assert.ok(thump(many) > thump(few));
  // 가장 약한 폭발(1단계)의 둥(0.34)보다 어떤 새 소리의 한 음도 작다
  for (const event of V014_EVENTS) {
    const result = await played(event);
    for (const value of voicePeaks(result.gains)) assert.ok(value < 0.3, `${event.type} 한 음 최고 ${value}`);
  }
});

test('loopPull: 약 0.6초 동안 안쪽으로 빨려 드는 바람(높은 대역에서 낮은 대역으로)', async () => {
  const { bufs, oscs, ctx } = await played(E('loopPull', { dur: 0.6, cx: 120, cy: 120 }));
  const wind = bufs[0];
  assert.ok(Math.abs((wind.stoppedAt - wind.startedAt) - 0.63) < 0.02, `길이 ${wind.stoppedAt - wind.startedAt}`);
  const sweep = ctx.filters.find(filter => filter.frequency.events.some(e => e[0] === 'exp' && e[1] === 420));
  assert.ok(sweep.frequency.events.some(e => e[0] === 'exp' && e[1] === 420), '2600Hz → 420Hz 하강');
  assert.ok(oscs.find(osc => osc.pitch === 70).frequency.events.some(e => e[0] === 'exp' && e[1] > 70 * 1.9), '낮은 울림은 오르며 감긴다');
});

test('starBurst: sweep마다 공기 같은 바람이 훑고, 2번째는 완전5도 위', async () => {
  const one = await played(E('starBurst', { sweep: 1 }));
  const two = await played(E('starBurst', { sweep: 2 }));
  assert.ok(one.bufs.length >= 2 && one.oscs.length >= 7);
  const top = result => Math.max(...result.oscs.map(osc => osc.pitch));
  assert.ok(near(top(two) / top(one), 2 ** (7 / 12)), '둘째 훑기는 7반음 위');
  // 같은 sweep이 150ms 안에 겹쳐 오면 한 번만
  const { audio, ctx, advance } = await unlocked();
  advance(3);
  playCue(audio, E('starBurst', { sweep: 1 }));
  const made = ctx.created.sources;
  playCue(audio, E('starBurst', { sweep: 1 }));
  assert.equal(ctx.created.sources, made);
  advance(0.4);
  playCue(audio, E('starBurst', { sweep: 2 }));
  assert.ok(ctx.created.sources > made, '0.4초 뒤 둘째 훑기는 난다');
});

test('emberRing: 조용한 불티이며 가장 작은 새 소리 무리에 든다', async () => {
  const ring = await played(E('emberRing'));
  const loop = await played(LOOP());
  assert.ok(Math.max(...voicePeaks(ring.gains)) < 0.03);
  assert.ok(Math.max(...voicePeaks(ring.gains)) < Math.max(...voicePeaks(loop.gains)));
});

test('bossWrapped: 조이는 소리, count 2면 기절 소리가 이어 붙고 core 기절 사건이 같이 와도 한 번만', async () => {
  const { audio, ctx, advance } = await unlocked();
  advance(3);
  const before = audio.status().played;
  playCue(audio, E('bossWrapped', { count: 1 }));
  assert.equal(audio.status().played - before, 1);
  advance(3);
  const mid = audio.status().played;
  const sources = ctx.created.sources;
  playCue(audio, E('bossWrapped', { count: 2 }));
  assert.equal(audio.status().played - mid, 2, 'bossWrapped + bossStun');
  const withStun = ctx.created.sources - sources;
  // core가 기존 기절 사건도 같은 틱에 보내면 겹쳐 울리지 않는다
  const afterStun = ctx.created.sources;
  playCue(audio, E('bossStun', { broken: true }));
  assert.equal(ctx.created.sources, afterStun, '기절 소리 중복 없음');
  advance(3);
  const solo = ctx.created.sources;
  playCue(audio, E('bossStun', { broken: true }));
  assert.ok(ctx.created.sources > solo, '시간이 지나면 기절 소리는 다시 난다');
  assert.ok(withStun > ctx.created.sources - solo, '감기 + 기절이 기절 하나보다 많다');
});

test('graze: 틱 음높이가 열기 0~100을 따라 약 1.5옥타브 오른다', async () => {
  assert.ok(near(grazeTickSemi(100) - grazeTickSemi(0), 18, 1e-9));
  assert.equal(grazeTickSemi(-20), grazeTickSemi(0));
  assert.equal(grazeTickSemi(500), grazeTickSemi(100));
  assert.equal(grazeTickSemi(undefined), grazeTickSemi(0));
  let previous = 0;
  const pitches = [];
  for (const heat of [0, 10, 25, 40, 66, 85, 100]) {
    const { oscs } = await played(E('graze', { heat, kind: 'moth', gain: 4 }));
    assert.ok(near(oscs[0].pitch, noteHz(grazeTickSemi(heat))), `heat ${heat}: ${oscs[0].pitch}Hz`);
    assert.ok(oscs[0].pitch > previous, `heat ${heat}에서 오르지 않음`);
    previous = oscs[0].pitch;
    pitches.push(oscs[0].pitch);
  }
  assert.ok(near(pitches.at(-1) / pitches[0], 2 ** 1.5), '열기 0 → 100은 1.5옥타브');
});

test('graze: 떼가 몰려도 초당 약 12번으로 줄이고, 줄인 틱은 다음 틱에 합쳐진다', async () => {
  const { audio, ctx, advance } = await unlocked();
  advance(3);
  const start = ctx.oscillators.length;
  // 1초 동안 5ms마다 스침 200번
  for (let i = 0; i < 200; i++) {
    playCue(audio, E('graze', { heat: (i / 2) % 100, gain: 4 }));
    advance(0.005);
  }
  const ticks = ctx.oscillators.slice(start).length / 2; // 틱마다 기음 + 높은 비배음 2개
  assert.ok(ticks >= 8 && ticks <= 13, `1초 동안 ${ticks}틱`);
  assert.ok(audio.status().peakVoices <= 14, `음성 ${audio.status().peakVoices}`);

  // 합치기: 걸러진 틱이 있으면 다음 틱이 살짝 커진다
  const solo = await played(E('graze', { heat: 50 }));
  const fresh = await unlocked();
  fresh.advance(3);
  playCue(fresh.audio, E('graze', { heat: 50 }));
  const o0 = fresh.ctx.oscillators.length;
  for (let i = 0; i < 4; i++) { fresh.advance(0.01); playCue(fresh.audio, E('graze', { heat: 50 })); } // 모두 걸러짐
  assert.equal(fresh.ctx.oscillators.length, o0);
  fresh.advance(0.06);
  const g0 = fresh.ctx.gains.length;
  playCue(fresh.audio, E('graze', { heat: 50 }));
  const merged = Math.max(...voicePeaks(fresh.ctx.gains.slice(g0)));
  assert.ok(merged > Math.max(...voicePeaks(solo.gains)), '합쳐진 틱이 더 크다');
});

test('heatReady: 부드러운 두 음 핑', async () => {
  const { oscs } = await played(E('heatReady'));
  assert.ok(oscs.length >= 2 && Math.max(...oscs.map(osc => osc.pitch)) < noteHz(40));
  const peaks = voicePeaks((await played(E('heatReady'))).gains);
  assert.ok(Math.max(...peaks) < 0.05);
});

test('releaseWave: 북 + 머리→꼬리 바람이 파도 길이를 따르고, 큰 떼기는 더 무겁다', async () => {
  const lengthOf = result => Math.max(...result.bufs.map(source => source.stoppedAt - source.startedAt));
  const short = await played(WAVE({ points: [{ x: 500, y: 500, delay: 0 }, { x: 510, y: 500, delay: 0.12 }] }));
  const long = await played(WAVE({ points: [{ x: 500, y: 500, delay: 0 }, { x: 600, y: 500, delay: 0.8 }] }));
  assert.ok(lengthOf(long) > lengthOf(short) + 0.5, `${lengthOf(short)} → ${lengthOf(long)}`);
  assert.ok(Math.abs(lengthOf(long) - (0.8 + 0.18 + 0.03)) < 0.02);
  const empty = await played(E('releaseWave', { points: [] })); // 줄이 빈 경우도 최소 길이로 난다
  assert.ok(lengthOf(empty) >= 0.25);
  assert.ok(lengthOf(await played(WAVE({ points: [{ x: 0, y: 0, delay: 9 }] }))) <= 1.83, '아주 긴 파도도 1.8초 상한');
  // 북은 낮다
  assert.ok(long.oscs[0].pitch < 150);

  const normal = await played(WAVE());
  const big = await played(WAVE({ big: true }));
  assert.ok(big.oscs.length > normal.oscs.length + 4, '큰 떼기는 겹친 북과 화음');
  assert.ok(big.bufs.length > normal.bufs.length, '큰 떼기는 양쪽에서 모이는 바람');
  assert.ok(Math.max(...voicePeaks(big.gains)) >= Math.max(...voicePeaks(normal.gains)));
  // 열기가 높을수록 북이 세다
  const cold = await played(WAVE({ heat: 25 }));
  const hot = await played(WAVE({ heat: 100 }));
  assert.ok(peak(hot.gains.find(gain => peak(gain) > 0.1)) > peak(cold.gains.find(gain => peak(gain) > 0.1)));
});

test('releaseWave: 파도 방향을 따라 소리가 좌우로 옮겨 간다(피오 위치 기준)', async () => {
  const { audio, ctx, advance } = await unlocked();
  advance(3);
  const before = ctx.panners.length;
  playCue(audio, WAVE({ points: [{ x: 100, y: 500, delay: 0 }, { x: 700, y: 500, delay: 0.5 }] }), { player: { x: 400 } });
  const panner = ctx.panners.slice(before)[0];
  const set = panner.pan.events.find(e => e[0] === 'set')[1];
  const ramp = panner.pan.events.find(e => e[0] === 'lin')[1];
  assert.ok(set < 0 && ramp > 0, `${set} → ${ramp}`);
});

test('releaseHit·chainEmber·fireLane·heatLost: 빠른 사건은 속도 제한으로 겹치지 않는다', async () => {
  const cases = [['releaseHit', 70], ['chainEmber', 70], ['fireLane', 250], ['heatLost', 200]];
  for (const [type, gap] of cases) {
    const maxPerSecond = Math.ceil(1000 / gap) + 1;
    const { audio, ctx, advance } = await unlocked();
    advance(3);
    const before = audio.status().played;
    const sources = [];
    for (let i = 0; i < 100; i++) {
      const s0 = ctx.created.sources;
      playCue(audio, E(type, { x: 400 + i, y: 500, r: 30, amount: 20, radius: 60 }));
      sources.push(ctx.created.sources - s0);
      advance(0.01);
    }
    const sounded = sources.filter(count => count > 0).length;
    assert.ok(sounded >= 1 && sounded <= maxPerSecond, `${type}: 1초 동안 ${sounded}번(상한 ${maxPerSecond}, 간격 ${gap}ms)`);
    assert.equal(audio.status().played - before, 100, '사건은 모두 소리 엔진까지 간다(걸러냄은 엔진 안)');
  }
});

test('goldMove: 기존 금빛 종 음원을 재사용하고, 창이 2번이면 완전5도 위로 한 번 더 친다', async () => {
  const one = await played(E('goldMove', { kind: 'loop', k: 14, windows: 1 }));
  assert.equal(one.audio.status().lastSting, 'gold');
  assert.equal(one.bufs.length, 1);
  const two = await played(E('goldMove', { kind: 'release', k: 30, windows: 2 }));
  assert.equal(two.bufs.length, 2);
  assert.equal(two.bufs[1].playbackRate.value, 1.5);
  assert.ok(two.bufs[1].startedAt > two.bufs[0].startedAt + 0.3);
  // 금빛 종 음원이 없으면(디코딩 실패) 합성 종으로 대신한다
  const synth = createAudio({ AudioContext: FakeContext, fetch: async () => ({ ok: false }), setTimeout: looseTimeout });
  await synth.unlock();
  const ctx = FakeContext.last;
  const o0 = ctx.oscillators.length;
  playCue(synth, E('goldMove', { windows: 1 }));
  assert.ok(ctx.oscillators.length > o0, '합성 종 대체');
});

test('효과음 끄기·일시정지 중에는 v0.14 소리가 나지 않고, 다시 켜면 난다', async () => {
  const { audio, ctx, advance } = await unlocked();
  advance(3);
  audio.setSfx(false);
  const before = ctx.created.sources;
  for (const event of V014_EVENTS) playCue(audio, event);
  assert.equal(ctx.created.sources, before);
  audio.setSfx(true);
  playCue(audio, LOOP());
  assert.ok(ctx.created.sources > before);
  advance(3);
  audio.suspend();
  const held = ctx.created.sources;
  playCue(audio, WAVE({ big: true }));
  assert.equal(ctx.created.sources, held);
});

test('사건이 폭주해도 음성 예산 안에 머물고, 등대 폭발은 자리를 빼앗지 못하지 않는다', async () => {
  const { audio, ctx, advance } = await unlocked();
  advance(3);
  for (let i = 0; i < 400; i++) {
    for (const event of V014_EVENTS) playCue(audio, { ...event, x: 300 + (i % 7) * 60 });
    advance(0.012);
  }
  const status = audio.status();
  assert.ok(status.peakVoices <= 44, `음성 ${status.peakVoices}`);
  assert.ok(status.dropped + status.stolen >= 0);
  // 가득 찬 상황에서도 최고 우선순위 등대 폭발은 소리가 난다
  const before = ctx.created.sources;
  playCue(audio, E('burst', { radius: 200, count: 8, kills: 10, echo: false }));
  assert.ok(ctx.created.sources - before >= 5, '등대 폭발은 새 소리 폭주에도 울린다');
});

test('새 소리는 낮은 우선순위(잦은 소리 0·고리/파도 2)로 등대 폭발(3)보다 낮게 예약한다', async () => {
  // 우선순위 0 예산(14)만 채워도 틱류는 거절되지만 고리·파도 같은 중요한 소리는 계속 난다.
  const { audio, ctx, advance } = await unlocked();
  advance(3);
  for (let i = 0; i < 60; i++) {
    playCue(audio, E('starShards'));
    playCue(audio, E('shot', { from: 'pio' }));
    audio.play('cometBurn', {});
    advance(0.0005);
  }
  const before = ctx.created.sources;
  playCue(audio, LOOP({ chain: 3 }));
  assert.ok(ctx.created.sources - before >= 4);
});
