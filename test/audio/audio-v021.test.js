// v0.21 「성장과 10분 한 판」 소리 검사(가짜 AudioContext + 실제 음원). 설계: docs/design/afterlight-v021-growth.md §7·§10.2.
// 막 음악(과수원 층 위의 2막·3막 층: 쓸 때 디코딩, 루프 위치 맞추기, 2.5초 올리기, 긴장도 배율), 막 전환 징과 쉼표(등대 종·긴장도 낮추기),
// 마을 테마(setScene, 쓸 때 디코딩·떠나면 놓기), 새 사건 소리(봉인·일어서기·둥지·마을·새 적·왕거미 패턴·전설 무기)와 이름 표,
// 그리고 render-music.mjs가 만든 새 음원(형식·길이·이음매·크기 예산·음량 균형)을 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createAudio, AUDIO_STAGE, AUDIO_ACTS, AUDIO_SCENES, audioActMix } from '../../src/audio/audio.js';
import { playCue, musicIntensity, SCENE_MUSIC } from '../../src/audio/cues.js';
import { FakeContext, NoPannerContext, fakeFetch, fetched, unlocked, paramValueAt } from './fake-audio.js';
import { flacToWav } from '../../scripts/flac.mjs';

const asset = name => new URL(`../../assets/audio/${name}`, import.meta.url);
const ORCHARD = { night: { id: 'orchard', boss: 'beetle' }, player: { x: 500, y: 800 } };
const noteHz = semi => 523.25 * 2 ** (semi / 12);
const settle = () => new Promise(resolve => setTimeout(resolve, 5));
const made = (ctx, fn) => {
  const before = ctx.created.sources;
  fn();
  return ctx.created.sources - before;
};
const stageStems = (ctx, from = 0) => ctx.bufferSources.slice(from).filter(source => /orchard-(base|rhythm|melody|tension)/.test(source.buffer?.url || ''));
const actSources = (ctx, layer, from = 0) => ctx.bufferSources.slice(from).filter(source => source.buffer?.url === `assets/audio/afterlight-orchard-${layer}.flac`);
const stingSources = (ctx, file) => ctx.bufferSources.filter(source => source.buffer?.url === `assets/audio/${file}`);
// 걷어 내지 않은(시작 전에 멈추지 않은) 발진기
const sounding = oscillator => oscillator.stoppedAt === null || oscillator.stoppedAt > oscillator.startedAt;
// playCue가 고른 소리 이름을 모은다(엔진은 그대로 쓴다).
function spyOn(audio) {
  const names = [];
  return { names, audio: { ...audio, play: (name, ...rest) => { names.push(name); return audio.play(name, ...rest); } } };
}
// 수동 타이머: 엔진의 later()를 모아 두었다가 테스트가 직접 부른다(마을 테마 놓기).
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

// 설계 §10.2의 사건과 필드 변형 + PM 추가(쉼표·막 선물·둥지) + 마을 가짜 사건 + 왕거미(kind) + 전설 무기
const QUEEN = ['midbossWarning', 'midbossSpawn', 'midbossCharge', 'midbossRoll', 'midbossNovaCharge', 'midbossNova', 'midbossSpiralCharge', 'midbossSpiral',
  'midbossPhase2', 'midbossKilled', 'midbossLeave'];
const V021_EVENTS = [
  { type: 'actChange', act: 2, name: '한밤' }, { type: 'actChange', act: 3, name: '새벽 직전' },
  { type: 'actBreak', act: 2, dur: 10 }, { type: 'actBreak', act: 3 }, { type: 'actBreak' },
  { type: 'actGift' },
  { type: 'revive' },
  { type: 'sealDrop', weapon: 'orbit', legend: false }, { type: 'sealDrop', weapon: 'milkyway', legend: true }, { type: 'sealDrop' },
  { type: 'sealJoin', weapon: 'orbit' }, { type: 'sealJoin', weapon: 'milkyway', legend: true },
  { type: 'sealBanked', weapon: 'orbit', legend: false }, { type: 'sealBanked', weapon: 'milkyway', legend: true },
  { type: 'sealLost', weapon: 'orbit' },
  { type: 'nestDrop', seal: 'orbit' }, { type: 'nestDrop', seal: null }, { type: 'nestRescue', seal: 'orbit' }, { type: 'nestRescue' }, { type: 'nestGone', seal: 'orbit' }, { type: 'nestGone' },
  ...[1, 3, 5, undefined].map(level => ({ type: 'train', id: 'power', level })),
  { type: 'unseal', weapon: 'orbit', legend: false }, { type: 'unseal', weapon: 'moonHalo', legend: true },
  { type: 'spiderSpit', tx: 300, ty: 600 }, { type: 'spiderSpit' }, { type: 'webLand', r: 46 },
  { type: 'wispBlink' }, { type: 'wispBoom', r: 60 },
  { type: 'boarAim', angle: 1.2 }, { type: 'boarCharge' },
  ...QUEEN.map(type => ({ type, kind: 'queenSpider', dur: 1, count: 5 })),
  ...['milkyway', 'moonHalo', 'fireTower'].map(weapon => ({ type: 'legendFire', weapon })),
  { type: 'moonHaloSlam' }, { type: 'fireTowerBuild' }, { type: 'fireTowerShell' },
].map(event => ({ t: 400, x: 640, y: 520, ...event }));

