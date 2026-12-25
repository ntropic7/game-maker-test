// v0.20 「한 판 더와 두 번째 밤」 소리 검사(가짜 AudioContext + 실제 음원).
// 2탄 안개 나루 층(ferryStage: 같은 긴장도 규칙, 안개는 층 안에 담고 함께 쓰는 곡에만 안개), 밤별 층 세트의 지연 디코딩·놓기,
// 깊은 밤 어둡게(셸프·음량·긴장 바닥, 밤 음악에만), 랭크 도장·도전 과제·구조 목표·새벽 미룸 소리, 새 음원(길이·크기 예산·음량)을 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createAudio, AUDIO_STAGE, AUDIO_FERRY, AUDIO_DEEP, AUDIO_RANK, AUDIO_FOG_MIX } from '../../src/audio/audio.js';
import { playCue, musicIntensity } from '../../src/audio/cues.js';
import { startNight, stepNight, drainEvents, chooseCard, hudSnapshot, STEP } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { FakeContext, NoPannerContext, fakeFetch, fetched, unlocked, paramValueAt } from './fake-audio.js';
import { flacToWav } from '../../scripts/flac.mjs';

const asset = name => new URL(`../../assets/audio/${name}`, import.meta.url);
const FERRY = { night: { id: 'ferry', boss: 'heron' }, player: { x: 560, y: 1000 } };
const ORCHARD = { night: { id: 'orchard', boss: 'beetle' }, player: { x: 500, y: 800 } };
const STINGS = {
  rankS: ['afterlight-rank-s.flac', 2.8], rankA: ['afterlight-rank-a.flac', 2.0], rankB: ['afterlight-rank-b.flac', 1.6],
  rankC: ['afterlight-rank-c.flac', 1.4], rankD: ['afterlight-rank-d.flac', 1.8],
  mission: ['afterlight-mission-sting.flac', 1.8], achievement: ['afterlight-achievement-sting.flac', 1.4],
};
const NEW_FILES = [...AUDIO_FERRY.stems.map(stem => `afterlight-ferry-${stem}.flac`), ...Object.values(STINGS).map(([file]) => file)];
const made = (ctx, fn) => {
  const before = ctx.created.sources;
  fn();
  return ctx.created.sources - before;
};
const stemSources = (ctx, pattern, from = 0) => ctx.bufferSources.slice(from).filter(source => pattern.test(source.buffer?.url || ''));
const stingSources = (ctx, file) => ctx.bufferSources.filter(source => source.buffer?.url === `assets/audio/${file}`);
const decodedStems = audio => audio.status().decoded.filter(name => /^(stage|ferry)/.test(name)).sort();
const deepNodes = ctx => ({
  low: ctx.filters.find(filter => filter.type === 'lowshelf' && filter.frequency.value === AUDIO_DEEP.lowFreq),
  high: ctx.filters.find(filter => filter.type === 'highshelf'),
});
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

const V020_EVENTS = [
  { type: 'missionDone', goal: 50, rescued: 52 }, { type: 'missionDone' },
  { type: 'dawnBlocked', need: 4, goal: 50 }, { type: 'dawnBlocked' },
  ...['S', 'A', 'B', 'C', 'D', 's', 'Z', undefined].map(grade => ({ type: 'rankReveal', grade })),
  { type: 'rankReveal', grade: 'A', delay: 0.4 },
  { type: 'achievementUnlocked', count: 1 }, { type: 'achievementUnlocked', count: 3 }, { type: 'achievementUnlocked' },
].map(event => ({ t: 240, x: 560, y: 880, ...event }));

