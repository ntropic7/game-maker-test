// v0.22 「빛을 잇는 밤」 소리 검사(가짜 AudioContext + 실제 음원). 설계: docs/design/afterlight-v022-signature.md §2·§3·§11·§12.2.
// 빛 머금기(시작·끝·덧맡김, 머금은 동안 밝은 탄 소리), 어둠 껍데기(닫힘·팅·금·깨짐 절정), 우리 열림과 붙잡혔던 사람 맡기기,
// 성난 보스, 보스가 쓰러져 막이 넘어갈 때 승리 → 징 → 등대 종 순서, 쉼표 끝(actBreakEnd), 진화 변신, 대장간 강화,
// 그리고 병합된 코어의 왕거미 사건 이름(부채·실 당기기 예고)과 새 음원(껍데기 깨짐 징글)을 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { AUDIO_STAGE, AUDIO_ACTS } from '../../src/audio/audio.js';
import { playCue } from '../../src/audio/cues.js';
import { FakeContext, NoPannerContext, fakeFetch, unlocked } from './fake-audio.js';
import { flacToWav } from '../../scripts/flac.mjs';

const asset = name => new URL(`../../assets/audio/${name}`, import.meta.url);
const noteHz = semi => 523.25 * 2 ** (semi / 12);
const settle = () => new Promise(resolve => setTimeout(resolve, 5));
const ORCHARD = { night: { id: 'orchard', boss: 'beetle' }, player: { x: 500, y: 800 }, t: 200, infusion: null };
const LIT = { ...ORCHARD, infusion: { until: 205, dur: 4, gold: false } };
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
const stingSources = (ctx, file) => ctx.bufferSources.filter(source => source.buffer?.url === `assets/audio/${file}`);
const peakGain = (ctx, from) => Math.max(...ctx.gains.slice(from).flatMap(node => node.gain.events.filter(e => e[0] === 'exp').map(e => e[1])));
const sounding = osc => osc.stoppedAt === null || osc.stoppedAt > osc.startedAt;
function spyOn(audio) {
  const names = [];
  return { names, audio: { ...audio, play: (name, ...rest) => { names.push(name); return audio.play(name, ...rest); } } };
}

const V022_EVENTS = [
  { type: 'infuse', dur: 2.4, n: 3, gold: false }, { type: 'infuse', dur: 12, n: 8, gold: true, captives: 2 }, { type: 'infuse' }, { type: 'infuseEnd' },
  { type: 'shellClose', bossKind: 'kingBurr', bossId: 7, index: 1 }, { type: 'shellClose' }, { type: 'shellPing' }, { type: 'shellCrack', bossId: 7 },
  { type: 'shellBreak', bossKind: 'kingBurr', bossId: 7, index: 1, damage: 168 }, { type: 'shellBreak', bossKind: 'queenSpider', index: 3 },
  { type: 'shellBreak', bossKind: 'moth', index: 1 }, { type: 'shellBreak' },
  { type: 'bossInRange', bossId: 7, bossKind: 'kingBurr' }, { type: 'bossInRange' },
  ...[null, 'rang', 'nuri', 'moru', 'someone'].map(named => ({ type: 'cageOpen', bossKind: 'kingBurr', n: 3, named, index: 1, left: 2 })), { type: 'cageOpen' },
  { type: 'captiveBanked', n: 3, named: [] }, { type: 'captiveBanked', n: 1, named: ['rang'] }, { type: 'captiveBanked' },
  { type: 'bossEnrage', kind: 'kingBurr', id: 7 }, { type: 'bossEnrage' },
  { type: 'forge', weapon: 'split', star: 3 }, { type: 'forge', weapon: 'milkyway', star: 5, legend: true }, { type: 'forge' },
  ...['midbossFanAim', 'midbossFan', 'midbossPullAim', 'midbossPull', 'midbossSummon'].map(type => ({ type, kind: 'queenSpider', dur: 1, targets: [{}, {}, {}, {}, {}] })),
].map(event => ({ t: 200, x: 640, y: 520, ...event }));