for (const Context of [FakeContext, NoPannerContext]) {
  test(`v0.21 새 사건이 모두 예외 없이 소리를 낸다(${Context.name})`, async () => {
    const { audio, ctx, advance } = await unlocked({ AudioContext: Context });
    audio.setNight('orchard');
    audio.music('rescue');
    for (const event of V021_EVENTS) {
      advance(5);
      const count = made(ctx, () => assert.doesNotThrow(() => playCue(audio, event, ORCHARD), `${event.type} 예외`));
      assert.ok(count > 0, `${event.type}(${JSON.stringify(event)}) 소리 없음`);
      advance(5);
      assert.doesNotThrow(() => playCue(audio, event), `${event.type} 예외(state 없음)`);
      assert.ok(audio.status().voices <= 44);
    }
    // 1막(판 시작) 막 사건은 소리 없이 지나간다
    advance(5);
    assert.equal(made(ctx, () => playCue(audio, { type: 'actChange', act: 1 }, ORCHARD)), 0);
    for (const name of ['milkywayFlow', 'moonHaloPull', 'fireTowerShot', 'queenFan', 'wispSnuff', 'actBreak']) assert.ok(audio.sounds().includes(name), name);
  });
}

test('잠금 해제 전에도 v0.21 호출이 조용히 지나가고, 기억한 막(3막)의 층은 첫 터치 뒤 붙는다', async () => {
  const locked = createAudio({ AudioContext: FakeContext, fetch: fakeFetch });
  assert.doesNotThrow(() => {
    locked.setNight('orchard');
    locked.music('rescue');
    locked.setAct(3);
    locked.actBreak(10, { act: 3 });
    locked.setIntensity(1, { act: 3 });
    for (const event of V021_EVENTS) playCue(locked, event, ORCHARD);
  });
  assert.equal(locked.status().state, 'locked');
  assert.equal(locked.act(), 3);
  await locked.unlock();
  await settle();
  assert.equal(locked.status().track, 'stage');
  assert.deepEqual(Object.keys(locked.status().stage.acts).sort(), ['act2', 'act3']);
});

test('막 층: 1막·잠금 해제에는 디코딩하지 않고, 2막이 되면 디코딩해 지금 루프 위치에 맞춰 같은 곡 gain에서 0 → 1로 2.5초에 올린다', async () => {
  const { audio, ctx, advance } = await unlocked();
  assert.ok(!audio.status().decoded.some(name => /^stageAct/.test(name)), '1막·제목에서는 막 층 메모리를 쓰지 않는다');
  audio.setNight('orchard');
  audio.music('rescue');
  const stems = stageStems(ctx);
  assert.equal(stems.length, 4);
  advance(5.3);
  audio.setAct(2);
  await settle();
  assert.deepEqual(audio.status().decoded.filter(name => /^stageAct/.test(name)).sort(), ['stageAct2', 'stageAct3'], '2막이 되면 두 막 층을 디코딩');
  assert.equal(actSources(ctx, 'act3').length, 0, '들리지 않을 3막 층은 아직 붙이지 않는다');
  const [layer] = actSources(ctx, 'act2');
  assert.ok(layer && layer.loop);
  assert.equal(layer.buffer.length, stems[0].buffer.length, '과수원 층과 같은 길이');
  const loop = stems[0].buffer.duration;
  assert.ok(Math.abs((((layer.startedAt - stems[0].startedAt) % loop) + loop) % loop - layer.offset) < 1e-6, '지금 루프 위치에서 시작');
  const level = layer.outputs[0];
  assert.equal(level.outputs[0], stems[0].outputs[0].outputs[0], '과수원 층과 같은 곡 gain으로 모인다(곡이 바뀌면 함께 걷힌다)');
  const at = ctx.currentTime;
  assert.ok(paramValueAt(level.gain, at) < 1e-9);
  assert.ok(Math.abs(paramValueAt(level.gain, at + AUDIO_ACTS.fade) - 1) < 1e-6, `${AUDIO_ACTS.fade}초에 걸쳐 올린다`);
  assert.ok(paramValueAt(level.gain, at + AUDIO_ACTS.fade / 2) > 0.3 && paramValueAt(level.gain, at + AUDIO_ACTS.fade / 2) < 0.7);
  advance(AUDIO_ACTS.fade + 0.05);
  assert.deepEqual(audio.status().stage.acts, { act2: 1 });
  // 3막: 한밤 층은 물리고 새벽 직전 층이 들어온다. 긴장도(우두머리 3)가 오르면 막 층은 조금 물린다.
  audio.setAct(3);
  advance(AUDIO_ACTS.fade + 0.05);
  assert.deepEqual(audio.status().stage.acts, audioActMix(3, 1));
  audio.setIntensity(3);
  advance(AUDIO_STAGE.rise + 0.05);
  const three = audio.status().stage.acts;
  for (const name of AUDIO_ACTS.layers) assert.ok(Math.abs(three[name] - audioActMix(3, 3)[name]) < 1e-3, `${name} ${three[name]}`);
  assert.equal(audio.status().stage.act, 3);
  for (const source of actSources(ctx, 'act2').concat(actSources(ctx, 'act3'))) assertContinuous(source.outputs[0].gain, '막 층 음량');
  // 중간 보스 곡에서 돌아오면 막 층도 과수원 층과 같은 시각에 처음부터(offset 0) 목표 음량으로 함께 시작한다.
  advance(3);
  const before = ctx.bufferSources.length;
  playCue(audio, { type: 'midbossSpawn', kind: 'queenSpider', x: 1, y: 1 }, ORCHARD);
  assert.equal(audio.status().track, 'midboss');
  advance(10);
  playCue(audio, { type: 'midbossKilled', kind: 'queenSpider', x: 1, y: 1 }, ORCHARD);
  audio.setIntensity(1);
  assert.equal(audio.status().track, 'stage');
  const again = stageStems(ctx, before);
  const layers = [...actSources(ctx, 'act2', before), ...actSources(ctx, 'act3', before)];
  assert.equal(layers.length, 2);
  assert.ok(layers.every(source => source.startedAt === again[0].startedAt && source.offset === 0), '같은 시각·처음부터');
  // 새 판(장면 전환)은 1막으로: 막 층을 걷는다
  audio.music('rescue');
  assert.equal(audio.status().stage.act, 1);
  advance(1.05);
  assert.ok(Object.values(audio.status().stage.acts).every(value => value === 0), JSON.stringify(audio.status().stage.acts));
});