for (const Context of [FakeContext, NoPannerContext]) {
  test(`v0.20 새 사건(구조 목표·새벽 미룸·랭크 도장·도전 과제)이 예외 없이 울린다(${Context.name})`, async () => {
    const { audio, ctx, advance } = await unlocked({ AudioContext: Context });
    audio.setNight('orchard');
    audio.music('rescue');
    for (const event of V020_EVENTS) {
      advance(8);
      const count = made(ctx, () => assert.doesNotThrow(() => playCue(audio, event, ORCHARD), `${event.type} 예외`));
      assert.ok(count > 0, `${event.type}(${JSON.stringify(event)}) 소리 없음`);
      advance(8);
      assert.doesNotThrow(() => playCue(audio, event), `${event.type} 예외(state 없음)`);
    }
    assert.ok(audio.status().voices <= 44);
  });
}

test('잠금 해제 전에도 v0.20 호출(나루·깊은 밤·랭크·도전 과제)이 조용히 지나가고, 첫 터치에서 나루 층을 디코딩한다', async () => {
  const locked = createAudio({ AudioContext: FakeContext, fetch: fakeFetch });
  assert.doesNotThrow(() => {
    locked.setNight('ferry', { deep: true });
    locked.music('rescue');
    locked.rankStamp('S');
    locked.achievement(2);
    for (const event of V020_EVENTS) playCue(locked, event, FERRY);
    locked.setIntensity(2, { deep: true });
  });
  assert.equal(locked.status().state, 'locked');
  await locked.unlock();
  assert.equal(locked.status().track, 'ferryStage');
  assert.deepEqual(decodedStems(locked), ['ferryBase', 'ferryMelody', 'ferryRhythm', 'ferryTension'], '그 밤의 층만');
  assert.equal(locked.status().stage.deep, true);
  assert.equal(locked.status().stage.deepOn, true);
});

test('나루 밤은 나루 층 4개를 같은 시각에 함께 시작하고(같은 길이 루프), 안개는 다시 걸지 않으며 물소리가 흐른다', async () => {
  const { audio, ctx, advance } = await unlocked();
  await audio.setNight('ferry');
  const before = ctx.bufferSources.length;
  audio.music('rescue');
  assert.equal(audio.status().track, 'ferryStage');
  assert.equal(audio.status().stage.set, 'ferry');
  const stems = stemSources(ctx, /ferry-/, before);
  assert.equal(stems.length, 4);
  assert.deepEqual(stems.map(source => source.buffer.url.match(/ferry-(\w+)/)[1]), [...AUDIO_FERRY.stems]);
  assert.ok(stems.every(source => source.loop && source.startedAt === stems[0].startedAt && source.offset === 0));
  assert.ok(stems.every(source => source.buffer.length === stems[0].buffer.length));
  assert.ok(Math.abs(stems[0].buffer.duration - (60 / AUDIO_FERRY.bpm) * AUDIO_FERRY.beats) < 1e-9, '12/8 점4분 80BPM 40박 = 30초');
  assert.deepEqual(stems.map(source => Boolean(source.outputs[0].frequency)), [false, true, false, true], '리듬·긴장 층만 저역통과');
  assert.equal(audio.status().night.fog, 'off', '나루 층은 안개를 층 안에 담았다(두 번 거르지 않는다)');
  assert.equal(ctx.convolvers.length, 0, '안개 경로를 만들지 않는다');
  advance(1.6);
  assert.ok(Math.abs(audio.status().night.water - 0.22) < 1e-9, '강물 소리는 흐른다');
  // 같은 긴장도 표(나루 표): 고요 → 물결 → 우두머리, 내릴 때는 기다렸다가
  audio.setIntensity(0);
  advance(0.45);
  assert.equal(audio.status().stage.cut.rhythm, AUDIO_FERRY.levels[0].rhythmCut);
  for (const stem of AUDIO_FERRY.stems) assert.ok(Math.abs(audio.status().stage.mix[stem] - (AUDIO_FERRY.levels[0][stem] || 0)) < 1e-6, stem);
  audio.setIntensity(2);
  advance(AUDIO_FERRY.rise + 0.02);
  assert.equal(audio.status().stage.cut.tension, AUDIO_FERRY.levels[2].tensionCut);
  assert.ok(Math.abs(audio.status().stage.mix.tension - AUDIO_FERRY.levels[2].tension) < 1e-6);
  audio.setIntensity(1);
  advance(AUDIO_FERRY.hold - 0.5);
  audio.setIntensity(1);
  assert.equal(audio.status().stage.level, 2, '기다리는 중');
  advance(0.6);
  audio.setIntensity(1);
  advance(AUDIO_FERRY.fall + 0.02);
  assert.equal(audio.status().stage.mix.tension, 0);
  for (const source of stems) {
    const node = source.outputs[0].frequency ? source.outputs[0].outputs[0] : source.outputs[0];
    assertContinuous(node.gain, '나루 층 음량');
  }
});