for (const Context of [FakeContext, NoPannerContext]) {
  test(`v0.22 새 사건이 모두 예외 없이 소리를 낸다(${Context.name})`, async () => {
    const { audio, ctx, advance } = await unlocked({ AudioContext: Context });
    audio.setNight('orchard');
    audio.music('rescue');
    for (const event of V022_EVENTS) {
      advance(5);
      const count = made(ctx, () => assert.doesNotThrow(() => playCue(audio, event, ORCHARD), `${event.type} 예외`));
      assert.ok(count > 0, `${event.type}(${JSON.stringify(event)}) 소리 없음`);
      advance(5);
      assert.doesNotThrow(() => playCue(audio, event), `${event.type} 예외(state 없음)`);
      assert.ok(audio.status().voices <= 44);
    }
    for (const name of ['infuse', 'infuseEnd', 'shootLit', 'shellClose', 'shellPing', 'shellCrack', 'shellBreak', 'bossInRange', 'cageOpen', 'captiveBanked', 'bossEnrage', 'forge']) {
      assert.ok(audio.sounds().includes(name), name);
    }
  });
}

test('빛을 머금은 동안(state.infusion)의 탄 소리는 밝은 shootLit(4도 위 삼각파, 같은 간격), 끝났거나 없으면 그대로', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  const spy = spyOn(audio);
  for (const [type, state, want] of [
    ['shot', LIT, 'shootLit'], ['fireflies', LIT, 'shootLit'], ['turretShot', LIT, 'shootLit'],
    ['shot', ORCHARD, 'shoot'], ['shot', { ...LIT, t: 205 }, 'shoot'], ['shot', null, 'shoot'],
  ]) {
    advance(1);
    spy.names.length = 0;
    playCue(spy.audio, { type, x: 1, y: 1 }, state);
    assert.deepEqual(spy.names, [want], `${type} ${JSON.stringify(state?.infusion)}`);
  }
  advance(1);
  spy.names.length = 0;
  playCue(spy.audio, { type: 'turretShot', evolved: true }, LIT);
  assert.deepEqual(spy.names, ['phoenixShot'], '불새 포탑은 제 소리');
  advance(1);
  const [lit] = newOscillators(ctx, () => playCue(audio, { type: 'shot' }, LIT));
  advance(1);
  const [plain] = newOscillators(ctx, () => playCue(audio, { type: 'shot' }, ORCHARD));
  assert.equal(lit.type, 'triangle');
  assert.ok(lit.pitch > 1800 && plain.pitch < 1650, `더 밝게(${Math.round(lit.pitch)} vs ${Math.round(plain.pitch)})`); // 4도 위(±8% 흔들림 안에서도 갈린다)
  advance(0.05);
  assert.equal(made(ctx, () => playCue(audio, { type: 'shot' }, LIT)), 0, '사격음과 같은 간격(110ms)이라 더 잦아지지 않는다');
});

test('머금기 시작은 오르는 반짝임(길수록 더 높이, 금빛은 위 반짝임), 머금은 중 덧맡김은 짧게, 끝은 내려가는 숨', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  const rising = oscillators => oscillators.filter(osc => osc.type === 'triangle').sort((a, b) => a.startedAt - b.startedAt);
  const short = rising(newOscillators(ctx, () => playCue(audio, { type: 'infuse', dur: 2.4, n: 3, gold: false })));
  assert.equal(short.length, 4);
  assert.ok(short.every((osc, i) => i === 0 || (osc.pitch > short[i - 1].pitch && osc.startedAt > short[i - 1].startedAt)), '아래에서 위로');
  assert.ok(short[0].startedAt - ctx.currentTime >= 0.09, '맡기기 폭발 바로 뒤');
  advance(1);
  const topUp = rising(newOscillators(ctx, () => playCue(audio, { type: 'infuse', dur: 4, n: 3 })));
  assert.equal(topUp.length, 3, '머금은 중 덧맡김은 높은 세 음만');
  playCue(audio, { type: 'infuseEnd' });
  advance(1);
  const long = newOscillators(ctx, () => playCue(audio, { type: 'infuse', dur: 12, n: 10, gold: true }));
  assert.equal(rising(long).length, 8, '길게 머금을수록 더 높이(최대 여덟 음)');
  assert.ok(long.filter(osc => osc.type === 'sine' && osc.pitch > noteHz(23)).length >= 3, '금빛은 한 옥타브 위 반짝임');
  advance(13);
  const end = newOscillators(ctx, () => playCue(audio, { type: 'infuseEnd' })).sort((a, b) => a.startedAt - b.startedAt);
  assert.equal(end.length, 3);
  assert.ok(end.every((osc, i) => i === 0 || osc.pitch < end[i - 1].pitch), '내려가는 세 음');
  assert.ok(peakGain(ctx, 0) < 0.2);
});

