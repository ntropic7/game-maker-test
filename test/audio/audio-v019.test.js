// v0.19 1탄 「불씨 과수원」 완성판 소리 검사(가짜 AudioContext + 실제 음원).
// 새 사건 소리·잦은 사건 거르기·빛 방울 음계, 적응형 배경음(과수원 층 4개·긴장도·중간 보스 곡·보스곡), 징글과 대체 합성,
// 그리고 render-music.mjs가 만든 음원(층 정렬·길이·크기 예산·음량)을 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createAudio, AUDIO_STAGE, AUDIO_CHEST } from '../../src/audio/audio.js';
import { playCue, musicIntensity } from '../../src/audio/cues.js';
import { startNight, stepNight, drainEvents, chooseCard, hudSnapshot, STEP } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { FakeContext, NoPannerContext, fakeFetch, unlocked, paramValueAt } from './fake-audio.js';
import { flacToWav } from '../../scripts/flac.mjs';

const asset = name => new URL(`../../assets/audio/${name}`, import.meta.url);
const STING_FILES = {
  levelup: ['afterlight-levelup-sting.flac', 1.4],
  evolve: ['afterlight-evolve-sting.flac', 3.4],
  chest: ['afterlight-chest-sting.flac', 1.5],
  chestGold: ['afterlight-chestgold-sting.flac', 2.4],
  horn: ['afterlight-horn-sting.flac', 2.6],
  alarm: ['afterlight-alarm-sting.flac', 2.0],
  midbossSting: ['afterlight-midboss-sting.flac', 3.0],
};
const NEW_FILES = [...AUDIO_STAGE.stems.map(stem => `afterlight-orchard-${stem}.flac`), 'afterlight-midboss-theme.flac', ...Object.values(STING_FILES).map(([file]) => file)];
const WEAPONS = ['split', 'firefly', 'orbit', 'meteor', 'silk', 'blaze', 'iceField', 'zapField', 'turret', 'mine', 'totem', 'scarecrow'];
const ORCHARD = { night: { id: 'orchard' }, player: { x: 400, y: 700 } };

// 엔진 계약(docs/design/afterlight-v019-stage1.md 5~7절, Core-B 최종 필드)의 새 사건과 필드 변형.
const V019_EVENTS = [
  ...[1, 3, 12].map(amount => ({ type: 'moteGain', amount })),
  ...['heal', 'magnet', 'bomb', 'pouch', 'mystery'].map(kind => ({ type: 'pickup', kind, value: 1 })),
  { type: 'firework', hits: 12, kills: 5 },
  { type: 'chestDropped', gold: false }, { type: 'chestDropped', gold: true },
  { type: 'chestOpened', gold: false, rewards: [] }, { type: 'chestOpened', gold: true, rewards: [] }, { type: 'chestOpened' },
  { type: 'chestClaimed' },
  { type: 'evoReady', id: 'meteor', gear: 'oil', card: 'evo:meteor' },
  { type: 'rerolled', left: 1, cards: ['a', 'b', 'c'] },
  { type: 'lanternLit', id: 1, drop: 'heal' }, { type: 'lanternDim', id: 1 },
  ...WEAPONS.map(id => ({ type: 'evolved', id, card: `evo:${id}`, via: 'chest' })),
  { type: 'cardChosen', id: 'evo:meteor', kind: 'evolve', cat: 'evolution' },
  ...['weapon', 'gear', 'lighthouse', 'caravan', 'instant', 'gift', 'mystery'].map(cat => ({ type: 'cardChosen', id: 'x', kind: 'card', cat })),
  { type: 'levelUp', level: 5 }, { type: 'levelUp', level: 7 }, { type: 'levelUp' },
  { type: 'meteorWarn', evolved: false, r: 44 }, { type: 'meteorWarn', evolved: true }, { type: 'meteorFall', evolved: false, kills: 2 }, { type: 'meteorFall', evolved: true },
  { type: 'fireflyBurst', r: 36, kills: 1 }, { type: 'emberSpread', pools: [] }, { type: 'iceShards', count: 6 }, { type: 'thunder', hits: 4, kills: 1 },
  { type: 'buildCharge', kind: 'turret' },
  ...['turret', 'totem', 'scarecrow', 'mine'].map(kind => ({ type: 'buildPlaced', kind, id: 1 })), { type: 'buildPlaced', kind: 'turret', id: 2, first: true },
  { type: 'buildRepair', kind: 'turret', id: 1 }, { type: 'buildGone', kind: 'turret' },
  { type: 'scarecrowPlaced', taunt: 150, evolved: false }, { type: 'scarecrowBurst', r: 60, kills: 2 }, { type: 'scarecrowBurst', r: 80, evolved: true, second: true },
  { type: 'mineBoom', chain: 0 }, { type: 'mineBoom', chain: 2, evolved: true }, { type: 'totemPulse', evolved: true }, { type: 'freeze', evolved: true }, { type: 'fieldZap' },
  { type: 'turretShot', evolved: true }, { type: 'starBurst', sweep: 1, wrap: true }, { type: 'totemPulse', evolved: false }, { type: 'freeze', evolved: false },
  { type: 'burrCharge', count: 8, dur: 0.8 }, { type: 'burrCharge', count: 16, dur: 0.8, elite: true }, { type: 'burrFire', count: 8 }, { type: 'burrFire', count: 16 },
  { type: 'appleSplit', count: 3 },
  { type: 'owlMark', targetId: 3, dur: 0.9 }, { type: 'owlGrab' }, { type: 'owlMiss' }, { type: 'owlEscape' }, { type: 'owlDrop' },
  { type: 'gnawStart' }, { type: 'gnawerGroup', count: 2, first: true }, { type: 'gnawerGroup', count: 3, first: false },
  { type: 'lighthouseHit', hp: 25, maxHp: 30 }, { type: 'lighthouseHit', hp: 3, maxHp: 30 }, { type: 'lighthouseHit' },
  { type: 'lighthouseLow', hp: 11, maxHp: 30 }, { type: 'lighthouseOut', cause: 'gnaw' },
  ...['bank', 'regen', 'card'].map(source => ({ type: 'lighthouseRepair', amount: source === 'card' ? 30 : 3, hp: 30, maxHp: 30, source })),
  { type: 'eliteSpawn', kind: 'moth' }, { type: 'eliteSummon', count: 6 }, { type: 'eliteKilled', kind: 'moth' },
  { type: 'midbossWarning' }, { type: 'midbossSpawn', hp: 1800 }, { type: 'midbossCharge', dur: 1.1 }, { type: 'midbossRoll', dirX: 1, dirY: 0 },
  { type: 'midbossNovaCharge', dur: 1 }, { type: 'midbossNova', count: 16 }, { type: 'midbossSpiralCharge', dur: 0.8 }, { type: 'midbossSpiral', dur: 2 },
  { type: 'midbossPhase2' }, { type: 'midbossKilled' }, { type: 'midbossLeave' },
  ...['ring', 'surge', 'stream', 'mixed', undefined].flatMap(kind => [{ type: 'waveWarning', index: 1, kind }, { type: 'waveStart', index: 1, kind, dirX: 1, dirY: 0 }]),
  { type: 'playerHit', hearts: 3, cause: 'spine' },
].map(event => ({ t: 100, x: 700, y: 500, ...event }));