test('밤별 층 세트: 지금 밤의 층만 디코딩하고, 밤이 바뀌면 다른 밤의 디코딩 버퍼를 놓되 원본은 남겨 다시 받지 않는다', async () => {
  const { audio } = await unlocked();
  assert.deepEqual(decodedStems(audio), ['stageBase', 'stageMelody', 'stageRhythm', 'stageTension'], '밤을 모르면 과수원 층');
  const ferryFetches = () => fetched.filter(url => /ferry-base/.test(url)).length;
  const fetchedBefore = ferryFetches();
  const ready = audio.setNight('ferry');
  assert.ok(ready && typeof ready.then === 'function', 'setNight는 디코딩 약속을 돌려준다');
  await ready;
  assert.deepEqual(decodedStems(audio), ['ferryBase', 'ferryMelody', 'ferryRhythm', 'ferryTension'], '과수원 층을 놓는다');
  await audio.setNight('orchard');
  assert.deepEqual(decodedStems(audio), ['stageBase', 'stageMelody', 'stageRhythm', 'stageTension']);
  await audio.setNight('ferry');
  assert.equal(ferryFetches(), fetchedBefore, '원본 바이트를 남겨 다시 받지 않는다');
  // 밤이 빨리 두 번 바뀌어도 지금 밤의 층은 놓지 않는다
  const first = audio.setNight('orchard');
  const second = audio.setNight('ferry');
  await Promise.all([first, second]);
  assert.deepEqual(decodedStems(audio), ['ferryBase', 'ferryMelody', 'ferryRhythm', 'ferryTension']);
  // 디코딩이 끝나기 전에 판이 시작돼도 층이 준비되면 그때 바뀐다
  audio.setNight('orchard');
  audio.music('rescue');
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(audio.status().track, 'stage');
});

test('나루의 중간 보스·보스: 함께 쓰는 곡에만 안개가 걸리고, 보스가 오면 안개가 짙어졌다가 보스곡이 피어나며, 새벽에는 걷힌다', async () => {
  const { audio, ctx, advance } = await unlocked();
  await audio.setNight('ferry');
  audio.music('rescue');
  audio.setIntensity(1);
  advance(3);
  playCue(audio, { type: 'midbossSpawn', x: 1, y: 1 }, FERRY);
  assert.equal(audio.status().track, 'midboss');
  assert.equal(audio.status().night.fog, 'midboss');
  advance(1.6);
  const midMix = audio.status().night.mix;
  assert.deepEqual([midMix.cutoff, midMix.wet, midMix.dry], [AUDIO_FOG_MIX.midboss.cutoff, AUDIO_FOG_MIX.midboss.wet, 0]);
  advance(10);
  playCue(audio, { type: 'midbossKilled', x: 1, y: 1 }, FERRY);
  audio.setIntensity(1);
  assert.equal(audio.status().track, 'ferryStage');
  assert.equal(audio.status().night.fog, 'off');
  advance(3);
  // 보스: 나루 층(원음)에서 → 안개가 짙어졌다가(1kHz) 보스곡이 3kHz로 피어난다. 원음은 0.7초에 걸쳐 빠진다.
  const low = ctx.filters.find(filter => filter.type === 'lowpass' && filter.Q.value === -3 && filter.outputs.some(node => node.type === 'lowshelf'));
  const musicBus = ctx.gains.find(gain => gain.outputs.includes(low));
  const dry = musicBus.outputs.find(node => node.gain && node.outputs.includes(ctx.filters[0]));
  const at = ctx.currentTime;
  playCue(audio, { type: 'bossWarning', boss: 'heron' }, FERRY);
  assert.equal(audio.status().track, 'battle');
  assert.equal(audio.status().night.fog, 'battle');
  assert.ok(Math.abs(paramValueAt(low.frequency, at + 0.9) - 1000) < 1e-6, '안개가 짙어진다');
  assert.ok(Math.abs(paramValueAt(low.frequency, at + 3.0) - AUDIO_FOG_MIX.battle.cutoff) < 1e-6, '보스곡이 피어난다');
  assert.ok(paramValueAt(dry.gain, at + 0.75) < 1e-9, '원음 경로는 0.7초에 걸쳐 빠진다');
  assertContinuous(dry.gain, '원음');
  assertContinuous(low.frequency, '안개 차단');
  advance(5);
  playCue(audio, { type: 'dawn' }, FERRY);
  assert.equal(audio.status().night.fog, 'off', '새벽에는 걷힌다');
});

