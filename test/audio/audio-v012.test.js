// v0.12 '금빛 귀환' 소리 검사(가짜 AudioContext).
// 새 사건과 필드 변형이 모두 예외 없이 울리는지, 잦은 사건이 폭주해도 음성 예산 안에 머무는지,
// 금빛 종 음원을 미리 받아 효과음 버스로 울리는지, 장날 북이 구조곡 박자 격자에 맞춰 깔리는지 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAudio } from '../../src/audio/audio.js';
import { playCue } from '../../src/audio/cues.js';
import { FakeContext, NoPannerContext, fakeFetch, fetched, unlocked, ALL_DECODED } from './fake-audio.js';
import { flacToWav } from '../../scripts/flac.mjs';

const GOLD_URL = 'assets/audio/afterlight-gold-sting.flac';
const DRUMS_URL = 'assets/audio/afterlight-market-drums.flac';
const BEAT = 60 / 120; // v0.19: 장날 북은 1탄 과수원 층과 같은 120BPM

// v0.12 엔진 계약서 3절의 사건 전체와 필드 변형.
const V012_EVENTS = [
  { type: 'previewShow', n: 6, K: 3 },
  ...[5, 10, 15, 20, 25].map(step => ({ type: 'previewTick', K: step + 1, step })),
  { type: 'previewTick', K: 7 }, // step 누락
  { type: 'previewGold', n: 6, K: 12 },
  { type: 'previewHide', n: 6, K: 12 },
  ...['gold', 'dazzling'].flatMap(tier => [
    { type: 'goldReturn', n: tier === 'gold' ? 6 : 11, K: tier === 'gold' ? 12 : 31, tier, named: [], kids: false },
    { type: 'goldReturn', n: 9, K: 18, tier, named: ['dodam'], kids: true },
  ]),
  { type: 'goldReturn' }, // 필드 누락
  { type: 'bankResult', count: 9, kills: 18, light: 50, healed: 1, charged: true, record: true, k: 18, tier: 'gold', named: 'dodam', event: 'market' },
  { type: 'cardsOffered', cards: ['evolve:split'], gold: true },
  { type: 'cardsOffered', cards: ['split'], gold: false },
  ...['card', 'gift', 'evolve', 'goldGift', 'wick', 'rest'].map(kind => ({ type: 'cardChosen', id: kind, kind })),
  ...['split', 'tailLantern', 'knot', 'echo', 'bread', 'cannon', 'lullaby', 'wick', 'mystery'].map(id => ({ type: 'evolved', id })),
  { type: 'starShards' }, { type: 'cometBurn' },
  { type: 'netCast', r: 70 }, { type: 'netRejoin' },
  { type: 'vortex', r: 300, dur: 2.5 }, { type: 'vortex', r: 300 }, { type: 'vortex', r: 300, dur: 99 },
  { type: 'scarfSaved' },
  { type: 'cannon', count: 2, twin: true }, { type: 'cannon', count: 1, twin: false },
  { type: 'chorus', count: 2 }, { type: 'chorus', count: 9 },
  ...['market', 'grandkids', 'unknown'].map(id => ({ type: 'eventAnnounce', id, host: id === 'grandkids' ? 'bori' : 'rang' })),
  ...['market', 'grandkids'].map(id => ({ type: 'eventStart', id, r: id === 'market' ? 90 : 0 })),
  ...['market', 'grandkids'].flatMap(id => [true, false].map(success => ({ type: 'eventEnd', id, success }))),
  ...[1, 2, 3, 4, 0, 7].map(index => ({ type: 'kidFound', index })),
  { type: 'kidsAll' }, { type: 'kidHome' }, { type: 'kidHome' },
  { type: 'dawnTeaser' },
  { type: 'tip', text: '사람 6 · 적 12면 금빛!' },
].map(event => ({ t: 140, x: 300, y: 600, ...event }));
const SILENT_OK = new Set(['previewHide', 'bankResult', 'tip']);

const made = (ctx, fn) => {
  const before = ctx.created.sources;
  fn();
  return ctx.created.sources - before;
};