const made = (ctx, fn) => {
  const before = ctx.created.sources;
  fn();
  return ctx.created.sources - before;
};
const stemSources = (ctx, from = 0) => ctx.bufferSources.slice(from).filter(source => /orchard-/.test(source.buffer?.url || ''));
// 층 소스 → 층 음량 gain(리듬·긴장은 저역통과를 하나 거친다)
const stemGainNode = source => (source.outputs[0].frequency ? source.outputs[0].outputs[0] : source.outputs[0]);
// 수동 타이머: 엔진의 later()를 모아 두었다가 테스트가 시각을 옮긴 뒤 직접 부른다.
function manualTimers() {
  const queue = [];
  return {
    setTimeout: (fn, ms) => { const timer = { fn, ms, cleared: false }; queue.push(timer); return timer; },
    clearTimeout: timer => { if (timer) timer.cleared = true; },
    flush() { for (const timer of queue.splice(0)) if (!timer.cleared) timer.fn(); },
  };
}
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

for (const Context of [FakeContext, NoPannerContext]) {
  test(`v0.19 새 사건과 필드 변형이 모두 예외 없이 울린다(${Context.name})`, async () => {
    const { audio, ctx, advance } = await unlocked({ AudioContext: Context });
    audio.setNight('orchard');
    audio.music('rescue');
    for (const event of V019_EVENTS) {
      advance(8); // 쿨다운·음성이 모두 비도록
      const count = made(ctx, () => assert.doesNotThrow(() => playCue(audio, event, ORCHARD), `${event.type} 예외`));
      assert.ok(count > 0, `${event.type}(${JSON.stringify(event)}) 소리 없음`);
      advance(8);
      assert.doesNotThrow(() => playCue(audio, event), `${event.type} 예외(state 없음)`);
    }
    if (Context === FakeContext) assert.ok(ctx.panners.length > 0, '좌우 팬을 써야 함');
    assert.ok(audio.status().voices <= 44);
    // 일부러 조용한 사건: 가시 맞음(같은 순간 playerHit이 '콕'), 등대가 꺼져 진 판의 fallen(lighthouseOut이 그 순간)
    advance(8);
    assert.equal(made(ctx, () => playCue(audio, { type: 'spineHit', x: 1, y: 1 }, ORCHARD)), 0);
    assert.equal(made(ctx, () => playCue(audio, { type: 'fallen', cause: 'lighthouse' }, ORCHARD)), 0);
    assert.ok(made(ctx, () => playCue(audio, { type: 'fallen', cause: 'moth' }, ORCHARD)) > 0);
  });
}

test('잠금 해제 전에도 v0.19 사건·긴장도 호출이 조용히 지나간다', () => {
  const locked = createAudio({ AudioContext: FakeContext, fetch: fakeFetch });
  assert.doesNotThrow(() => {
    for (const event of V019_EVENTS) playCue(locked, event, ORCHARD);
    locked.setIntensity(3, { midboss: true });
    locked.pulseIntensity(2, 5);
    locked.midbossMusic(false);
  });
  assert.equal(locked.status().state, 'locked');
  assert.equal(locked.status().track, null);
});