test('막 전환: actChange는 막 징글을 지금 곡의 다음 박에 울리고 막 층을 올리며, HUD의 막은 징글 없이 층만 맞춘다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  const [stem] = stageStems(ctx);
  advance(7.37);
  playCue(audio, { type: 'actChange', act: 2, name: '한밤' }, ORCHARD);
  const [sting] = stingSources(ctx, 'afterlight-act2-sting.flac');
  assert.ok(sting, '2막 징글');
  const beats = (sting.startedAt - stem.startedAt) / (60 / AUDIO_STAGE.bpm);
  assert.ok(Math.abs(beats - Math.round(beats)) < 1e-6 && sting.startedAt >= ctx.currentTime + 0.05 - 1e-9, `박에 맞춘다(${beats})`);
  assert.ok(Math.abs(sting.outputs[0].gain.value - AUDIO_ACTS.stings[2].gain) < 1e-9);
  assert.equal(audio.status().stage.act, 2);
  assert.ok(audio.status().duck.depth >= 0.4);
  advance(5);
  playCue(audio, { type: 'actChange', act: 3 }, ORCHARD);
  assert.equal(stingSources(ctx, 'afterlight-act3-sting.flac').length, 1, '3막은 제 징글');
  // HUD의 막: 징글 없이 층만
  audio.music('rescue');
  advance(5);
  const stings = ctx.bufferSources.filter(source => /act\d-sting/.test(source.buffer?.url || '')).length;
  audio.setIntensity(1, { act: 2 });
  await settle();
  assert.equal(audio.status().stage.act, 2);
  assert.equal(ctx.bufferSources.filter(source => /act\d-sting/.test(source.buffer?.url || '')).length, stings, 'HUD는 징글을 내지 않는다');
  audio.setIntensity(1, { act: undefined });
  assert.equal(audio.status().stage.act, 2, 'act가 없으면 그대로');
  // musicIntensity: hud.act.n이 있을 때만 act를 붙인다(옛 HUD는 그대로)
  assert.equal(musicIntensity({ t: 300, act: { n: 2, name: '한밤', t: 220 } }).act, 2);
  assert.equal(musicIntensity({ t: 500, act: 3 }).act, 3);
  assert.ok(!('act' in musicIntensity({ t: 60 })));
  // 징글 음원이 없으면 합성 징
  const noStings = async url => (/act\d-sting/.test(url) ? { ok: false, status: 404 } : fakeFetch(url));
  const synth = await unlocked({ fetch: noStings });
  synth.audio.setNight('orchard');
  synth.audio.music('rescue');
  const oscillators = synth.ctx.oscillators.length;
  playCue(synth.audio, { type: 'actChange', act: 3 }, ORCHARD);
  assert.ok(synth.ctx.oscillators.length - oscillators >= 8, '합성 징');
});