for (const Context of [FakeContext, NoPannerContext]) {
  test(`v0.12 사건과 필드 변형이 모두 예외 없이 울린다(${Context.name})`, async () => {
    const { audio, ctx, advance } = await unlocked({ AudioContext: Context });
    audio.music('rescue');
    const state = { player: { x: 500, y: 700 } };
    for (const event of V012_EVENTS) {
      advance(7); // 쿨다운·음성·예고 접근이 모두 비도록
      const count = made(ctx, () => assert.doesNotThrow(() => playCue(audio, event, state), `${event.type} 예외`));
      if (!SILENT_OK.has(event.type)) assert.ok(count > 0, `${event.type}(${JSON.stringify(event)}) 소리 없음`);
      assert.doesNotThrow(() => playCue(audio, event), `${event.type} 예외(state 없음)`);
    }
    if (Context === FakeContext) assert.ok(ctx.panners.length > 0, '좌우 팬을 써야 함');
    assert.ok(audio.status().voices <= 44);
  });
}

test('잠금 해제 전에도 v0.12 사건이 조용히 지나간다', () => {
  const locked = createAudio({ AudioContext: FakeContext, fetch: fakeFetch });
  assert.doesNotThrow(() => { for (const event of V012_EVENTS) playCue(locked, event, { player: { x: 1 } }); });
  assert.equal(locked.status().festival, null);
});

test('금빛 종 음원을 미리 받아 디코딩하고, goldReturn에서 효과음 버스로 울린다(눈부신 귀환은 완전5도 위로 한 번 더)', async () => {
  const { audio, ctx, advance } = await unlocked();
  assert.ok(fetched.includes(GOLD_URL), '금빛 종을 미리 받아야 함');
  assert.ok(fetched.includes(DRUMS_URL), '장날 북 루프도 미리 받아야 함');
  assert.deepEqual(audio.status().decoded.sort(), ALL_DECODED);
  const stings = () => ctx.bufferSources.filter(source => source.buffer?.url === GOLD_URL);
  playCue(audio, { type: 'goldReturn', n: 7, K: 14, tier: 'gold' });
  assert.equal(stings().length, 1);
  assert.equal(stings()[0].playbackRate.value, 1);
  assert.ok(stings()[0].startedAt - ctx.currentTime < 0.05, '종은 섬광과 거의 동시에');
  assert.equal(audio.status().lastSting, 'gold');
  advance(3);
  playCue(audio, { type: 'goldReturn', n: 12, K: 30, tier: 'dazzling' });
  assert.equal(stings().length, 3);
  const [, first, second] = stings();
  assert.equal(second.playbackRate.value, 1.5, '둘째 종은 완전5도 위');
  assert.ok(second.startedAt - first.startedAt > 0.3, '둘째 종은 조금 뒤에');
  // 음악을 꺼도 금빛 종은 울리고(게임 반응), 효과음을 끄면 울리지 않는다.
  advance(3);
  audio.setMusic(false);
  playCue(audio, { type: 'goldReturn', n: 6, K: 12, tier: 'gold' });
  assert.equal(stings().length, 4);
  advance(3);
  audio.setSfx(false);
  assert.equal(made(ctx, () => playCue(audio, { type: 'goldReturn', n: 6, K: 12, tier: 'gold' })), 0);
});

test('금빛 종 음원이 없으면(받기 실패) 같은 종을 즉석 합성하고, 음악은 버퍼로 계속 나온다', async () => {
  const failGold = async url => (/gold/.test(url) ? { ok: false, status: 404 } : fakeFetch(url));
  const { audio, ctx } = await unlocked({ fetch: failGold });
  assert.ok(!audio.status().decoded.includes('gold'));
  assert.equal(audio.status().fallback, false, '징글 하나가 없어도 음악은 버퍼 재생');
  const before = ctx.oscillators.length;
  playCue(audio, { type: 'goldReturn', n: 11, K: 26, tier: 'dazzling' });
  assert.ok(ctx.oscillators.length - before >= 16, '종 두 번을 합성');
  assert.equal(ctx.bufferSources.filter(source => /gold/.test(source.buffer?.url || '')).length, 0);
});