test('깊은 밤: 밤 음악에만 셸프·음량을 걸고 고요·싸움 단계에도 긴장 층이 낮게 깔리며, 정비곡이 되면 풀린다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard', { deep: true });
  const nodes = deepNodes(ctx);
  assert.ok(nodes.low && nodes.high, '깊은 밤 셸프');
  assert.equal(audio.status().stage.deepOn, false, '제목 곡(정비곡)에는 걸지 않는다');
  audio.music('rescue');
  assert.equal(audio.status().stage.deepOn, true);
  audio.setIntensity(0);
  advance(AUDIO_DEEP.fade + 0.05);
  assert.ok(Math.abs(paramValueAt(nodes.low.gain, ctx.currentTime) - AUDIO_DEEP.lowShelf) < 1e-9);
  assert.ok(Math.abs(paramValueAt(nodes.high.gain, ctx.currentTime) - AUDIO_DEEP.highShelf) < 1e-9);
  const mix0 = audio.status().stage;
  assert.ok(Math.abs(mix0.mix.tension - AUDIO_DEEP.tensionFloor) < 1e-6, `고요에도 긴장 층 ${mix0.mix.tension}`);
  assert.equal(mix0.cut.tension, AUDIO_DEEP.tensionCut);
  audio.setIntensity(3);
  advance(AUDIO_STAGE.rise + 0.05);
  assert.equal(audio.status().stage.mix.tension, 1, '3단계는 보통 밤과 같다');
  assert.ok(audio.status().stage.cut.tension > 10000);
  // 보스곡에도 걸리고, 새벽(정비곡)에 풀린다. 깊은 밤 표시는 다음 setNight까지 남는다.
  playCue(audio, { type: 'bossWarning' }, ORCHARD);
  assert.equal(audio.status().stage.deepOn, true);
  playCue(audio, { type: 'dawn' }, ORCHARD);
  assert.equal(audio.status().stage.deepOn, false);
  assert.equal(audio.status().stage.deep, true);
  advance(AUDIO_DEEP.fade + 0.05);
  assert.ok(Math.abs(paramValueAt(nodes.high.gain, ctx.currentTime)) < 1e-9, '정비곡은 평평하게');
  audio.setNight('orchard');
  assert.equal(audio.status().stage.deep, false, 'deep을 생략하면 보통 밤');
  // HUD로도: setIntensity의 deep(true·false), undefined면 그대로
  audio.music('rescue');
  audio.setIntensity(1, { deep: true });
  assert.equal(audio.status().stage.deepOn, true);
  audio.setIntensity(1, { deep: undefined });
  assert.equal(audio.status().stage.deepOn, true);
  audio.setIntensity(1, { deep: false });
  assert.equal(audio.status().stage.deepOn, false);
  assertContinuous(nodes.low.gain, '깊은 밤 저역 셸프');
  assertContinuous(nodes.high.gain, '깊은 밤 고역 셸프');
  // 나루에서도
  await audio.setNight('ferry', { deep: true });
  audio.music('rescue');
  assert.equal(audio.status().track, 'ferryStage');
  assert.equal(audio.status().stage.deepOn, true);
});