test('막 사이 쉼표: 등대 종을 막 수만큼 치되 같은 순간 징이 오면 징 다음에, 쉼표 동안 고요 단계로 내렸다가 끝나면 새 막 층과 긴장도를 함께 올린다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  audio.setIntensity(2);
  advance(AUDIO_STAGE.rise + 0.1);
  assert.equal(audio.status().stage.level, 2);
  const from = ctx.oscillators.length;
  // 쉼표 사건이 먼저, 같은 순간 막 사건이 뒤에 와도 종은 징 다음으로 옮겨 간다
  playCue(audio, { type: 'actBreak', act: 2, dur: 10 }, ORCHARD);
  playCue(audio, { type: 'actChange', act: 2, name: '한밤' }, ORCHARD);
  await settle();
  const [sting] = stingSources(ctx, 'afterlight-act2-sting.flac');
  const bells = ctx.oscillators.slice(from).filter(osc => Math.abs(osc.pitch - 220) < 1e-6);
  const live = bells.filter(sounding).sort((a, b) => a.startedAt - b.startedAt);
  assert.equal(live.length, 2, `2막은 종 두 번(${bells.length}개 중 살아 있는 것)`);
  assert.ok(live[0].startedAt >= sting.startedAt + AUDIO_ACTS.rest.afterJing - 1e-6, '징 다음 종');
  assert.ok(Math.abs(live[1].startedAt - live[0].startedAt - AUDIO_ACTS.rest.gap) < 1e-6);
  assert.ok(bells.length > live.length, '먼저 예약한 종은 걷어 냈다');
  // 쉼표 동안: HUD가 물결(2)이어도 고요 단계, 새 막 층은 아직
  advance(AUDIO_ACTS.rest.fall + 0.05);
  audio.setIntensity(2);
  assert.equal(audio.status().stage.level, 0);
  assert.equal(audio.status().stage.mix.tension, 0);
  assert.equal(audio.status().stage.cut.rhythm, AUDIO_STAGE.levels[0].rhythmCut);
  assert.ok(audio.status().stage.rest > 8);
  assert.deepEqual(audio.status().stage.acts, {}, '한밤 층은 쉼표가 끝날 때');
  // 쉼표 끝: 긴장도와 막 층이 같은 시간(fade)에 함께 오른다
  advance(10 - AUDIO_ACTS.rest.fall);
  audio.setIntensity(2);
  assert.equal(audio.status().stage.rest, 0);
  assert.equal(audio.status().stage.level, 2);
  advance(AUDIO_ACTS.fade / 2);
  const half = audio.status().stage;
  assert.ok(half.acts.act2 > 0.2 && half.acts.act2 < 0.7 && half.mix.tension > 0.2 && half.mix.tension < 0.6, JSON.stringify(half));
  advance(AUDIO_ACTS.fade / 2 + 0.05);
  assert.ok(Math.abs(audio.status().stage.acts.act2 - audioActMix(2, 2).act2) < 1e-6);
  assert.ok(Math.abs(audio.status().stage.mix.tension - AUDIO_STAGE.levels[2].tension) < 1e-6);
  // 3막 쉼표(징이 3초 전에 지나감): 종 세 번을 바로. 막 선물 카드가 열린 동안(판 시간이 거의 멈춤)은 쉼표가 끝나지 않고 그만큼 늦어진다.
  playCue(audio, { type: 'actChange', act: 3 }, ORCHARD);
  advance(3);
  const from3 = ctx.oscillators.length;
  playCue(audio, { type: 'actBreak', act: 3, dur: 10 }, ORCHARD);
  const bells3 = ctx.oscillators.slice(from3).filter(osc => Math.abs(osc.pitch - 220) < 1e-6);
  assert.equal(bells3.length, 3);
  assert.ok(bells3[0].startedAt - ctx.currentTime < 0.1, '징이 지나갔으면 바로');
  advance(2);
  playCue(audio, { type: 'actGift' }, ORCHARD);
  audio.setFocus(true);
  advance(9);
  audio.setIntensity(2);
  assert.equal(audio.status().stage.level, 0, '카드가 열린 동안은 쉼표가 이어진다');
  audio.setFocus(false);
  assert.ok(Math.abs(audio.status().stage.rest - 8) < 1e-6, `열려 있던 9초만큼 늦어진다(${audio.status().stage.rest})`);
  advance(8.05);
  audio.setIntensity(2);
  assert.equal(audio.status().stage.level, 2);
  for (const source of stageStems(ctx)) assertContinuous((source.outputs[0].frequency ? source.outputs[0].outputs[0] : source.outputs[0]).gain, '층 음량');
});

test('왕거미: 왕밤송이와 같은 사건 이름에 kind queenSpider가 붙으면 패턴마다 다른 소리, 왕밤송이는 그대로', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  const spy = spyOn(audio);
  const expected = {
    midbossWarning: 'queenWarning', midbossSpawn: 'queenSpawn', midbossCharge: 'queenPullCharge', midbossRoll: 'queenPull',
    midbossNovaCharge: 'queenFanCharge', midbossNova: 'queenFan', midbossSpiralCharge: 'queenSummonCharge', midbossSpiral: 'queenSummon',
    midbossPhase2: 'queenPhase2', midbossKilled: 'queenKilled', midbossLeave: 'queenLeave',
  };
  for (const [type, sound] of Object.entries(expected)) {
    advance(4);
    spy.names.length = 0;
    playCue(spy.audio, { type, kind: 'queenSpider', x: 600, y: 500, dur: 1, count: 5 }, ORCHARD);
    assert.deepEqual(spy.names, [sound], type);
    advance(4);
    spy.names.length = 0;
    playCue(spy.audio, { type, kind: 'kingBurr', x: 600, y: 500 }, ORCHARD);
    assert.deepEqual(spy.names, [type], `${type} 왕밤송이`);
  }
  // 등장은 중간 보스 징글을 4도 아래(0.75배)로, 왕밤송이는 원래 빠르기
  advance(4);
  playCue(audio, { type: 'midbossSpawn', kind: 'queenSpider' }, ORCHARD);
  const spawn = stingSources(ctx, 'afterlight-midboss-sting.flac');
  assert.equal(spawn[spawn.length - 1].playbackRate.value, 0.75);
  assert.equal(audio.status().track, 'midboss', '왕거미도 중간 보스 곡');
  // 거미줄 부채는 덩이 수만큼 '퉤'가 왼쪽에서 오른쪽으로
  advance(4);
  const from = ctx.oscillators.length;
  playCue(audio, { type: 'midbossNova', kind: 'queenSpider', count: 5, x: 500, y: 500 }, ORCHARD);
  const spits = ctx.oscillators.slice(from).filter(osc => osc.pitch > 400 && osc.pitch < 560);
  assert.equal(spits.length, 5);
});