test('금빛 종 바로 뒤 폭발은 반짝임을 비워 종과 겹치고, 폭발의 짧은 낮춤이 종의 낮춤을 줄이지 않는다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.music('rescue');
  const plain = made(ctx, () => playCue(audio, { type: 'burst', count: 10, kills: 0, echo: false }));
  advance(5);
  playCue(audio, { type: 'goldReturn', n: 10, K: 14, tier: 'gold' });
  advance(0.15); // 폭발이 0.15초 뒤에 와도
  const layered = made(ctx, () => playCue(audio, { type: 'burst', count: 10, kills: 0, echo: false }));
  assert.ok(layered <= plain - 9, `폭발 음성 ${plain} → ${layered}`);
  const duck = audio.status().duck;
  assert.ok(duck.depth >= 0.75, `깊이 ${duck.depth}`);
  assert.ok(duck.left >= 2.0, `남은 낮춤 ${duck.left}초(종 2.2초를 지켜야 함)`);
  // 종이 지나간 뒤의 폭발은 평소대로
  advance(5);
  assert.equal(made(ctx, () => playCue(audio, { type: 'burst', count: 10, kills: 0, echo: false })), plain);
});

test('음악 낮춤: 금빛 귀환은 3단계 폭발보다 길고, 감정의 정점(보스 격파·새벽)보다는 얕고 짧다', async () => {
  const { audio, advance } = await unlocked();
  const duckOf = event => { advance(6); playCue(audio, event); return audio.status().duck; };
  const tier3 = duckOf({ type: 'burst', count: 10, kills: 5, echo: false });
  const gold = duckOf({ type: 'goldReturn', n: 6, K: 12, tier: 'gold' });
  const dazzling = duckOf({ type: 'goldReturn', n: 11, K: 26, tier: 'dazzling' });
  const boss = duckOf({ type: 'bossDefeated' });
  const dawn = duckOf({ type: 'dawn' });
  assert.ok(gold.left > tier3.left && dazzling.left > gold.left, '금빛이 3단계 폭발보다 길게');
  assert.ok(gold.depth <= dazzling.depth && dazzling.depth < boss.depth && boss.depth < dawn.depth, '깊이 순서');
  assert.ok(dazzling.left <= boss.left && boss.left < dawn.left, '길이 순서');
});

test('예고 틱: 5·10·15·20·25마다 반음씩 오르고, 한 접근에 최대 5번, 지난 단계는 다시 울리지 않는다', async () => {
  const { audio, ctx, advance } = await unlocked();
  const tick = step => {
    const before = ctx.oscillators.length;
    playCue(audio, { type: 'previewTick', K: step + 1, step });
    return ctx.oscillators[before]?.pitch ?? null;
  };
  playCue(audio, { type: 'previewShow', n: 6, K: 0 });
  const pitches = [5, 10, 15, 20, 25].map(step => { advance(0.3); return tick(step); });
  for (let i = 1; i < 5; i++) assert.ok(Math.abs(pitches[i] / pitches[i - 1] - 2 ** (1 / 12)) < 1e-9, `반음 상승 ${pitches}`);
  for (const step of [10, 15, 25, 25, 5]) { advance(0.2); assert.equal(tick(step), null, `같은 접근의 ${step}은 조용히`); }
  assert.equal(audio.status().preview.ticks, 5);
  // 원이 가장자리에서 깜빡여도(1.2초 안) 같은 접근
  playCue(audio, { type: 'previewHide' });
  advance(0.5);
  playCue(audio, { type: 'previewShow' });
  assert.equal(tick(5), null);
  // 1.2초 넘게 꺼졌다 다시 켜지면 새 접근
  playCue(audio, { type: 'previewHide' });
  advance(1.5);
  playCue(audio, { type: 'previewShow' });
  assert.ok(tick(5) !== null);
  // 한 프레임에 두 단계를 넘으면 70ms 간격으로 나눠 울린다
  const before = ctx.oscillators.length;
  playCue(audio, { type: 'previewTick', K: 16, step: 10 });
  playCue(audio, { type: 'previewTick', K: 16, step: 15 });
  const starts = ctx.oscillators.slice(before).map(osc => osc.startedAt);
  assert.ok(Math.max(...starts) - Math.min(...starts) >= 0.069, `간격 ${starts}`);
  // 맡기면 접근이 끝나 다음 접근에서 다시 울린다
  playCue(audio, { type: 'bankStart', count: 6, charged: true });
  assert.ok(tick(5) !== null);
});