test('잦은 v0.19 사건이 매 프레임 와도 음성 예산 안에 머물고 쿨다운대로 걸러지며, 큰 순간은 자리를 얻는다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  // 사건 → 소리 쿨다운(초)
  const spam = {
    moteGain: [{ amount: 1 }, 0.06], lighthouseHit: [{ hp: 20, maxHp: 30 }, 0.45], burrFire: [{ count: 8 }, 0.12],
    meteorFall: [{ evolved: true }, 0.18], fireflyBurst: [{}, 0.09], iceShards: [{ count: 6 }, 0.12], buildPlaced: [{ kind: 'turret' }, 0.12],
    mineBoom: [{ chain: 1 }, 0.1], gnawStart: [{}, 0.4], appleSplit: [{}, 0.08], meteorWarn: [{ evolved: true }, 0.9], turretShot: [{ evolved: true }, 0.14],
  };
  const sounded = Object.fromEntries(Object.keys(spam).map(type => [type, 0]));
  let maxVoices = 0;
  for (let frame = 0; frame < 1200; frame++) {
    advance(1 / 60);
    for (const [type, [detail]] of Object.entries(spam)) if (made(ctx, () => playCue(audio, { type, x: 500 + frame, y: 300, ...detail }, ORCHARD)) > 0) sounded[type]++;
    maxVoices = Math.max(maxVoices, audio.status().voices);
  }
  assert.ok(maxVoices <= 44 && audio.status().peakVoices <= 44, `최대 음성 ${maxVoices}`);
  for (const [type, [, cooldown]] of Object.entries(spam)) {
    const limit = Math.ceil(20 / cooldown) + 2;
    assert.ok(sounded[type] <= limit, `${type} ${sounded[type]}번(20초, 쿨다운 ${cooldown}초면 ${limit}번까지)`);
    assert.ok(sounded[type] > 0, `${type}는 들려야 함`);
  }
  // 폭주 중에도 중간 보스 격파·우두머리 등장은 자리를 얻는다
  const big = made(ctx, () => {
    playCue(audio, { type: 'midbossKilled', x: 1, y: 1 }, ORCHARD);
    playCue(audio, { type: 'eliteSpawn', kind: 'moth', x: 1, y: 1 }, ORCHARD);
  });
  assert.ok(big >= 15, `큰 순간 음성 ${big}`);
  assert.ok(audio.status().voices <= 44);
});

test('빛 방울: 연속으로 먹으면 C6부터 5음 음계로 한 칸씩 오르고, 맨 위에서는 위 세 음을 오가며, 0.7초 쉬면 처음으로', async () => {
  const { audio, ctx, advance } = await unlocked();
  const pitch = (detail = {}) => {
    const before = ctx.oscillators.length;
    playCue(audio, { type: 'moteGain', amount: 1, x: 1, y: 1, ...detail });
    return ctx.oscillators[before]?.pitch ?? null;
  };
  const C6 = 523.25 * 2;
  const run = [];
  for (let i = 0; i < 14; i++) { advance(0.1); run.push(pitch()); }
  const semis = run.map(f => Math.round(12 * Math.log2(f / C6)));
  assert.deepEqual(semis.slice(0, 9), [0, 2, 4, 7, 9, 12, 14, 16, 19], `오르는 음계 ${semis}`);
  assert.ok(semis.slice(9).every(semi => [14, 16, 19].includes(semi)), `맨 위 세 음 ${semis.slice(9)}`);
  advance(1.0);
  assert.equal(Math.round(12 * Math.log2(pitch() / C6)), 0, '쉬면 처음 음');
  // 같은 프레임(60ms 안)의 두 번째는 거른다
  assert.equal(pitch(), null);
  // 한 번에 많이 먹으면 한 옥타브 아래 받침이 붙는다
  advance(0.1);
  assert.equal(made(ctx, () => playCue(audio, { type: 'moteGain', amount: 8, x: 1, y: 1 })), 3);
});

test('musicIntensity: HUD → 긴장도(0 고요 · 1 싸움 · 2 물결 · 3 우두머리·등대 위험 · 4 중간 보스)와 보스 여부', () => {
  const base = { t: 60, firstNight: false, bossHp: null, midboss: null, elites: [], wave: { index: 1, kind: 'ring', warning: false, active: false }, beacon: { hp: 30, maxHp: 30, low: false } };
  assert.deepEqual(musicIntensity({ ...base, t: 5 }), { level: 0, midboss: false, boss: false, deep: undefined });
  assert.equal(musicIntensity({ ...base, t: 30 }).level, 1);
  assert.equal(musicIntensity({ ...base, t: 30, firstNight: true }).level, 0, '첫 판은 온보딩 동안 더 오래 고요');
  assert.equal(musicIntensity(base).level, 1);
  assert.equal(musicIntensity({ ...base, wave: { ...base.wave, warning: true } }).level, 2);
  assert.equal(musicIntensity({ ...base, wave: { ...base.wave, active: true } }).level, 2);
  assert.equal(musicIntensity({ ...base, elites: [{ kind: 'moth', hp: 0.5 }] }).level, 3);
  assert.equal(musicIntensity({ ...base, elites: [{ kind: 'moth', hp: 0 }] }).level, 1, '쓰러진 우두머리는 세지 않는다');
  assert.equal(musicIntensity({ ...base, beacon: { hp: 10, maxHp: 30, low: true } }).level, 3);
  assert.deepEqual(musicIntensity({ ...base, wave: { active: true }, midboss: { name: '왕밤송이', hp: 0.7, phase2: false } }), { level: 4, midboss: true, boss: false, deep: undefined });
  assert.equal(musicIntensity({ ...base, midboss: { hp: 0 } }).midboss, false);
  assert.deepEqual(musicIntensity({ ...base, bossHp: 0.8 }), { level: 1, midboss: false, boss: true, deep: undefined });
  // 옛 HUD(물결 불리언만)·빈 HUD
  assert.equal(musicIntensity({ t: 60, waveActive: true, bossHp: null }).level, 2);
  assert.equal(musicIntensity({ t: 60, waveWarning: true }).level, 2);
  assert.deepEqual(musicIntensity(null), { level: 1, midboss: false, boss: false, deep: undefined });
  assert.deepEqual(musicIntensity({}), { level: 1, midboss: false, boss: false, deep: undefined });
  // 실제 코어 HUD
  const state = startNight({ seed: 3, firstNight: false, runIndex: 4 });
  const real = musicIntensity(hudSnapshot(state));
  assert.equal(real.level, 0);
  assert.equal(real.midboss, false);
  assert.equal(real.boss, false);
});