test('musicIntensity의 deep: hud.difficulty가 deep이면 true, normal이면 false, 없으면 undefined(엔진은 setNight 값을 둔다)', () => {
  assert.equal(musicIntensity({ t: 60, difficulty: 'deep' }).deep, true);
  assert.equal(musicIntensity({ t: 60, difficulty: 'normal' }).deep, false);
  assert.equal(musicIntensity({ t: 60 }).deep, undefined);
});

test('랭크 도장: 등급마다 제 징글을 효과음 버스로(S가 가장 크고 음악을 가장 깊이 낮춤), delay만큼 늦게, 모르는 등급은 C', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.music('rest');
  const depths = {};
  for (const grade of ['S', 'A', 'B', 'C', 'D']) {
    advance(6);
    const spec = AUDIO_RANK[grade];
    audio.rankStamp(grade, { delay: grade === 'S' ? 0.4 : 0 });
    const [file] = STINGS[spec.sting];
    const sources = stingSources(ctx, file);
    assert.equal(sources.length, 1, grade);
    assert.ok(Math.abs(sources[0].outputs[0].gain.value - spec.gain) < 1e-9, `${grade} 음량`);
    assert.ok(Math.abs(sources[0].startedAt - (ctx.currentTime + 0.02 + (grade === 'S' ? 0.4 : 0))) < 1e-9, `${grade} 시각`);
    depths[grade] = audio.status().duck.depth;
    assert.equal(audio.status().lastSting, spec.sting);
  }
  assert.ok(depths.S > depths.A && depths.A > depths.B && depths.B > depths.C && depths.C >= depths.D, JSON.stringify(depths));
  advance(6);
  audio.rankStamp('z');
  assert.equal(stingSources(ctx, STINGS.rankC[0]).length, 2, '모르는 등급은 C');
  assert.equal(made(ctx, () => audio.rankStamp('a')), 0, '1.2초 안에는 한 번');
  advance(2);
  assert.equal(made(ctx, () => audio.rankStamp('a')), 1, '소문자도 받는다');
  // 음악을 꺼도 들리고(게임 반응), 효과음을 끄면 조용하다
  advance(3);
  audio.setMusic(false);
  assert.equal(made(ctx, () => audio.rankStamp('B')), 1);
  advance(3);
  audio.setSfx(false);
  assert.equal(made(ctx, () => audio.rankStamp('B')), 0);
});