test('금빛 약속 "팅"은 한 접근에 한 번, 깜빡임으로 새 접근이 되어도 2.5초 안에는 되풀이하지 않는다', async () => {
  const { audio, ctx, advance } = await unlocked();
  const ting = () => made(ctx, () => playCue(audio, { type: 'previewGold', n: 6, K: 12 }));
  playCue(audio, { type: 'previewShow' });
  assert.ok(ting() > 0);
  advance(3);
  assert.equal(ting(), 0, '같은 접근에서는 한 번');
  playCue(audio, { type: 'bankStart', count: 6, charged: true });
  advance(3);
  playCue(audio, { type: 'previewShow' });
  assert.ok(ting() > 0, '새 접근에서는 다시');
  playCue(audio, { type: 'previewHide' });
  advance(1.3);
  playCue(audio, { type: 'previewShow' });
  assert.equal(ting(), 0, '2.5초 쿨다운');
});

test('잦은 v0.12 사건(예고 틱·별 파편·혜성 지글)이 폭주해도 음성 예산 안에 머물고, 큰 순간은 자리를 얻는다', async () => {
  const { audio, ctx, advance } = await unlocked();
  const spam = ['previewTick', 'starShards', 'cometBurn', 'netRejoin', 'kidHome', 'cannon', 'previewShow', 'previewHide', 'previewGold'];
  for (let i = 0; i < 5000; i++) playCue(audio, { type: spam[i % spam.length], step: 5 * (1 + (i % 5)), K: i % 30, twin: i % 2 === 0 });
  assert.ok(audio.status().voices <= 44, `시간 정지 폭주 음성 ${audio.status().voices}`);
  // 60fps로 20초 동안 매 프레임 세 사건씩
  let maxVoices = 0;
  const counts = { previewTick: 0, starShards: 0, cometBurn: 0 };
  for (let frame = 0; frame < 1200; frame++) {
    advance(1 / 60);
    for (const type of Object.keys(counts)) counts[type] += made(ctx, () => playCue(audio, { type, step: 5 * (1 + (frame % 5)), K: frame % 30 }));
    maxVoices = Math.max(maxVoices, audio.status().voices);
  }
  assert.ok(maxVoices <= 44 && audio.status().peakVoices <= 44, `최대 음성 ${maxVoices}`);
  assert.ok(counts.starShards <= (20 / 0.38 + 1) * 2, `별 파편 ${counts.starShards}`);
  assert.ok(counts.cometBurn <= (20 / 0.17 + 1) * 4, `혜성 지글 ${counts.cometBurn}`);
  assert.ok(counts.previewTick <= 5 * 2, `예고 틱 ${counts.previewTick}(한 접근 최대 5번)`);
  // 폭주 중에도 금빛 귀환과 큰 폭발은 자리를 얻는다
  const big = made(ctx, () => {
    playCue(audio, { type: 'goldReturn', n: 10, K: 20, tier: 'gold' });
    playCue(audio, { type: 'burst', count: 10, kills: 12, echo: false });
  });
  assert.ok(big >= 15, `큰 순간 음성 ${big}`);
  assert.ok(audio.status().voices <= 44);
});