test('전설 무기: 사건 → 소리 표(한곳)를 따르고, 은하수는 자주 와도 1.6초에 한 번만 작게 얹는다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  const spy = spyOn(audio);
  const expected = [[{ type: 'legendFire', weapon: 'milkyway' }, 'milkywayFlow'], [{ type: 'legendFire', weapon: 'moonHalo' }, 'moonHaloPull'],
    [{ type: 'legendFire', weapon: 'fireTower' }, 'fireTowerShot'], [{ type: 'moonHaloSlam' }, 'moonHaloSlam'], [{ type: 'fireTowerBuild' }, 'fireTowerBuild'],
    [{ type: 'fireTowerShell' }, 'fireTowerShell']];
  for (const [event, sound] of expected) {
    advance(3);
    spy.names.length = 0;
    playCue(spy.audio, { x: 600, y: 500, ...event }, ORCHARD);
    assert.deepEqual(spy.names, [sound], JSON.stringify(event));
  }
  spy.names.length = 0;
  playCue(spy.audio, { type: 'legendFire', weapon: 'nothing' }, ORCHARD);
  assert.deepEqual(spy.names, [], '모르는 무기는 소리 없음');
  // 은하수: 0.1초마다 5초 동안 와도 새로 얹는 소리는 네 번 안쪽, 가장 큰 음량 0.02 이하
  advance(3);
  const gains = ctx.gains.length;
  let sounded = 0;
  for (let i = 0; i < 50; i++) {
    if (made(ctx, () => playCue(audio, { type: 'legendFire', weapon: 'milkyway', x: 500, y: 800 }, ORCHARD)) > 0) sounded++;
    advance(0.1);
  }
  assert.ok(sounded >= 3 && sounded <= 4, `은하수 ${sounded}번`);
  const peak = Math.max(...ctx.gains.slice(gains).flatMap(node => node.gain.events.filter(e => e[0] === 'exp').map(e => e[1])));
  assert.ok(peak <= 0.02, `은하수 최고 음량 ${peak}`);
});

test('도깨비불 심지: 순간이동 뒤 틱이 점점 빨라지며 오르고, 심지 동안 잡히면(폭발 처치여도) 틱을 걷고 꺼지는 소리, 터지면 남은 틱을 걷는다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  advance(2);
  const ticksOf = from => ctx.oscillators.slice(from).filter(osc => osc.type === 'triangle' && [14, 16, 19, 21, 24, 26].some(semi => Math.abs(osc.pitch - noteHz(semi)) < 1e-6));
  let from = ctx.oscillators.length;
  playCue(audio, { type: 'wispBlink', x: 640, y: 500 }, ORCHARD);
  const ticks = ticksOf(from);
  assert.equal(ticks.length, 6);
  const gaps = ticks.slice(1).map((osc, i) => osc.startedAt - ticks[i].startedAt);
  assert.ok(gaps.every((gap, i) => i === 0 || gap < gaps[i - 1]), `점점 빨라진다 ${gaps.map(g => g.toFixed(3))}`);
  assert.ok(ticks.every((osc, i) => i === 0 || osc.pitch > ticks[i - 1].pitch), '점점 오른다');
  assert.ok(ticks[5].startedAt - ticks[0].startedAt < 0.9, '터지기(0.9초) 전에');
  advance(0.4);
  const snuff = made(ctx, () => playCue(audio, { type: 'enemyKilled', kind: 'wisp', cause: 'burst', x: 650, y: 505, combo: 1 }, ORCHARD));
  assert.ok(snuff > 0, '꺼지는 소리');
  assert.ok(ticks.slice(3).every(osc => osc.stoppedAt <= ctx.currentTime + 0.05), '남은 틱을 걷는다');
  // 심지가 없던 도깨비불(폭발 처치)은 소리 없음
  advance(2);
  assert.equal(made(ctx, () => playCue(audio, { type: 'enemyKilled', kind: 'wisp', cause: 'burst', x: 100, y: 100 }, ORCHARD)), 0);
  // 터짐: 일찍 터져도 남은 틱을 걷고 폭발음
  from = ctx.oscillators.length;
  playCue(audio, { type: 'wispBlink', x: 300, y: 300 }, ORCHARD);
  const second = ticksOf(from);
  advance(0.3);
  assert.ok(made(ctx, () => playCue(audio, { type: 'wispBoom', x: 300, y: 300, r: 60 }, ORCHARD)) > 0);
  assert.ok(second.slice(2).every(osc => osc.stoppedAt <= ctx.currentTime + 0.05));
  // 동시에 셋까지만 틱을 예약한다(음성 예산)
  advance(2);
  from = ctx.oscillators.length;
  for (let i = 0; i < 5; i++) playCue(audio, { type: 'wispBlink', x: 100 + i * 200, y: 300 }, ORCHARD);
  assert.equal(ticksOf(from).length, 18);
  assert.ok(audio.status().voices <= 44);
});