test('과수원 밤의 구조곡은 과수원 층 4개를 같은 시각에 함께(같은 길이 루프로) 시작하고, 긴장도 표대로 섞는다', async () => {
  const { audio, ctx, advance } = await unlocked();
  advance(0.5);
  audio.setNight('orchard');
  const before = ctx.bufferSources.length;
  audio.music('rescue');
  assert.equal(audio.status().track, 'stage');
  assert.equal(audio.status().wanted, 'rescue');
  const stems = stemSources(ctx, before);
  assert.equal(stems.length, 4);
  assert.deepEqual(stems.map(source => source.buffer.url.match(/orchard-(\w+)/)[1]), [...AUDIO_STAGE.stems]);
  assert.ok(stems.every(source => source.loop && source.startedAt === stems[0].startedAt && source.offset === 0), '같은 시각·처음부터');
  assert.ok(stems.every(source => source.buffer.length === stems[0].buffer.length), '같은 길이');
  assert.ok(Math.abs(stems[0].buffer.duration - (60 / AUDIO_STAGE.bpm) * AUDIO_STAGE.beats) < 1e-9);
  // 리듬·긴장 층만 저역통과를 거친다(공진 없는 Q -3)
  assert.deepEqual(stems.map(source => Boolean(source.outputs[0].frequency)), [false, true, false, true]);
  assert.ok(stems.filter(source => source.outputs[0].frequency).every(source => source.outputs[0].Q.value === -3));
  const gains = stems.map(stemGainNode);
  const check = (level, label) => {
    const spec = AUDIO_STAGE.levels[level];
    const status = audio.status().stage;
    for (const stem of AUDIO_STAGE.stems) assert.ok(Math.abs(status.mix[stem] - (spec[stem] || 0)) < 1e-6, `${label} ${stem} ${status.mix[stem]}`);
    assert.equal(status.cut.rhythm, spec.rhythmCut || status.cut.rhythm);
    if (spec.rhythmCut) assert.equal(status.cut.rhythm, spec.rhythmCut);
    else assert.ok(status.cut.rhythm > 10000, `${label} 리듬 열림`);
    if (spec.tensionCut) assert.equal(status.cut.tension, spec.tensionCut);
    else assert.ok(status.cut.tension > 10000, `${label} 긴장 열림`);
  };
  // 판 처음 첫 HUD(고요)는 기다림 없이 0.4초에 맞춘다
  audio.setIntensity(0);
  advance(0.45);
  assert.equal(audio.status().stage.level, 0);
  check(0, '0단계');
  // 오를 때는 바로, rise초에 걸쳐
  for (const level of [1, 2, 3]) {
    audio.setIntensity(level);
    assert.equal(audio.status().stage.level, level);
    advance(AUDIO_STAGE.rise / 2);
    const half = audio.status().stage.mix.tension;
    advance(AUDIO_STAGE.rise / 2 + 0.02);
    check(level, `${level}단계`);
    if (level >= 2) assert.ok(half < AUDIO_STAGE.levels[level].tension, '교차 중간값');
  }
  // 내릴 때는 hold초 동안 그대로 있다가 fall초에 걸쳐
  audio.setIntensity(1);
  advance(AUDIO_STAGE.hold - 0.5);
  audio.setIntensity(1);
  assert.equal(audio.status().stage.level, 3, '기다리는 중');
  advance(0.6);
  audio.setIntensity(1);
  assert.equal(audio.status().stage.level, 1);
  advance(AUDIO_STAGE.fall / 2);
  assert.ok(audio.status().stage.mix.tension > 0 && audio.status().stage.mix.tension < 1, '천천히 빠진다');
  advance(AUDIO_STAGE.fall / 2 + 0.02);
  check(1, '다시 1단계');
  // 잠깐 낮아졌다 다시 오르면(물결 사이) 기다림이 풀려 떨어지지 않는다
  audio.setIntensity(2);
  advance(AUDIO_STAGE.rise + 0.1);
  audio.setIntensity(1);
  advance(2);
  audio.setIntensity(2);
  advance(AUDIO_STAGE.hold);
  audio.setIntensity(2);
  assert.equal(audio.status().stage.level, 2);
  // 매 프레임 같은 값이면 자동화를 새로 쌓지 않는다
  const events = gains.map(gain => gain.gain.events.length);
  for (let i = 0; i < 60; i++) { advance(1 / 60); audio.setIntensity(2); }
  assert.deepEqual(gains.map(gain => gain.gain.events.length), events);
  // 어디서 방향을 바꿔도 지금 계산값에서 이어 가 튀지 않는다
  gains.forEach((gain, i) => assertContinuous(gain.gain, `${AUDIO_STAGE.stems[i]} 음량`));
  stems.filter(source => source.outputs[0].frequency).forEach(source => assertContinuous(source.outputs[0].frequency, '층 저역통과'));
});