test('장날 북 겹침: 과수원 층(120BPM)의 박자·4마디 격자에 맞춰 시작하고, 리듬 층을 물리며, 사건 끝·곡 전환·장면 전환에서 걷힌다', async () => {
  const { audio, ctx, advance } = await unlocked();
  advance(1.234);
  audio.setNight('orchard');
  audio.music('rescue');
  assert.equal(audio.status().track, 'stage', '과수원 밤은 과수원 층');
  const origin = ctx.currentTime; // inDelay 0이면 곡 시작 = 지금
  advance(7.77);
  const before = ctx.oscillators.length;
  playCue(audio, { type: 'eventStart', id: 'market', x: 200, y: 300, r: 90 });
  const fest = audio.status().festival;
  assert.ok(fest, '장날 북이 깔려야 함');
  const beats = (fest.at - origin) / BEAT;
  assert.ok(Math.abs(beats - Math.round(beats)) < 1e-6, `박 위에서 시작해야 함(${beats}박)`);
  const lead = fest.at - ctx.currentTime;
  assert.ok(lead >= 0.5 - 1e-9 && lead <= 0.5 + BEAT + 1e-9, `시작까지 ${lead}초`);
  const phrase = BEAT * 16;
  assert.ok(Math.abs(fest.offset - ((fest.at - origin) % phrase)) < 1e-6, '곡의 4마디 위치에 맞춘 오프셋');
  const loop = ctx.bufferSources.at(-1);
  assert.equal(loop.buffer.url, DRUMS_URL);
  assert.equal(loop.loop, true);
  assert.ok(Math.abs(loop.buffer.duration - phrase) < 1e-6, `루프 길이 ${loop.buffer.duration} = 16박`);
  assert.equal(loop.startedAt, fest.at);
  assert.equal(loop.offset, fest.offset);
  // 시작 꾸밈의 '둥!'(낮은 북)도 같은 박에 떨어진다
  const accent = ctx.oscillators.slice(before).find(osc => osc.pitch > 140 && osc.pitch < 160);
  assert.ok(accent && Math.abs(accent.startedAt - fest.at) < 1e-9, '꾸밈의 둥이 북 겹침 첫 박과 같음');
  // 북 두 벌이 엉키지 않게 리듬 층을 물린다(1단계 리듬 1 → 0.55)
  advance(2);
  assert.ok(Math.abs(audio.status().stage.mix.rhythm - 0.55) < 1e-6, `리듬 층 ${audio.status().stage.mix.rhythm}`);
  // 끝나면 한 박쯤에 걸쳐 걷히고 리듬 층이 돌아온다
  advance(28);
  playCue(audio, { type: 'eventEnd', id: 'market', success: true });
  assert.equal(audio.status().festival, null);
  assert.ok(loop.stoppedAt !== null && loop.stoppedAt <= ctx.currentTime + 1.1);
  advance(3);
  assert.equal(audio.status().stage.mix.rhythm, 1);
  // 손주들 사건은 북을 깔지 않는다
  playCue(audio, { type: 'eventStart', id: 'grandkids' });
  assert.equal(audio.status().festival, null);
  // 중간 보스 곡으로 바뀌면 잠깐 걷혔다가, 과수원 층이 돌아오면 다시 깔린다(사건이 아직 진행 중이면)
  advance(3);
  playCue(audio, { type: 'eventStart', id: 'market' });
  assert.ok(audio.status().festival);
  playCue(audio, { type: 'midbossSpawn', x: 300, y: 300 });
  assert.equal(audio.status().track, 'midboss');
  assert.equal(audio.status().festival, null, '중간 보스 곡(144BPM) 위에는 깔지 않는다');
  advance(10);
  playCue(audio, { type: 'midbossKilled', x: 300, y: 300 });
  assert.equal(audio.status().track, 'stage');
  assert.ok(audio.status().festival, '층이 돌아오면 다시 깐다');
  // 보스곡으로 바뀌면 걷힌다
  playCue(audio, { type: 'bossWarning' });
  assert.equal(audio.status().festival, null);
  // 장면 전환(main의 music 호출: 판 다시 시작·결과·제목)에서도 걷힌다. 같은 곡으로 다시 시작해도.
  audio.music('rescue');
  advance(3);
  playCue(audio, { type: 'eventStart', id: 'market' });
  assert.ok(audio.status().festival);
  audio.music('rescue');
  assert.equal(audio.status().festival, null, '판 다시 시작');
  // 옛 구조곡(112BPM, 밤을 모를 때·나루)에는 박자가 달라 깔지 않는다
  audio.setNight(null);
  advance(2);
  assert.equal(audio.status().track, 'rescue');
  playCue(audio, { type: 'eventStart', id: 'market' });
  assert.equal(audio.status().festival, null);
});