test('껍데기: 닫힘은 낮은 쇳소리와 낮은 단2도 경고, 팅은 작고 120ms에 한 번, 금 감은 마른 쩌적', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  const close = newOscillators(ctx, () => playCue(audio, { type: 'shellClose', bossKind: 'kingBurr', index: 1, x: 600, y: 500 }, ORCHARD));
  const warn = close.filter(osc => osc.type === 'sawtooth').sort((a, b) => a.startedAt - b.startedAt);
  assert.equal(warn.length, 2);
  assert.ok(Math.abs(warn[0].pitch - 110) < 0.01 && warn[1].pitch < warn[0].pitch, '경고 A2 → G#2');
  assert.ok(close.some(osc => osc.pitch < 100), '낮은 쇳소리');
  assert.ok(audio.status().duck.depth >= 0.35);
  advance(3);
  const gains = ctx.gains.length;
  let pings = 0;
  for (let i = 0; i < 10; i++) {
    if (made(ctx, () => playCue(audio, { type: 'shellPing', x: 600, y: 500 }, ORCHARD)) > 0) pings++;
    advance(0.05);
  }
  assert.ok(pings >= 4 && pings <= 5, `0.5초에 팅 ${pings}번(120ms 간격)`);
  assert.ok(peakGain(ctx, gains) <= 0.012, '아주 작게');
  advance(1);
  assert.ok(made(ctx, () => playCue(audio, { type: 'shellCrack', bossId: 7 }, ORCHARD)) >= 6);
});

test('보스 들어옴(bossInRange)은 0.3초 안의 밝게 오르는 두 음: 다른 소리로 음성이 꽉 차도 들리고, 경보처럼 낮거나 거칠지 않으며, 1초 안 되풀이는 한 번', async () => {
  let clockMs = 0;
  const { audio, ctx } = await unlocked({ clock: () => clockMs });
  audio.setNight('orchard');
  audio.music('rescue');
  // 판이 바쁠 때: 시계(쿨다운)만 흘리고 컨텍스트 시간은 멈춰 피격 소리 음성을 40개 넘게 쌓는다
  for (let i = 0; i < 14; i++) {
    clockMs += 250;
    audio.play('hurt', { hearts: 1 });
  }
  assert.ok(audio.status().voices >= 40, `바쁜 판 음성 ${audio.status().voices}`);
  clockMs += 2000;
  const notes = newOscillators(ctx, () => playCue(audio, { type: 'bossInRange', bossId: 7, bossKind: 'kingBurr' }, ORCHARD));
  const main = notes.filter(osc => osc.type === 'triangle').sort((a, b) => a.startedAt - b.startedAt);
  assert.equal(main.length, 2, '음성이 꽉 차도 두 음이 난다(가장 높은 우선순위)');
  assert.ok(main[1].pitch > main[0].pitch && main[1].startedAt > main[0].startedAt, '오르는 두 음');
  assert.ok(Math.max(...notes.map(osc => osc.stoppedAt)) - ctx.currentTime <= 0.3 + 0.03 + 1e-9, '0.3초 안쪽(+0.03초 꼬리)');
  assert.ok(notes.every(osc => osc.type !== 'sawtooth' && osc.pitch >= 700), '낮은 금관·거친 소리 없이 밝게');
  clockMs += 500;
  assert.equal(made(ctx, () => playCue(audio, { type: 'bossInRange', bossId: 7 }, ORCHARD)), 0, '1초 안 되풀이는 한 번');
  // 조용한 판에서: 음악은 살짝만(0.2) 아주 잠깐 낮춘다(경고처럼 크게 누르지 않는다)
  const calm = await unlocked();
  calm.audio.music('rescue');
  playCue(calm.audio, { type: 'bossInRange', bossId: 7 }, ORCHARD);
  assert.ok(calm.audio.status().duck.depth <= 0.2 && calm.audio.status().duck.left <= 0.3, JSON.stringify(calm.audio.status().duck));
});