test('HUD 연결이 없어도 사건 신호만으로 긴장도가 오르고, 신호가 끝나면 스스로 내려온다', async () => {
  const timers = manualTimers();
  const { audio, advance } = await unlocked({ setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout });
  audio.setNight('orchard');
  audio.music('rescue');
  assert.equal(audio.status().stage.level, 1, 'HUD가 없으면 1단계(층 셋)');
  playCue(audio, { type: 'waveWarning', kind: 'ring' }, ORCHARD);
  assert.equal(audio.status().stage.level, 2);
  playCue(audio, { type: 'eliteSpawn', kind: 'moth', x: 1, y: 1 }, ORCHARD);
  assert.equal(audio.status().stage.level, 3);
  // 우두머리를 쓰러뜨리면 짧은 2단계(6초)로 바뀌어 기다렸다가 내려온다
  advance(5);
  playCue(audio, { type: 'eliteKilled', kind: 'moth', x: 1, y: 1 }, ORCHARD);
  assert.equal(audio.status().stage.pulse, 2);
  advance(AUDIO_STAGE.hold + 0.1);
  timers.flush();
  assert.equal(audio.status().stage.level, 2);
  advance(6);
  timers.flush();
  advance(AUDIO_STAGE.hold + 0.1);
  timers.flush();
  assert.equal(audio.status().stage.level, 1, '신호가 끝나면 1단계');
  // 장면 전환(main의 music)은 긴장도·신호를 처음으로
  playCue(audio, { type: 'lighthouseLow', hp: 10, maxHp: 30 }, ORCHARD);
  assert.equal(audio.status().stage.level, 3);
  audio.music('rescue');
  assert.equal(audio.status().stage.level, 1);
  assert.equal(audio.status().stage.pulse, 0);
});

test('중간 보스: 등장 사건에 곡이 빠르게 바뀌고, 격파 뒤에는 격파 소리가 지나간 다음 과수원 층이 지금 긴장도로 돌아온다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  audio.setIntensity(1);
  advance(3);
  playCue(audio, { type: 'midbossWarning', x: 1, y: 1 }, ORCHARD);
  assert.equal(audio.status().stage.level, 3, '예고 동안 긴장');
  assert.equal(ctx.bufferSources.filter(source => /horn-sting/.test(source.buffer?.url || '')).length, 1, '경고 나팔');
  advance(5);
  playCue(audio, { type: 'midbossSpawn', x: 1, y: 1, hp: 1800 }, ORCHARD);
  assert.equal(audio.status().track, 'midboss');
  const theme = ctx.bufferSources.filter(source => /midboss-theme/.test(source.buffer?.url || ''));
  assert.equal(theme.length, 1);
  assert.ok(theme[0].loop && Math.abs(theme[0].buffer.duration - (60 / 144) * 48) < 1e-9);
  assert.equal(ctx.bufferSources.filter(source => /midboss-sting/.test(source.buffer?.url || '')).length, 1, '등장 징글');
  for (let i = 0; i < 30; i++) { advance(1 / 60); audio.setIntensity(4, { midboss: true }); }
  assert.equal(audio.status().track, 'midboss');
  advance(20);
  const before = ctx.bufferSources.length;
  playCue(audio, { type: 'midbossKilled', x: 1, y: 1 }, ORCHARD);
  assert.equal(audio.status().track, 'stage');
  const stems = stemSources(ctx, before);
  assert.equal(stems.length, 4);
  assert.ok(Math.abs(stems[0].startedAt - (ctx.currentTime + 1.0)) < 1e-9, '격파 소리 뒤(1초)에 들어온다');
  // 같은 프레임의 HUD(이미 중간 보스 없음)로 바로 맞춘다
  audio.setIntensity(2);
  assert.equal(audio.status().stage.level, 2);
  // 격파 뒤에 HUD가 잠깐 '중간 보스 있음'을 말해도 다시 중간 보스 곡으로 가지 않는다
  audio.setIntensity(4, { midboss: true });
  assert.equal(audio.status().track, 'stage');
  // 사건을 놓쳐도: HUD가 중간 보스를 알리면 중간 보스 곡, 2.5초 넘게 없다고 하면 층으로
  audio.music('rescue');
  audio.setIntensity(4, { midboss: true });
  assert.equal(audio.status().track, 'midboss');
  for (let i = 0; i < 60 * 3; i++) { advance(1 / 60); audio.setIntensity(1); }
  assert.equal(audio.status().track, 'stage');
  // 보스가 와서 떠나는 경우(midbossLeave)도 층으로
  audio.music('rescue');
  playCue(audio, { type: 'midbossSpawn' }, ORCHARD);
  assert.equal(audio.status().track, 'midboss');
  playCue(audio, { type: 'midbossLeave', x: 1, y: 1 }, ORCHARD);
  assert.equal(audio.status().track, 'stage');
});