test('도전 과제·구조 목표·새벽 미룸: 음원 징글과 시각, 여럿이면 종이 더 붙고, 새벽 미룸은 6초에 한 번 부드럽게', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  advance(2);
  const one = made(ctx, () => audio.achievement(1));
  assert.equal(stingSources(ctx, STINGS.achievement[0]).length, 1);
  advance(2);
  const three = made(ctx, () => playCue(audio, { type: 'achievementUnlocked', count: 3 }));
  assert.ok(three > one, `여럿이면 종이 더(${one} → ${three})`);
  advance(2);
  playCue(audio, { type: 'missionDone', goal: 50, rescued: 51, x: 560, y: 880 }, ORCHARD);
  const mission = stingSources(ctx, STINGS.mission[0]);
  assert.equal(mission.length, 1);
  assert.ok(Math.abs(mission[0].startedAt - (ctx.currentTime + 0.45)) < 1e-9, '맡기기 폭발 뒤 0.45초');
  assert.ok(audio.status().duck.depth >= 0.45);
  assert.equal(made(ctx, () => playCue(audio, { type: 'missionDone' }, ORCHARD)), 0, '판에 한 번(3초)');
  advance(5);
  const blocked = made(ctx, () => playCue(audio, { type: 'dawnBlocked', need: 4, goal: 50, x: 560, y: 880 }, ORCHARD));
  assert.ok(blocked >= 6, `새벽 미룸 ${blocked}`);
  assert.equal(made(ctx, () => playCue(audio, { type: 'dawnBlocked', need: 3 }, ORCHARD)), 0, '6초에 한 번');
  advance(6.1);
  assert.ok(made(ctx, () => playCue(audio, { type: 'dawnBlocked', need: 3 }, ORCHARD)) > 0);
  assert.ok(audio.status().duck.depth <= 0.2, '꾸짖지 않게 얕게 낮춘다');
});

test('목표를 채운 맡기기에서 새벽이 열리면(같은 순간) 구조 목표 징글은 걷고 새벽 징글이 그 순간을 맡는다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('battle');
  advance(2);
  playCue(audio, { type: 'missionDone', goal: 50, rescued: 50 }, ORCHARD);
  playCue(audio, { type: 'dawn' }, ORCHARD);
  const [mission] = stingSources(ctx, STINGS.mission[0]);
  assert.ok(mission.stoppedAt !== null && mission.stoppedAt < mission.startedAt, '시작 전에 걷힌다');
  assert.equal(audio.status().lastSting, 'dawn');
  // 새벽과 떨어진 구조 목표 징글은 그대로 울린다
  advance(8);
  audio.music('rescue');
  playCue(audio, { type: 'missionDone' }, ORCHARD);
  advance(1);
  playCue(audio, { type: 'dawn' }, ORCHARD);
  const second = stingSources(ctx, STINGS.mission[0])[1];
  assert.ok(second.stoppedAt === null || second.stoppedAt > second.startedAt + 1, '이미 울린 징글은 두다');
});

test('결과 화면 징글 음원을 못 받으면 합성으로 대신한다(랭크·도전 과제·구조 목표)', async () => {
  const noStings = async url => (/(rank-|achievement-|mission-)/.test(url) ? { ok: false, status: 404 } : fakeFetch(url));
  const { audio, ctx, advance } = await unlocked({ fetch: noStings });
  assert.equal(audio.status().fallback, false);
  const oscillators = fn => { const before = ctx.oscillators.length; fn(); return ctx.oscillators.length - before; };
  for (const grade of ['S', 'A', 'B', 'C', 'D']) {
    advance(4);
    assert.ok(oscillators(() => audio.rankStamp(grade)) >= 3, grade);
  }
  advance(4);
  assert.ok(oscillators(() => audio.achievement(2)) >= 6);
  advance(4);
  assert.ok(oscillators(() => playCue(audio, { type: 'missionDone' })) >= 8);
});

test('실제 나루 밤(봇)을 main.js처럼 HUD 긴장도와 함께 흘려도 예외 없이 상한 안에 머물고, 나루 층이 흐르며 깊은 밤이 걸린다', async () => {
  const { audio, advance } = await unlocked();
  // v0.20 PM: 이제 코어가 hud.difficulty를 준다 → 깊은 밤 판으로 열어 HUD와 setNight가 같은 값을 갖게 한다
  const state = startNight({ seed: 13, firstNight: false, night: 'ferry', firstVisit: false, runIndex: 6, event: 'fogBridge', slot80: 'neoul', difficulty: 'deep' });
  await audio.setNight(state.night.id, { deep: true });
  audio.music('rescue');
  const bot = createBot(STRATEGIES.balanced);
  const levels = new Set();
  let maxVoices = 0;
  for (let i = 0; i < 60 * 120 && state.phase !== 'ended'; i++) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    stepNight(state, STEP, bot.input(state));
    for (const event of drainEvents(state)) assert.doesNotThrow(() => playCue(audio, event, state), event.type);
    const mood = musicIntensity(hudSnapshot(state));
    audio.setIntensity(mood.level, mood);
    advance(STEP);
    levels.add(audio.status().stage.level);
    maxVoices = Math.max(maxVoices, audio.status().voices);
  }
  assert.ok(maxVoices <= 44, `최대 음성 ${maxVoices}`);
  assert.equal(audio.status().track, 'ferryStage');
  assert.equal(audio.status().night.fog, 'off');
  assert.equal(audio.status().stage.deepOn, true, '깊은 밤 판이면 HUD와 setNight 모두 깊은 밤');
  assert.ok(levels.has(0) && levels.has(1), `지난 단계 ${[...levels]}`);
});

