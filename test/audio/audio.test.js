// 소리 엔진 검사: 가짜 AudioContext로 모든 사건 소리가 예외 없이 나고, 사건 폭주에도 음성 수가 상한 안에 머무는지 본다.
// 가짜 AudioContext는 fake-audio.js에 있다(실제 브라우저처럼 0 이하 지수 램프·유한하지 않은 값을 예외로 만든다).
// v0.12 사건(금빛 귀환·판 중 사건)은 audio-v012.test.js에서 따로 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../../src/audio/audio.js';
import { playCue } from '../../src/audio/cues.js';
import { startNight, stepNight, drainEvents, chooseCard, STEP } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { FakeContext, fakeFetch, unlocked, ALL_DECODED } from './fake-audio.js';

// 엔진 계약서의 사건 표 전체(필드 포함). 새 사건이 생기면 여기에 추가한다.
const EVENTS = [
  { type: 'shot', from: 'pio' }, { type: 'shotHit', from: 'pio' },
  { type: 'enemyHit', kind: 'moth' },
  ...[1, 2, 5, 12, 13, 14, 40].map(combo => ({ type: 'enemyKilled', kind: 'moth', cause: 'shot', combo })),
  { type: 'enemyKilled', kind: 'lump', cause: 'tail', combo: 3 },
  { type: 'enemyKilled', kind: 'moth', cause: 'burst', combo: 9 },
  { type: 'enemyKilled', kind: 'moth', cause: 'dissolve', combo: 1 },
  ...[1, 4, 12, 30].map(count => ({ type: 'villagerJoined', count, named: count === 1 ? 'bori' : null })),
  { type: 'villagerRecovered', count: 3 },
  { type: 'villagerDropped', count: 2, cause: 'biter', remaining: 1 },
  { type: 'villagerHiding' }, { type: 'bubble', named: 'bori', text: '!' }, { type: 'clusterAppeared', count: 3 }, { type: 'namedAppeared', named: 'rang' },
  { type: 'bankStart', count: 9, charged: true },
  ...Array.from({ length: 9 }, (_, i) => ({ type: 'absorb', index: i + 1, count: 9, named: null })),
  { type: 'bankStart', count: 2, charged: false }, { type: 'absorb', index: 1, count: 2 }, { type: 'absorb', index: 2, count: 2 },
  ...[1, 3, 4, 7, 8, 20].map(count => ({ type: 'burst', radius: 200, count, kills: count * 2, echo: false })),
  { type: 'burst', radius: 200, count: 9, kills: 4, echo: true },
  { type: 'bankQuiet', count: 2 }, { type: 'light', amount: 5, total: 20 },
  { type: 'levelUp', level: 2 }, { type: 'cardsOffered', cards: ['split'] }, { type: 'cardChosen', id: 'split', kind: 'card' },
  { type: 'cardChosen', id: 'gift:bread', kind: 'gift', from: 'bori' },
  { type: 'playerHit', hearts: 2, cause: 'moth' }, { type: 'playerHit', hearts: 1, cause: 'slam' },
  { type: 'heal', hearts: 3 },
  ...['biter', 'slam', 'ash', 'charge'].map(kind => ({ type: 'telegraph', kind, dur: kind === 'charge' ? 1.2 : 0.9 })),
  { type: 'telegraph', kind: 'charge' }, // dur 누락도 견딘다
  { type: 'biterDash' }, { type: 'slam' }, { type: 'hazardImpact', kind: 'slam' }, { type: 'hazardImpact', kind: 'ash' },
  { type: 'waveWarning', index: 1 }, { type: 'waveStart', index: 1 },
  { type: 'bossWarning' }, { type: 'bossArrive' }, { type: 'bossRoar' }, { type: 'bossCharge' },
  { type: 'bossStun', broken: false }, { type: 'bossStun', broken: true }, { type: 'bossRecover' }, { type: 'bossPhase2' },
  { type: 'bossHit', amount: 5, cause: 'shot' }, { type: 'bossHit', amount: 40, cause: 'burst' },
  { type: 'bossDefeated' }, { type: 'nuriFreed' }, { type: 'ashRain', count: 5 }, { type: 'cagedVillagers' },
  { type: 'dawn' }, { type: 'runEnd', result: 'dawn' }, { type: 'fallen' },
  { type: 'lighthouseReady' }, { type: 'cannon', count: 3 }, { type: 'tailPulse', count: 4 }, { type: 'tutorial', step: 'move' },
  { type: 'enemySpawned', kind: 'moth' }, { type: 'somethingNew' },
].map(event => ({ t: 1, x: 100, y: 100, ...event }));