test('보스(HUD 또는 예고 사건)는 보스곡, 다른 장면 곡에는 긴장도가 손대지 않는다. 갯마을도 같은 규칙이다', async () => {
  const { audio, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  audio.setIntensity(2, { boss: true });
  assert.equal(audio.status().track, 'battle', '예고 사건을 놓쳐도 HUD가 보스를 알리면');
  audio.music('rescue');
  playCue(audio, { type: 'bossWarning', boss: 'beetle' }, ORCHARD);
  assert.equal(audio.status().track, 'battle');
  audio.setIntensity(3);
  assert.equal(audio.status().track, 'battle');
  playCue(audio, { type: 'dawn' }, ORCHARD);
  advance(1);
  audio.setIntensity(4, { midboss: true });
  assert.equal(audio.status().wanted, 'rest');
  audio.music('rest');
  audio.setIntensity(3, { midboss: true });
  assert.equal(audio.status().track, 'rest');
  await audio.setNight('shore');
  audio.music('rescue');
  assert.equal(audio.status().track, 'shoreStage');
  audio.setIntensity(3, { midboss: true });
  assert.equal(audio.status().track, 'shoreBoss', 'v0.34 갯마을 막 보스는 제 곡이 있다');
  audio.setIntensity(3, { boss: true });
  assert.equal(audio.status().track, 'shoreLast', '이무기 곡');
});

test('층 하나를 못 받으면 옛 구조곡, 중간 보스 곡을 못 받으면 층의 4단계 섞음으로 대신하고, file:// 대체 재생은 곡 요소를 쓴다', async () => {
  const noTension = async url => (/orchard-tension/.test(url) ? { ok: false, status: 404 } : fakeFetch(url));
  const a = await unlocked({ fetch: noTension });
  a.audio.setNight('orchard');
  a.audio.music('rescue');
  assert.equal(a.audio.status().track, 'rescue');
  assert.equal(a.audio.status().fallback, false);
  assert.ok(a.audio.status().failed.includes('stageTension'));
  const noTheme = async url => (/midboss-theme/.test(url) ? { ok: false, status: 404 } : fakeFetch(url));
  const b = await unlocked({ fetch: noTheme });
  b.audio.setNight('orchard');
  b.audio.music('rescue');
  playCue(b.audio, { type: 'midbossSpawn' }, ORCHARD);
  b.audio.setIntensity(4, { midboss: true });
  b.advance(AUDIO_STAGE.rise + 0.1);
  assert.equal(b.audio.status().track, 'stage');
  assert.equal(b.audio.status().stage.level, 4);
  assert.ok(Math.abs(b.audio.status().stage.mix.tension - AUDIO_STAGE.levels[4].tension) < 1e-6);
  // file://: 받기가 모두 막히면 곡은 <audio> 요소(옛 구조곡 → 중간 보스 곡), 징글도 요소로 한 번
  const played = [];
  class FakeElement {
    constructor(src) { this.src = src; this.loop = false; this.volume = 1; this.currentTime = 0; }
    play() { played.push(this.src); return Promise.resolve(); }
    pause() {}
    addEventListener() {}
  }
  const c = await unlocked({ fetch: async () => ({ ok: false, status: 0 }), Audio: FakeElement });
  assert.equal(c.audio.status().fallback, true);
  c.audio.setNight('orchard');
  c.audio.music('rescue');
  assert.equal(c.audio.status().track, 'rescue');
  playCue(c.audio, { type: 'midbossSpawn' }, ORCHARD);
  assert.equal(c.audio.status().track, 'midboss');
  playCue(c.audio, { type: 'levelUp', level: 3 }, ORCHARD);
  assert.ok(played.some(src => /rescue-theme/.test(src)) && played.some(src => /midboss-theme/.test(src)));
  assert.ok(played.some(src => /midboss-sting/.test(src)) && played.some(src => /levelup-sting/.test(src)), '징글 요소');
});

test('v0.19 징글: 레벨업·진화·상자(룰렛 뒤)·물결 나팔·등대 경보·중간 보스 등장은 미리 만든 음원을 효과음 버스로 울린다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  const stings = file => ctx.bufferSources.filter(source => source.buffer?.url === `assets/audio/${file}`);
  // 레벨업: 한 프레임에 둘 올라도 한 번
  playCue(audio, { type: 'levelUp', level: 2 }, ORCHARD);
  playCue(audio, { type: 'levelUp', level: 3 }, ORCHARD);
  assert.equal(stings(STING_FILES.levelup[0]).length, 1);
  assert.equal(audio.status().lastSting, 'levelup');
  advance(2);
  audio.setMusic(false);
  playCue(audio, { type: 'levelUp', level: 4 }, ORCHARD);
  assert.equal(stings(STING_FILES.levelup[0]).length, 2, '음악을 꺼도 들린다(게임 반응)');
  audio.setMusic(true);
  // 금빛 창의 무기 진화 카드는 종 하나만, 이어지는 evolved가 진화 팡파르 + 무기 동기
  advance(4);
  const card = made(ctx, () => playCue(audio, { type: 'cardChosen', id: 'evo:meteor', kind: 'evolve', cat: 'evolution' }, ORCHARD));
  assert.ok(card < 10, `카드 선택 음성 ${card}(금빛 펼침 없음)`);
  const evo = made(ctx, () => playCue(audio, { type: 'evolved', id: 'meteor', card: 'evo:meteor' }, ORCHARD));
  assert.equal(stings(STING_FILES.evolve[0]).length, 1);
  assert.ok(evo >= 4, `진화 음성 ${evo}`);
  assert.ok(audio.status().duck.depth >= 0.7, '진화는 음악을 크게 낮춘다');
  // 상자: 틱이 점점 느려지다 AUDIO_CHEST.spin초에 멈추고 당첨 징글. 여는 동안 음악은 멀리.
  for (const [gold, file, spin] of [[false, STING_FILES.chest[0], AUDIO_CHEST.spin], [true, STING_FILES.chestGold[0], AUDIO_CHEST.spinGold]]) {
    advance(4);
    const before = ctx.oscillators.length;
    playCue(audio, { type: 'chestOpened', gold, x: 1, y: 1, rewards: [] }, ORCHARD);
    const flourish = stings(file);
    assert.equal(flourish.length, 1);
    assert.ok(Math.abs(flourish[0].startedAt - (ctx.currentTime + spin)) < 1e-9, `당첨은 ${spin}초 뒤`);
    const ticks = ctx.oscillators.slice(before).filter(osc => [784, 880].some(f => Math.abs(osc.pitch - f) < 1)).map(osc => osc.startedAt);
    assert.ok(ticks.length >= 10, `틱 ${ticks.length}`);
    const gaps = ticks.slice(1).map((t, i) => t - ticks[i]);
    assert.ok(gaps.every((gap, i) => i === 0 || gap > gaps[i - 1]), '점점 느려진다');
    assert.ok(ticks.at(-1) < ctx.currentTime + spin, '당첨 전에 멈춘다');
    assert.equal(audio.status().focus, true);
    playCue(audio, { type: 'chestClaimed' }, ORCHARD);
    await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(audio.status().focus, false);
  }
  // 물결 예고: 에워쌈은 나팔, 돌진은 북 굴림(나팔 없음), 섞임은 나팔 + 북 굴림
  const horn = () => stings(STING_FILES.horn[0]).length;
  advance(4);
  let hornBefore = horn();
  playCue(audio, { type: 'waveWarning', kind: 'ring' }, ORCHARD);
  assert.equal(horn(), hornBefore + 1);
  advance(4);
  hornBefore = horn();
  let osc = ctx.oscillators.length;
  playCue(audio, { type: 'waveWarning', kind: 'surge' }, ORCHARD);
  assert.equal(horn(), hornBefore, '돌진은 나팔 없이');
  assert.ok(ctx.oscillators.slice(osc).filter(o => o.pitch > 110 && o.pitch < 126).length >= 8, '빨라지는 북 굴림');
  advance(4);
  osc = ctx.oscillators.length;
  playCue(audio, { type: 'waveWarning', kind: 'mixed' }, ORCHARD);
  assert.equal(horn(), hornBefore + 1);
  assert.ok(ctx.oscillators.slice(osc).filter(o => o.pitch > 110 && o.pitch < 126).length >= 5, '섞임은 나팔 뒤 북 굴림');
  // 등대 위험: 경보 징글을 등대 쪽으로
  advance(4);
  const panners = ctx.panners.length;
  playCue(audio, { type: 'lighthouseLow', x: 900, y: 500, hp: 11, maxHp: 30 }, { ...ORCHARD, player: { x: 300, y: 700 } });
  const alarm = stings(STING_FILES.alarm[0]);
  assert.equal(alarm.length, 1);
  const panner = ctx.panners.slice(panners).find(node => alarm[0].outputs[0].outputs.includes(node));
  assert.ok(panner && panner.pan.value > 0.3, '오른쪽 등대');
  // 중간 보스 등장
  advance(4);
  playCue(audio, { type: 'midbossSpawn', x: 1, y: 1 }, ORCHARD);
  assert.equal(stings(STING_FILES.midbossSting[0]).length, 1);
  assert.ok(audio.status().voices <= 44);
});