test('껍데기 깨짐은 판의 절정: 큰 징글과 깊은 낮춤, 작은 포획자는 작고 밝게, 마지막 껍데기는 금빛 종, 같은 순간의 우리 가락은 유리 뒤에', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  advance(2);
  playCue(audio, { type: 'shellBreak', bossKind: 'kingBurr', bossId: 7, index: 1, x: 500, y: 760 }, ORCHARD);
  const [big] = stingSources(ctx, 'afterlight-shell-sting.flac');
  assert.ok(big && Math.abs(big.outputs[0].gain.value - 0.95) < 1e-9 && big.playbackRate.value === 1);
  assert.ok(audio.status().duck.depth >= 0.8, '음악을 깊게 낮춘다');
  // 같은 순간 열리는 우리: 유리가 흩어진 뒤(0.55초)에 빗장과 가락
  const cage = newOscillators(ctx, () => playCue(audio, { type: 'cageOpen', bossKind: 'kingBurr', n: 3, named: null, x: 500, y: 760 }, ORCHARD));
  assert.ok(Math.min(...cage.map(osc => osc.startedAt)) >= ctx.currentTime + 0.5, '유리 다음 우리');
  advance(3);
  playCue(audio, { type: 'shellBreak', bossKind: 'moth', index: 1 }, ORCHARD);
  const small = stingSources(ctx, 'afterlight-shell-sting.flac')[1];
  assert.ok(Math.abs(small.outputs[0].gain.value - 0.7) < 1e-9 && small.playbackRate.value === 1.12, '작은 포획자');
  advance(3);
  const golds = stingSources(ctx, 'afterlight-gold-sting.flac').length;
  playCue(audio, { type: 'shellBreak', bossKind: 'queenSpider', index: 3 }, ORCHARD);
  const gold = stingSources(ctx, 'afterlight-gold-sting.flac');
  assert.equal(gold.length, golds + 1, '막 보스의 셋째 껍데기는 금빛 종');
  assert.equal(gold[gold.length - 1].playbackRate.value, 1.5);
  // 깨짐과 떨어진 우리 열림은 바로, 이름 있는 사람은 가락이 길고 그 사람 소리가 붙는다
  advance(3);
  const plain = newOscillators(ctx, () => playCue(audio, { type: 'cageOpen', named: null }, ORCHARD));
  assert.ok(Math.min(...plain.map(osc => osc.startedAt)) - ctx.currentTime < 0.05);
  advance(3);
  const named = newOscillators(ctx, () => playCue(audio, { type: 'cageOpen', named: 'rang' }, ORCHARD));
  assert.ok(named.filter(osc => osc.type === 'triangle').length > plain.filter(osc => osc.type === 'triangle').length + 3, '이름 있는 사람은 더 길게');
  // 붙잡혔던 사람 맡기기: 폭발 뒤(0.35초) 작은 덧소리, 이름 있는 사람이면 높은 종 하나 더
  advance(3);
  const banked = newOscillators(ctx, () => playCue(audio, { type: 'captiveBanked', n: 3, named: [] }, ORCHARD));
  assert.ok(Math.min(...banked.map(osc => osc.startedAt)) >= ctx.currentTime + 0.34);
  advance(3);
  const bankedNamed = newOscillators(ctx, () => playCue(audio, { type: 'captiveBanked', n: 3, named: ['rang'] }, ORCHARD));
  assert.ok(bankedNamed.length > banked.length);
  // 음원이 없으면 합성(유리·종)
  const noShell = async url => (/shell-sting/.test(url) ? { ok: false, status: 404 } : fakeFetch(url));
  const synth = await unlocked({ fetch: noShell });
  assert.ok(newOscillators(synth.ctx, () => playCue(synth.audio, { type: 'shellBreak', bossKind: 'kingBurr', index: 1 })).length >= 20);
});