test('봉인 상자·일어서기·둥지·막 선물: 맡김은 큰 징글(전설은 금빛 종을 5도 위로), 잃음·사라짐은 작고 부드럽게, 막 선물은 레벨업과 다르게', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  advance(2);
  playCue(audio, { type: 'sealBanked', weapon: 'orbit', legend: false }, ORCHARD);
  const [seal] = stingSources(ctx, 'afterlight-seal-sting.flac');
  assert.ok(seal && Math.abs(seal.outputs[0].gain.value - 0.95) < 1e-9);
  assert.ok(Math.abs(seal.startedAt - (ctx.currentTime + 0.12)) < 1e-9, '맡기기 폭발 바로 뒤');
  assert.ok(audio.status().duck.depth >= 0.6, '음악을 크게 낮춘다');
  advance(3);
  const golds = stingSources(ctx, 'afterlight-gold-sting.flac').length;
  playCue(audio, { type: 'sealBanked', weapon: 'milkyway', legend: true }, ORCHARD);
  const gold = stingSources(ctx, 'afterlight-gold-sting.flac');
  assert.equal(gold.length, golds + 1);
  assert.equal(gold[gold.length - 1].playbackRate.value, 1.5);
  advance(3);
  const plain = made(ctx, () => playCue(audio, { type: 'sealDrop', legend: false, x: 600, y: 500 }, ORCHARD));
  advance(3);
  assert.ok(made(ctx, () => playCue(audio, { type: 'sealDrop', legend: true, x: 600, y: 500 }, ORCHARD)) > plain, '전설 봉인은 금빛 펼침');
  advance(3);
  playCue(audio, { type: 'sealLost', weapon: 'orbit', x: 600, y: 500 }, ORCHARD);
  assert.ok(audio.status().duck.depth <= 0.3, '꾸짖지 않게 얕게');
  // 둥지: 봉인이 있으면 봉인 반짝임이 더해지고, 사라짐은 작게
  advance(3);
  const nest = made(ctx, () => playCue(audio, { type: 'nestDrop', x: 600, y: 500, seal: null }, ORCHARD));
  advance(3);
  assert.ok(made(ctx, () => playCue(audio, { type: 'nestDrop', x: 600, y: 500, seal: 'orbit' }, ORCHARD)) > nest);
  advance(3);
  const gains = ctx.gains.length;
  playCue(audio, { type: 'nestGone', seal: 'orbit' }, ORCHARD);
  const gonePeak = Math.max(...ctx.gains.slice(gains).flatMap(node => node.gain.events.filter(e => e[0] === 'exp').map(e => e[1])));
  assert.ok(gonePeak <= 0.035, `사라짐은 작게(${gonePeak})`);
  // 막 선물: 레벨업 징글을 쓰지 않고, 대금 두 음 부름(G4 → C5)이 있다
  advance(3);
  const levelups = stingSources(ctx, 'afterlight-levelup-sting.flac').length;
  const from = ctx.oscillators.length;
  playCue(audio, { type: 'actGift' }, ORCHARD);
  assert.equal(stingSources(ctx, 'afterlight-levelup-sting.flac').length, levelups);
  const call = ctx.oscillators.slice(from).filter(osc => osc.type === 'triangle' && [-5, 0].some(semi => Math.abs(osc.pitch - noteHz(semi)) < 1e-6));
  assert.ok(call.length >= 2, '대금 부름');
  // 일어서기: 큰 순간(음악을 낮춘다)
  advance(3);
  assert.ok(made(ctx, () => playCue(audio, { type: 'revive', x: 500, y: 800 }, ORCHARD)) > 10);
  assert.ok(audio.status().duck.depth >= 0.6);
  // 멧돼지 떼: 같은 순간 조준·돌진은 하나로
  advance(3);
  assert.ok(made(ctx, () => playCue(audio, { type: 'boarAim', x: 100, y: 100, angle: 0 }, ORCHARD)) > 0);
  for (let i = 0; i < 3; i++) assert.equal(made(ctx, () => playCue(audio, { type: 'boarAim', x: 120 + i * 30, y: 100, angle: 0 }, ORCHARD)), 0);
  assert.ok(made(ctx, () => playCue(audio, { type: 'boarCharge' }, ORCHARD)) > 0);
  assert.equal(made(ctx, () => playCue(audio, { type: 'boarCharge' }, ORCHARD)), 0);
});

test('마을 테마: setScene("village")에서만 디코딩해 틀고, 떠나면 디코딩 버퍼를 놓되 다시 받지 않으며, 못 읽으면 정비곡', async () => {
  const timers = manualTimers();
  const { audio, ctx } = await unlocked({ setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout });
  assert.equal(SCENE_MUSIC.village, AUDIO_SCENES.village);
  audio.setScene('title');
  assert.equal(audio.status().track, 'rest');
  assert.ok(!audio.status().decoded.includes('village'), '제목에서는 마을 테마를 디코딩하지 않는다');
  audio.setScene('village');
  await settle();
  assert.equal(audio.status().track, 'village');
  const [theme] = ctx.bufferSources.filter(source => /village-theme/.test(source.buffer?.url || ''));
  assert.ok(theme.loop && Math.abs(theme.buffer.duration - 48) < 1e-9);
  const villageFetches = () => fetched.filter(url => /village-theme/.test(url)).length;
  const fetchedBefore = villageFetches();
  audio.setScene('title');
  assert.equal(audio.status().track, 'rest');
  timers.flush();
  assert.ok(!audio.status().decoded.includes('village'), '떠나면 디코딩 버퍼를 놓는다');
  audio.setScene('village');
  await settle();
  assert.equal(audio.status().track, 'village');
  assert.equal(villageFetches(), fetchedBefore, '원본 바이트를 남겨 다시 받지 않는다');
  // 마을에서 판으로: 그 밤의 층, 1막
  audio.setNight('orchard');
  audio.setScene('run');
  assert.equal(audio.status().track, 'stage');
  assert.equal(audio.status().stage.act, 1);
  audio.setScene('nowhere');
  assert.equal(audio.status().track, 'rest', '모르는 장면은 제목 곡');
  // 마을 테마를 못 받으면 정비곡
  const noVillage = async url => (/village-theme/.test(url) ? { ok: false, status: 404 } : fakeFetch(url));
  const broken = await unlocked({ fetch: noVillage });
  broken.audio.setScene('village');
  await settle();
  assert.equal(broken.audio.status().track, 'rest');
});