test('징글 음원을 못 받으면 같은 순간을 합성으로 대신한다(음악은 버퍼로 계속)', async () => {
  const noStings = async url => (/-(levelup|evolve|chest|chestgold|horn|alarm|midboss)-sting/.test(url) ? { ok: false, status: 404 } : fakeFetch(url));
  const { audio, ctx, advance } = await unlocked({ fetch: noStings });
  assert.equal(audio.status().fallback, false);
  audio.setNight('orchard');
  audio.music('rescue');
  assert.equal(audio.status().track, 'stage');
  const oscillators = fn => { const before = ctx.oscillators.length; fn(); return ctx.oscillators.length - before; };
  for (const [event, least] of [
    [{ type: 'levelUp', level: 2 }, 8], [{ type: 'evolved', id: 'turret' }, 12], [{ type: 'chestOpened', gold: false }, 12], [{ type: 'chestOpened', gold: true }, 20],
    [{ type: 'waveWarning', kind: 'ring' }, 8], [{ type: 'lighthouseLow', hp: 10, maxHp: 30 }, 8], [{ type: 'midbossSpawn' }, 3], [{ type: 'midbossWarning' }, 6],
  ]) {
    advance(6);
    const count = oscillators(() => playCue(audio, { x: 1, y: 1, ...event }, ORCHARD));
    assert.ok(count >= least, `${event.type}${event.gold ? '(금빛)' : ''} 합성 ${count}`);
  }
  assert.equal(ctx.bufferSources.filter(source => /-sting\.flac/.test(source.buffer?.url || '') && !/gold-sting|dawn-sting/.test(source.buffer.url)).length, 0);
});