test('모든 사건 소리가 예외 없이 나고, 핵심 사건은 실제로 음성을 만든다', async () => {
  const { audio, ctx, advance } = await unlocked();
  assert.equal(audio.status().state, 'running');
  assert.deepEqual(audio.status().decoded.sort(), ALL_DECODED);
  const silentOk = new Set(['shotHit', 'light', 'runEnd', 'villagerHiding', 'clusterAppeared', 'tutorial', 'enemySpawned', 'somethingNew', 'slam']);
  for (const event of EVENTS) {
    advance(3); // 쿨다운과 음성이 모두 비도록
    const before = ctx.created.sources;
    assert.doesNotThrow(() => playCue(audio, event), `${event.type} 예외`);
    const made = ctx.created.sources - before;
    const skipKill = event.type === 'enemyKilled' && (event.cause === 'burst' || event.cause === 'dissolve');
    if (!silentOk.has(event.type) && !skipKill && event.type !== 'dawn') assert.ok(made > 0, `${event.type} 소리 없음`);
  }
  assert.equal(audio.status().lastSting, 'dawn');
  // 직접 부르는 UI 소리와 모든 등록 소리
  for (const name of audio.sounds()) { advance(3); assert.doesNotThrow(() => audio.play(name, {})); }
});

test('귀환 폭발은 인원 단계(1~3/4~7/8+)마다 커진다', async () => {
  const { audio, ctx, advance } = await unlocked();
  const sizes = [2, 5, 10].map(count => {
    advance(5);
    const before = ctx.created.sources;
    playCue(audio, { type: 'burst', count, kills: 0, echo: false });
    return ctx.created.sources - before;
  });
  assert.ok(sizes[0] < sizes[1] && sizes[1] < sizes[2], `단계별 음성 수 ${sizes}`);
});

test('사건 폭주(시간 정지 상태 5000건)에도 음성 수가 상한을 넘지 않고, 큰 순간은 자리를 얻는다', async () => {
  const { audio, ctx } = await unlocked();
  const spam = ['shot', 'enemyHit', 'enemyKilled', 'villagerJoined', 'telegraph', 'cannon', 'bossHit', 'absorb'];
  for (let i = 0; i < 5000; i++) playCue(audio, { type: spam[i % spam.length], kind: 'biter', combo: i, count: i % 12, index: 1, dur: 0.9 });
  const status = audio.status();
  assert.ok(status.voices <= 44, `음성 ${status.voices}`);
  assert.ok(status.peakVoices <= 44);
  // 잦은 소리는 우선순위 0 예산(14)에서 막혀 큰 폭발이 들어갈 자리가 남는다.
  const before = ctx.created.sources;
  playCue(audio, { type: 'burst', count: 10, kills: 0, echo: false });
  assert.ok(ctx.created.sources - before >= 10, '폭주 중에도 큰 폭발이 울려야 함');
  assert.ok(audio.status().voices <= 44);
});

test('실제 밤 한 판(봇) 사건을 그대로 흘려도 예외 없이 상한 안에 머문다', async () => {
  const { audio, ctx, advance } = await unlocked();
  const state = startNight({ seed: 7, firstNight: true, runIndex: 0 });
  const bot = createBot(STRATEGIES.balanced);
  const seen = new Set();
  let maxVoices = 0;
  for (let i = 0; i < 60 * 420 && state.phase !== 'ended'; i++) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    stepNight(state, STEP, bot.input(state));
    for (const event of drainEvents(state)) { seen.add(event.type); playCue(audio, event); }
    advance(STEP);
    maxVoices = Math.max(maxVoices, audio.status().voices);
  }
  assert.ok(maxVoices <= 44, `최대 음성 ${maxVoices}`);
  for (const type of ['shot', 'enemyKilled', 'villagerJoined', 'absorb', 'burst', 'cardsOffered']) assert.ok(seen.has(type), `${type} 사건이 나와야 함`);
  assert.equal(audio.status().track === null || typeof audio.status().track === 'string', true);
  assert.ok(ctx.created.sources > 100);
});