// ── 음원(render-music.mjs 결과) ──
function readWav(file) {
  const data = flacToWav(readFileSync(asset(file)));
  assert.equal(data.toString('ascii', 0, 4), 'RIFF', file);
  assert.equal(data.readUInt16LE(20), 1, `${file} PCM`);
  assert.equal(data.readUInt16LE(34), 16, `${file} 16비트`);
  assert.equal(data.toString('ascii', 36, 40), 'data', file);
  const channels = data.readUInt16LE(22);
  const rate = data.readUInt32LE(24);
  const frames = data.readUInt32LE(40) / (channels * 2);
  const x = new Float32Array(frames);
  for (let i = 0; i < frames; i++) x[i] = data.readInt16LE(44 + i * channels * 2) / 32768;
  return { channels, rate, frames, x };
}
const peakOf = x => x.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
function seamOk(x) {
  const diffs = new Float32Array(x.length - 1);
  for (let i = 1; i < x.length; i++) diffs[i - 1] = Math.abs(x[i] - x[i - 1]);
  const sorted = Float32Array.from(diffs).sort();
  return Math.abs(x[0] - x[x.length - 1]) <= sorted[Math.floor(sorted.length * 0.999)];
}
// K가중 통합 음량(BS.1770, 400ms 블록 게이팅)
function lufs(x, rate) {
  const run = ([b, a], input) => {
    const y = new Float32Array(input.length);
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < input.length; i++) {
      const v = (b[0] * input[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2) / a[0];
      x2 = x1; x1 = input[i]; y2 = y1; y1 = v; y[i] = v;
    }
    return y;
  };
  const A = 10 ** (3.99984 / 40);
  let w = (2 * Math.PI * 1681.97) / rate;
  let cos = Math.cos(w);
  let alpha = Math.sin(w) / (2 * 0.7071752);
  const shelf = [[A * ((A + 1) + (A - 1) * cos + 2 * Math.sqrt(A) * alpha), -2 * A * ((A - 1) + (A + 1) * cos), A * ((A + 1) + (A - 1) * cos - 2 * Math.sqrt(A) * alpha)],
    [(A + 1) - (A - 1) * cos + 2 * Math.sqrt(A) * alpha, 2 * ((A - 1) - (A + 1) * cos), (A + 1) - (A - 1) * cos - 2 * Math.sqrt(A) * alpha]];
  w = (2 * Math.PI * 38.13) / rate;
  cos = Math.cos(w);
  alpha = Math.sin(w) / (2 * 0.5003);
  const hp = [[(1 + cos) / 2, -(1 + cos), (1 + cos) / 2], [1 + alpha, -2 * cos, 1 - alpha]];
  const k = run(hp, run(shelf, x));
  const block = Math.round(0.4 * rate);
  const hop = Math.round(0.1 * rate);
  const powers = [];
  for (let s = 0; s + block <= k.length; s += hop) {
    let e = 0;
    for (let i = s; i < s + block; i++) e += k[i] * k[i];
    powers.push(e / block);
  }
  const L = p => -0.691 + 10 * Math.log10(p);
  let gated = powers.filter(p => L(p) > -70);
  const rel = L(gated.reduce((sum, p) => sum + p, 0) / gated.length) - 10;
  gated = gated.filter(p => L(p) > rel);
  return L(gated.reduce((sum, p) => sum + p, 0) / gated.length);
}