test('실제 과수원 밤(도담, 진화 무기)을 main.js처럼 HUD 긴장도와 함께 흘려도 예외 없이 상한 안에 머물고 과수원 층이 흐른다', async () => {
  const { audio, ctx, advance } = await unlocked();
  const state = startNight({ seed: 21, firstNight: false, runIndex: 6, experiment: 'builder', night: 'orchard' });
  audio.setNight(state.night.id);
  audio.music('rescue');
  const bot = createBot(STRATEGIES.balanced);
  const levels = new Set();
  let maxVoices = 0;
  for (let i = 0; i < 60 * 120 && state.phase !== 'ended'; i++) {
    if (i === 60 * 25 && state.cards?.owned) {
      for (const id of ['turret', 'mine', 'totem', 'scarecrow']) state.cards.owned[id] = 3;
      state.cards.evolved = { ...(state.cards.evolved || {}), turret: true, mine: true, totem: true, scarecrow: true };
    }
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
  assert.ok(levels.has(0) && levels.has(1), `지난 단계 ${[...levels]}`);
  assert.equal(audio.status().track, 'stage');
  assert.ok(ctx.created.sources > 200);
});

// ── 음원(render-music.mjs 결과) ──
function readWav(file) {
  const data = flacToWav(readFileSync(asset(file)));
  assert.equal(data.toString('ascii', 0, 4), 'RIFF', file);
  assert.equal(data.toString('ascii', 8, 16), 'WAVEfmt ', file);
  assert.equal(data.readUInt16LE(20), 1, `${file} PCM`);
  assert.equal(data.readUInt16LE(34), 16, `${file} 16비트`);
  assert.equal(data.toString('ascii', 36, 40), 'data', file);
  const channels = data.readUInt16LE(22);
  const rate = data.readUInt32LE(24);
  const frames = data.readUInt32LE(40) / (channels * 2);
  const x = new Float32Array(frames);
  for (let i = 0; i < frames; i++) x[i] = data.readInt16LE(44 + i * channels * 2) / 32768;
  return { channels, rate, frames, x, bytes: data.length };
}
const peakOf = x => x.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
// K가중 통합 음량(BS.1770, 400ms 블록, 절대 -70·상대 -10 게이팅). 같은 계산으로 곡끼리 비교한다.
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
// 루프 이음매(끝 → 처음)의 표본 차가 곡 안의 표본 차 분포에서 튀지 않는가(상위 0.1% 안)
function seamOk(x) {
  const diffs = new Float32Array(x.length - 1);
  for (let i = 1; i < x.length; i++) diffs[i - 1] = Math.abs(x[i] - x[i - 1]);
  const sorted = Float32Array.from(diffs).sort();
  return Math.abs(x[0] - x[x.length - 1]) <= sorted[Math.floor(sorted.length * 0.999)];
}

test('과수원 층 음원 4개: 22050Hz 모노 16비트, 정확히 같은 길이(120BPM 64박 = 705600표본), 클리핑 없음, 루프 이음매가 튀지 않는다', () => {
  const stems = AUDIO_STAGE.stems.map(stem => ({ stem, ...readWav(`afterlight-orchard-${stem}.flac`) }));
  for (const { stem, channels, rate, frames, x } of stems) {
    assert.equal(channels, 1, stem);
    assert.equal(rate, 22050, stem);
    assert.equal(frames, Math.round((60 / AUDIO_STAGE.bpm) * AUDIO_STAGE.beats * 22050), `${stem} 길이`);
    const peak = peakOf(x);
    assert.ok(peak > 0.1 && peak < 0.99, `${stem} 최고점 ${peak}`);
    assert.ok(seamOk(x), `${stem} 이음매`);
  }
  // 가장 큰 단계(층 음량 최대)를 모두 더해도 지나치게 크지 않다(마스터 압축기·리미터가 받는 범위)
  const loud = new Float32Array(stems[0].frames);
  const spec = AUDIO_STAGE.levels[AUDIO_STAGE.levels.length - 1];
  for (const { stem, x } of stems) for (let i = 0; i < x.length; i++) loud[i] += x[i] * spec[stem];
  assert.ok(peakOf(loud) < 1.4, `4단계 합 최고점 ${peakOf(loud)}`);
});

test('중간 보스 곡·보스곡·장날 북 음원: 정수 박 루프 길이(144BPM 48박, 132BPM 64박, 120BPM 16박), 클리핑 없음, 이음매', () => {
  for (const [file, bpm, beats] of [['afterlight-midboss-theme.flac', 144, 48], ['afterlight-battle-theme.flac', 132, 64], ['afterlight-market-drums.flac', 120, 16]]) {
    const { channels, rate, frames, x } = readWav(file);
    assert.equal(channels, 1, file);
    assert.equal(frames, Math.round((60 / bpm) * beats * rate), `${file} 길이`);
    const peak = peakOf(x);
    assert.ok(peak > 0.5 && peak < 0.95, `${file} 최고점 ${peak}`);
    assert.ok(seamOk(x), `${file} 이음매`);
  }
});

test('v0.19 징글 음원: 길이, 최고점 0.8, 0 근처에서 시작해 0으로 끝난다(딸깍 없음)', () => {
  for (const [name, [file, seconds]] of Object.entries(STING_FILES)) {
    const { channels, rate, frames, x } = readWav(file);
    assert.equal(channels, 1, name);
    assert.ok(Math.abs(frames / rate - seconds) < 0.01, `${name} ${frames / rate}초`);
    assert.ok(Math.abs(peakOf(x) - 0.8) < 0.01, `${name} 최고점 ${peakOf(x)}`);
    assert.ok(Math.abs(x[0]) < 0.01 && Math.abs(x[x.length - 1]) < 0.01, `${name} 시작·끝`);
  }
});

test('새 음원 크기 예산: v0.19에 더한 음원 합이 8MB 이하', () => {
  const total = NEW_FILES.reduce((sum, file) => sum + statSync(asset(file)).size, 0);
  assert.ok(total <= 8_000_000, `새 음원 ${total} bytes`);
});

test('음량: 과수원 1단계 합 = 옛 구조곡 ±1dB, 3단계도 +2dB 안, 중간 보스·보스곡은 구조곡 ±1.5dB(K가중 LUFS)', () => {
  const rescue = readWav('afterlight-rescue-theme.flac');
  const reference = lufs(rescue.x, rescue.rate);
  const stems = Object.fromEntries(AUDIO_STAGE.stems.map(stem => [stem, readWav(`afterlight-orchard-${stem}.flac`).x]));
  const mix = level => {
    const spec = AUDIO_STAGE.levels[level];
    const out = new Float32Array(stems.base.length);
    for (const stem of AUDIO_STAGE.stems) if (!spec[`${stem}Cut`]) for (let i = 0; i < out.length; i++) out[i] += stems[stem][i] * (spec[stem] || 0);
    return out;
  };
  const one = lufs(mix(1), 22050);
  const three = lufs(mix(3), 22050);
  assert.ok(Math.abs(one - reference) <= 1, `1단계 ${one.toFixed(2)} vs 구조곡 ${reference.toFixed(2)}`);
  assert.ok(three >= one && three - one <= 2, `3단계 ${three.toFixed(2)}(1단계 ${one.toFixed(2)})`);
  for (const file of ['afterlight-midboss-theme.flac', 'afterlight-battle-theme.flac']) {
    const { x, rate } = readWav(file);
    const value = lufs(x, rate);
    assert.ok(Math.abs(value - reference) <= 1.5, `${file} ${value.toFixed(2)} vs ${reference.toFixed(2)}`);
  }
});