test('장날 북 겹침: 음악이 꺼진 채 시작했다가 켜면 새 곡의 박자에 맞춰 깔리고, 미디어 요소 대체 재생에서는 깔지 않는다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setMusic(false);
  audio.setNight('orchard');
  audio.music('rescue');
  playCue(audio, { type: 'eventStart', id: 'market' });
  assert.equal(audio.status().festival, null, '곡이 없으면 박자를 모름');
  advance(2.5);
  audio.setMusic(true);
  const origin = ctx.currentTime;
  const fest = audio.status().festival;
  assert.ok(fest, '음악을 켜면 깔린다');
  const beats = (fest.at - origin) / BEAT;
  assert.ok(Math.abs(beats - Math.round(beats)) < 1e-6);
  // 미디어 요소(file://) 대체 재생
  class FakeElement {
    constructor(src) { this.src = src; this.loop = false; this.volume = 1; this.currentTime = 0; }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
  }
  const noTracks = async url => (/theme/.test(url) ? { ok: false, status: 404 } : fakeFetch(url));
  const element = await unlocked({ fetch: noTracks, Audio: FakeElement });
  element.audio.setNight('orchard');
  element.audio.music('rescue');
  assert.equal(element.audio.status().fallback, true);
  assert.equal(element.audio.status().track, 'rescue', '대체 재생은 옛 구조곡 한 곡');
  playCue(element.audio, { type: 'eventStart', id: 'market' });
  assert.equal(element.audio.status().festival, null);
});

test('장날 북 음원을 못 받으면 북 겹침 없이 조용히 지나간다(선택 겹침)', async () => {
  const noDrums = async url => (/drums/.test(url) ? { ok: false, status: 404 } : fakeFetch(url));
  const { audio, advance } = await unlocked({ fetch: noDrums });
  assert.equal(audio.status().fallback, false);
  audio.music('rescue');
  advance(2);
  assert.doesNotThrow(() => playCue(audio, { type: 'eventStart', id: 'market' }));
  assert.equal(audio.status().festival, null);
  assert.doesNotThrow(() => playCue(audio, { type: 'eventEnd', id: 'market', success: false }));
});

test('잔칫상 목도리가 막은 피격은 아픔 음 대신 안도 화음이 들린다(사건 순서와 무관)', async () => {
  const { audio, ctx, advance } = await unlocked();
  playCue(audio, { type: 'scarfSaved' });
  assert.equal(made(ctx, () => playCue(audio, { type: 'playerHit', hearts: 1, cause: 'moth' })), 2, '목도리 뒤 피격은 쿵·잡음만');
  advance(3);
  let before = ctx.oscillators.length;
  playCue(audio, { type: 'playerHit', hearts: 1, cause: 'moth' });
  const hurt = ctx.oscillators.slice(before);
  playCue(audio, { type: 'scarfSaved' });
  const heartbeat = hurt.filter(osc => osc.pitch === 70);
  assert.equal(heartbeat.length, 2);
  for (const osc of heartbeat) assert.ok(osc.stoppedAt <= ctx.currentTime + 0.05, '같은 순간의 심장 박동은 걷어 낸다');
  // 평소 피격(하트 1)은 심장 박동이 그대로 남는다
  advance(3);
  before = ctx.oscillators.length;
  playCue(audio, { type: 'playerHit', hearts: 1, cause: 'moth' });
  const normal = ctx.oscillators.slice(before).filter(osc => osc.pitch === 70);
  assert.equal(normal.length, 2);
  assert.ok(normal.every(osc => osc.stoppedAt > ctx.currentTime + 0.3));
});