test('보스가 쓰러져 막이 넘어가면 승리 소리 → (이어 주는 바람) → 막 징 → 등대 종 순서, 징은 박에 맞춘다', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  advance(150.3);
  const killedAt = ctx.currentTime;
  const from = ctx.oscillators.length;
  // 코어 순서 그대로: 중간 보스 격파 → actChange → actBreak → actGift (한 걸음 안)
  playCue(audio, { type: 'midbossKilled', kind: 'kingBurr', x: 500, y: 760 }, ORCHARD);
  playCue(audio, { type: 'actChange', act: 2, name: '달밤' }, ORCHARD);
  playCue(audio, { type: 'actBreak', act: 2, dur: 10 }, ORCHARD);
  playCue(audio, { type: 'actGift', act: 2 }, ORCHARD);
  await settle();
  const [jing] = stingSources(ctx, 'afterlight-act2-sting.flac');
  assert.ok(jing.startedAt >= killedAt + AUDIO_ACTS.afterBoss - 1e-6, `징은 승리 소리 뒤(${(jing.startedAt - killedAt).toFixed(2)}초)`);
  assert.ok(jing.startedAt <= killedAt + AUDIO_ACTS.afterBoss + 0.55, '너무 늦지 않게');
  const stems = ctx.bufferSources.filter(source => /orchard-base/.test(source.buffer?.url || ''));
  const stem = stems[stems.length - 1];
  const beats = (jing.startedAt - stem.startedAt) / (60 / AUDIO_STAGE.bpm);
  assert.ok(Math.abs(beats - Math.round(beats)) < 1e-6, `과수원 층 박에 맞춘다(${beats})`);
  const bridge = ctx.filters.filter(filter => filter.type === 'bandpass' && filter.frequency.events.some(e => e[0] === 'set' && e[1] === 400));
  assert.ok(bridge.length >= 1, '이어 주는 바람');
  const bells = ctx.oscillators.slice(from).filter(osc => Math.abs(osc.pitch - 220) < 1e-6 && sounding(osc));
  assert.equal(bells.length, 2);
  assert.ok(bells.every(osc => osc.startedAt >= jing.startedAt + AUDIO_ACTS.rest.afterJing - 1e-6), '징 다음 등대 종');
  // 보스와 상관없는 막 전환(옛 시간 막)은 예전처럼 다음 박에 바로
  advance(20);
  audio.music('rescue');
  advance(3.2);
  playCue(audio, { type: 'actChange', act: 3 }, ORCHARD);
  const [jing3] = stingSources(ctx, 'afterlight-act3-sting.flac');
  assert.ok(jing3.startedAt - ctx.currentTime <= 0.55 + 1e-9);
});

test('쉼표 끝(actBreakEnd)은 판 시계를 따른다: 카드 창이 열려 있어도 그 순간 새 막 층과 긴장도를 함께 올린다', async () => {
  const { audio, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  audio.setIntensity(2);
  advance(AUDIO_STAGE.rise + 0.1);
  playCue(audio, { type: 'actChange', act: 2 }, ORCHARD);
  playCue(audio, { type: 'actBreak', act: 2, dur: 10 }, ORCHARD);
  await settle();
  advance(2);
  audio.setFocus(true);
  advance(3);
  audio.setIntensity(2);
  assert.equal(audio.status().stage.level, 0, '쉼표 중');
  playCue(audio, { type: 'actBreakEnd', act: 2, sub: null }, ORCHARD);
  assert.equal(audio.status().stage.rest, 0);
  assert.equal(audio.status().stage.level, 2, '바로 올린다');
  advance(AUDIO_ACTS.fade + 0.05);
  assert.ok(Math.abs(audio.status().stage.acts.act2 - 0.9) < 1e-6, JSON.stringify(audio.status().stage.acts));
  audio.setFocus(false);
  audio.setIntensity(2);
  assert.equal(audio.status().stage.level, 2, '창이 닫혀도 다시 쉬지 않는다');
});

test('왕거미(병합된 코어 이름): 부채 예고·부채·실 당기기 예고도 왕거미 소리, 부채는 과녁 수만큼', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  const spy = spyOn(audio);
  for (const [type, sound] of [['midbossFanAim', 'queenFanCharge'], ['midbossFan', 'queenFan'], ['midbossPullAim', 'queenPullCharge'], ['midbossPull', 'queenPull'], ['midbossSummon', 'queenSummon']]) {
    advance(3);
    spy.names.length = 0;
    playCue(spy.audio, { type, kind: 'queenSpider', x: 600, y: 500, dur: 1 }, ORCHARD);
    assert.deepEqual(spy.names, [sound], type);
  }
  advance(3);
  const spits = newOscillators(ctx, () => playCue(audio, { type: 'midbossFan', kind: 'queenSpider', targets: [{}, {}, {}, {}, {}, {}], x: 500, y: 500 }, ORCHARD))
    .filter(osc => osc.pitch > 400 && osc.pitch < 560);
  assert.equal(spits.length, 6);
});