test('마을 소리: 훈련 구매는 단계가 오를수록 높은 종, 봉인 풀기는 망치 두 번 뒤 풀림(전설은 더 크게)', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setScene('village');
  await settle();
  const tops = [1, 2, 3, 4, 5].map(level => {
    advance(2);
    const from = ctx.oscillators.length;
    playCue(audio, { type: 'train', id: 'power', level });
    return Math.max(...ctx.oscillators.slice(from).filter(osc => osc.type === 'triangle').map(osc => osc.pitch));
  });
  assert.ok(tops.every((top, i) => i === 0 || top > tops[i - 1]), `단계별 꼭대기 음 ${tops.map(Math.round)}`);
  advance(2);
  const plain = made(ctx, () => playCue(audio, { type: 'unseal', weapon: 'orbit', legend: false }));
  advance(3);
  assert.ok(made(ctx, () => playCue(audio, { type: 'unseal', weapon: 'moonHalo', legend: true })) > plain);
  const anvils = ctx.oscillators.filter(osc => Math.abs(osc.pitch - 880) < 1e-6 || Math.abs(osc.pitch - 1012) < 1e-6);
  assert.ok(anvils.length >= 4, '망치 두 번(두 판)');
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
const runBiquad = ([b, a], input) => {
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
// 엔진의 층 저역통과(버터워스 2극)와 같은 거름(루프를 두 바퀴 흘려 둘째 바퀴: 이음매 상태를 잇는다)
function lowpassLoop(x, freq) {
  const twice = new Float32Array(x.length * 2);
  twice.set(x);
  twice.set(x, x.length);
  return runBiquad(rbj('lp', freq), twice).slice(x.length);
}
const rbj = (type, freq, rate = 22050) => {
  const w = (2 * Math.PI * freq) / rate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * Math.SQRT1_2);
  return type === 'hp' ? [[(1 + cos) / 2, -(1 + cos), (1 + cos) / 2], [1 + alpha, -2 * cos, 1 - alpha]] : [[(1 - cos) / 2, 1 - cos, (1 - cos) / 2], [1 + alpha, -2 * cos, 1 - alpha]];
};
// 폰 스피커 대역(350Hz~9kHz) RMS dB: 폰에서 실제로 들리는 크기(render-music.mjs의 phoneDbOf와 같은 거름)
function phoneDb(x) {
  const y = runBiquad(rbj('lp', 9000), runBiquad(rbj('hp', 350), runBiquad(rbj('hp', 350), x)));
  let energy = 0;
  for (const v of y) energy += v * v;
  return 10 * Math.log10(energy / y.length + 1e-12);
}
// K가중 통합 음량(BS.1770, 400ms 블록 게이팅)
function lufs(x, rate = 22050) {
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
  const k = runBiquad(hp, runBiquad(shelf, x));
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

const LAYER_FILES = AUDIO_ACTS.layers.map(layer => `afterlight-orchard-${layer}.flac`);
const STINGS = { act2: ['afterlight-act2-sting.flac', 3.2], act3: ['afterlight-act3-sting.flac', 3.0], seal: ['afterlight-seal-sting.flac', 2.4] };
const NEW_FILES = [...LAYER_FILES, 'afterlight-village-theme.flac', ...Object.values(STINGS).map(([file]) => file)];

test('막 층 음원 2개: 과수원 층과 같은 형식(22050Hz 모노 16비트)·같은 길이(120BPM 64박 = 705600표본), 클리핑 없음, 루프 이음매', () => {
  const stem = readWav('afterlight-orchard-base.flac');
  for (const file of LAYER_FILES) {
    const { channels, rate, frames, x } = readWav(file);
    assert.equal(channels, 1, file);
    assert.equal(rate, 22050, file);
    assert.equal(frames, stem.frames, `${file} 길이`);
    assert.equal(frames, Math.round((60 / AUDIO_STAGE.bpm) * AUDIO_STAGE.beats * 22050));
    const peak = peakOf(x);
    assert.ok(peak > 0.05 && peak < 0.99, `${file} 최고점 ${peak}`);
    assert.ok(seamOk(x), `${file} 이음매`);
  }
});

test('마을 테마 음원: 22050Hz 모노 16비트, 40~60초 루프(12/8 60BPM 48박 = 48초), 클리핑 없음, 이음매, 크기는 정비곡과 전 대역·폰 대역 모두 ±1.5dB', () => {
  const { channels, rate, frames, x } = readWav('afterlight-village-theme.flac');
  assert.equal(channels, 1);
  assert.equal(rate, 22050);
  assert.equal(frames, 48 * 22050);
  assert.ok(frames / rate >= 40 && frames / rate <= 60);
  const peak = peakOf(x);
  assert.ok(peak > 0.2 && peak < 0.95, `최고점 ${peak}`);
  assert.ok(seamOk(x), '이음매');
  const rest = readWav('afterlight-rest-theme.flac');
  const full = lufs(x) - lufs(rest.x);
  const phone = phoneDb(x) - phoneDb(rest.x);
  assert.ok(Math.abs(full) <= 1.5, `마을 테마 - 정비곡(전 대역) ${full.toFixed(2)}dB`);
  assert.ok(Math.abs(phone) <= 1.5, `마을 테마 - 정비곡(폰 대역) ${phone.toFixed(2)}dB`);
});

test('v0.21 징글 음원(막 전환 2·봉인 맡김): 길이, 최고점 0.8, 0 근처에서 시작해 0으로 끝난다', () => {
  for (const [name, [file, seconds]] of Object.entries(STINGS)) {
    const { channels, rate, frames, x } = readWav(file);
    assert.equal(channels, 1, name);
    assert.ok(Math.abs(frames / rate - seconds) < 0.01, `${name} ${frames / rate}초`);
    assert.ok(Math.abs(peakOf(x) - 0.8) < 0.01, `${name} 최고점 ${peakOf(x)}`);
    assert.ok(Math.abs(x[0]) < 0.01 && Math.abs(x[x.length - 1]) < 0.01, `${name} 시작·끝`);
  }
});

test('v0.21 새 음원 크기 예산: 막 층 2 + 마을 테마 + 징글 3의 합이 6MB 이하', () => {
  const total = NEW_FILES.reduce((sum, file) => sum + statSync(asset(file)).size, 0);
  assert.ok(total <= 6_000_000, `v0.21 새 음원 ${total} bytes`);
});

test('음량 균형: 막 층이 더해져도 곡 크기는 조금만 오르고(2막 +0.3~2dB, 3막 +0.5~2.5dB, 3막 우두머리도 +3dB 안), 줄어든 강도(고요·싸움)에서도 막 층이 묻히지 않는다', () => {
  const stems = Object.fromEntries(AUDIO_STAGE.stems.map(stem => [stem, readWav(`afterlight-orchard-${stem}.flac`).x]));
  const layers = Object.fromEntries(AUDIO_ACTS.layers.map(layer => [layer, readWav(`afterlight-orchard-${layer}.flac`).x]));
  const length = stems.base.length;
  const cut = new Map();
  const stemsOnly = level => {
    const spec = AUDIO_STAGE.levels[level];
    const out = new Float32Array(length);
    for (const stem of AUDIO_STAGE.stems) {
      if (!spec[stem]) continue;
      const freq = spec[`${stem}Cut`];
      const key = `${stem}@${freq}`;
      if (freq && !cut.has(key)) cut.set(key, lowpassLoop(stems[stem], freq));
      const x = freq ? cut.get(key) : stems[stem];
      for (let i = 0; i < length; i++) out[i] += x[i] * spec[stem];
    }
    return out;
  };
  const layersOnly = (act, level) => {
    const gains = audioActMix(act, level);
    const out = new Float32Array(length);
    for (const layer of AUDIO_ACTS.layers) if (gains[layer]) for (let i = 0; i < length; i++) out[i] += layers[layer][i] * gains[layer];
    return out;
  };
  const mix = (act, level) => {
    const out = stemsOnly(level);
    const extra = layersOnly(act, level);
    for (let i = 0; i < length; i++) out[i] += extra[i];
    return out;
  };
  const one = lufs(mix(1, 1));
  const two = lufs(mix(2, 1)) - one;
  const three = lufs(mix(3, 1)) - one;
  const threeElite = lufs(mix(3, 3)) - one;
  assert.ok(two >= 0.3 && two <= 2, `2막 싸움 +${two.toFixed(2)}dB`);
  assert.ok(three >= 0.5 && three <= 2.5, `3막 싸움 +${three.toFixed(2)}dB`);
  assert.ok(threeElite <= 3, `3막 우두머리 +${threeElite.toFixed(2)}dB`);
  for (const level of [0, 1]) {
    const base = lufs(stemsOnly(level));
    for (const act of [2, 3]) {
      const layer = lufs(layersOnly(act, level)) - base;
      assert.ok(layer >= -12 && layer <= -3, `${act}막 ${level}단계 막 층 대 4갈래 ${layer.toFixed(2)}dB`);
    }
  }
  // 막 전환 징의 재생 크기(AUDIO_ACTS.stings 음량)는 다른 알림 징글(물결 나팔 0.75)과 전 대역·폰 대역 모두 ±3dB 안,
  // 봉인 맡김(0.95)은 폰 대역에서 금빛 상자 당첨음(0.8)보다 작지 않게(크고 기쁘게)
  const hornWav = readWav('afterlight-horn-sting.flac').x;
  const horn = { full: lufs(hornWav) + 20 * Math.log10(0.75), phone: phoneDb(hornWav) + 20 * Math.log10(0.75) };
  for (const n of [2, 3]) {
    const { sting, gain } = AUDIO_ACTS.stings[n];
    const wav = readWav(STINGS[sting][0]).x;
    const full = lufs(wav) + 20 * Math.log10(gain) - horn.full;
    const phone = phoneDb(wav) + 20 * Math.log10(gain) - horn.phone;
    assert.ok(Math.abs(full) <= 3 && Math.abs(phone) <= 3, `${n}막 징글 - 나팔: 전 대역 ${full.toFixed(1)}dB, 폰 ${phone.toFixed(1)}dB`);
  }
  const seal = phoneDb(readWav(STINGS.seal[0]).x) + 20 * Math.log10(0.95);
  const chestGold = phoneDb(readWav('afterlight-chestgold-sting.flac').x) + 20 * Math.log10(0.8);
  assert.ok(seal >= chestGold - 1, `봉인 맡김 폰 ${seal.toFixed(1)} vs 금빛 상자 ${chestGold.toFixed(1)}`);
});