test('나루 층 음원 4개: 22050Hz 모노 16비트, 정확히 같은 길이(12/8 점4분 80BPM 40박 = 661500표본), 클리핑 없음, 루프 이음매', () => {
  for (const stem of AUDIO_FERRY.stems) {
    const { channels, rate, frames, x } = readWav(`afterlight-ferry-${stem}.flac`);
    assert.equal(channels, 1, stem);
    assert.equal(rate, 22050, stem);
    assert.equal(frames, Math.round((60 / AUDIO_FERRY.bpm) * AUDIO_FERRY.beats * 22050), `${stem} 길이`);
    const peak = peakOf(x);
    assert.ok(peak > 0.1 && peak < 0.99, `${stem} 최고점 ${peak}`);
    assert.ok(seamOk(x), `${stem} 이음매`);
  }
});

test('v0.20 징글 음원: 길이, 최고점 0.8, 0 근처에서 시작해 0으로 끝난다', () => {
  for (const [name, [file, seconds]] of Object.entries(STINGS)) {
    const { channels, rate, frames, x } = readWav(file);
    assert.equal(channels, 1, name);
    assert.ok(Math.abs(frames / rate - seconds) < 0.01, `${name} ${frames / rate}초`);
    assert.ok(Math.abs(peakOf(x) - 0.8) < 0.01, `${name} 최고점 ${peakOf(x)}`);
    assert.ok(Math.abs(x[0]) < 0.01 && Math.abs(x[x.length - 1]) < 0.01, `${name} 시작·끝`);
  }
});

test('v0.20 새 음원 크기 예산: 나루 층 + 결과 화면·구조 목표 징글 합이 6MB 이하', () => {
  const total = NEW_FILES.reduce((sum, file) => sum + statSync(asset(file)).size, 0);
  assert.ok(total <= 6_000_000, `v0.20 새 음원 ${total} bytes`);
});

test('음량: 나루 1단계 합 = 옛 구조곡 ±1dB, 3단계도 +2dB 안 / 랭크 도장은 재생 음량으로 S > A > B > C > D', () => {
  const rescue = readWav('afterlight-rescue-theme.flac');
  const reference = lufs(rescue.x, rescue.rate);
  const stems = Object.fromEntries(AUDIO_FERRY.stems.map(stem => [stem, readWav(`afterlight-ferry-${stem}.flac`).x]));
  const mix = level => {
    const spec = AUDIO_FERRY.levels[level];
    const out = new Float32Array(stems.base.length);
    for (const stem of AUDIO_FERRY.stems) if (!spec[`${stem}Cut`]) for (let i = 0; i < out.length; i++) out[i] += stems[stem][i] * (spec[stem] || 0);
    return out;
  };
  const one = lufs(mix(1), 22050);
  const three = lufs(mix(3), 22050);
  assert.ok(Math.abs(one - reference) <= 1, `나루 1단계 ${one.toFixed(2)} vs 구조곡 ${reference.toFixed(2)}`);
  assert.ok(three >= one && three - one <= 2, `나루 3단계 ${three.toFixed(2)}(1단계 ${one.toFixed(2)})`);
  const played = ['S', 'A', 'B', 'C', 'D'].map(grade => {
    const { x, rate } = readWav(STINGS[AUDIO_RANK[grade].sting][0]);
    return lufs(x, rate) + 20 * Math.log10(AUDIO_RANK[grade].gain);
  });
  for (let i = 1; i < played.length; i++) assert.ok(played[i] < played[i - 1], `랭크 재생 음량 ${played.map(v => v.toFixed(1))}`);
});