test('진화 변신은 0.5초에 고리가 퍼지는 소리를 더하고, 성난 보스는 포효·북 굴림, 대장간 강화는 망치 셋 + ★만큼 종', async () => {
  const { audio, ctx, advance } = await unlocked();
  audio.setNight('orchard');
  audio.music('rescue');
  advance(2);
  const evolve = newOscillators(ctx, () => playCue(audio, { type: 'evolved', id: 'meteor', card: 'evo:meteor', via: 'chest' }, ORCHARD));
  assert.ok(evolve.some(osc => Math.abs(osc.pitch - 100) < 1e-6 && Math.abs(osc.startedAt - (ctx.currentTime + 0.52)) < 1e-6), '0.5초 고리');
  assert.equal(stingSources(ctx, 'afterlight-evolve-sting.flac').length, 1, '진화 팡파르는 그대로');
  advance(4);
  assert.ok(made(ctx, () => playCue(audio, { type: 'bossEnrage', kind: 'beetle', id: 1 }, ORCHARD)) > 10);
  assert.ok(audio.status().duck.depth >= 0.5);
  audio.setScene('village');
  await settle();
  const bells = [1, 2, 3, 4, 5].map(star => {
    advance(2);
    return newOscillators(ctx, () => playCue(audio, { type: 'forge', weapon: 'split', star })).filter(osc => osc.type === 'triangle').length;
  });
  assert.ok(bells.every((count, i) => i === 0 || count > bells[i - 1]), `★별 종 ${bells}`);
  advance(2);
  const anvils = newOscillators(ctx, () => playCue(audio, { type: 'forge', star: 1 })).filter(osc => [880, 932.8, 985.6].some(f => Math.abs(osc.pitch - f) < 0.01));
  assert.equal(anvils.length, 3, '망치 셋(점점 높게)');
  advance(2);
  const plain = made(ctx, () => playCue(audio, { type: 'forge', star: 3 }));
  advance(2);
  assert.ok(made(ctx, () => playCue(audio, { type: 'forge', star: 3, legend: true })) > plain, '전설은 금빛 펼침');
});

// ── 음원 ──
function readWav(file) {
  const data = flacToWav(readFileSync(asset(file)));
  assert.equal(data.toString('ascii', 0, 4), 'RIFF', file);
  assert.equal(data.readUInt16LE(20), 1, `${file} PCM`);
  assert.equal(data.readUInt16LE(34), 16, `${file} 16비트`);
  const channels = data.readUInt16LE(22);
  const rate = data.readUInt32LE(24);
  const frames = data.readUInt32LE(40) / (channels * 2);
  const x = new Float32Array(frames);
  for (let i = 0; i < frames; i++) x[i] = data.readInt16LE(44 + i * channels * 2) / 32768;
  return { channels, rate, frames, x };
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
// 폰 스피커 대역(350Hz~9kHz) RMS dB
function phoneDb(x, rate) {
  const rbj = (type, freq) => {
    const w = (2 * Math.PI * freq) / rate;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * Math.SQRT1_2);
    return type === 'hp' ? [[(1 + cos) / 2, -(1 + cos), (1 + cos) / 2], [1 + alpha, -2 * cos, 1 - alpha]] : [[(1 - cos) / 2, 1 - cos, (1 - cos) / 2], [1 + alpha, -2 * cos, 1 - alpha]];
  };
  const y = runBiquad(rbj('lp', 9000), runBiquad(rbj('hp', 350), runBiquad(rbj('hp', 350), x)));
  let energy = 0;
  for (const v of y) energy += v * v;
  return 10 * Math.log10(energy / y.length + 1e-12);
}

test('껍데기 깨짐 징글 음원: 22050Hz 모노 2.8초, 최고점 0.8, 0으로 시작·끝, 120KB 남짓', () => {
  const { channels, rate, frames, x } = readWav('afterlight-shell-sting.flac');
  assert.equal(channels, 1);
  assert.equal(rate, 22050);
  assert.ok(Math.abs(frames / rate - 2.8) < 0.01);
  const peak = x.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
  assert.ok(Math.abs(peak - 0.8) < 0.01, `최고점 ${peak}`);
  assert.ok(Math.abs(x[0]) < 0.01 && Math.abs(x[x.length - 1]) < 0.01);
  assert.ok(statSync(asset('afterlight-shell-sting.flac')).size <= 130_000);
});

test('절정의 크기: 폰 대역에서 껍데기 깨짐(0.95)이 금빛 귀환 종(0.85)·봉인 맡김(0.95)·진화 팡파르(0.85)보다 크다', () => {
  const played = (file, gain) => {
    const { x, rate } = readWav(file);
    return phoneDb(x, rate) + 20 * Math.log10(gain);
  };
  const shell = played('afterlight-shell-sting.flac', 0.95);
  for (const [file, gain] of [['afterlight-gold-sting.flac', 0.85], ['afterlight-seal-sting.flac', 0.95], ['afterlight-evolve-sting.flac', 0.85]]) {
    const other = played(file, gain);
    assert.ok(shell > other, `껍데기 깨짐 ${shell.toFixed(1)} vs ${file} ${other.toFixed(1)}`);
  }
});