test('카드 집중: 연속 카드(같은 묶음의 cardChosen→cardsOffered)는 유지하고, 마지막 선택 뒤 풀린다', async () => {
  const { audio } = await unlocked();
  audio.music('rescue');
  playCue(audio, { type: 'cardsOffered' });
  assert.equal(audio.status().focus, true);
  playCue(audio, { type: 'cardChosen', kind: 'card' });
  playCue(audio, { type: 'cardsOffered' });
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(audio.status().focus, true, '연속 카드 중에는 유지');
  playCue(audio, { type: 'cardChosen', kind: 'card' });
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(audio.status().focus, false, '마지막 선택 뒤 해제');
  // 보스 예고로 곡이 바뀌어도 카드 집중은 유지, 장면 전환(main의 music 호출)은 해제
  playCue(audio, { type: 'cardsOffered' });
  playCue(audio, { type: 'bossWarning' });
  assert.equal(audio.status().focus, true);
  assert.equal(audio.status().track, 'battle');
  audio.music('rest');
  assert.equal(audio.status().focus, false);
});

test('음악 전환·켜고 끄기·일시정지 수명주기', async () => {
  const { audio, ctx } = await unlocked();
  audio.music('rescue');
  assert.equal(audio.status().track, 'rescue');
  playCue(audio, { type: 'bossWarning' });
  assert.equal(audio.status().track, 'battle');
  audio.setMusic(false);
  playCue(audio, { type: 'dawn' }); // 음악이 꺼져 있으면 징글도 없다
  assert.equal(audio.status().wanted, 'rest');
  audio.setMusic(true);
  assert.equal(audio.status().track, 'rest', '다시 켜면 원하던 곡으로');
  audio.setSfx(false);
  const before = ctx.created.sources;
  playCue(audio, { type: 'burst', count: 9 });
  assert.equal(ctx.created.sources, before, '효과음 끄면 합성하지 않음');
  audio.setSfx(true);
  audio.suspend();
  assert.equal(audio.status().state, 'suspended');
  assert.equal(audio.status().held, true);
  ctx.onstatechange(); // 일부러 멈춘 동안에는 스스로 깨지 않는다
  assert.equal(ctx.state, 'suspended');
  audio.resume();
  assert.equal(audio.status().state, 'running');
  // iOS 'interrupted' 뒤에는 스스로 다시 켜 본다
  ctx.state = 'interrupted';
  ctx.onstatechange();
  assert.equal(ctx.state, 'running');
});

test('잠금 해제 전·AudioContext 없는 환경에서도 조용히 동작한다', async () => {
  const locked = createAudio({ AudioContext: FakeContext, fetch: fakeFetch });
  assert.doesNotThrow(() => { for (const event of EVENTS) playCue(locked, event); });
  assert.equal(locked.status().state, 'locked');
  const none = createAudio({ AudioContext: null, fetch: fakeFetch });
  globalThis.webkitAudioContext = undefined;
  assert.doesNotThrow(() => { none.unlock(); playCue(none, { type: 'burst', count: 3 }); none.music('rest'); });
});

test('webkitAudioContext 접두사만 있어도 켜진다', async () => {
  const saved = globalThis.AudioContext;
  globalThis.AudioContext = undefined;
  globalThis.webkitAudioContext = FakeContext;
  try {
    const audio = createAudio({ fetch: fakeFetch });
    await audio.unlock();
    assert.equal(audio.status().state, 'running');
  } finally {
    globalThis.AudioContext = saved;
    delete globalThis.webkitAudioContext;
  }
});