test('손주 찾기 차임은 찾은 순서(1~4)마다 올라가고, 사건 예고 북은 장날 쪽에서 먼저 부른다', async () => {
  const { audio, ctx, advance } = await unlocked();
  const pitches = [1, 2, 3, 4].map(index => {
    advance(1);
    const before = ctx.oscillators.length;
    playCue(audio, { type: 'kidFound', index, x: 1, y: 1 });
    return ctx.oscillators[before + 2].pitch; // 꾸밈음(기음·틱) 다음의 본음
  });
  for (let i = 1; i < 4; i++) assert.ok(pitches[i] > pitches[i - 1], `손주 차임 ${pitches}`);
  advance(3);
  let first = ctx.panners.length;
  playCue(audio, { type: 'eventAnnounce', id: 'market', host: 'rang', x: 900, y: 300 }, { player: { x: 300, y: 700 } });
  assert.ok(ctx.panners[first].pan.events[0][1] > 0.5, '장날이 오른쪽이면 오른쪽에서 부른다');
  advance(3);
  first = ctx.panners.length;
  playCue(audio, { type: 'eventAnnounce', id: 'market', host: 'rang', x: 100, y: 300 }, { player: { x: 600, y: 700 } });
  assert.ok(ctx.panners[first].pan.events[0][1] < -0.5, '왼쪽이면 왼쪽에서');
  advance(3);
  first = ctx.panners.length;
  playCue(audio, { type: 'eventAnnounce', id: 'market', host: 'rang', x: 100, y: 300 });
  assert.ok(ctx.panners[first].pan.events[0][1] < 0 && ctx.panners.length - first >= 6, '위치를 모르면 왼쪽이 부르고 오른쪽이 받는다');
});

test('금빛 종 음원: 1.5초 16비트 PCM, 400KB 이하, 클리핑 없음, 0에서 시작해 0으로 끝난다', () => {
  const file = readFileSync(new URL(`../../${GOLD_URL}`, import.meta.url));
  assert.ok(file.length <= 400 * 1024, `${file.length} bytes`);
  const data = flacToWav(file);
  assert.equal(data.toString('ascii', 0, 4), 'RIFF');
  assert.equal(data.toString('ascii', 8, 16), 'WAVEfmt ');
  assert.equal(data.readUInt16LE(20), 1, 'PCM');
  assert.equal(data.readUInt16LE(34), 16);
  const channels = data.readUInt16LE(22);
  const rate = data.readUInt32LE(24);
  assert.equal(data.toString('ascii', 36, 40), 'data');
  const frames = data.readUInt32LE(40) / (channels * 2);
  assert.ok(Math.abs(frames / rate - 1.5) < 0.01, `${frames / rate}초`);
  let peak = 0;
  for (let i = 44; i < data.length; i += 2) peak = Math.max(peak, Math.abs(data.readInt16LE(i)) / 32768);
  assert.ok(peak > 0.5 && peak < 0.9, `최고점 ${peak}`);
  for (const offset of [44, data.length - channels * 2]) {
    for (let c = 0; c < channels; c++) assert.ok(Math.abs(data.readInt16LE(offset + c * 2)) < 64, '딸깍 없이 0 근처에서 시작·끝');
  }
});

test('장날 북 음원: 120BPM 정확히 16박(22050Hz 176400샘플 = 8초), 400KB 이하, 클리핑 없음', () => {
  const file = readFileSync(new URL(`../../${DRUMS_URL}`, import.meta.url));
  assert.ok(file.length <= 400 * 1024, `${file.length} bytes`);
  const data = flacToWav(file);
  assert.equal(data.toString('ascii', 0, 4), 'RIFF');
  assert.equal(data.readUInt16LE(20), 1, 'PCM');
  assert.equal(data.readUInt16LE(34), 16);
  const channels = data.readUInt16LE(22);
  const rate = data.readUInt32LE(24);
  const frames = data.readUInt32LE(40) / (channels * 2);
  assert.equal(frames, Math.round((60 / 120) * 16 * rate), '루프 길이가 정확히 16박이어야 박자 격자에서 어긋나지 않는다');
  let peak = 0;
  for (let i = 44; i < data.length; i += 2) peak = Math.max(peak, Math.abs(data.readInt16LE(i)) / 32768);
  assert.ok(peak > 0.5 && peak < 0.9, `최고점 ${peak}`);
});
